/**
 * Railway infrastructure for WrapAnything (Infrastructure as Code).
 *
 *   railway config plan    → preview changes
 *   railway config apply   → apply them (asks for confirmation)
 *
 * One service runs the Docker image (NestJS API + Angular build on the same domain)
 * and one managed PostgreSQL database. Model and GitHub keys are optional secrets set
 * in the Railway dashboard (never in this file). They are declared with `preserve()`:
 * IaC manages every variable, so an undeclared dashboard variable would be deleted on
 * the next apply. Without them the app still works with Gemini Nano in the browser and
 * deterministic templates.
 */
import { defineRailway, github, postgres, preserve, project, service } from 'railway/iac';

const ORIGIN = 'https://wrapanything.combinatoria.club';

export default defineRailway(() => {
  const db = postgres('postgres');

  const app = service('wrapanything', {
    // Deploys automatically on every push to main.
    source: github('combimauri/wrapanything', { branch: 'main' }),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    // Applies pending Prisma migrations before the new version receives traffic.
    preDeploy: 'npx prisma migrate deploy --config prisma.config.ts',
    healthcheck: '/api/health',
    // Custom domain: created with `railway domain` (IaC can't register it), declared here to keep it.
    domains: ['wrapanything.combinatoria.club'],
    healthcheckTimeout: 120,
    env: {
      NODE_ENV: 'production',
      DATABASE_URL: db.env.DATABASE_URL,
      // Same origin for the web app, the API and share links (/s/:slug).
      WEB_ORIGIN: ORIGIN,
      PUBLIC_URL: ORIGIN,
      // Any other host (e.g. *.up.railway.app) is permanently redirected here.
      CANONICAL_ORIGIN: ORIGIN,
      // Behind Railway's proxy: use X-Forwarded-For for rate limiting.
      TRUST_PROXY: '1',
      // Planner cascade order; providers without keys are skipped.
      LLM_ORDER: 'groq,cloudflare,custom',
      HEADLESS_ENABLED: 'false',
      // Secrets: values live only in Railway (Variables tab); preserve() keeps them on apply.
      GROQ_API_KEY: preserve(),
      CF_ACCOUNT_ID: preserve(),
      CF_API_TOKEN: preserve(),
      GITHUB_TOKEN: preserve(),
    },
  });

  return project('wrapanything', { resources: [app, db] });
});
