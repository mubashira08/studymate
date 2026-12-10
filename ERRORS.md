# StudyMate - Error Log

Every error hit while executing a task is recorded here **in the same commit as the task**.
One row per error, newest at the bottom, file + line always included.

| # | Date | Task | Where (file:line) | Error | Root cause | Fix | Status |
|---|------|------|-------------------|-------|------------|-----|--------|

## Rules

1. Never delete a row. Status moves `open` -> `fixed`; unresolved stays `open`.
2. Put the exact compiler/runtime message in `Error` (trim stack traces).
3. `Root cause` is one sentence, `Fix` is what actually changed.
4. This file is pushed with the task commit (build spec rule 11).
