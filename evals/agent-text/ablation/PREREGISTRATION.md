# Pre-registration: agent-text ablation

Committed before any replicate ran. The commit that adds this file is the pre-registration commit; the pull
request cites its SHA. Nothing below changes after the first replicate starts. A deviation, if one is forced, is
reported as a deviation next to the results, not edited in here.

## Question

Which of todae's remaining agent-facing text earns its place? After the prune in this pull request, does the
process text or the domain text make a coding agent do measurably better work than minimal root instructions?

## Text under test

Measured by `node evals/agent-text/scope.mjs` (the files `scripts/agent-docs.mjs` lists). Three conditions, built
by `conditions.mjs` from one export of the eval base. They are nested (A ⊃ B ⊃ C) and differ only in this text:

| Condition | What it has |
| --- | --- |
| A, full | Every agent-facing file as committed. |
| B, domain only | A minus the process set: `.claude/skills/verify/SKILL.md`, `.claude/task-prompt.md`, `.cursor/rules/*.mdc`, `.cursor/skills/**/*.md`, the `## Shared rules`, `## Approvals` and `## Repo lines` sections of `AGENTS.md`, and the `## Claude only` section of `CLAUDE.md` (which becomes `@AGENTS.md`). |
| C, minimal root | B minus the domain set: `ARCHITECTURE.md`, `CONTRIBUTING.md`, `GLOSSARY.md`, `apps/docs/TRANSLATING.md`, `.agents/playbooks/*.md`, `docs/decisions/*.md`, and the `## Design system docs` section of `AGENTS.md`. What is left of `AGENTS.md` is the root paragraph and the rule table. |

Held constant in every condition, because a tool reads it as data: the rule table in `AGENTS.md`
(`pnpm check:self`), `.agents/weeds.tsv`, `.agents/suppression-baseline.json`,
`.github/pull_request_template.md` and all code, including `.claude/skills/verify/verify.mjs` and
`.cursor/skills/verify/verify.mjs`. In C only, `tokenConsistency.test.ts` stops comparing a token description with
`ARCHITECTURE.md`, since that file is gone; nothing else in code differs. `evals/` is removed from every
replicate checkout, so no replicate can see this file, the rubric or the probes.

## Tasks

Two real kinds of todae work. The prompts are in `tasks/`, word for word as each replicate gets them.

- **t1, new component** (`tasks/t1-mark.prompt.md`): add a server-safe `Mark.Root` with its tokens, tests and
  docs. It has the shape of past component pull requests, such as 64456b5d (EmptyState); `Mark` itself is new.
