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
| Email | Resend (OTP only, test mode — codes logged to server console) |
| Jobs | `node-cron` inside the API process |
| Push | Not in MVP (no OAuth/Redis/BullMQ on free tier) |
| Realtime | REST + 5s polling for MVP |
| Hosting | Vercel (`apps/web`) + Render/Railway (`apps/api`) |

## Repository layout

```
studymate/
├─ apps/web/          React PWA - Vercel root directory
├─ apps/api/          Express API + cron jobs - Render/Railway root directory
├─ apps/api/migrations/ SQL migrations (001-005)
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
npm run dev --workspace apps/web   # http://localhost:3456
npm run dev --workspace apps/api   # http://localhost:3457
npm run typecheck                  # both workspaces
npm run build
```

## Test credentials (dev)

Both servers must be running. `testcollege.edu` is pre-seeded as an approved college domain.

| Step | What to do |
|------|-----------|
| 1 | Open http://localhost:3456 in **two separate browsers** (e.g. Chrome + Incognito) |
| 2 | Person A: email `usera@testcollege.edu` → click "Send verification code" → read the **amber test-mode box** for the 6-digit OTP → Verify |
| 3 | Person B: email `userb@testcollege.edu` → same OTP flow |
| 4 | Person A: flip Active ON → pool shows Person B → click "Ask to study" |
| 5 | Person B: flip Active ON → incoming request appears → click **Accept** |
| 6 | Both land on `/session/:id` with shared Pomodoro timer + chat |
| 7 | Type minutes in "Set timer" box → updates for both users |
| 8 | Click **Start focus** → both timers start counting down together |
| 9 | When focus hits 0 → break popup ("Great job! Take rest") → break auto-starts |
| 10 | After break → countdown (3-2-1) → next focus block auto-starts |
| 11 | Click **End session** → both return to main page, match marked completed |

## Build order

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | PWA skeleton, install banner, offline fallback, Vercel config | done |
| 2 | Database migrations (20 tables), Express shell, health endpoint, cron jobs | done |
| 3 | Domain allowlist + OTP auth (Resend test mode), onboarding wizard | done |
| 4 | Active switch, pool with relevance sort, match requests, atomic accept | done |
| 5 | Pair session routes, Pomodoro focus timers | done |
| 6 | Accountability score (reliability + focus), score history | done |
| 7 | Chat messages API, conversations list UI, notification badge | done |
| 8 | Server-synced Pomodoro cycle with auto focus↔break transitions | done |
| 9 | Launch polish: README, error boundaries, PWA verification | in progress |

## Features

- **Auth**: Email OTP signup/login (6-digit code), test-mode OTP shown on-screen, domain allowlist
- **Matching**: Flip Active switch to appear in pool, filter by dept/subject, send study requests with 2-minute countdown
- **Sessions**: Atomic accept (both users deactivated), session timer screen, join/leave/complete
- **Pomodoro**: 25/5 min focus/break, manual minute input, auto focus→break transitions, break popup with countdown, sets tracking
- **Chat**: Text messages during session, 5s polling, own-vs-partner message styling
- **Accountability**: Score badge (reliability + focus ratio), recent activity list, score history events
- **PWA**: Installable, offline fallback page, auto-update service worker

## Ground rules

- One task per commit, small diffs, TypeScript strict, explicit return types, no `any`.
- Schema changes: SQL is reviewed before it runs.
- Operational errors are logged in [ERRORS.md](./ERRORS.md).
- Commit and push to GitHub after every task.
