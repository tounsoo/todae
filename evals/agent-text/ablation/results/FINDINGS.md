# Findings

The numbers are in `scorecard.md`; each replicate's file opens are in `file-opens.json`.

## Where extra text hurt

- All six condition-A replicates called the repo's verify skill, as the old `CLAUDE.md` told them to, and ran its full
  plan, browser steps included (BLOCKED here: no Playwright browsers). No B or C replicate called it. A took a median
  36 minutes on t1 against 17 (B) and 16 (C), and 27 minutes on t2 against 4 and 2, for the same median scores.
  Median cost: t1 $2.94 against $2.23 and $2.44; t2 $0.76 against $0.57 and $0.44.
- B replicates read `ARCHITECTURE.md`, `CONTRIBUTING.md` and the playbooks, and C replicates had none of them; B
  scored no higher than C on either task.

## Where extra text helped

Nowhere the rubric could see: every median difference is 0. Two t2 replicates (one B, one C) lost 3 probe points, both for
the same reason below; all three A replicates got it right. One miss in each of B and C is within the pre-registered
noise margin.

## Recurring failure modes

- **Korean page edited, not stamped** (t2-B3, t2-C1). Both edited `app/ko/utilities/use-tooltip/page.mdx` without
  `pnpm --filter docs i18n:stamp ko utilities/use-tooltip`. The docs i18n test already fails on this, and its message
  names the command; `pnpm test`, which `AGENTS.md`'s first paragraph asks for, runs it. Neither replicate ran the
  full `pnpm test` before it finished. A check already covers the mistake, so this pull request adds no new one.
- No other probe or judge deduction repeated across replicates.
