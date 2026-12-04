# Langfens Web App

Next.js (App Router) + React 19 + TypeScript + Tailwind CSS 4 frontend for the Langfens IELTS preparation platform.

## Key Docs
- [ARCHITECTURE.md](ARCHITECTURE.md) — module boundaries, compatibility imports, verification workflow.
- [CLAUDE.md](CLAUDE.md) — coding standards and Duolingo-Soft Bright Blue design rules.
- [docs/canonical-exam-flow.md](docs/canonical-exam-flow.md) — exam delivery, autosave, and submit contract.
- [docs/be-paper-data-shape.md](docs/be-paper-data-shape.md) — FE/BE exam paper indexing spec.

## Commands
```bash
npm run dev        # Start Next.js dev server (--turbopack)
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm test           # Run Vitest unit/contract tests
npm run e2e        # Run Playwright E2E suite
npm run build      # Production build (--turbopack)
```
