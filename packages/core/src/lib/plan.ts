import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * WrappedPlan: what the model decides. It picks which stories to tell, in what order,
 * with which catalog component, and writes the copy. Numbers are never written here:
 * `ref` points at a stat / ranking / timeline / highlight key in the SourceDigest.
 *
 * The schema is deliberately flat (one object shape for every story, enums instead of
 * unions). Small models (Gemini Nano, 3–8B open-weight models) follow flat JSON schemas
 * under constrained decoding far more reliably than nested discriminated unions.
 */

export const STORY_TYPES = [
  'cover', //      StoryCover   · title + body, subject avatar
  'bigNumber', //  BigNumber    · ref → stat
  'topList', //    TopList      · ref → ranking
  'timeline', //   BarTimeline  · ref → timeline
  'highlight', //  Highlight    · ref → highlight
  'persona', //    Persona      · emoji + title (archetype) + body
  'freeform', //   basic catalog (Column/Text/Divider) · lines
  'summary', //    SummaryCard  · lines
] as const;

export type StoryType = (typeof STORY_TYPES)[number];

export const ACCENTS = ['ember', 'lagoon', 'orchid', 'lime', 'gold', 'ink'] as const;
export type Accent = (typeof ACCENTS)[number];

export const StorySchema = z.object({
  type: z.enum(STORY_TYPES),
  /** Headline. Short, punchy, second person. */
  title: z.string().max(90),
  /** One or two sentences of copy. */
  body: z.string().max(240),
  /** Digest key this story is about ('' when the type needs none). */
  ref: z.string().max(40),
  /** Single emoji, used by persona and as decoration. */
  emoji: z.string().max(8),
  /** Bullet lines for freeform and summary stories. */
  lines: z.array(z.string().max(120)).max(6),
});

export const PlanSchema = z.object({
  accent: z.enum(ACCENTS),
  stories: z.array(StorySchema).min(3).max(12),
});

export type Story = z.infer<typeof StorySchema>;
export type WrappedPlan = z.infer<typeof PlanSchema>;

/**
 * JSON Schema for constrained decoding: Chrome's `responseConstraint`, and
 * `response_format: { type: 'json_schema' }` on OpenAI-compatible servers.
 */
export const PLAN_JSON_SCHEMA = zodToJsonSchema(PlanSchema, {
  $refStrategy: 'none',
  target: 'jsonSchema7',
}) as Record<string, unknown>;

/** Parses model output leniently (code fences, trailing prose) and validates it. */
export function parsePlan(raw: string): WrappedPlan | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const result = PlanSchema.safeParse(JSON.parse(raw.slice(start, end + 1)));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
