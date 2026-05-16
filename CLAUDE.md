# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**NEXTURA** is an AI architectural image-generation app built with Next.js (App Router). It exposes four architecture-focused tools through a single generator UI and routes each request through a multi-provider AI fallback chain, with an optional local GPU inference server.

## Commands

```bash
# Development
npm run dev           # Start Next.js dev server
npm run build         # Production build
npm run lint          # ESLint checks

# Testing
npm run test          # Run all tests (Vitest)
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
# Run a single test file:
npx vitest run src/__tests__/rate-limit.test.ts

# Docker (Next.js app + inference service)
docker-compose up --build

# Maintenance
npm run clean         # Remove .next / coverage / build artifacts
npm run reset:deps    # Deep clean + reinstall node_modules
```

## Architecture

```
Browser → Next.js App Router → /api/generate → src/lib/ai.ts
                                                   ├─→ Local FastAPI inference (dvarchMultiPrompt, SD 1.5)
                                                   ├─→ NVIDIA FLUX API
                                                   ├─→ Stability AI
                                                   ├─→ Replicate
                                                   ├─→ OpenAI (DALL·E / GPT-4o vision)
                                                   └─→ Mock fallback (no provider configured)
```

**Request flow for generation:**
1. `POST /api/generate` rate-limits by IP (20 req / 60s), validates input with Zod (`generateSchema`).
2. `generateWithAI` (`src/lib/ai.ts`) preprocesses the input image, then runs the tool's provider chain.
3. Hybrid path: local fine-tuned output → optional NVIDIA FLUX refine pass. Falls back down the chain on failure.
4. Output is scored; a single auto-retry runs if quality is below the tool threshold.
5. If an upload provider is configured, the image is uploaded (Cloudinary/S3); otherwise the data URL is returned.

## Scope

There is **no** authentication, database, billing, or email in this codebase. It is a stateless generator: no Prisma, no NextAuth, no Stripe. Do not assume those exist.

## Key Directories & Files

- `src/app/api/generate/route.ts` — the only API route; core generation endpoint.
- `src/app/dashboard/page.tsx` — dashboard page hosting the generator.
- `src/components/generator-form.tsx` — the generator UI (upload, tool/resolution/quality, result).
- `src/components/ui/` — shared primitives (button, card, input, label, select, textarea).
- `src/lib/ai.ts` — provider routing, preprocessing, output scoring, auto-retry.
- `src/lib/rate-limit.ts` — in-memory rate limiter.
- `src/lib/upload.ts` — Cloudinary / S3 / local upload abstraction.
- `src/lib/validations.ts` — Zod `generateSchema` + `formatZodError`.
- `src/lib/tools.ts` — tool list, labels, resolution options.
- `inference/server.py` — FastAPI server, SD 1.5 pipeline from `dvarchMultiPrompt_dvarchExterior.safetensors` (~2.1 GB, not in git).
- `inference/train_lora.py` — optional LoRA fine-tuning script for the inference model.

## Tools

Four tools, defined in `src/lib/tools.ts` and handled in `src/lib/ai.ts`: `sketch`, `elevation`, `interior`, `enhancement`. Resolution options are `1K` / `2K` / `4K`. Keep the tool list in `tools.ts`, `validations.ts`, and the `ai.ts` handlers in sync.

## Environment Variables

Copy `.env.example` to `.env`. All AI providers are optional — with none configured, generation returns the input image via the mock fallback.

- `INFERENCE_URL` — local FastAPI inference server (primary provider)
- `NVAPI_KEY` — NVIDIA FLUX API
- `REPLICATE_API_TOKEN`, `STABILITY_API_KEY`, `OPENAI_API_KEY` — external providers
- `CLOUDINARY_URL` or `S3_*` — image upload storage

## CI Pipeline

GitHub Actions (`.github/workflows/ci.yml`) runs lint → test → build. All must pass before merge.
