import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { emptyDigest, type Highlight, type Locale, type PersonaHint, type RankingItem, type SourceDigest, type Stat } from '@wrapanything/core';
import { byMonth, byWeekday, formatDay, monthLabels, weekdayName } from '../../common/dates';
import { safeFetchJson } from '../../common/safe-fetch';
import { AdapterNotApplicableError, type AdapterContext, type SourceAdapter } from './adapter';

/** Top-level github.com paths that are not users or orgs. */
const RESERVED = new Set([
  'about', 'apps', 'collections', 'contact', 'customer-stories', 'enterprise', 'events', 'explore',
  'features', 'issues', 'login', 'marketplace', 'new', 'notifications', 'orgs', 'organizations',
  'pricing', 'pulls', 'search', 'security', 'settings', 'signup', 'site', 'sponsors', 'topics',
  'trending', 'users',
]);

const L = {
  es: {
    contributions: 'Contribuciones',
    commits: 'Commits',
    prs: 'Pull requests',
    reviews: 'Revisiones de código',
    issues: 'Issues abiertos',
    activeDays: 'Días con actividad',
    streak: 'Racha más larga',
    newRepos: 'Repos nuevos',
    stars: 'Estrellas recibidas en repos nuevos',
    languages: 'Tus lenguajes',
    repos: 'Dónde más commiteaste',
    topRepos: 'Tus repos con más estrellas',
    byMonth: 'Contribuciones por mes',
    byWeekday: 'Contribuciones por día de la semana',
    daily: 'Contribuciones por día',
    days: 'días',
    busiestDay: (day: string, n: number) => `Tu día más intenso fue el ${day}: ${n} contribuciones.`,
    favWeekday: (wd: string) => `Tu día de la semana favorito para programar: ${wd}.`,
    private: (n: number) => `${n} contribuciones fueron en repos privados.`,
    followers: (n: number) => `Te siguen ${n} personas.`,
  },
  en: {
    contributions: 'Contributions',
    commits: 'Commits',
    prs: 'Pull requests',
    reviews: 'Code reviews',
    issues: 'Issues opened',
    activeDays: 'Active days',
    streak: 'Longest streak',
    newRepos: 'New repos',
    stars: 'Stars on new repos',
    languages: 'Your languages',
    repos: 'Where you committed the most',
    topRepos: 'Your most starred repos',
    byMonth: 'Contributions per month',
    byWeekday: 'Contributions per weekday',
    daily: 'Contributions per day',
    days: 'days',
    busiestDay: (day: string, n: number) => `Your busiest day was ${day}: ${n} contributions.`,
    favWeekday: (wd: string) => `Your favorite weekday to code: ${wd}.`,
    private: (n: number) => `${n} contributions were in private repos.`,
    followers: (n: number) => `${n} people follow you.`,
  },
} satisfies Record<Locale, unknown>;

