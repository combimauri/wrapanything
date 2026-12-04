import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import {
  buildFallbackPlan,
  compileWrapped,
  sanitizePlan,
  type A2uiMessage,
  type Locale,
  type SourceDigest,
  type WrappedPlan,
} from '@wrapanything/core';
import { Api } from '../data/api';
import { NanoPlanner } from './nano-planner';

export type Phase = 'idle' | 'reading' | 'thinking' | 'ready' | 'error';

export interface GeneratedWrap {
  url: string;
  locale: Locale;
  digest: SourceDigest;
  plan: WrappedPlan;
  planner: string;
  messages: A2uiMessage[];
}

/**
 * Link → Wrapped, with the model cascade:
 *   1. Gemini Nano in the browser (if Chrome has it),
 *   2. open-weight models through our API (Groq / Workers AI / self-hosted),
 *   3. deterministic templates (always works, also when the API is rate-limited).
 * Whatever plans it, the plan is sanitized against the digest and compiled to A2UI here.
 */
@Injectable({ providedIn: 'root' })
export class WrappedGenerator {
  private readonly api = inject(Api);
  private readonly nano = inject(NanoPlanner);

  readonly phase = signal<Phase>('idle');
  readonly error = signal<string | null>(null);
  readonly result = signal<GeneratedWrap | null>(null);

  async generate(url: string, locale: Locale): Promise<void> {
    this.result.set(null);
    this.error.set(null);
    this.phase.set('reading');

    // Started before any await so it still counts as part of the user's click.
    const session = this.nano.availability() === 'available' ? this.nano.createSession(locale) : Promise.resolve(null);

    let digest: SourceDigest;
    try {
      digest = await this.api.digest(url, locale);
    } catch (err) {
      (await session)?.destroy();
      this.error.set(err instanceof HttpErrorResponse ? (err.error?.message ?? null) : null);
      this.phase.set('error');
      return;
    }

    this.phase.set('thinking');
    let plan: WrappedPlan | null = null;
    let planner = 'fallback';

    const nanoSession = await session;
    if (nanoSession) {
      plan = await this.nano.plan(nanoSession, digest, locale);
      if (plan) planner = 'nano';
    }
    if (!plan) {
      try {
        ({ plan, planner } = await this.api.plan(digest.url, locale));
      } catch {
        plan = null;
      }
    }
    plan = plan ? sanitizePlan(digest, plan, locale) : buildFallbackPlan(digest, locale);

    this.result.set({ url: digest.url, locale, digest, plan, planner, messages: compileWrapped(digest, plan, locale) });
    this.phase.set('ready');
  }

  async share(wrap: GeneratedWrap): Promise<string> {
    const { slug, deleteToken } = await this.api.createWrap({
      url: wrap.url,
      locale: wrap.locale,
      plan: wrap.plan,
      planner: wrap.planner,
    });
    try {
      localStorage.setItem(`wa:delete:${slug}`, deleteToken);
    } catch {
      /* storage unavailable: the wrap just can't be deleted from this browser */
    }
    return `${location.origin}/s/${slug}`;
  }

  reset(): void {
    this.phase.set('idle');
    this.result.set(null);
    this.error.set(null);
  }
}
