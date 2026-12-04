import { compileWrapped, WRAPPED_COMPONENTS } from './compile';
import { emptyDigest, type SourceDigest } from './digest';
import { buildFallbackPlan, sanitizePlan } from './fallback-plan';
import { parsePlan, PLAN_JSON_SCHEMA, type WrappedPlan } from './plan';
import { buildPlannerUserPrompt } from './prompt';

const digest: SourceDigest = emptyDigest({
  url: 'https://github.com/octocat',
  kind: 'github',
  adapter: 'github',
  site: 'GitHub',
  subject: { name: 'The Octocat', handle: 'octocat' },
  year: 2026,
  confidence: 'exact',
  stats: [
    { key: 'commits', label: 'Commits', value: 1234, unit: 'commits' },
    { key: 'repos', label: 'Repos nuevos', value: 7 },
  ],
  rankings: [
    {
      key: 'languages',
      label: 'Lenguajes',
      items: [{ label: 'TypeScript', value: 60 }, { label: 'Go', value: 30 }, { label: 'Rust', value: 10 }],
    },
  ],
  timelines: [
    { key: 'commits_by_month', label: 'Commits por mes', points: [3, 5, 9, 2].map((v, i) => ({ label: `m${i}`, value: v })) },
  ],
  highlights: [{ key: 'top_repo', title: 'octo-app', body: '120 ★' }],
  facts: ['Tu día favorito fue el martes', 'Hiciste commits a las 3 a. m. 4 veces'],
});

describe('fallback plan', () => {
  it('starts with a cover, ends with a summary and only references existing keys', () => {
    const plan = buildFallbackPlan(digest, 'es');
    expect(plan.stories[0].type).toBe('cover');
    expect(plan.stories.at(-1)?.type).toBe('summary');
    expect(plan.stories.map((s) => s.type)).toEqual(
      expect.arrayContaining(['bigNumber', 'topList', 'timeline', 'highlight', 'freeform']),
    );
  });
});

describe('sanitizePlan', () => {
  it('drops invented refs, keeps one persona and pads short plans', () => {
    const modelPlan: WrappedPlan = {
      accent: 'orchid',
      stories: [
        { type: 'bigNumber', title: 'Inventado', body: '', ref: 'stars_given', emoji: '', lines: [] },
        { type: 'persona', title: 'La lechuza nocturna', body: '', ref: '', emoji: '🦉', lines: [] },
        { type: 'persona', title: 'Otra', body: '', ref: '', emoji: '🐢', lines: [] },
      ],
    };
    const plan = sanitizePlan(digest, modelPlan, 'es');
    expect(plan.accent).toBe('orchid');
    expect(plan.stories.some((s) => s.ref === 'stars_given')).toBe(false);
    expect(plan.stories.filter((s) => s.type === 'persona')).toHaveLength(1);
    expect(plan.stories.length).toBeGreaterThanOrEqual(6);
    expect(plan.stories[0].type).toBe('cover');
    expect(plan.stories.at(-1)?.type).toBe('summary');
  });
});

describe('compileWrapped', () => {
  it('emits one surface whose root deck lists every story', () => {
    const plan = buildFallbackPlan(digest, 'en');
    const [create, update, data] = compileWrapped(digest, plan, 'en');
    expect(create['createSurface']).toBeDefined();
    const components = (update['updateComponents'] as { components: { id: string; component: string; children?: string[] }[] })
      .components;
    const root = components.find((c) => c.id === 'root');
    expect(root?.component).toBe('StoryDeck');
    expect(root?.children).toHaveLength(plan.stories.length);
    const ids = new Set(components.map((c) => c.id));
    for (const c of components) for (const child of c.children ?? []) expect(ids.has(child)).toBe(true);
    const known = new Set<string>([...WRAPPED_COMPONENTS, 'Column', 'Text']);
    for (const c of components) expect(known.has(c.component)).toBe(true);
    expect(JSON.stringify(data)).toContain('"commits"');
  });
});

describe('model io', () => {
  it('parses fenced JSON and rejects garbage', () => {
    const plan = buildFallbackPlan(digest, 'es');
    expect(parsePlan('```json\n' + JSON.stringify(plan) + '\n```')).toEqual(plan);
    expect(parsePlan('lo siento, no puedo')).toBeNull();
  });

  it('exposes a JSON schema and a compact prompt', () => {
    expect(PLAN_JSON_SCHEMA['type']).toBe('object');
    const prompt = buildPlannerUserPrompt(digest);
    expect(prompt).toContain('- commits: 1234 commits');
    expect(prompt.length).toBeLessThan(2000);
  });
});
