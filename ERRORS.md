# StudyMate - Error Log

Every error hit while executing a task is recorded here **in the same commit as the task**.
One row per error, newest at the bottom, file + line always included.

| # | Date | Task | Where (file:line) | Error | Root cause | Fix | Status |
|---|------|------|-------------------|-------|------------|-----|--------|
| 3 | 2026-12-10 | T2 (post-commit verify) | `http://localhost:3456/` | ERR_CONNECTION_REFUSED, "This site can't be reached" | The Vite dev server process was stopped (`Stop-Process node`) before verification, so nothing was listening on 3456 | Restarted `npm run dev --workspace apps/web` on port 3456; confirmed HTTP 200 on `localhost:3456` | fixed |
| 4 | 2026-12-10 | T3 (post-commit verify) | `http://localhost:3456/` | ERR_CONNECTION_REFUSED, "This site can't be reached" | The Vite dev server process was stopped (`Stop-Process node`) before reload, so nothing was listening on 3456 | Restarted `npm run dev --workspace apps/web` on port 3456; confirmed HTTP 200 on `localhost:3456` | fixed |
| 5 | 2026-12-10 | T9 (post-commit verify) | `http://localhost:3457/health` | ERR_CONNECTION_REFUSED, "This site can't be reached" | The API dev server process was stopped (`Stop-Process node`) before reload, so nothing was listening on 3457 | Restarted `npm run dev --workspace apps/api` on port 3457; confirmed HTTP 200 on `/health` and cron ticks firing | fixed |
| 6 | 2026-12-10 | T24 | `apps/api/src/routes/scores.ts:32,61` | TS2352 (query result cast), TS2769 (router overload), TS6133 (unused import) | Direct `query()` result cast without `.rows` first, missing `Request` import, unused `recomputeUserScore` import in `index.ts` | Split cast to `result.rows as Array<...>`, imported `Request`, removed unused import | fixed |
| 7 | 2026-12-10 | T24 | `http://localhost:3457/users/undefined/score` | HTTP 500 `Failed to fetch score` | Non-UUID `:id` param hit Postgres `invalid input syntax for type uuid` | Added UUID regex validation in `scores.ts` (`userScoreRouter`), returns 400 `Invalid user id` | fixed |
| 8 | 2026-12-10 | T24 (post-commit verify) | `http://localhost:3456/` | ERR_CONNECTION_REFUSED | `Stop-Process node` (used to restart API) also killed the Vite dev server | Restarted both `apps/web` (3456) and `apps/api` (3457); both confirmed HTTP 200 | fixed |
| 9 | 2026-12-10 | CORS fix (user browser test) | `apps/web/src/pages/Login.tsx:46` | "Something went wrong. Please try again." on Send verification code | API on 3457 sent no CORS headers, so the browser blocked the cross-origin response from 3456 and the fetch threw into the catch block | Added CORS allowlist middleware in `apps/api/src/index.ts` (origin `http://localhost:3456`, OPTIONS → 204); verified preflight + POST return `Access-Control-Allow-Origin` | fixed |
| 10 | 2026-12-10 | OTP login (user browser test) | `apps/api/src/routes/auth.ts:71` | "Invalid OTP. N attempt(s) remaining." despite entering the code from the server log | Test-mode codes are only printed to the server log, so by the time the user typed one, a resend had issued a newer code that superseded it (stale-code race) | `request-otp` now returns `devOtp` when `NODE_ENV !== 'production'`; `Login.tsx` shows it in an amber "Test mode" box on the OTP step | fixed |
| 11 | 2026-12-13 | Blank page after login (user browser test) | `apps/web/src/pages/MainPage.tsx:123` | `TypeError: u.subjects_need_help is not iterable` — React unmounted, page went blank | `/pool` LEFT JOINs `user_preferences`, returning `null` arrays for users with no preferences row, and `.flatMap` was called on them | `pool.ts` COALESCEs all 6 preference array columns to `'{}'`; `preferences.ts` GET normalizes array fields with `asArray()` | fixed |

## Rules

1. Never delete a row. Status moves `open` -> `fixed`; unresolved stays `open`.
2. Put the exact compiler/runtime message in `Error` (trim stack traces).
3. `Root cause` is one sentence, `Fix` is what actually changed.
4. This file is pushed with the task commit (build spec rule 11).
