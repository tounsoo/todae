# Agent notes

todae is a pnpm workspace: `packages/design-system` is `@tounsoo/todae`, `apps/docs` is the docs site in English and Korean, and `examples/` holds apps built on it. Use Node 24 and pnpm through Corepack. Run `pnpm install` and `pnpm build:ds`, then `pnpm check` and `pnpm test`; a failing check names its fix. The [rule table](#rule-table) lists the checks.

## Design system docs

[ARCHITECTURE.md](ARCHITECTURE.md) has the design-system rules and why; read it before adding or changing a component, hook, recipe, token or docs page. [CONTRIBUTING.md](CONTRIBUTING.md) has the commands and the file map for each kind of change. Decisions are in [docs/decisions](docs/decisions/README.md) (not `docs/adr/`), and terms in [GLOSSARY.md](GLOSSARY.md). Open each playbook in `.agents/playbooks/` whose `when` line fits the task.

A design token changes only when Ben approves that change in his own message (`.agents/playbooks/tokens.md`).

## Shared rules

Git, pull request and review rules live in Ben's home repo, [tounsoo/home](https://github.com/tounsoo/home) (private): `AGENTS.md`, `standards/git.md`, `standards/pull-requests.md` and `playbooks/pull-request.md`. Read them before opening or driving a pull request. A todae fact here overrides home. Find home at `/agent/repos/home`, else `~/repos/home` (clone `https://github.com/tounsoo/home.git` there when missing), else read it with `gh` or the GitHub MCP tools (owner `tounsoo`, repo `home`, branch `main`).

Matt Pocock's skills are home's `.claude/skills/<name>/SKILL.md`; load them from there and call them with the `mattpocock-skills:` prefix (`mattpocock-skills:code-review`, not the built-in `code-review`). The installed `mattpocock-skills` plugin is a fallback only where home can't be read. Ben or Mike types `grill-with-docs`, `to-spec`, `to-tickets`, `wayfinder`, `retro`, `implement`, `implement-spec`, `triage`, `setup-matt-pocock-skills` and `grill-me`; a thread does not run them.

## Approvals

- A change to `.claude/`, `.agents/`, `AGENTS.md`, `CLAUDE.md`, or the `.claude/**` entry in the `ignores` list in `eslint.config.mjs`, needs Ben's yes.
- Never push, reset or force-push `docs-stable`; it deploys production, and only `release.yml` moves it. Read [Deploy the docs](CONTRIBUTING.md#deploy-the-docs) before you say what a merge, release or push deploys.

## Repo lines

These fill the **Repo lines** in home's `playbooks/pull-request.md`.

- Base branch: `main`.
- Checks: `node .claude/skills/verify/verify.mjs run` (Claude) runs the ones the change needs; put `node .claude/skills/verify/verify.mjs body` under Verification. Cursor uses `.cursor/skills/verify/SKILL.md`.
- Required checks: `Checks` and `rule-checker`. Informational: `Token consumers`; when its failure is the only one, the pull request is clean, and say so in the report. A Vercel preview is a commit status; mention a pending or failed one.
- Dependents to pass as context: importers of a changed export; CSS that uses a changed token, custom property or selector; tokens that alias a changed token; the English and Korean docs pages that describe the changed behavior; the tests that cover it.
- Push builds a preview: yes, once the pull request is ready for review. Push only after a clean round.
- Drafts: open the pull request ready for review. `Checks` fails on a draft on purpose, and a result from while it was a draft does not count.
- After merging `origin/main`: run `pnpm schema` and commit `packages/design-system/schema/components.json` when it changed. Stamp a translation with `pnpm --filter docs i18n:stamp ko <slug>` only after the Korean matches the English.
- A pull request another session already watches stays untouched: no push, comment, ready or resolve. Tell Ben.
- Pull request body: [`.github/pull_request_template.md`](.github/pull_request_template.md).

The weeds log and the suppression baseline follow home's [self-correcting standard](https://github.com/tounsoo/home/blob/main/standards/self-correcting.md). `pnpm check:self` checks them.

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
| changeset | A package change carries a changeset, and none bumps major (no 1.0.0) | `.github/scripts/changeset-exempt.mjs`, `.github/workflows/ci.yml`, `scripts/no-major-release.mjs` | #171 | seeded |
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
| agent-doc-paths | An agent doc names only repo paths that exist | `scripts/agent-doc-paths.mjs`, `pnpm check:self` | c8137bfa36a6f57746070fb39c76098f1aabb424 | enforced |
| agent-doc-dupes | No sentence is stated in two agent docs | `scripts/agent-doc-dupes.mjs`, `pnpm check:self` | 2329a1d7 | enforced |
| home-paths | An agent doc names only tounsoo/home paths that exist on home's main, where a home checkout exists | `scripts/home-paths.mjs`, `pnpm check:self` | 6db0d132 | enforced |
| self | Rule table, weeds log and suppressions | `pnpm check:self` | a48ac02cb1a90b5225fea99a8daeb618772c27e3 | seeded |