const QUERY = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login name bio avatarUrl
    followers { totalCount }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount weekday } }
      }
      commitContributionsByRepository(maxRepositories: 10) {
        repository { nameWithOwner url stargazerCount primaryLanguage { name } }
        contributions { totalCount }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes { name url description createdAt stargazerCount primaryLanguage { name } }
    }
  }
}`;

interface GqlRepo {
  name: string;
  url: string;
  description: string | null;
  createdAt: string;
  stargazerCount: number;
  primaryLanguage: { name: string } | null;
}

interface GqlUser {
  login: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string;
  followers: { totalCount: number };
  contributionsCollection: {
    totalCommitContributions: number;
    totalPullRequestContributions: number;
    totalPullRequestReviewContributions: number;
    totalIssueContributions: number;
    restrictedContributionsCount: number;
    contributionCalendar: {
      totalContributions: number;
      weeks: { contributionDays: { date: string; contributionCount: number; weekday: number }[] }[];
    };
    commitContributionsByRepository: {
      repository: { nameWithOwner: string; url: string; stargazerCount: number; primaryLanguage: { name: string } | null };
      contributions: { totalCount: number };
    }[];
  };
  repositories: { nodes: GqlRepo[] };
}

@Injectable()
export class GitHubAdapter implements SourceAdapter {
  readonly id = 'github';
  private readonly logger = new Logger(GitHubAdapter.name);

  constructor(private readonly config: ConfigService) {}

  matches(url: URL): boolean {
    if (!/^(www\.)?github\.com$/i.test(url.hostname)) return false;
    const [first] = url.pathname.split('/').filter(Boolean);
    return !!first && !RESERVED.has(first.toLowerCase());
  }

  async digest({ url, year, locale }: AdapterContext): Promise<SourceDigest> {
    const login = url.pathname.split('/').filter(Boolean)[0];
    if (!login || !/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(login)) throw new AdapterNotApplicableError();

    const token = this.config.get<string>('GITHUB_TOKEN');
    if (token) {
      try {
        return await this.fromGraphQl(login, year, locale, token, url.toString());
      } catch (err) {
        this.logger.warn(`GraphQL failed for ${login}, falling back to REST: ${(err as Error).message}`);
      }
    }
    return this.fromRest(login, year, locale, url.toString());
  }

  private async fromGraphQl(login: string, year: number, locale: Locale, token: string, url: string) {
    const t = L[locale];
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
      headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'wrapanything' },
      body: JSON.stringify({
        query: QUERY,
        variables: { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
      }),
    });
    const body = (await res.json()) as { data?: { user: GqlUser | null }; errors?: { message: string }[] };
    if (!res.ok || body.errors?.length) throw new Error(body.errors?.[0]?.message ?? `HTTP ${res.status}`);
    const user = body.data?.user;
    if (!user) throw new AdapterNotApplicableError('GitHub user not found');

    const cc = user.contributionsCollection;
    const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays).filter((d) => d.date.startsWith(`${year}`));
    const { longest, activeDays, busiest, weekdayTotals } = calendarStats(days);
    const newRepos = user.repositories.nodes.filter((r) => r.createdAt.startsWith(`${year}`));

    const stats: Stat[] = [
      { key: 'contributions', label: t.contributions, value: cc.contributionCalendar.totalContributions },
      { key: 'commits', label: t.commits, value: cc.totalCommitContributions, unit: 'commits' },
      { key: 'longest_streak', label: t.streak, value: longest, unit: t.days },
      { key: 'active_days', label: t.activeDays, value: activeDays, unit: t.days },
      { key: 'pull_requests', label: t.prs, value: cc.totalPullRequestContributions, unit: 'PRs' },
      { key: 'reviews', label: t.reviews, value: cc.totalPullRequestReviewContributions },
      { key: 'issues', label: t.issues, value: cc.totalIssueContributions },
      { key: 'new_repos', label: t.newRepos, value: newRepos.length },
    ].filter((s) => s.value > 0);

    const langCount = new Map<string, number>();
    for (const r of cc.commitContributionsByRepository) {
      const lang = r.repository.primaryLanguage?.name;
      if (lang) langCount.set(lang, (langCount.get(lang) ?? 0) + r.contributions.totalCount);
    }
    const months = monthLabels(locale);
    const monthly = months.map((label, m) => ({
      label,
      value: days.filter((d) => Number(d.date.slice(5, 7)) === m + 1).reduce((a, d) => a + d.contributionCount, 0),
    }));

    const facts: string[] = [];
    if (busiest) facts.push(t.busiestDay(formatDay(busiest.date, locale), busiest.contributionCount));
    const favWeekday = weekdayTotals.indexOf(Math.max(...weekdayTotals));
    if (favWeekday >= 0 && activeDays > 0) facts.push(t.favWeekday(weekdayName(favWeekday, locale)));
    if (cc.restrictedContributionsCount > 0) facts.push(t.private(cc.restrictedContributionsCount));
    if (user.followers.totalCount > 0) facts.push(t.followers(user.followers.totalCount));

    return emptyDigest({
      url,
      kind: 'github',
      adapter: this.id,
      site: 'GitHub',
      year,
      confidence: 'exact',
      subject: { name: user.name || user.login, handle: user.login, avatarUrl: user.avatarUrl, description: user.bio ?? undefined },
      stats,
      rankings: [
        {
          key: 'repos',
          label: t.repos,
          unit: 'commits',
          items: cc.commitContributionsByRepository.slice(0, 5).map<RankingItem>((r) => ({
            label: r.repository.nameWithOwner,
            sub: r.repository.primaryLanguage?.name,
            value: r.contributions.totalCount,
            url: r.repository.url,
          })),
        },
        {
          key: 'languages',
          label: t.languages,
          unit: 'commits',
          items: [...langCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, value]) => ({ label, value })),
        },
      ].filter((r) => r.items.length > 0),
      timelines: [
        { key: 'contributions_by_month', label: t.byMonth, granularity: 'month', points: monthly },
        { key: 'contributions_by_weekday', label: t.byWeekday, granularity: 'weekday', points: weekdayPoints(weekdayTotals, locale) },
        {
          key: 'contributions_daily',
          label: t.daily,
          granularity: 'day',
          points: days.map((d) => ({ label: d.date, value: d.contributionCount })),
        },
      ],
      persona: githubPersona(locale, {
        weekendShare: total(weekdayTotals) ? (weekdayTotals[0] + weekdayTotals[6]) / total(weekdayTotals) : 0,
        longest,
        activeDays,
        contributions: cc.contributionCalendar.totalContributions,
        prs: cc.totalPullRequestContributions,
        reviews: cc.totalPullRequestReviewContributions,
        languages: langCount.size,
        newRepos: newRepos.length,
      }),
      highlights: newRepos
        .sort((a, b) => b.stargazerCount - a.stargazerCount)
        .slice(0, 3)
        .map<Highlight>((r) => ({
          key: `repo_${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 40),
          title: r.name,
          body: [r.description, r.stargazerCount ? `★ ${r.stargazerCount}` : '', r.primaryLanguage?.name].filter(Boolean).join(' · '),
          date: r.createdAt.slice(0, 10),
          url: r.url,
        })),
      facts,
    });
  }

  /** Without a token: public profile, repos and the last ~90 days of events. Partial data. */
  private async fromRest(login: string, year: number, locale: Locale, url: string): Promise<SourceDigest> {
    const t = L[locale];
    const headers = { 'user-agent': 'wrapanything', accept: 'application/vnd.github+json' };
    const user = await safeFetchJson<{ login: string; name: string | null; bio: string | null; avatar_url: string; followers: number }>(
      `https://api.github.com/users/${login}`,
      { headers },
    ).catch(() => {
      throw new AdapterNotApplicableError('GitHub user not found');
    });
    const repos = await safeFetchJson<GqlRepoRest[]>(
      `https://api.github.com/users/${login}/repos?per_page=100&sort=created&type=owner`,
      { headers },
    );
    const events = await safeFetchJson<{ type: string; created_at: string; payload?: { commits?: unknown[] } }[]>(
      `https://api.github.com/users/${login}/events/public?per_page=100`,
      { headers },
    ).catch(() => []);

    const newRepos = repos.filter((r) => !r.fork && r.created_at.startsWith(`${year}`));
    const pushes = events.filter((e) => e.type === 'PushEvent' && e.created_at.startsWith(`${year}`));
    const owned = repos.filter((r) => !r.fork);
    const langCount = new Map<string, number>();
    for (const r of owned) if (r.language) langCount.set(r.language, (langCount.get(r.language) ?? 0) + 1);

    return emptyDigest({
      url,
      kind: 'github',
      adapter: this.id,
      site: 'GitHub',
      year,
      confidence: 'partial',
      subject: { name: user.name || user.login, handle: user.login, avatarUrl: user.avatar_url, description: user.bio ?? undefined },
      stats: [
        { key: 'new_repos', label: t.newRepos, value: newRepos.length },
        { key: 'stars', label: t.stars, value: newRepos.reduce((a, r) => a + r.stargazers_count, 0), unit: '★' },
        { key: 'recent_pushes', label: 'Pushes (90 d)', value: pushes.length },
      ].filter((s) => s.value > 0),
      rankings: [
        {
          key: 'repos',
          label: t.topRepos,
          unit: '★',
          items: [...owned]
            .sort((a, b) => b.stargazers_count - a.stargazers_count)
            .slice(0, 5)
            .map((r) => ({ label: r.name, sub: r.language ?? undefined, value: r.stargazers_count, url: r.html_url })),
        },
        {
          key: 'languages',
          label: t.languages,
          unit: 'repos',
          items: [...langCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, value]) => ({ label, value })),
        },
      ].filter((r) => r.items.length > 0),
      timelines: [
        { key: 'repos_by_month', label: t.newRepos, granularity: 'month', points: byMonth(newRepos.map((r) => r.created_at), year, locale) },
        { key: 'contributions_by_weekday', label: t.byWeekday, granularity: 'weekday', points: byWeekday(pushes.map((e) => e.created_at), year, locale) },
      ],
      persona: githubPersona(locale, {
        weekendShare: 0,
        longest: 0,
        activeDays: new Set(pushes.map((e) => e.created_at.slice(0, 10))).size,
        contributions: pushes.length,
        prs: 0,
        reviews: 0,
        languages: langCount.size,
        newRepos: newRepos.length,
      }),
      highlights: newRepos
        .sort((a, b) => b.stargazers_count - a.stargazers_count)
        .slice(0, 3)
        .map((r) => ({
          key: `repo_${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 40),
          title: r.name,
          body: [r.description, r.stargazers_count ? `★ ${r.stargazers_count}` : '', r.language].filter(Boolean).join(' · '),
          date: r.created_at.slice(0, 10),
          url: r.html_url,
        })),
      facts: user.followers ? [t.followers(user.followers)] : [],
    });
  }
}

interface GqlRepoRest {
  name: string;
  html_url: string;
  description: string | null;
  created_at: string;
  stargazers_count: number;
  language: string | null;
  fork: boolean;
}

function calendarStats(days: { date: string; contributionCount: number; weekday: number }[]) {
  let longest = 0;
  let current = 0;
  let activeDays = 0;
  let busiest: (typeof days)[number] | undefined;
  const weekdayTotals = new Array<number>(7).fill(0);
  for (const d of days) {
    weekdayTotals[d.weekday] += d.contributionCount;
    if (d.contributionCount > 0) {
      activeDays++;
      current++;
      longest = Math.max(longest, current);
      if (!busiest || d.contributionCount > busiest.contributionCount) busiest = d;
    } else {
      current = 0;
    }
  }
  return { longest, activeDays, busiest, weekdayTotals };
}

const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** GitHub weekdays come Sunday-first; stories read Monday-first. */
function weekdayPoints(sundayFirst: number[], locale: Locale) {
  return [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ label: weekdayName(wd, locale).slice(0, 3), value: sundayFirst[wd] }));
}

interface GitHubShape {
  weekendShare: number;
  longest: number;
  activeDays: number;
  contributions: number;
  prs: number;
  reviews: number;
  languages: number;
  newRepos: number;
}

function githubPersona(locale: Locale, d: GitHubShape): PersonaHint {
  const es = locale === 'es';
  const pct = Math.round(d.weekendShare * 100);
  if (d.longest >= 30)
    return es
      ? { emoji: '🔥', title: 'Imparable', body: `Encadenaste ${d.longest} días seguidos. El botón de commit ya te reconoce la huella.` }
      : { emoji: '🔥', title: 'Unstoppable', body: `You chained ${d.longest} days in a row. The commit button knows your fingerprint.` };
  if (pct >= 30)
    return es
      ? { emoji: '🏕️', title: 'Guerrero/a de fin de semana', body: `El ${pct}% de tus contribuciones cayó en sábado o domingo. El descanso puede esperar.` }
      : { emoji: '🏕️', title: 'Weekend warrior', body: `${pct}% of your contributions landed on a Saturday or Sunday. Rest can wait.` };
  if (d.reviews > d.prs && d.reviews >= 10)
    return es
      ? { emoji: '🛡️', title: 'Guardián/a del código', body: `Revisaste más (${d.reviews}) de lo que abriste (${d.prs}). Nada entra sin pasar por ti.` }
      : { emoji: '🛡️', title: 'Keeper of the code', body: `You reviewed more (${d.reviews}) than you opened (${d.prs}). Nothing ships without you.` };
  if (d.languages >= 5)
    return es
      ? { emoji: '🦜', title: 'Políglota', body: `Saltaste entre ${d.languages} lenguajes como quien cambia de canal.` }
      : { emoji: '🦜', title: 'Polyglot', body: `You hopped across ${d.languages} languages like changing channels.` };
  if (d.activeDays > 0 && d.activeDays <= 40 && d.contributions >= 100)
    return es
      ? { emoji: '⚡', title: 'Velocista', body: `Pocos días (${d.activeDays}), muchísimo movimiento. Cuando apareces, arrasas.` }
      : { emoji: '⚡', title: 'Sprinter', body: `Few days (${d.activeDays}), a ton of action. When you show up, you sweep.` };
  if (d.newRepos >= 5)
    return es
      ? { emoji: '💡', title: 'Fábrica de ideas', body: `Arrancaste ${d.newRepos} repos nuevos. Algunos serán leyenda, otros… experimentos.` }
      : { emoji: '💡', title: 'Idea factory', body: `You started ${d.newRepos} new repos. Some will be legends, others… experiments.` };
  return es
    ? { emoji: '🧱', title: 'Constructor/a constante', body: 'Ladrillo a ladrillo, commit a commit. Así se hacen las cosas que duran.' }
    : { emoji: '🧱', title: 'Steady builder', body: 'Brick by brick, commit by commit. That is how lasting things get built.' };
}
