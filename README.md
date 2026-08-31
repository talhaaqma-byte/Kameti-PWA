# Kameti PWA

Private, mobile-first Kameti and loan financial tracking system built with
Next.js, TypeScript, Tailwind CSS, and Supabase.

## Requirements

- Node.js 24+
- pnpm 11
- Docker Desktop (for local Supabase)

## Local setup

```powershell
# 1) Start local Supabase (Docker must be running)
npx --yes supabase start

# 2) Copy env template and fill from `npx supabase status`
Copy-Item .env.example .env.local

# 3) Install and run the app
npx --yes pnpm@11.24.0 install --frozen-lockfile
npx --yes pnpm@11.24.0 dev
```

Open http://localhost:3000/en/login

### Environment variables

| Variable | Where | Notes |
|----------|--------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local` / Vercel | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.local` / Vercel | Public anon key |
| `NEXT_PUBLIC_APP_URL` | `.env.local` / Vercel | e.g. `http://localhost:3000` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Edge Function **only** | Never put in Next.js or Vercel |

## Quality commands

```powershell
npx --yes pnpm@11.24.0 typecheck
npx --yes pnpm@11.24.0 lint
npx --yes pnpm@11.24.0 test
npx --yes pnpm@11.24.0 build
```

## Deploy overview

1. **Supabase:** create project → `npx supabase link` → `npx supabase db push` → deploy `invite-group-user` function with service role secret.
2. **Vercel:** import this repo → set the three `NEXT_PUBLIC_*` variables → deploy.

Never commit `.env.local` or service-role keys.