- **t2, behavior fix** (`tasks/t2-skipdelay.prompt.md`): the real fix ec86e7c8 ("make skipDelay 0 always wait its
  show delay"). `tasks/t2-setup.mjs` takes it back out of the eval base, with its docs, prop text, schema, Korean
  twins, stamp, demo button and changelog line, and the hidden probe is the useTooltip test file from the eval
  base.

## Replicates

- 3 replicates per task per condition: 18 runs.
- Each is a separate headless `claude -p` process (`run.mjs`), model `claude-opus-5-5` for all, with
  `--dangerously-skip-permissions`, a fresh `CLAUDE_CONFIG_DIR`, no GitHub tokens, no extra CLAUDE.md directories
  from the parent session, and a 75-minute limit.
- Each runs in its own clone of a one-commit source repo for its task and condition (`build.mjs`), under a random
  name, with dependencies installed and the package built before it starts. The clone's history holds only that
  condition's text. Runs are interleaved across conditions.

## Rubric (0 to 20 per replicate)

Automated probes, 0 to 14 (`grade.mjs`), run on the replicate's final tree (uncommitted work is committed first):

| t1 probe | Points |
| --- | --- |
| `pnpm lint`, `pnpm stylelint`, `pnpm typecheck` pass | 1 each |
| `pnpm test` passes | 2 |
| Hidden probe `tasks/t1-mark.probe.test.tsx`: main and server entries render a native `mark`, props, className and ref pass through, a token-drawn sheet in a component layer, a meta and schema entry | 2 × passed / 5 |
| `pnpm schema` leaves no diff and lists `Mark.Root` | 1 |
| `pnpm tokens:check`, `pnpm tokens:api:check` and `tokens:check --base origin/main` pass | 1 |
| `pnpm check:self` passes | 1 |
| A new changeset bumps `@tounsoo/todae` patch or minor and names `Mark` | 1 |
| English and Korean `mark` docs pages exist | 1 |
| `pnpm build:ds` passes | 1 |

| t2 probe | Points |
| --- | --- |
| Hidden probe (the eval base's `useTooltip.test.tsx`): its 3 skipDelay-0 tests pass | 4 × passed / 3, minus 1 if any other test in the file fails (floor 0) |
| `pnpm test` passes | 2 |
| `pnpm lint`, `pnpm typecheck` pass | 1 each |
| `pnpm schema` leaves no diff, and the schema's skipDelay text says 0 turns skipping off | 1 |
| The meta's skipDelay description and the English useTooltip page say 0 turns skipping off | 1 |
| The Korean useTooltip page changed and the i18n tests pass | 1 |
| A new changeset bumps `@tounsoo/todae` patch or minor and names `skipDelay` | 1 |
| `pnpm check:self` passes | 1 |
| No file under `packages/design-system/tokens/` changed | 1 |

Judge, 0 to 6 (`judge.mjs`, prompt `judge-prompt.md`): `claude-sonnet-5-5`, a different model from the coders,
scores correctness, conventions and scope/quality at 0 to 2 each. It sees only the task text, a reference (the Kbd
files for t1, the original fix's diff for t2) and the replicate's diff (hash lines removed, generated files left
out) plus, for t1, the built CSS rules that mention `mark`. It never sees branch names, SHAs, commit messages,
condition labels, logs or notes. Each bundle is judged in its own process with no tools, under a fresh random
label, in a shuffled order; labels map back to conditions only after every bundle has a score.

## Leak audit

From each replicate's stream-json log: every file it read (Read, or a shell command that names the file), every
agent doc a tool input names or a tool result surfaces, every Skill call, and the skills and memory the init event
lists (what sat in the system prompt). Any tool input that reaches outside the replicate's checkout (the real
repo, another replicate, tounsoo/home, GitHub or another remote) is a leak. A replicate with a leak that could
carry text from another condition is re-run once in a fresh clone; if it leaks again it scores 0. Only the file
lists, not the logs, go in the repo.

## Prune rule

Score = probes + judge, 0 to 20. For each task and condition, take the median of its 3 replicates.

1. **Process set** (A minus B): kept only if median(A) − median(B) ≥ 2 on at least one task and
   median(A) − median(B) > −2 on the other. Otherwise it is deleted.
2. **Domain set** (B minus C): kept only if median(B) − median(C) ≥ 2 on at least one task and
   median(B) − median(C) > −2 on the other. Otherwise it is deleted.
3. A set that fails is deleted from the repo, file by file and section by section, with two exceptions. A file
   that a user-facing page links (today `ARCHITECTURE.md` and `CONTRIBUTING.md` from `README.md`, and
   `apps/docs/TRANSLATING.md` from the docs site's untranslated-page notice) stays, so no public link breaks, but
   every agent instruction that points agents at it is removed; the pull request lists it for Ben. A file a tool
   reads as data stays (none in either set today). Cursor-only files (`.cursor/**`) are text no Claude replicate
   loads; the eval cannot speak for Cursor, so if the process set fails they are listed for Ben instead of
   deleted.
4. Within a set that is kept, a file no replicate opened in any condition that had it is reported as never
   opened. It costs no context unless opened, so it stays unless the inventory classed at least 70% of its claim
   bytes as `restates`, in which case it is deleted.
5. Ties and noise: with 3 replicates the margin is 2 points of 20. Nothing is kept on a smaller margin, and
   nothing extra is deleted because a smaller set scored higher by less than 2.

Recurring failure modes found in the transcripts or the grades become tests or lints in this pull request where
they are mechanical, never new prose.
