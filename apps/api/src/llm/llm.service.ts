import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  buildFallbackPlan,
  buildPlannerSystemPrompt,
  buildPlannerUserPrompt,
  parsePlan,
  PLAN_JSON_SCHEMA,
  sanitizePlan,
  type Locale,
  type SourceDigest,
  type WrappedPlan,
} from '@wrapanything/core';

/**
 * Server side of the planner cascade (the browser tries Gemini Nano first and only
 * calls us when it is not available):
 *
 *   provider 1 → provider 2 → … → deterministic fallback
 *
 * Every provider speaks the OpenAI-compatible /chat/completions API, so the same code
 * talks to Groq, Cloudflare Workers AI, OpenRouter, or our own Ollama / vLLM / llama.cpp
 * server. Each one has a daily request budget (kept in memory) so we never leave the
 * free tier: when the budget is spent we move on, and in the worst case the user still
 * gets a deterministic Wrapped.
 */

export interface ProviderConfig {
  id: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  dailyLimit: number;
  /** false for servers that only accept `response_format: json_object`. */
  jsonSchema: boolean;
}

export interface PlanResult {
  plan: WrappedPlan;
  planner: string;
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  readonly providers: ProviderConfig[];
  private usage = { day: '', counts: new Map<string, number>() };

  constructor(config: ConfigService) {
    const all: Record<string, ProviderConfig | null> = {
      groq: config.get('GROQ_API_KEY')
        ? {
            id: 'groq',
            baseUrl: 'https://api.groq.com/openai/v1',
            apiKey: config.get('GROQ_API_KEY'),
            // Open-weight (Apache 2.0) and Groq's official replacement for the retired Llama 3.1 8B.
            model: config.get('GROQ_MODEL') ?? 'openai/gpt-oss-20b',
            dailyLimit: Number(config.get('GROQ_DAILY_LIMIT') ?? 800),
            jsonSchema: true,
          }
        : null,
      cloudflare:
        config.get('CF_ACCOUNT_ID') && config.get('CF_API_TOKEN')
          ? {
              id: 'cloudflare',
              baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.get('CF_ACCOUNT_ID')}/ai/v1`,
              apiKey: config.get('CF_API_TOKEN'),
              // Tested 2026-12-04: valid plans in ~8 s with json_object (json_schema made every
              // Workers AI model take 40–55 s or break). ~50 neurons per Wrapped → ~200/day free.
              model: config.get('CF_MODEL') ?? '@cf/openai/gpt-oss-20b',
              dailyLimit: Number(config.get('CF_DAILY_LIMIT') ?? 180),
              jsonSchema: false,
            }
          : null,
      custom: config.get('LLM_BASE_URL')
        ? {
            id: config.get('LLM_ID') ?? 'custom',
            baseUrl: String(config.get('LLM_BASE_URL')).replace(/\/$/, ''),
            apiKey: config.get('LLM_API_KEY'),
            model: config.get('LLM_MODEL') ?? 'qwen2.5:3b-instruct',
            dailyLimit: Number(config.get('LLM_DAILY_LIMIT') ?? 100_000),
            jsonSchema: config.get('LLM_JSON_SCHEMA') !== 'false',
          }
        : null,
    };
    const order = (config.get<string>('LLM_ORDER') ?? 'groq,cloudflare,custom').split(',').map((s) => s.trim());
    this.providers = order.map((id) => all[id]).filter((p): p is ProviderConfig => !!p);
    this.logger.log(`LLM cascade: ${[...this.providers.map((p) => `${p.id}(${p.model})`), 'fallback'].join(' → ')}`);
  }

  async plan(digest: SourceDigest, locale: Locale): Promise<PlanResult> {
    const system = buildPlannerSystemPrompt(locale);
    const user = buildPlannerUserPrompt(digest, locale);
    for (const provider of this.providers) {
      if (!this.take(provider)) continue;
      try {
        const raw = await this.complete(provider, system, user);
        const plan = parsePlan(raw);
        if (plan) return { plan: sanitizePlan(digest, plan, locale), planner: provider.id };
        this.logger.warn(`${provider.id} returned an invalid plan`);
      } catch (err) {
        this.logger.warn(`${provider.id} failed: ${(err as Error).message}`);
      }
    }
    return { plan: buildFallbackPlan(digest, locale), planner: 'fallback' };
  }

  private async complete(p: ProviderConfig, system: string, user: string): Promise<string> {
    // gpt-oss models reason before answering: keep it short, and leave room for it in max_tokens.
    const reasoning = /gpt-oss/i.test(p.model);
    const res = await fetch(`${p.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(30_000),
      headers: {
        'content-type': 'application/json',
        ...(p.apiKey ? { authorization: `Bearer ${p.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: p.model,
        temperature: 0.8,
        max_tokens: reasoning ? 4000 : 1800,
        ...(reasoning ? { reasoning_effort: 'low' } : {}),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: p.jsonSchema
          ? { type: 'json_schema', json_schema: { name: 'wrapped_plan', schema: PLAN_JSON_SCHEMA, strict: false } }
          : { type: 'json_object' },
      }),
    });
    if (res.status === 429) throw new Error('rate limited');
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return body.choices?.[0]?.message?.content ?? '';
  }

  /** Per-provider daily budget, reset at UTC midnight. */
  private take(p: ProviderConfig): boolean {
    const day = new Date().toISOString().slice(0, 10);
    if (this.usage.day !== day) this.usage = { day, counts: new Map() };
    const used = this.usage.counts.get(p.id) ?? 0;
    if (used >= p.dailyLimit) return false;
    this.usage.counts.set(p.id, used + 1);
    return true;
  }
}
