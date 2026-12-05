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

## 4. The t1 probe table adds up to 13, not 14

PREREGISTRATION.md gives the probes 0 to 14 points, and the t2 table does add up to 14, but the t1 table adds up to
13 (3 + 2 + 2 + 1 × 6). The grader scores the t1 table as written, so a t1 total is out of 19. Every comparison is
within a task, so no difference moves.

## 5. The judge saw two diffs with `$&` replaced (re-judged)

`judge.mjs` filled the prompt with `String.replace` and a replacement string, which reads `$&` in the diff as "the
matched text". Two t1 diffs contained `'\\$&'` (a regex-escape helper in a docs example), so the judge saw
`'\\{{DIFF}}'` and one of them (t1-C1) lost a scope point for a "corrupted" line the agent never wrote. No other diff,
reference or prompt held a `$` pattern. `judge.mjs` now passes functions to `replace`; the two bundles were judged
again, each in a fresh process under a fresh label, and their first scores are kept out of the results. t1-C1 went
from 2/2/1 to 2/2/2 and t1-A3 stayed 2/2/2. The medians and the decision did not change.

## 6. Rule 3 was extended after the results (listed for Ben; withdrawn, see §8)

This is a deviation from the registered rule, which names only two exceptions (a file a user-facing page links, and a
file a tool reads as data). Both sets failed, and two more things were kept:

- A file that a page rule 3 keeps links to stays too, since deleting it would break that page's link: `ARCHITECTURE.md` and `CONTRIBUTING.md` link `GLOSSARY.md`, the decisions and the
  playbooks, and two Stylelint messages name `.agents/playbooks/tokens.md`. Only the agent pointers to them went.
- The process set's `AGENTS.md` sections (Shared rules, Approvals, Repo lines) stayed, and the token approval line
  moved from the domain section into Approvals. They govern pushes, deploys, owner approvals, reviews and pull
  requests. The replicates had no remote, no token and no human to ask, so the ablation could not observe any of it;
  a 0 difference there is no evidence either way. This is a judgment call; the pull request lists it for Ben.
- The Cursor-only files stay and are listed for Ben, as rule 3 says.

## 7. No stress tests

Ben's request asked for an objective rubric plus stress tests. The pre-registration has the rubric and hidden probes
but no separate stress test (for example a misleading instruction, or a task that tempts a token change), so the
ablation measures ordinary work only. A follow-up ablation should add one.

## 8. Ben's strict call withdrew §6 (Dec 5 2026)

Ben, through Mike: "Go strict and follow the audit rule." Everything §6 kept went, at the branch head after 45d5bbbe:

- `AGENTS.md`'s Shared rules, Approvals and Repo lines sections (the process set), with the weeds paragraph under
  Repo lines. The intro and the rule table stay: condition C had them, and `pnpm check:self` reads the table.
- The linked docs in the domain set that no user-facing page links: `GLOSSARY.md`, `.agents/playbooks/*.md` and
  `docs/decisions/*.md`. Their links in `ARCHITECTURE.md`, `CONTRIBUTING.md` and `apps/bench/README.md`, and the
  playbook path in two Stylelint messages, were dropped; a link whose decision gave the only reason became one
  sentence of that reason.
- The Cursor-only docs: `.cursor/rules/graft.mdc`, `.cursor/skills/verify/SKILL.md` and its `features/*.md`, and
  `packages/design-system/.cursor/rules/graft.mdc`. Cursor's verify script, hooks and MCP pin are code and stay.

Rule 3's own exception still holds: `ARCHITECTURE.md` and `CONTRIBUTING.md` (linked from `README.md`) and
`apps/docs/TRANSLATING.md` (linked from the docs site's untranslated-page notice) stay, and no agent doc points at
them. The checks that read text keep their code: `decision-paths` passes with no decisions, and `agent-docs.mjs`
keeps its patterns so the path checks cover such a file if it returns.

## Notes that apply to every condition alike

- A skill named `verify` is listed in every replicate's system prompt, including C, because the CLI has a built-in
  one; the repo's own `.claude/skills/verify/SKILL.md` exists only in A. `file-opens.json` shows which replicates
  invoked it. The repo's verify script (`verify.mjs`, code) is in every condition.
- The replicate environment has no Playwright browsers for the versions the repo pins, so a replicate that ran the
  browser steps of verify saw them BLOCKED. Grading runs no browser test.
