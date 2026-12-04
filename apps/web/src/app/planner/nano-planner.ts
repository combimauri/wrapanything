import { Injectable, signal } from '@angular/core';
import {
  buildPlannerSystemPrompt,
  buildPlannerUserPrompt,
  parsePlan,
  PLAN_JSON_SCHEMA,
  type Locale,
  type SourceDigest,
  type WrappedPlan,
} from '@wrapanything/core';

/**
 * First step of the planner cascade: Chrome's built-in Prompt API (Gemini Nano).
 * Free for us and private for the user (nothing leaves the device), but only on
 * desktop Chrome 148+ with enough disk; everywhere else we fall through to the server.
 * https://developer.chrome.com/docs/ai/prompt-api
 */

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface LanguageModelSession {
  prompt(input: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>;
  destroy(): void;
}

interface LanguageModelStatic {
  availability(options?: object): Promise<Availability>;
  create(options?: object): Promise<LanguageModelSession>;
}

declare global {
  // eslint-disable-next-line no-var
  var LanguageModel: LanguageModelStatic | undefined;
}

const modelOptions = (locale: Locale) => ({
  expectedInputs: [{ type: 'text', languages: ['en', locale] }],
  expectedOutputs: [{ type: 'text', languages: [locale] }],
});

@Injectable({ providedIn: 'root' })
export class NanoPlanner {
  readonly availability = signal<Availability>('unavailable');
  /** 0–100 while the model downloads. */
  readonly downloadProgress = signal<number | null>(null);

  async refresh(locale: Locale): Promise<Availability> {
    const api = globalThis.LanguageModel;
    const value = api ? await api.availability(modelOptions(locale)).catch(() => 'unavailable' as const) : 'unavailable';
    this.availability.set(value);
    return value;
  }

  /**
   * Creating a session may start the (multi-GB) model download, which needs a user
   * gesture. Call it straight from a click handler.
   */
  async createSession(locale: Locale): Promise<LanguageModelSession | null> {
    const api = globalThis.LanguageModel;
    if (!api || this.availability() === 'unavailable') return null;
    try {
      const session = await api.create({
        ...modelOptions(locale),
        initialPrompts: [{ role: 'system', content: buildPlannerSystemPrompt(locale) }],
        monitor: (m: EventTarget) =>
          m.addEventListener('downloadprogress', (e) => this.downloadProgress.set(Math.round((e as ProgressEvent).loaded * 100))),
      });
      this.downloadProgress.set(null);
      this.availability.set('available');
      return session;
    } catch {
      this.downloadProgress.set(null);
      return null;
    }
  }

  async plan(session: LanguageModelSession, digest: SourceDigest, locale: Locale): Promise<WrappedPlan | null> {
    try {
      const raw = await session.prompt(buildPlannerUserPrompt(digest, locale), {
        responseConstraint: PLAN_JSON_SCHEMA,
        signal: AbortSignal.timeout(60_000),
      });
      return parsePlan(raw);
    } catch {
      return null;
    } finally {
      session.destroy();
    }
  }
}
