import { compileWrapped, guessOptions, WRAPPED_COMPONENTS } from './compile';
import { emptyDigest, type SourceDigest } from './digest';
import { buildFallbackPlan, sanitizePlan } from './fallback-plan';
import { parsePlan, PLAN_JSON_SCHEMA, type Story, type WrappedPlan } from './plan';
import { buildPlannerUserPrompt } from './prompt';

const days = Array.from({ length: 60 }, (_, i) => ({ label: `2026-03-${String((i % 28) + 1).padStart(2, '0')}`, value: i % 3 }));

const github: SourceDigest = emptyDigest({
  url: 'https://github.com/octocat',
  kind: 'github',
  adapter: 'github',
  site: 'GitHub',
  subject: { name: 'The Octocat', handle: 'octocat' },
  year: 2026,
  confidence: 'exact',
  stats: [
    { key: 'contributions', label: 'Contribuciones', value: 1234 },
    { key: 'longest_streak', label: 'Racha', value: 21, unit: 'días' },
    { key: 'pull_requests', label: 'PRs', value: 40 },
    { key: 'reviews', label: 'Reviews', value: 55 },
  ],
  rankings: [
    { key: 'languages', label: 'Lenguajes', items: ['TS', 'Go', 'Rust'].map((label, i) => ({ label, value: 30 - i })) },
    { key: 'repos', label: 'Repos', items: ['a', 'b', 'c'].map((label) => ({ label })) },
  ],
  timelines: [
    { key: 'contributions_daily', label: 'Por día', granularity: 'day', points: days },
    { key: 'contributions_by_weekday', label: 'Semana', granularity: 'weekday', points: [1, 5, 9].map((value, i) => ({ label: `d${i}`, value })) },
  ],
  highlights: [{ key: 'repo_x', title: 'octo-app', body: '120 ★' }],
  persona: { title: 'Imparable', emoji: '🔥', body: 'Racha de 21 días.' },
});

const letterboxd: SourceDigest = emptyDigest({
  url: 'https://letterboxd.com/someone',
  kind: 'letterboxd',
  adapter: 'letterboxd',
  site: 'Letterboxd',
  subject: { name: 'someone' },
  stats: [{ key: 'films', label: 'Películas', value: 50 }],
  rankings: [{ key: 'top_films', label: 'Top', items: ['A', 'B', 'C'].map((label) => ({ label, value: 4 })) }],
  timelines: [{ key: 'ratings', label: 'Estrellas', granularity: 'bucket', points: [1, 3, 8].map((value, i) => ({ label: `${i}★`, value })) }],
});

const types = (plan: WrappedPlan) => plan.stories.map((s) => s.type);
const blank = (s: Partial<Story> & Pick<Story, 'type'>): Story => ({ title: 'x', body: '', ref: '', ref2: '', emoji: '', lines: [], ...s });

describe('recipes', () => {
  it('tells a different story for each kind of source', () => {
    const gh = types(buildFallbackPlan(github, 'es'));
    const lb = types(buildFallbackPlan(letterboxd, 'es'));
    expect(gh).toEqual(['cover', 'guess', 'heatmap', 'bigNumber', 'bubbles', 'countdown', 'timeline', 'versus', 'highlight', 'persona', 'summary']);
    expect(lb).toEqual(['cover', 'guess', 'countdown', 'timeline', 'persona', 'summary']);
    expect(buildFallbackPlan(github, 'es').theme).not.toBe(buildFallbackPlan(letterboxd, 'es').theme);
  });

  it('skips slots without data instead of showing empty stories', () => {
    const plan = buildFallbackPlan({ ...github, timelines: [], rankings: [] }, 'en');
    expect(types(plan)).not.toContain('heatmap');
    expect(types(plan)).not.toContain('bubbles');
    expect(plan.stories[0].type).toBe('cover');
    expect(plan.stories.at(-1)?.type).toBe('summary');
  });
});

