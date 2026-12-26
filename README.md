# ALTNEX

FTTP Project Intelligence and Operational Delivery Engine for UK fibre network operators and their delivery partners.

Live: https://altnex-app.vercel.app/

## What it does

- **Dashboard** - KPIs, compliance strip (S74 / FPN / NC), 24h Works Overview, Leaflet map, AI panel
- **THP Progress** - QGIS upload, AS BUILT + IN USE THP counting, client email with extras
- **Permit Sentinel** - DfT Street Manager CSVs (Permits, S74, FPN, NC), A55 & A55b (Traffic Management Stoppage Form + Circet evidence)
- **OTDR Audit** - .sor parser, photo GPS audit, photo evidence checklist, AfP gate
- **Work Packages** - packages, daily progress, tasks, permit/blockage alert badges
- **Field View** - crew progress + A55b evidence capture from the field
- **Build Plan** - GeoPackage baseline import (premises, chambers, cables, survey, splicing, PIA) and map

## Stack

- Next.js 14.2.35 (App Router), TypeScript, Tailwind CSS
- Leaflet 1.9.4 + Esri World Dark Gray Base tiles (no API key)
- Client-side sql.js 1.10.3 (CDN) for GeoPackage parsing
- Python 3.12 serverless functions on Vercel (.sor parse, Street Manager, Co-Pilot LLM)
- Supabase Postgres + RLS for cloud snapshot storage
- Vercel Cron for daily Morning Brief
- Vitest + Playwright for tests

## Local development

```
npm install
npm run dev
```

Open http://localhost:3000

## Scripts

| Command | What it runs |
| --- | --- |
| npm run dev | Next.js dev server |
| npm run build | Production build |
| npm run start | Production server |
| npm run test:unit | Vitest unit tests (TZ=UTC) |
| npm run test:unit:watch | Vitest watch mode |
| npm run test:e2e | Playwright E2E tests against production build |

## Environment variables

Optional. All integrations are BYOK (bring-your-own-key) in Settings, but for the Morning Brief cron to work server-side, set these in Vercel Environment Variables (see `.env.example`):

- SUPABASE_URL - Supabase project URL
- SUPABASE_ANON_KEY - Supabase anon key (RLS enforces per workspace via X-Workspace-Id header)
- WORKSPACE_ID - workspace key matching Settings (used by cron only)
- WEBHOOK_URL - Discord or Slack webhook
- CRON_SECRET - Bearer secret for the morning-brief endpoint

## Routes

| Route | Module |
| --- | --- |
| / | Dashboard |
| /thp | THP Progress |
| /permit-sentinel | Permit Sentinel (Permits & Compliance + A55 & A55b tabs) |
| /otdr-auditor | OTDR Audit and Photo QA |
| /jobs | Work Packages (Work Packages / Daily Progress / Tasks tabs) |
| /field | Field View |
| /build-plan | Build Plan |
| /settings | Settings and Integrations |
| /projects, /field-teams, /contractors, /ai-assistant, /reports | Stub pages |

## Tests

- 218 unit tests (24 files, Vitest)
- 8 E2E tests (Playwright)
- Total 226 automated tests on every push to main

## Docs

Notion Archive holds the full technical documentation, decisions log, roadmap, and glossary. Project Hub is the shared workspace with delivery partner Liam.

## Supabase schema

`supabase/schema.sql` is idempotent. Run it in the Supabase SQL Editor after any change to tables, RLS policies, or the allowed module list.

## Deploy

Push to main - Vercel auto-deploys.