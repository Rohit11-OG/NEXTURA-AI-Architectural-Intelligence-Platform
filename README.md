<p align="center">
	<img src="https://capsule-render.vercel.app/api?type=waving&height=220&color=0:0b1020,35:141b36,70:1e2a52,100:00c8b8&text=NEXTURA&fontAlignY=38&fontSize=62&desc=AI%20Architectural%20Intelligence%20Platform&descAlignY=58&animation=fadeIn" alt="NEXTURA banner" />
</p>

<p align="center">
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="docs/media/nextura-logo-dark.svg" />
		<source media="(prefers-color-scheme: light)" srcset="docs/media/nextura-logo-light.svg" />
		<img src="docs/media/nextura-logo-dark.svg" alt="NEXTURA adaptive logo" width="540" />
	</picture>
</p>

<p align="center">
	<img src="https://readme-typing-svg.demolab.com?font=Space+Grotesk&weight=600&pause=1200&center=true&vCenter=true&width=920&lines=Photoreal+Architectural+Generation;Multi-Tool+Design+Pipeline;Next.js+%2B+Prisma+%2B+FastAPI+Inference;Built+for+Architects%2C+Studios%2C+and+Real+Estate+Teams" alt="NEXTURA typing intro" />
</p>

<p align="center">
	<a href="https://github.com/Rohit11-OG/Nextura"><img src="https://img.shields.io/github/stars/Rohit11-OG/Nextura?style=for-the-badge&color=0ea5a4" alt="Stars" /></a>
	<a href="https://github.com/Rohit11-OG/Nextura/issues"><img src="https://img.shields.io/github/issues/Rohit11-OG/Nextura?style=for-the-badge&color=f97316" alt="Issues" /></a>
	<img src="https://img.shields.io/github/actions/workflow/status/Rohit11-OG/Nextura/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI status" />
	<img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js" alt="Next.js 16" />
	<img src="https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
</p>

<p align="center">
	AI architectural intelligence platform for high-fidelity rendering workflows with a modern frontend, scalable API layer, Prisma persistence, Stripe billing hooks, and optional GPU inference.
</p>

## Main Points

- 10 architecture-focused generation tools in one product flow
- Next.js App Router with API routes for auth, generation, credits, and billing
- Prisma data layer with SQLite local mode and PostgreSQL-ready migration path
- Optional GPU-powered FastAPI inference service with safetensors model support
- Production-ready workflow with CI checks, Docker stack, and release guidance

## Quick Navigation

