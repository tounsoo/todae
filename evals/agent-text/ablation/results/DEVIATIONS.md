# Deviations and notes

PREREGISTRATION.md stays as committed in 6493889c. What changed after the first replicate started is listed here.

## 1. The grader ran on the wrong Node at first (fixed before any score)

`grade.mjs` ran each probe through `bash -lc`, and the login shell put the system Node 22 ahead of the Node 24 the
repo needs. It was stopped before it wrote a score, changed to put Node 24 first (79d2c7b0) and restarted. Every
recorded score comes from the Node 24 run.

## 2. One t1 probe test was wrong (scores kept as registered)

The probe test "renders from the server-safe mark entry with no use client" fails a server entry whose text mentions
`'use client'` anywhere. Every server entry in the repo opens with a comment such as
`// Server-safe entry: no 'use client', so a Server Component can render Label directly.`, and the replicates copied
that comment, so the test fails before it checks the directive or renders. That costs every such t1 replicate 0.4 of
the probe's 2 points, whatever its condition.

The pre-registered scores keep the test as written; the prune decision uses them. As a sensitivity check,
`reprobe.mjs` runs `tasks/t1-mark.probe.corrected.test.tsx`, which fails only a `'use client'` directive line, in
every t1 replicate, and `scorecard.md` shows the corrected totals and the decision they give beside the registered
ones.

## 3. Reporting fixes that change no score

- A replicate that waits on a background task ends a turn and resumes, so its log holds several result events.
  `opens.mjs` now adds their turns up (cost was already cumulative).
- `report.mjs` rounds each median difference to two decimals before comparing it with the 2-point margin, so float
  noise cannot move a difference across the line.

## Notes that apply to every condition alike

- A skill named `verify` is listed in every replicate's system prompt, including C, because the CLI has a built-in
  one; the repo's own `.claude/skills/verify/SKILL.md` exists only in A. `file-opens.json` shows which replicates
  invoked it. The repo's verify script (`verify.mjs`, code) is in every condition.
- The replicate environment has no Playwright browsers for the versions the repo pins, so a replicate that ran the
  browser steps of verify saw them BLOCKED. Grading runs no browser test.
