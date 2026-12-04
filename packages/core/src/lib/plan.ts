import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * WrappedPlan: what the model decides. It picks which stories to tell, in what order,
 * with which catalog component, and writes the copy. Numbers are never written here:
 * `ref` (and `ref2`) point at keys of the SourceDigest.
 *
 * The schema is deliberately flat (one object shape for every story, enums instead of
 * unions). Small models (Gemini Nano, 3–8B open-weight models) follow flat JSON schemas
 * under constrained decoding far more reliably than nested discriminated unions.
 */

export const STORY_TYPES = [
  'cover', //      StoryCover   · intro, subject avatar
  'guess', //      GuessNumber  · ref → stat. Interactive: pick one of three numbers, then reveal
  'bigNumber', //  BigNumber    · ref → stat
  'countdown', //  Countdown    · ref → ranking. Interactive: tap to reveal #5 → #1
  'bubbles', //    Bubbles      · ref → ranking. Interactive: pop the bubbles
  'timeline', //   BarTimeline  · ref → timeline (month, weekday, hour, bucket)
  'heatmap', //    Heatmap      · ref → timeline with one point per day
  'versus', //     Versus       · ref, ref2 → stats. Interactive: pick the winner
  'highlight', //  Highlight    · ref → highlight. Interactive: tilt and flip the card
  'quote', //      PullQuote    · ref → quote taken verbatim from the source
  'persona', //    Persona      · emoji + title (archetype) + body. Interactive: scratch card
  'freeform', //   basic catalog (Column/Text) · lines
  'summary', //    SummaryCard  · lines
] as const;

export type StoryType = (typeof STORY_TYPES)[number];

/** Stories that wait for the user instead of auto-advancing. */
export const INTERACTIVE_STORIES: readonly StoryType[] = ['guess', 'countdown', 'bubbles', 'versus', 'persona'];

/** Color themes (see apps/web/src/styles.scss). Each one has five tones that rotate per story. */
export const THEMES = ['sunset', 'arcade', 'jungle', 'bubblegum', 'citrus', 'ocean', 'cosmic', 'candy'] as const;
export type Theme = (typeof THEMES)[number];

export const StorySchema = z.object({
  type: z.enum(STORY_TYPES),
  /** Headline. Short, punchy, second person. */
  title: z.string().max(110),
  /** One or two sentences of copy. */
  body: z.string().max(240),
  /** Digest key this story is about ('' when the type needs none). */
  ref: z.string().max(40),
  /** Second digest key (versus only, '' otherwise). */
  ref2: z.string().max(40),
  /** Single emoji, used by persona and as decoration. */
  emoji: z.string().max(8),
  /** Bullet lines for freeform and summary stories. */
  lines: z.array(z.string().max(120)).max(6),
});

export const PlanSchema = z.object({
  theme: z.enum(THEMES),
  stories: z.array(StorySchema).min(3).max(14),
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

/** Parses model output leniently (code fences, trailing prose, missing optional fields). */
export function parsePlan(raw: string): WrappedPlan | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const json = JSON.parse(raw.slice(start, end + 1)) as { stories?: Record<string, unknown>[] } & Record<string, unknown>;
    // Small models drop fields they think are empty; fill them before validating.
    if (Array.isArray(json.stories)) {
      json.stories = json.stories.map((s) => ({ title: '', body: '', ref: '', ref2: '', emoji: '', lines: [], ...s }));
    }
    const result = PlanSchema.safeParse(json);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
