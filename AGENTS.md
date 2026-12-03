# Agent notes

This file is for anyone changing todae, including agents. It holds the rules that are specific to this repo.

## How work happens

- Coding happens in T3 Code threads (Claude Code) on Ben's machine. Each thread works on a branch named `t3/<slug>` and does one pull request.
- A thread opens its pull request into `main` ready for review, gets the required checks green, and then has a Gemini 4 Neon review subagent review it, for at most three rounds.
- Mike, Ben's engineering lead bot, merges only on Ben's word. Threads never merge, force-push or rebase pushed history, and they do not edit `AGENTS.md` or `CLAUDE.md` outside a pull request Ben approves.
- Threads may use `gh` and the GitHub MCP tools.
- Threads use Matt Pocock's skills (mattpocock-skills v1.3.2), always with the `mattpocock-skills:` prefix: `mattpocock-skills:tdd`, `mattpocock-skills:diagnosing-bugs`, `mattpocock-skills:code-review`, `mattpocock-skills:pr`, `mattpocock-skills:prototype`, `mattpocock-skills:codebase-design`, `mattpocock-skills:grilling`, `mattpocock-skills:domain-modeling` and `mattpocock-skills:research`. Claude Code also has a built-in `code-review`, so write the prefix. The verify skill is this repo's own `.claude/skills/verify/`. [0018](docs/decisions/0018-drop-pstack-for-matt-skills.md) records the switch.
- Ben or Mike types the rest of Matt's skills as `/mattpocock-skills:<name>`: `grill-with-docs`, `to-spec`, `to-tickets`, `wayfinder`, `retro`, `implement`, `implement-spec`, `triage`, `setup-matt-pocock-skills` and `grill-me`. A thread does not invoke them and does not claim it did.
- Every session, cloud or local and T3 on Ben's Air included, loads Matt's skills from home first. A thread finds home as [Shared rules](#shared-rules) says (`/agent/repos/home`, else `~/repos/home`, cloned when missing, else `gh` or the GitHub MCP tools) and treats `mattpocock-skills:<name>` as `.claude/skills/<name>/SKILL.md` on home's `main`, which it loads and follows. The installed `mattpocock-skills` plugin (Ben's Air, the machine T3 Code runs on) is a fallback only on a machine where none of those ways can read home. A missing plugin is no reason to skip a skill or the work.
- Home is reachable in the Main environment, the default Claude Code cloud environment (a session launched with no `--environment` flag). A session there clones or reads tounsoo/home and loads Matt's skills from that copy. It does not fall back to the plugin, and it does not skip the skills.
- The pull request flow follows those skills. A thread creates its pull request and writes the body with `mattpocock-skills:pr`, keeping the sections of `.github/pull_request_template.md`. Each review round reviews and checks the pull request with `mattpocock-skills:code-review`.
- A Cursor cloud agent is a fallback only.

## Shared rules

Shared rules live in Ben's home repo, [tounsoo/home](https://github.com/tounsoo/home) (private). Use `/agent/repos/home` when that directory exists (a Cursor cloud environment). When it does not, use `~/repos/home` (a local session). Clone `https://github.com/tounsoo/home.git` there when `~/repos/home` is missing. When neither directory is available, read the same files with `gh` or the GitHub MCP tools (owner `tounsoo`, repo `home`, branch `main`). Read them before opening or driving a pull request:

- `AGENTS.md` there: the memory split and the learnings ladder. A todae fact in this file overrides home.
- `standards/git.md` and `standards/pull-requests.md`
- `playbooks/pull-request.md`. The **Repo lines** below fill it in ([0016](docs/decisions/0016-shared-agent-rules-live-in-home.md)).

[CONTRIBUTING.md](CONTRIBUTING.md) covers setup, commands, and pull requests. [ARCHITECTURE.md](ARCHITECTURE.md) records how the design system is built. Read it before adding or changing a component, hook, recipe, token or docs page. Dated decisions are in [docs/decisions](docs/decisions/README.md). A pull request that changes a decision or a spec also edits that decision's file. A design-system rule still belongs in `ARCHITECTURE.md`, updated in that same pull request.

ADRs are `docs/decisions/`, not `docs/adr/`. The glossary is [GLOSSARY.md](GLOSSARY.md), and [Where a change goes](CONTRIBUTING.md#where-a-change-goes) lists the files each change touches and the ones to copy.

## Set up

Use Node 24. `.nvmrc` names only that major version. CI reads that file, and `actions/setup-node` then uses the Node 24 the runner already has, or downloads the newest one when it has none. Install pnpm with Corepack so the version matches `packageManager` in the root `package.json`. Then run `pnpm install`. The [Set up](CONTRIBUTING.md#set-up) section has the rest.

## Build, test, and check

Build the package with `pnpm build:ds`. [Build the design system](CONTRIBUTING.md#build-the-design-system) says what that writes. [Check your change](CONTRIBUTING.md#check-your-change) lists every command, and which change class skips which jobs. The [rule table](#rule-table) names each check. Run `pnpm build:ds` before `pnpm test` in a fresh checkout, because the docs unit tests import the built package.

The required checks are `Checks` and `rule-checker`. `Token consumers` is informational (`continue-on-error: true`) and lists the components that read a changed token. [Changesets](CONTRIBUTING.md#changesets) version and publish `@tounsoo/todae`. [Releases](ARCHITECTURE.md#releases) records the same rules.

## Deploys

Production deploys only from the `docs-stable` branch, so a push to `main` never deploys production by itself. A merge reaches production when `release.yml` then moves `docs-stable` to it. Read [Deploy the docs](CONTRIBUTING.md#deploy-the-docs) before you say what a merge, release or push deploys.

- Workers Builds, Cloudflare's Git integration, deploys the `todae` Worker, not GitHub Actions. Every push to a branch other than `docs-stable`, `main` included, gets a Workers Builds preview at `https://<preview name>-todae.tounsoo.workers.dev`. The preview name is the branch lowercased, each run of characters other than letters, digits and `-` turned into one `-`, and leading and trailing `-` removed, as [Cloudflare Worker](CONTRIBUTING.md#cloudflare-worker) says. Workers Builds reports each build as the check run `Workers Builds: todae`.
- A push to `main` gets a Vercel preview.
- A ready pull request from this repository gets a Vercel preview, and one comment from `cloudflare-preview-comment` in `ci.yml`, edited on each push, that links its branch's Workers Builds preview once `Workers Builds: todae` reports. A Markdown-only change gets no Vercel preview. A branch from a fork gets no Workers Builds preview and no comment.
- `cloudflare-preview-cleanup.yml` deletes only a legacy `pr-<n>` Worker preview when its pull request closes, never a branch-named one, which Workers Builds deletes itself. It can go once no `pr-*` preview is left.
- A push to `docs-stable` deploys production: `docs-deploy.yml` to Vercel and Workers Builds to the Worker.
- The Move docs-stable job in `release.yml` runs on every push to `main`, even when the release jobs skip, and moves `docs-stable` forward only, with the release app's token, whose push starts the production deploys. It moves it to `main`'s tip when the tip's package version is on npm, no releasing changeset waits, and the package source is unchanged since that version's tag, as after #553's merge. Otherwise it moves it no further than a release tag, and leaves it in place when that tag is missing.
- Only that job moves `docs-stable`. Never push, reset or force-push it by hand.
- To redeploy production, run `gh workflow run docs-deploy.yml --ref docs-stable` for Vercel. On another ref, Docs deploy deploys a preview. Redeploy the Worker's production from Workers Builds in the Cloudflare dashboard.
- When `docs-stable` lags a release, re-run Move docs-stable.

## Repo lines

These fill the **Repo lines** in home's `playbooks/pull-request.md`. [0016](docs/decisions/0016-shared-agent-rules-live-in-home.md) records why the copies are not in this repo.

- Base branch: `main`.
- Checks, in the order [Check your change](CONTRIBUTING.md#check-your-change) lists. The [rule table](#rule-table) names each check. Claude proves the change with `node .claude/skills/verify/verify.mjs run` and puts `node .claude/skills/verify/verify.mjs body` under Verification. Cursor drives the docs site with `.cursor/skills/verify/SKILL.md`.
- Dependents to pass as context: importers of a changed export; CSS that uses a changed token, custom property or selector; tokens that alias a changed token; the English and Korean docs pages that describe the changed behavior; the tests that cover it.
- Push builds a preview: yes, once the pull request is ready for review. A draft gets none: Gate skips the deploy with a notice and the job still passes, and marking the pull request ready deploys one at once. A push to a ready pull request deploys one too. Workers Builds builds a Worker preview of every pushed branch, draft or not, and the preview comment waits until the pull request is ready. Push only after a clean round.
- Drafts: a T3 thread opens its pull request ready for review, not as a draft, because `Checks` fails on a draft on purpose. The error says the pull request is a draft and that marking it ready runs the checks. A `Checks` conclusion from while a pull request was a draft does not count as done.
- Required checks, from the ruleset: `Checks` and `rule-checker`. Informational: `Token consumers`. When its failure is the only one, treat the pull request as clean and mention the failure in the report. A Vercel preview is a commit status. Mention a pending or failed preview in the report. An `unstable` state that the preview alone causes counts as clean.
- After merging `origin/main`: run `pnpm schema` and commit `packages/design-system/schema/components.json` when it changed. Stamp a translation with `pnpm --filter docs i18n:stamp ko <slug>` only after the Korean matches the English. The script requires the locale and at least one slug. `.agents/playbooks/docs-translation.md` says when.
- After a conflict-free merge of `origin/main`, run the checks in the first step of the review round and push.
- A pull request another session already watches stays untouched: no push, comment, ready or resolve. Tell Ben. A request only to check on a pull request reads its state with `gh` or the GitHub MCP tools, using home's status rules plus the lines above, and leaves the pull request unchanged.
- Pull request body: [`.github/pull_request_template.md`](.github/pull_request_template.md). It keeps the three sections from home's `standards/pull-requests.md` and adds Why, What changed and Scope. Unverified checks and Remaining risks say `None` only when that is true. Verification starts with the tested commit, the full SHA the checks ran on.

The columns, the weeds log and the suppression baseline follow home's [self-correcting standard](https://github.com/tounsoo/home/blob/main/standards/self-correcting.md). `pnpm check:self` checks them.

## Rule table

Tier: T0

| ID | Rule | Enforcer | Evidence | Status |
| --- | --- | --- | --- | --- |
| lint | ESLint | `pnpm lint` | #44 | seeded |
| require-description | An eslint-disable comment has a description | `eslint:eslint-comments/require-description` | #282 | seeded |
| use-client-placement | Keep 'use client' in src/index.ts or a provider, as the first statement | `eslint:todae/use-client-placement` | #282 | seeded |
| focus-without-scroll | Move focus with focusWithoutScroll when the move must not scroll | `eslint:todae/focus-without-scroll` | #282 | seeded |
| no-hidden-type | A value a form validates is not type hidden | `eslint:todae/no-hidden-type` | #282 | seeded |
| prop-naming | Form state props are disabled and invalid | `eslint:todae/prop-naming` | #282 | seeded |
| dev-only-diagnostics | console diagnostics run only outside production | `eslint:todae/dev-only-diagnostics` | #282 | seeded |
| layer-imports | Package layers import only the layers below them | `eslint:todae/layer-imports` | #319 | seeded |
| stylelint | Stylelint on component CSS | `pnpm stylelint` | #283 | seeded |
| no-raw-value | Component CSS uses tokens instead of raw values | `stylelint/no-raw-value.mjs` | #283 | seeded |
| no-raw-literal | No pill lengths, raw line-height, opacity, easing or 1px hairlines | `stylelint/no-raw-literal.mjs` | #285 | seeded |
| local-custom-property | A custom property a sheet sets starts with --_ | `stylelint/local-custom-property.mjs` | #285 | seeded |
| disabled-state | A disabled state has no opacity, and its cursor is not-allowed or inherit | `stylelint/disabled-state.mjs` | #285 | seeded |
| token-root-scope | A sheet reads only token roots it owns | `stylelint/token-root-scope.mjs` | #285 | seeded |
| focus-ring-token | A focus ring uses the focus or chip ring tokens | `stylelint/focus-ring-token.mjs` | #285 | seeded |
| typecheck | Typecheck | `pnpm typecheck` | #2 | seeded |
| unit-test | Unit tests | `pnpm test` | #3 | seeded |
| browser-test | Browser tests | `pnpm test:browser` | #45 | seeded |
| tokens-check | Generated token files match | `pnpm tokens:check` | #3 | seeded |
| schema | The component schema matches the source | `pnpm schema`, `.github/workflows/ci.yml` | #2 | seeded |
| build | The package builds | `pnpm build:ds` | #2 | seeded |
| publish-check | The packed tarball passes publint and attw | `pnpm publish:check` | #259 | seeded |
| ssr-smoke | The packed package loads and renders in Next.js | `pnpm ssr:smoke` | #262 | seeded |
| forbidden-paths | No scratch paths in a diff | `.github/scripts/forbidden-paths.sh` | #281 | seeded |
| verify-self-test | Cursor's verify script self-test | `.cursor/skills/verify/verify.mjs` | #307 | seeded |
| pinned-actions | Remote actions are pinned to a commit | `.github/scripts/pinned-actions.mjs` | #359 | seeded |
| ci-apt-install | A push, pull request, or reusable workflow does not install apt packages | `.github/scripts/ci-apt-install.mjs` | #347 | enforced |
| changeset | A package change carries a changeset | `.github/scripts/changeset-exempt.mjs`, `.github/workflows/ci.yml` | #171 | seeded |
| token-api | No public token is removed, renamed or retyped | `pnpm tokens:api:check` | #279 | seeded |
| token-consumers | Report components that read a changed token | `packages/design-system/scripts/token-consumers.ts` | #287 | seeded |
| firefox-quarantine | Known Firefox browser failures warn in CI | `packages/design-system/scripts/firefox-quarantine.ts` | #369 | seeded |
| change-class | The diff is classed all, prose or markdown | `.github/scripts/classify-diff.sh` | #298 | seeded |
| docs-axe | axe on the built docs site | `apps/docs/playwright.config.ts` | #189 | seeded |
| docs-peek | Behavior tests on the built docs site | `apps/docs/playwright.peek.config.ts` | #293 | seeded |
| fernway-example | The second-brand example builds | `examples/fernway/package.json` | #187 | seeded |
| docs-build | The docs site builds | `.github/workflows/ci.yml` | #99 | seeded |
| checks | The Checks aggregate | `.github/workflows/ci.yml` | #241 | seeded |
| release | The release workflow | `.github/workflows/release.yml` | #171 | seeded |
| docs-deploy | Docs deploy | `.github/workflows/docs-deploy.yml` | #398 | seeded |
| decision-paths | A live decision names only repo paths that exist, and the decisions index matches each status | `scripts/decision-paths.mjs`, `pnpm check:self` | #511 | seeded |
| readme-mcp-guide | The package README's MCP guide names registered tools and arguments, and its flow reaches example code | `apps/docs/app/api/[transport]/readme.test.ts` | 4bd77b92 | enforced |
| shell-bash32 | Shell scripts run on bash 3.2 | `.github/scripts/shell-compat.test.mjs` | #518 | enforced |
| browser-editing-keys | Browser tests press ControlOrMeta for editing shortcuts | `eslint:no-restricted-syntax` | #525 | enforced |
| macos-host | A Mac skips only listed macOS-bound browser tests | `browser.host.ts`, `packages/design-system/scripts/macos-host.test.ts` | #522 | enforced |
| anchored-overlay-engines | An anchored overlay's browser tests assert in every engine, and its sheet transitions no custom property and sets no margin from a local length in a named @position-try | `eslint:todae/anchored-overlay-engines`, `stylelint/anchored-motion.mjs` | #529 | enforced |
| verify-node-icu | Verify refuses a Node that links the system ICU | `.claude/skills/verify/verify.mjs` | #525 | enforced |
| verify-free-port | Verify's docs server starts on a free port it picks | `.claude/skills/verify/verify.test.mjs` | #530 | enforced |
| overlay-scrollbar-hit | A pointer that scrolls a scroller as it moves over a part goes through watchScrollerParts, which handles a native scrollbar over the part | `eslint:todae/scroller-pointer`, `packages/design-system/src/internal/scrollerParts.ts` | #534 | enforced |
| readme-claim-drift | The docs name real token paths and `--todae-*` variables, the READMEs' and /platform's Temporal lists match the code, and every CSS feature a sheet uses is classed, with a /platform bullet in en and ko when it is PAGE | `scripts/docs-claims.mjs`, `stylelint/platform-feature.mjs`, `pnpm check:self` | 73f99ec7 | enforced |
| self | Rule table, weeds log and suppressions | `pnpm check:self` | a48ac02cb1a90b5225fea99a8daeb618772c27e3 | seeded |

## CI jobs

`.github/workflows/ci.yml` runs on every push to `main` and on a pull request when it opens, gets a push, reopens, or is marked ready. It has no paths filter.

On a draft whose change class is not `markdown`, the jobs that run are Changes, Check, Token API, Token consumers, Forbidden paths and rule-checker, and `Checks` fails as the repo lines say.

A change classed `markdown` runs Changes, Forbidden paths, rule-checker and Checks. Checks allows the other jobs to be skipped. `rule-checker` still runs, because the rule table lives in this file. [Check your change](CONTRIBUTING.md#check-your-change) lists the Markdown files that count as read and so leave the `markdown` class. A change classed `prose` still runs Build (including `pnpm publish:check`, `pnpm ssr:smoke` and `pnpm test`), Docs build and pages, Token API, Token consumers, Forbidden paths, rule-checker, and the pinned-actions step of Static. Fernway and Engines start, then skip their browser tests.

## Conventions

- A user-facing change carries a changeset. Follow `.agents/playbooks/changesets.md`. Do not release 1.0.0. [Versioning](README.md#versioning) says how bumps work until then.
- A design token changes only when Ben approves that change in his own message. Follow `.agents/playbooks/tokens.md`.
- An English docs page and its Korean twin change together. Follow `.agents/playbooks/docs-translation.md`.
- Cursor's verify skill is `.cursor/skills/verify/SKILL.md` ([0005](docs/decisions/0005-verify-procedure.md)). Claude's is `.claude/skills/verify/SKILL.md` and ends in PASS, FAIL or BLOCKED ([0007](docs/decisions/0007-claude-verify-and-pr-template.md)). Run the one for the tool in use on the commit that ends each review round, before a pull request opens and before each push of new work.
- Thread and subagent briefs use `.claude/task-prompt.md`.
- `.agents/playbooks/` holds the playbooks that are about this repo: `changesets.md`, `docs-translation.md` and `tokens.md`. Open each one whose `when` line fits the task.
- Git follows home's `standards/git.md`. This repo's base branch is `main`.
- A change to `.claude/`, `.agents/`, `AGENTS.md`, `CLAUDE.md`, or the `.claude/**` entry in the `ignores` list in `eslint.config.mjs`, needs Ben's yes. Home's `standards/git.md` covers the shared half of that rule.

## Where the tools look

- Cursor reads this file. Its docs-site skill stays at `.cursor/skills/verify/`. Graft's rule, hooks and MCP config stay in `.cursor/`.
- Claude reads `CLAUDE.md`, which imports this file. A T3 Code thread loads both from the checkout it runs in.
