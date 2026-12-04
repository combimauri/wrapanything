<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->

# WrapAnything

Read README.md first: it explains the pipeline (link → SourceDigest → planner cascade → WrappedPlan → A2UI v1.0 messages → Angular renderer) and the reasons behind it.

- Shared logic lives in `packages/core` (`@wrapanything/core`): digest/plan types, prompt, deterministic plan, `sanitizePlan`, `compileWrapped`. Both apps import it; keep it free of Node-only and DOM-only code.
- Models never write numbers: stories reference digest keys (`ref`) and components bind with `@path`. Keep it that way.
- A new story component needs: a type in `STORY_TYPES` (core/plan.ts), a case in `compileWrapped`, a zod API + Angular component registered in `apps/web/src/app/a2ui/catalog.ts`, and a line in the planner prompt. `catalog.spec.ts` checks the compiler and catalog agree.
- Every outbound request to a user-provided URL must go through `safeFetch` (apps/api/src/common/safe-fetch.ts).
- Commands: `npm run dev`, `npm run db:up`, `npm run db:migrate`, `npx nx run-many -t lint test typecheck build`.