describe('sanitizePlan', () => {
  it('drops invented refs, keeps one persona and pads short plans', () => {
    const plan = sanitizePlan(
      github,
      {
        theme: 'candy',
        stories: [
          blank({ type: 'bigNumber', ref: 'stars_given' }),
          blank({ type: 'versus', ref: 'reviews', ref2: 'reviews' }),
          blank({ type: 'heatmap', ref: 'contributions_by_weekday' }),
          blank({ type: 'persona', title: 'La lechuza', emoji: '🦉' }),
          blank({ type: 'persona', title: 'Otra', emoji: '🐢' }),
        ],
      },
      'es',
    );
    expect(plan.theme).toBe('candy');
    expect(plan.stories.some((s) => s.ref === 'stars_given')).toBe(false);
    expect(plan.stories.some((s) => s.type === 'versus' && s.ref === s.ref2)).toBe(false);
    expect(plan.stories.some((s) => s.type === 'heatmap' && s.ref === 'contributions_by_weekday')).toBe(false);
    expect(plan.stories.filter((s) => s.type === 'persona').map((s) => s.title)).toEqual(['La lechuza']);
    expect(plan.stories.length).toBeGreaterThanOrEqual(7);
  });

  it('never lets a quiz spoil its own answer', () => {
    const plan = sanitizePlan(
      github,
      { theme: 'candy', stories: [blank({ type: 'guess', ref: 'contributions', title: '¿Fueron 1234?', body: 'Opciones: 1000, 1234, 2000' })] },
      'es',
    );
    const guess = plan.stories.find((s) => s.type === 'guess');
    expect(`${guess?.title} ${guess?.body}`).not.toMatch(/\d/);
  });
});

describe('compileWrapped', () => {
  it('emits one surface whose root deck lists every story and flags interactive ones', () => {
    const plan = buildFallbackPlan(github, 'en');
    const [create, update, data] = compileWrapped(github, plan, 'en');
    expect(create['createSurface']).toBeDefined();
    const components = (update['updateComponents'] as { components: { id: string; component: string; children?: string[]; interactive?: string[] }[] }).components;
    const root = components.find((c) => c.id === 'root');
    expect(root?.component).toBe('StoryDeck');
    expect(root?.children).toHaveLength(plan.stories.length);
    expect(root?.interactive?.length).toBeGreaterThanOrEqual(3);
    const ids = new Set(components.map((c) => c.id));
    for (const c of components) for (const child of c.children ?? []) expect(ids.has(child)).toBe(true);
    const known = new Set<string>([...WRAPPED_COMPONENTS, 'Column', 'Text']);
    for (const c of components) expect(known.has(c.component)).toBe(true);
    expect(JSON.stringify(data)).toContain('"contributions"');
  });

  it('builds guess options that include the answer and keep its precision', () => {
    for (const v of [0, 3, 50, 1234, 3.4]) {
      const opts = guessOptions(v);
      expect(opts).toHaveLength(3);
      expect(opts).toContain(v);
      expect(new Set(opts).size).toBe(3);
      if (Number.isInteger(v)) expect(opts.every(Number.isInteger)).toBe(true);
    }
  });
});

describe('model io', () => {
  it('parses fenced JSON, fills dropped fields and rejects garbage', () => {
    const plan = buildFallbackPlan(github, 'es');
    expect(parsePlan('```json\n' + JSON.stringify(plan) + '\n```')).toEqual(plan);
    expect(parsePlan('{"theme":"ocean","stories":[{"type":"cover","title":"a"},{"type":"persona","title":"b"},{"type":"summary","title":"c"}]}')?.stories[1].ref2).toBe('');
    expect(parsePlan('lo siento, no puedo')).toBeNull();
  });

  it('trims overshooting models instead of discarding their plan', () => {
    const long = { type: 'freeform', title: 'x'.repeat(200), body: '', ref: '', ref2: '', emoji: '', lines: Array(9).fill('una línea') };
    const plan = parsePlan(JSON.stringify({ theme: 'neon', stories: [{ type: 'cover', title: 'Hola' }, long, { type: 'wat', title: 'drop me' }, { type: 'summary', title: 'Fin', lines: ['a'] }] }));
    expect(plan?.theme).toBe('sunset');
    expect(plan?.stories.map((s) => s.type)).toEqual(['cover', 'freeform', 'summary']);
    expect(plan?.stories[1].lines).toHaveLength(6);
    expect(plan?.stories[1].title.length).toBe(110);
    // A bare array of stories (some models drop the wrapper object).
    expect(parsePlan(JSON.stringify([{ type: 'cover', title: 'a' }, { type: 'persona', title: 'b' }, { type: 'summary', title: 'c' }]))?.stories).toHaveLength(3);
  });

  it('exposes a JSON schema and a compact prompt with the suggested outline', () => {
    expect(PLAN_JSON_SCHEMA['type']).toBe('object');
    const prompt = buildPlannerUserPrompt(github, 'es');
    expect(prompt).toContain('- contributions: 1234');
    expect(prompt).toContain('SUGGESTED OUTLINE');
    expect(prompt).toContain('active days');
    expect(prompt.length).toBeLessThan(3500);
  });
});
