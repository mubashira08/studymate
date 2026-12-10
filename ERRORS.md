# StudyMate - Error Log

Every error hit while executing a task is recorded here **in the same commit as the task**.
One row per error, newest at the bottom, file + line always included.

| # | Date | Task | Where (file:line) | Error | Root cause | Fix | Status |
|---|------|------|-------------------|-------|------------|-----|--------|
| 3 | 2026-12-10 | T2 (post-commit verify) | `http://localhost:3456/` | ERR_CONNECTION_REFUSED, "This site can't be reached" | The Vite dev server process was stopped (`Stop-Process node`) before verification, so nothing was listening on 3456 | Restarted `npm run dev --workspace apps/web` on port 3456; confirmed HTTP 200 on `localhost:3456` | fixed |
| 4 | 2026-12-10 | T3 (post-commit verify) | `http://localhost:3456/` | ERR_CONNECTION_REFUSED, "This site can't be reached" | The Vite dev server process was stopped (`Stop-Process node`) before reload, so nothing was listening on 3456 | Restarted `npm run dev --workspace apps/web` on port 3456; confirmed HTTP 200 on `localhost:3456` | fixed |
| 5 | 2026-12-10 | T9 (post-commit verify) | `http://localhost:3457/health` | ERR_CONNECTION_REFUSED, "This site can't be reached" | The API dev server process was stopped (`Stop-Process node`) before reload, so nothing was listening on 3457 | Restarted `npm run dev --workspace apps/api` on port 3457; confirmed HTTP 200 on `/health` and cron ticks firing | fixed |

## Rules

1. Never delete a row. Status moves `open` -> `fixed`; unresolved stays `open`.
2. Put the exact compiler/runtime message in `Error` (trim stack traces).
3. `Root cause` is one sentence, `Fix` is what actually changed.
4. This file is pushed with the task commit (build spec rule 11).