- [Main Points](#main-points)
- [Architecture at a Glance](#architecture-at-a-glance)
- [Tech Stack](#tech-stack)
- [Quick Start (Local)](#quick-start-local)
- [Docker Compose](#docker-compose-app--postgres--inference)
- [Contributing](#contributing)
- [Release Workflow](#release-workflow)

## Tool Surfaces

Dashboard tools: Elevation, Enhancement, Intelligence, Interior, Multiview, Scanner, Sketch, Texture, Upscale, Verification.

## Architecture at a Glance

```mermaid
flowchart TD
	U[User Browser] --> N[Next.js App Router UI]
	N --> A[API Routes /api/*]
	A --> P[Prisma Client]
	P --> S[(SQLite Local)]
	P --> G[(PostgreSQL Staging or Production)]
	A --> F[Fine-tuned Inference Adapter]
	F --> I[FastAPI Inference Service]
	I --> M[Safetensors Model]
	A --> X[Fallback AI Providers]
	X --> R[Replicate]
	X --> T[Stability]
	X --> O[OpenAI]
	A --> B[Billing Routes]
	B --> K[Stripe API]
```

## Product Preview (Screenshots and GIFs)

Add your visuals under `docs/media/` and replace placeholders below.

### Landing Page (Hero)

![Landing Page Screenshot](docs/media/landing-page.png)

### Dashboard Overview

![Dashboard Screenshot](docs/media/dashboard-overview.png)

### Tool Workflow Demo (Animated)

![Tool Workflow GIF](docs/media/tool-workflow.gif)

### Before and After Generation

![Before and After Comparison](docs/media/before-after.png)

## Tech Stack

- Frontend: Next.js 16, React 19, Tailwind CSS 4, Framer Motion
- Backend: Next.js Route Handlers
- Database: Prisma, SQLite (default), PostgreSQL (recommended)
- Auth/Billing: next-auth (beta), Stripe
- Inference: FastAPI, Diffusers, Torch, CUDA runtime
- Testing: Vitest + Testing Library

## Quick Start (Local)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Create `.env` in project root and add at least:

```env
DATABASE_URL="file:./dev.db"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="replace_with_a_strong_secret"
```

Optional env groups: OAuth (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_ID`, `GITHUB_SECRET`), Billing (`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`), AI (`REPLICATE_API_TOKEN`, `STABILITY_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`), Email (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`), Upload (`CLOUDINARY_URL`), and inference endpoint (`INFERENCE_URL`).

### 3. Prepare Prisma

```bash
npx prisma generate
```

### 4. Run the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## Docker Compose (App + Postgres + Inference)

Project includes a compose stack:

- `app` on `:3000`
- `postgres` on `:5432`
- `inference` on `:8000` (expects GPU/NVIDIA runtime)

Run:

```bash
docker compose up --build
```

Inference model file is mounted from:

`./dvarchMultiPrompt_dvarchExterior.safetensors`

If you do not have GPU access, set inference device as CPU where needed:

```env
INFERENCE_DEVICE=cpu
```

## Database Notes

- Local-first workflow can use SQLite.
- Production/staging should use PostgreSQL.
- Detailed migration guide: `docs/POSTGRESQL_MIGRATION.md`.

Useful commands:

```bash
npm run db:seed
npm run db:studio
```

## Scripts

```bash
npm run dev            # start development server
npm run build          # production build
npm run start          # run production server
npm run lint           # eslint checks
npm run test           # vitest (run once)
npm run test:watch     # vitest watch mode
npm run test:coverage  # vitest with coverage
```

## API Surfaces

Route groups: `/api/auth/*`, `/api/credits/*`, `/api/generate/*`, `/api/health/*`, `/api/settings/*`, `/api/stripe/*`.

## Inference Service (Standalone)

Inside `inference/`:

- FastAPI server (`server.py`)
- Diffusers/Torch pipeline loading safetensors model
- Health endpoint for orchestration checks

Build/run manually:

```bash
docker build -t nextura-inference ./inference
docker run --gpus all -p 8000:8000 -v ./dvarchMultiPrompt_dvarchExterior.safetensors:/app/model.safetensors nextura-inference
```

## Testing

```bash
npm run test
```

## Production Checklist

- Set strong `NEXTAUTH_SECRET`
- Use PostgreSQL and run Prisma deploy migrations
- Configure Stripe webhook secret in production
- Configure SMTP and OAuth secrets securely
- Point `INFERENCE_URL` to a healthy inference deployment
- Run `npm run build` before release

## License

Add your preferred license file and update this section accordingly.

<p align="center">
	<img src="docs/media/readme-section-wave.svg" alt="Animated README section divider" width="100%" />
</p>

<p align="center">
	<img src="https://readme-typing-svg.demolab.com?font=Space+Grotesk&weight=700&pause=1200&center=true&vCenter=true&width=920&lines=Fast+Answers.+Smooth+Contribution+Flow.;Animated+Docs+for+Better+Developer+Experience." alt="Animated FAQ header" />
</p>

## FAQ

<details>
	<summary><strong>Do I need a GPU to run NEXTURA?</strong></summary>

No. GPU is only needed for the optional inference service.
</details>

<details>
	<summary><strong>Can I use PostgreSQL instead of SQLite?</strong></summary>

Yes. PostgreSQL is recommended for staging and production.
</details>

<p align="center">
	<img src="docs/media/readme-logo-orbit.svg" alt="Animated technology orbit" width="100%" />
</p>

<p align="center">
	<img src="https://img.shields.io/badge/Contribute-Open%20PRs-0ea5a4?style=for-the-badge" alt="Contribute" />
	<img src="https://img.shields.io/badge/Good%20First%20Issue-Welcome-2563eb?style=for-the-badge" alt="Good first issue" />
	<img src="https://img.shields.io/badge/Docs-Living%20and%20Visual-06b6d4?style=for-the-badge" alt="Living docs" />
</p>

## Contributing

Contributions are welcome and appreciated.

### Development Flow

1. Fork the repository.
2. Create a feature branch from `main`.
3. Make your changes with clear, focused commits.
4. Run quality checks locally.
5. Open a pull request with a clear description and screenshots for UI changes.

### Local Quality Gate

Run these before opening a PR:

```bash
npm run lint
npm run test
npm run build
```

<p align="center">
	<img src="https://capsule-render.vercel.app/api?type=rect&height=120&section=header&text=Release%20Flow&fontSize=42&fontColor=f8fafc&color=0:0f766e,100:2563eb&animation=twinkling" alt="Animated release flow header" />
</p>

## Release Workflow

Recommended release process for maintainers:

1. Ensure all CI checks are green on `main`.
2. Bump version in `package.json`.
3. Create a release tag.
4. Push tag to trigger release automation.
5. Publish release notes summarizing user-facing changes.

### Example Release Commands

```bash
git checkout main
git pull origin main
npm version patch
git push origin main --tags
```

### Suggested Semver Policy

- `patch`: bug fixes, copy updates, minor UI polish
- `minor`: new features and backward-compatible enhancements
- `major`: breaking changes in APIs, data model, or deployment workflow
