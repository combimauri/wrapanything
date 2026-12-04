import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

// Prisma 7 no longer loads .env automatically. Load the repo-root .env (if any)
// without overriding variables already set in the environment.
for (const candidate of [resolve(__dirname, '../../.env'), resolve(process.cwd(), '.env')]) {
  if (existsSync(candidate)) {
    process.loadEnvFile(candidate);
    break;
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://wrapanything:wrapanything@localhost:5433/wrapanything',
  },
});
