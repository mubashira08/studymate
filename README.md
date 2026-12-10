# StudyMate

College study-partner matching PWA. Verify a college email, flip the "up for a sesh" switch, match with a
classmate inside a 2-minute window, run a Pomodoro session together, then keep the chat for 2 days or let it
expire unless both people opt in.

## Stack

| Layer | Choice |
|-------|--------|
| Web | React + Vite + TypeScript (strict) + Tailwind, `vite-plugin-pwa` |
| API | Node.js + Express + TypeScript + `pg` + `node-cron` |
| Database | PostgreSQL on Supabase (free tier) |
| Email | Resend (OTP only) |
| Jobs | `node-cron` inside the API process |
| Push | Web Push / VAPID |
| Realtime | Supabase Realtime (5s polling fallback) |
| Hosting | Vercel (`apps/web`) + Render/Railway (`apps/api`) |

## Repository layout

```
studymate/
├─ apps/web/          React PWA - Vercel root directory
├─ apps/api/          Express API + cron jobs - Render/Railway root directory
├─ ERRORS.md          per-task error log
├─ README.md
└─ package.json       npm workspaces root
```

## Local ports

| App | URL |
|-----|-----|
| Web dev server | http://localhost:3456 |
| API | http://localhost:3457 |

## Getting started

```bash
npm install
npm run dev:web      # http://localhost:3456
npm run dev:api      # Phase 2+
npm run typecheck
npm run build
```

## Build order

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | PWA skeleton, install banner, Vercel deploy | in progress |
| 2 | Database migrations, Express shell, cron shell | pending |
| 3 | Domain allowlist + OTP auth, onboarding | pending |
| 4 | Active switch, pool, requests, atomic accept | pending |
| 5 | Pair session, Pomodoro, focus timers | pending |
| 6 | Accountability score (reliability + focus) | pending |
| 7 | Chat with 2-day expiry and keep-flow | pending |
| 8 | Notifications, Web Push, offline polish | pending |
| 9 | Domain seed, QR landing, feedback loop | pending |

## Ground rules

- One task per commit, small diffs, TypeScript strict, explicit return types, no `any`.
- Schema changes: SQL is reviewed before it runs.
- Operational errors are logged in [ERRORS.md](./ERRORS.md).
