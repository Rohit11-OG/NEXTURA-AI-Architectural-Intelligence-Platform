# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**NEXTURA** is an AI architectural intelligence platform built with Next.js (App Router), Prisma, and an optional GPU-powered FastAPI inference service. It offers 10 architecture-focused image generation tools with Stripe billing and credit management.

## Commands

```bash
# Development
npm run dev           # Start Next.js dev server
npm run build         # Production build
npm run lint          # ESLint checks

# Database
npx prisma generate   # Regenerate Prisma client (required after schema changes)
npx prisma migrate dev  # Run migrations
npm run db:seed       # Seed database
npm run db:studio     # Open Prisma Studio UI

# Testing
npm run test          # Run all tests (Vitest)
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
# Run a single test file:
npx vitest run src/__tests__/rate-limit.test.ts

# Docker (full stack with PostgreSQL + inference)
docker-compose up --build
```

## Architecture

```
Browser → Next.js App Router → API Routes → Prisma (SQLite/PostgreSQL)
                                     ├─→ FastAPI Inference (localhost:8000)
                                     └─→ Fallback providers (Replicate, Stability, OpenAI)
```

**Request flow for generation:**
1. `POST /api/generate` validates input (Zod), checks rate limit (20 req/60s per user)
2. Deducts credits from user, routes to `src/lib/ai.ts`
3. `ai.ts` tries local FastAPI inference first, falls back to external providers
4. Saves generation record via Prisma, uploads image (Cloudinary/S3), returns result

## Middleware

Route protection lives in `src/proxy.ts` — **not** `middleware.ts`. Next.js 16 renamed the middleware file convention to `proxy.ts`. Do not rename it.

## Key Directories & Files

- `src/app/api/` — API route handlers; `generate/route.ts` is the core generation endpoint
- `src/lib/` — Core services: `ai.ts` (provider routing), `auth.ts` (NextAuth config), `rate-limit.ts` (in-memory), `stripe.ts`, `email.ts`, `upload.ts`, `validations.ts` (Zod schemas)
- `src/components/ToolPage.tsx` — Shared UI for all 10 generation tools
- `src/app/dashboard/[tool]/page.tsx` — Dynamic route for each tool (elevation, enhancement, intelligence, interior, multiview, scanner, sketch, texture, upscale, verification)
- `prisma/schema.prisma` — SQLite schema (dev); `prisma/schema.postgresql.prisma` — PostgreSQL (prod)
- `inference/server.py` — FastAPI server with Stable Diffusion pipeline; uses `dvarchMultiPrompt_dvarchExterior.safetensors` (~2.1 GB, not in git)

## Database

Default is SQLite for development. To switch to PostgreSQL for production, replace `prisma/schema.prisma` with `prisma/schema.postgresql.prisma` — see `docs/POSTGRESQL_MIGRATION.md`. Always run `npx prisma generate` after schema changes.

## Authentication

NextAuth v5 with JWT sessions (`src/lib/auth.ts`). Supports Credentials (email/password with bcrypt), Google OAuth, and GitHub OAuth. OAuth providers activate only when their env vars are present.

## Environment Variables

Copy `.env.example` to `.env`. Minimum required for local dev:
- `DATABASE_URL=file:./prisma/dev.db`
- `NEXTAUTH_URL=http://localhost:3000`
- `NEXTAUTH_SECRET=<32+ char random string>`

Optional: `INFERENCE_URL` (FastAPI), `REPLICATE_API_TOKEN`, `STRIPE_*`, `SMTP_*`, `CLOUDINARY_URL` or `S3_*`.

## Frontend Guidelines

From `.github/instructions/frontend.instructions.md`:

- **Tailwind:** Use existing CSS custom properties from `src/app/globals.css`. Don't hardcode HEX/RGB values. Reuse `HolographicCard` and `GradientMesh` patterns for glassmorphism/gradients.
- **Framer Motion:** Default timing is `{ duration: 0.4, ease: "easeOut" }`. Interactive elements use `whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}`. Page entrances use `initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}`.
- **Server vs Client Components:** Only add `"use client"` when using Framer Motion, React hooks, or DOM event listeners. Prefer Server Components for layout and static content.

## CI Pipeline

GitHub Actions (`.github/workflows/ci.yml`) runs lint → test → build sequentially. The test job runs `npx prisma generate` before tests. All three must pass before merge.
