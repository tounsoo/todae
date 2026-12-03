# Contributing to Todae

This guide covers setting up the repository, the commands you run while you work, and what a pull request needs.

Before you add or change a component, hook, recipe, token or docs page, read [`ARCHITECTURE.md`](ARCHITECTURE.md). It records the concepts and decisions new work follows. When your change settles a new question, add the decision there in the same pull request.

## Repository layout

Todae is a pnpm workspace:

- `packages/design-system` is `@tounsoo/todae`, the Vite library released to npm. Its [README](packages/design-system/README.md) is the package's npm page.
- `apps/docs` is the Next.js 15 docs site. It renders live MDX examples from the library and serves the docs MCP server.
- `examples/fernway` is a small Vite app that themes Todae for a made-up company with tokens only. Its [README](examples/fernway/README.md) says how to run it.

## Where a change goes

This map lists the files each common change touches. [`GLOSSARY.md`](GLOSSARY.md) defines the terms. [`ARCHITECTURE.md`](ARCHITECTURE.md) has the rules and why. Package paths are relative to `packages/design-system`, and docs paths to `apps/docs`. `<Name>` is the PascalCase namespace, such as `EmptyState`, and `<slug>` is its kebab-case URL and entry name, such as `empty-state`.

| Change | Files to touch |
| --- | --- |
| Component | `src/components/<Name>.tsx`, `<Name>.module.css` when it draws anything, `<Name>.test.tsx`, a meta and a `parts.test.tsx` case for each part (next row), and an export in `src/index.ts`. Add the bench case to a group in `apps/bench/app/cases/*.tsx`; `apps/bench/app/coverage.ts` fails the typecheck without one. Run `pnpm schema`. |
| Compound part | `src/components/<Name>.<Part>.meta.ts`, one per part, and a case for the part in the hand list in `src/components/parts.test.tsx`. `src/metaCoverage.test.ts` fails on a part with no meta. |
| Server entry | `src/server/<slug>.ts`, then the slug in the four lists that [Server entries](ARCHITECTURE.md#component-api) names: `vite.config.ts`, `package.json`, `src/entries.test.ts` and `apps/docs/tsconfig.json`. |
| Client wrapper | `src/components/<Name>.client.tsx`, exported from `src/index.ts`, while the server entry keeps exporting `<Name>.tsx`. |
| Tokens | Only with Ben's yes in his own message (`.agents/playbooks/tokens.md`). `tokens/components/<slug>.json`, listed in the contract set's `sources` in `tokens/resolver.json`. A sheet whose token root is not its name goes in `ownRoots` in the root `stylelint.config.mjs`. Run `pnpm tokens` and commit the generated files. |
| Hook | `src/hooks/use<Name>.ts`, `use<Name>.meta.ts`, `use<Name>.test.tsx`, an export in `src/index.ts`, and a case in `apps/bench/app/cases/hooks.tsx`. Run `pnpm schema`. |
| Docs page | `app/(en)/<slug>/page.mdx` and its Korean twin `app/ko/<slug>/page.mdx` in the same pull request. A hook or helper page goes under `utilities/`, so its slug is `utilities/<slug>`, such as `utilities/use-clipboard`. List the slug in `lib/i18n/englishPages.ts` and `components/siteGroups.ts`, and add each prop's `en` and `ko` text to `lib/i18n/props/ko.json`. Once the Korean matches, run `pnpm --filter docs i18n:stamp ko <slug>` and commit the change it makes to `lib/i18n/sources/ko.json` (`.agents/playbooks/docs-translation.md`). |
| Docs example | One file per example in `examples/<slug>/<Name><What>.tsx`, with a `.module.css` beside it when it needs layout CSS ([0009](docs/decisions/0009-docs-example-files.md)). A page shows it with `<Example of={…} />`. |
| Recipe | `app/(en)/recipes/<slug>/page.mdx`, its twin `app/ko/recipes/<slug>/page.mdx`, and its examples in `examples/recipes/<slug>/`. List, translate and stamp `recipes/<slug>` as the Docs page row says. A recipe is not a package export, so it touches nothing in `packages/design-system`. |
| Browser test | `src/browser/<slug>.browser.test.tsx` for the package, or `components/demos/<Name>.browser.test.tsx` for a docs demo or recipe demo. Use one for real layout, focus or the top layer ([Tests](ARCHITECTURE.md#tests)). |
| Decision | `docs/decisions/NNNN-short-slug.md` from `template.md`, with the next number, and a line at the top of the list in `docs/decisions/README.md`. Amend an existing decision in its own file. A design-system rule also goes in `ARCHITECTURE.md`. |
| Changeset | `.changeset/<name>.md` from `pnpm changeset`, for any change to what the package ships ([Changesets](#changesets), `.agents/playbooks/changesets.md`). |

### Files to copy

These are the current files to copy for each kind of change. [ARCHITECTURE](ARCHITECTURE.md) warns not to copy an exception into new code, so start from these. If one has moved, update this table in the same pull request.

| Change | Copy |
| --- | --- |
| Small server-safe component | `src/components/Badge.tsx`, `Badge.Root.meta.ts`, `Badge.test.tsx`, `Badge.module.css` and `src/server/badge.ts` |
| Compound client component | `src/components/Alert.tsx`, `Alert.module.css`, `Alert.test.tsx` and the `Alert.*.meta.ts` files |
| Client wrapper | `src/components/Breadcrumbs.client.tsx` with `src/server/breadcrumbs.ts` |
| Hook | `src/hooks/useClipboard.ts`, `useClipboard.meta.ts` and `useClipboard.test.tsx`; its page is `app/(en)/utilities/use-clipboard` |
| Component tokens | `tokens/components/badge.json` |
| Docs page | `app/(en)/badge/page.mdx` or `app/(en)/alert/page.mdx`, with `app/ko/badge` or `app/ko/alert` |
| Recipe page | `app/(en)/recipes/avatar-group/page.mdx` with `app/ko/recipes/avatar-group` and `examples/recipes/avatar-group/` |
| Docs example | `examples/badge/BadgeTones.tsx`, or `examples/avatar/AvatarSizes.tsx` with `AvatarSizes.module.css` |
| Browser test | `src/browser/empty-state.browser.test.tsx` |
| Decision | `docs/decisions/template.md`; [0017](docs/decisions/0017-critical-button-variant.md) for a new decision, [0012](docs/decisions/0012-docs-build-in-github.md) for one with an amendment |

## Set up

You need:

- Node 24. `nvm use` reads `.nvmrc`. The docs app sets `engines.node` to `24.x`, which is what Vercel reads.
- pnpm 10. The `packageManager` field in the root `package.json` pins the version.

Install the dependencies:

```sh
pnpm install
```

## Build the design system

The docs site compiles the package from source, but the docs unit tests and the MCP server's token build use the built `dist/` files, so build the package first:

```sh
pnpm build:ds
```

The build writes `packages/design-system/dist/index.js`, `index.d.ts` and `todae.css`. The CSS file declares `@layer todae.reset, todae.base, todae.components` and includes the generated token variables.

To rebuild the package while you edit it:

```sh
pnpm dev:ds
```

`dev:ds` does not rebuild the `.d.ts` files. Run `pnpm build:ds` when you need fresh types.

## Run the docs

```sh
pnpm build:ds
pnpm dev:docs
```

`pnpm dev` is the same as `pnpm dev:docs`.

`/` is the index, grouped as the sidebar is: Foundations, Components, Utilities, Recipes and Tools. Component and hook pages show a live example and a props table generated from the component schema.

The docs are in English and Korean. English pages live in `apps/docs/app/(en)` at unprefixed URLs, and Korean pages live in `apps/docs/app/ko` under `/ko`. A change to an English `page.mdx` also changes its Korean page in the same pull request. [`apps/docs/TRANSLATING.md`](apps/docs/TRANSLATING.md) says how to translate a page and stamp it.

## Tokens

The DTCG token source lives in `packages/design-system/tokens/`. The build emits CSS custom property chains, not resolved values, and a JSON token catalog.

```sh
pnpm tokens
pnpm tokens:check
```

Commit the generated files. `tokens:check` fails when they are out of date.

The token layers apply in this order:

1. Core: literals on `:root`.
2. Appearance: `[data-appearance]`, and light on a `:root` without that attribute.
3. Density: `[data-density]`, and comfortable on a `:root` without that attribute.
4. Motion presets: standard's tokens are re-declared with the contract, and `[data-motion]` sets their `--_todae-*` override inputs for its preset. A spring is followed by its fallback under `@supports not (transition-timing-function: linear(0, 1))` and the plain enter curve under `prefers-reduced-motion: reduce`. The same media query sets `--_todae--spring-reduced`, which a ThemeProvider spring override reads first.
5. Contract: `:root, [data-appearance], [data-density], [data-motion]`.
6. Button variants: `[data-button-variant]`.

A token path `a.b.c` becomes the custom property `--todae-a-b-c`.

## Component schema

```sh
pnpm schema
```

The generator reads `packages/design-system/src/**/*.meta.ts` and writes `packages/design-system/schema/components.json`. Commit that file. Running `pnpm schema` again must leave no diff. `pnpm test` also runs `packages/design-system/scripts/meta-types.test.ts`, which fails when a meta prop's name, type, `required` or literal default disagrees with the TypeScript types.

## Lint

`pnpm lint` runs ESLint. `pnpm stylelint` runs Stylelint on `packages/design-system/src/**/*.css`.

The [`no-raw-value`](AGENTS.md#rule-table) check is `stylelint/no-raw-value.mjs`. `stylelint/raw-value-allowlist.mjs` lists literals it allows, each with a reason.

The other Stylelint rules are [`no-raw-literal`](AGENTS.md#rule-table) (`stylelint/no-raw-literal.mjs`), [`token-root-scope`](AGENTS.md#rule-table) (`stylelint/token-root-scope.mjs`), [`local-custom-property`](AGENTS.md#rule-table) (`stylelint/local-custom-property.mjs`), [`focus-ring-token`](AGENTS.md#rule-table) (`stylelint/focus-ring-token.mjs`), [`disabled-state`](AGENTS.md#rule-table) (`stylelint/disabled-state.mjs`), and [`platform-feature`](AGENTS.md#rule-table) (`stylelint/platform-feature.mjs`), which fails a CSS feature that `stylelint/platform-features.mjs` doesn't class for the [Native platform](apps/docs/app/(en)/platform/page.mdx) page; `pnpm check:self` then requires a bullet there, in English and Korean, for each feature it classes `PAGE`.

Any of these fails `pnpm check` and CI.

## Check your change

Run these before you open a pull request. Once a pull request is ready for review, CI runs all of them, with two exceptions. A pull request that only edits English or Korean docs `page.mdx` files or a JSON file in `apps/docs/lib/i18n/sources/`, where their translation stamp lives, still builds the package and runs `pnpm publish:check`, `pnpm ssr:smoke` and the unit tests in the Build job, runs the pinned actions check in the Static job, and runs the Token API, Token consumers, Forbidden paths, rule-checker and Docs build and pages jobs. Fernway and Engines start and set up, then Fernway skips its builds and browser tests and Engines skips its browser tests. A pull request that only changes `.md` files runs only Changes, Forbidden paths, rule-checker and Checks, unless one of them is a file that `.github/scripts/change-class.sh` counts as read: a file under `.changeset/` or `.audit/`, the package README and changelog, a file whose name ends in `-body.md`, or any `.md` under `apps/docs/app/`.

```sh
pnpm check
pnpm tokens:check
pnpm schema
pnpm build:ds
pnpm publish:check
pnpm ssr:smoke
pnpm test
pnpm test:browser
```

A docs change also runs `pnpm --filter docs build`, `pnpm --filter docs test:axe` and `pnpm --filter docs test:peek`.

- `pnpm check` runs `pnpm lint`, `pnpm typecheck`, `pnpm stylelint`, the self-test of Cursor's verify script (`.cursor/skills/verify/verify.mjs self-test`), `node .github/scripts/ci-apt-install.mjs --self-test`, and `pnpm check:self`. A Stylelint error fails the command. The Static job, which Checks requires, and the draft Check job, both run `pnpm check`. The `rule-checker` job runs `pnpm check:self` on every change class.
- `node .github/scripts/pinned-actions.mjs` fails when a workflow or `.github/actions` file uses a remote action by tag or branch instead of a full commit SHA. The Static job runs it. [Releases](ARCHITECTURE.md#releases) says why.
- `node .github/scripts/ci-apt-install.mjs --self-test` fails when a push, pull request, or reusable workflow installs apt packages with `playwright install --with-deps`, `playwright install-deps` or `apt-get install`. A quoted mention of those words is not an install. The same install counts when `npx`, `pnpm exec`, `pnpm dlx`, `yarn` or `bunx` runs the `playwright` or `@playwright/test` package. The message names the Playwright image to run in instead. It also fails unless the install steps from #347 and #381 still fail the check. `pnpm check` runs it.
- `pnpm publish:check` packs `@tounsoo/todae` and runs publint and attw on that tarball. Run `pnpm build:ds` first. CI runs the same command after the package build.
- `pnpm ssr:smoke` packs `@tounsoo/todae`, installs that tarball into the Next.js fixture in `examples/ssr-smoke` in place of the workspace link (it puts the link back after), resolves every export and loads each module entry with `import()` and `require()`, then builds the fixture and fetches its HTML. Run `pnpm build:ds` first. CI runs the same command after the package build.
- The docs unit tests import the built package, so run `pnpm build:ds` before `pnpm test` in a fresh checkout.
- `pnpm test:browser` runs the `*.browser.test.tsx` files in both workspaces through Playwright: the package's in Chromium, Firefox and WebKit, the docs demos in Chromium. Install the three once first with `pnpm --filter @tounsoo/todae exec playwright install --with-deps chromium firefox webkit`. Add `--project chromium` to run Chromium only, or run one other engine in the package with `pnpm --filter @tounsoo/todae test:browser --project firefox` (or `webkit`). A test that needs Chromium's CDP session, such as a real IME composition or drag, runs in Chromium only. A local Firefox run fails on the tests the Firefox quarantine lists (`packages/design-system/scripts/firefox-quarantine.ts`); in CI their failures warn instead. Behavior that needs real layout, focus or the top layer goes there. [`ARCHITECTURE.md`](ARCHITECTURE.md#tests) says where other tests go.
- `pnpm --filter docs test:axe` runs axe over the built docs site's Korean home, Button and playground pages, in light and dark at desktop and phone width, and checks that every English page with an example hydrates and settles. Build the package with `pnpm build:ds` and the docs with `pnpm --filter docs build` first, and install Chromium with `pnpm --filter docs exec playwright install --with-deps chromium`. Todae has no pixel screenshot tests; [0010](docs/decisions/0010-pixel-baselines-removed.md) says why.
- `pnpm --filter docs test:peek` runs the docs site's behavior tests in `apps/docs/peek` on the built site, as an iPhone (WebKit), desktop Chrome and Firefox with touch. Build the package with `pnpm build:ds` and the docs with `pnpm --filter docs build` first, and install the three engines with `pnpm --filter docs exec playwright install --with-deps chromium firefox webkit`. The Docs build and pages job runs it after `test:axe`.
- `pnpm bench` measures performance when you want numbers for a call. It is not part of CI or this list. It builds the package itself first. Install Chromium once with `pnpm --filter bench exec playwright install --with-deps chromium`. `pnpm bench --against main` runs main beside your change. [apps/bench/README.md](apps/bench/README.md) says what it measures and how to read it.

## Changesets

[Changesets](https://github.com/changesets/changesets) versions and publishes `@tounsoo/todae`. A pull request that changes what the package ships adds a changeset:

```sh
pnpm changeset
```

Pick the bump and write the changelog entry. Until 1.0.0, changeset bumps stay on 0.x. A breaking change is `minor` and everything else is `patch`. From 1.0.0, pick the bump this way.

- Use `major` when a change removes, renames, or narrows the public API, or when it changes what a token or a `--todae-*` variable means.
- Use `minor` when a change adds to the public API, or when it deprecates an API.
- Use `patch` for a token value change or a change to product copy, and name that change in the changelog.

From 1.0.0, remove a deprecated API only in a later `major`. See [Versioning](README.md#versioning). The changeset is a Markdown file in `.changeset/`; commit it with the change.

Keep the entry short. The first line says what changed for people who use Todae, in one sentence that names the component, hook or token. Leave out why, how and edge cases: the pull request and the docs have those. A breaking change adds one bullet per break, saying what to change in your code:

```md
---
'@tounsoo/todae': minor
---

useCombobox names its listbox by the field's Label.

- Spread `getLabelProps()` on the Label, or pass `aria-label` to `getListboxProps()`.
- `getTriggerProps().ref` is a callback ref; read `cb.triggerRef` for the element.
```

CI runs `changeset status`, which fails when the package changed and the pull request adds no changeset. `changedFilePatterns` in `.changeset/config.json` leaves out tests, fixtures, snapshots and `CHANGELOG.md`, and Changesets doesn't count dotfiles. A change to only the package's test-only `devDependencies`, such as a Dependabot update of Vitest, passes without a changeset. `.github/scripts/changeset-exempt.mjs` lists those tools. The build config imports Vitest's `defineConfig`, which returns the config unchanged, so a Vitest bump doesn't change the built files. Vite, TypeScript and the `@types` packages build what ships, so a bump of one still needs a changeset, and a pull request that touches `.changeset/`, other than its README, still runs `changeset status`, which checks its changesets and config. For any other change that ships nothing but still trips the check, add an empty changeset with `pnpm changeset --empty`.

## Pull requests

- Keep a pull request to one change.
- Write the body from [`.github/pull_request_template.md`](.github/pull_request_template.md). Its Verification section names the tested commit, the full SHA the checks ran on, and each command with its result.
- Include the tests, docs (in both languages) and changeset the change needs.
- On a draft pull request, CI runs only Changes, Check, Token API, Token consumers, Forbidden paths and rule-checker, and Checks fails with a line saying the pull request is a draft. A Markdown-only draft skips Check and still runs rule-checker. Mark it ready for review to run the rest. Checks covers every job that blocks a merge: Changes, Static, Build, Fernway, Engines, Docs build and pages, Token API, Forbidden paths and rule-checker. Token consumers is informational.

## Releases

Merging a pull request with changesets doesn't publish. `.github/workflows/release.yml` turns the changesets on `main` into a "Version Packages" pull request that bumps the version and writes `packages/design-system/CHANGELOG.md`. Merging that pull request publishes the new version to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers), from the `npm` environment, once Checks passes on the merge commit. If Checks fails there, the release run fails at Wait for CI: fix `main`, then re-run that workflow or merge the fix, since a commit with no changeset publishes whatever npm lacks. A commit that only changes Markdown or docs pages doesn't publish, since its CI skips the package's checks: its release run skips Wait for CI's poll and Publish to npm, with a notice. It needs:

- Actions › General › "Allow GitHub Actions to create and approve pull requests" turned on in the repository settings.
- The repository at `tounsoo/todae`, as `package.json` and `.changeset/config.json` name it.
- A GitHub App, which moves `docs-stable` (see [Deploy the docs](#deploy-the-docs)) and lets CI run on the Version Packages pull request: GitHub starts no workflows for pushes made with the default `GITHUB_TOKEN`, and refuses it any ref update that adds or changes a workflow file. Install the app on this repository with read and write access to contents, pull requests and workflows, then add its client ID as the Actions variable `RELEASE_APP_CLIENT_ID` and its private key as the secret `RELEASE_APP_PRIVATE_KEY`.
- A trusted publisher on npm for this repository, `release.yml` and the `npm` environment.

The publish job already released `@tounsoo/todae@0.4.0` this way. It sets `id-token: write` in `.github/workflows/release.yml`. npm trusted publishing checks that GitHub OIDC token. The [0.4.0 attestations](https://registry.npmjs.org/-/npm/v1/attestations/@tounsoo%2ftodae@0.4.0) include SLSA provenance for that workflow.

### Deprecate the placeholder version

`@tounsoo/todae@0.0.0-stage` is a stub version published on 2026-10-16 so the package name existed before trusted publishing. npm describes it as "Temporary package placeholder for staged publishing". It is not a dist-tag. `latest` is the only dist-tag, and it points at the current release. `npm dist-tag ls @tounsoo/todae` shows that.

A maintainer with publish access to `@tounsoo/todae` runs `npm deprecate` by hand, once. The release workflow does not run it. Do not add an npm token to the repository, and do not run the command from CI.

```sh
npm deprecate @tounsoo/todae@0.0.0-stage "Placeholder for staged publishing. Do not install this version. Install @tounsoo/todae@latest."
```

`npm view @tounsoo/todae@0.0.0-stage deprecated` then prints that message.

## Deploy the docs

GitHub Actions builds the docs and Vercel only hosts them, at `todae.omsoo.design`. A Cloudflare Worker serves a second, gated copy ([Cloudflare Worker](#cloudflare-worker)). `.github/workflows/docs-deploy.yml` runs `vercel pull`, `vercel build` and `vercel deploy --prebuilt --archive=tgz`, so Vercel receives the finished output, MCP server and link preview functions included, and spends no build minutes. The output goes up as one tarball, since file by file a day of previews runs past Vercel's daily upload cap. The token never shares a job with the repository's code: one job pulls the project settings, a job without the token installs and builds, and a third deploys the output that job uploaded. The repository is public, so the runner minutes are free. [0012](docs/decisions/0012-docs-build-in-github.md) records why.

- **Pull requests** that are ready for review get a preview deployment, and one comment that the workflow edits on each push. A draft gets none: Gate skips the deploy with a notice and the job still passes, and marking the pull request ready deploys one at once. A markdown-only change gets none: its paths filter leaves out the files CI calls markdown. Pull requests from forks get none either, since GitHub gives them no secrets: to preview one, push its branch to this repository. `bench-record/` branches get none, since they only add a record.
- **`main`** gets a preview deployment on every push.
- **`docs-stable`** deploys to production, so `todae.omsoo.design` and its MCP server match the latest release on npm. The `docs` job in `release.yml`, named Move docs-stable, runs on every push to `main` and moves `docs-stable` forward, never back: to the tip of `main` when its package version is on npm and no changeset that releases something is waiting, otherwise to the commit tagged with the latest version on npm. The release app moves it, so the push starts the deploy. It waits behind a release that waits for approval in the `npm` environment. When the package source (`src`, `tokens`, `schema` and `scripts`, not tests) changed after that version without a release, it goes to that version's tag instead. If the job fails, re-run it; it fails when npm still doesn't serve a version that was just published (or tagged) about five minutes later. If npm has a version but its tag is missing, as when a publish landed and the tag push failed, the job warns and leaves `docs-stable` alone. Tag the commit the Version Packages pull request merged as, with `git tag @tounsoo/todae@<version> <commit>` and `git push origin @tounsoo/todae@<version>`, then re-run the job. To see unreleased docs, open the preview of a pull request or of `main`, on Vercel or the Worker ([Cloudflare Worker](#cloudflare-worker)).
- **By hand:** run Docs deploy from the Actions tab on a branch. On `docs-stable` it deploys production.

The Vercel project's Root Directory is `apps/docs`. `apps/docs/vercel.json` installs from the repository root, builds `@tounsoo/todae`, then builds the docs app; `vercel build` runs those commands on the runner. Its `"git": { "deploymentEnabled": false }` turns off Vercel's own Git deployments on every branch, so a push reaches Vercel only through the workflow ([0012](docs/decisions/0012-docs-build-in-github.md)).

The workflow needs one repository secret, `VERCEL_TOKEN`: a token made at vercel.com/account/tokens, scoped to the team that owns the `todae` project, with the shortest expiry you're willing to renew. `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`, as secrets or repository variables, name the team and the project; without them the workflow uses the ids in `.cursor/skills/verify/SKILL.md`. Without the secret, the workflow skips with a notice instead of failing.

### Cloudflare Worker

The docs also go to a Cloudflare Worker named `todae`, beside Vercel. Since 2026-12-03 `todae.omsoo.design` is the Worker's custom domain, and Vercel keeps running the MCP route. The Worker serves static assets, and its one script, `apps/docs/worker/index.ts`, runs only for `/api/*` ([MCP on the Worker](#mcp-on-the-worker)). `pnpm --filter docs build` ends with `apps/docs/scripts/cloudflare-assets.ts`, which skips itself inside `vercel build` (which sets `VERCEL`) and otherwise copies every prerendered page and route, `_next/static` and `public/` into `apps/docs/.cloudflare/assets`, and writes Next's redirects and headers there as `_redirects` and `_headers`. `apps/docs/wrangler.jsonc` points the Worker at that folder. It deploys the way Vercel does: production from `docs-stable`, previews from `main` and pull requests. For those previews, the `docs` job in `ci.yml` uploads the folder it built and tested, and `deploy-cloudflare` previews it.

- **Pull requests** that are ready for review, from this repository, get `wrangler preview --name pr-<n>` at `https://pr-<n>-todae.tounsoo.workers.dev`, and one comment that the workflow edits on each push. `.github/workflows/cloudflare-preview-cleanup.yml` deletes the preview when the pull request closes.
- **`main`** gets `wrangler preview --name main` at `https://main-todae.tounsoo.workers.dev` on every push, once `Checks` passes. It never deploys production.
- **`docs-stable`** deploys production at `https://todae.tounsoo.workers.dev`. `.github/workflows/cloudflare-deploy.yml` runs on every push to `docs-stable`, builds the docs from that commit and runs `wrangler deploy`, in the `cloudflare-production` environment. `release.yml` moves `docs-stable` with the release app's token, which starts the workflow, as it starts `docs-deploy.yml`. Running the workflow by hand on `docs-stable` redeploys production.
- Client-side navigation falls back to full page loads, because the Worker answers Next's RSC requests with the page's HTML.

All three workflows need the repository secret `CLOUDFLARE_API_TOKEN` and the repository variable `CLOUDFLARE_ACCOUNT_ID`. Without the token they warn and pass. The Worker has no gate of its own: Cloudflare Access, set up outside this repository, is what gates the workers.dev URLs. `pnpm --filter docs cf:dev` builds the site and serves it with `wrangler dev`.

#### MCP on the Worker

The MCP route, `apps/docs/app/api/[transport]`, renders on request and can't run from static assets: its tools read the docs from disk, and `build_tokens` runs `todae-tokens` in a child process. So `wrangler.jsonc` runs `apps/docs/worker/index.ts` before the assets for `/api/*`, and the script forwards each such request, whatever its method, to `MCP_ORIGIN`, Vercel's production alias. The route there answers it, so the Worker answers as Vercel did: a plain `GET /api/mcp` gets the route's 405 and its JSON-RPC body, and a `POST` gets the MCP answer. Before this script, a `GET` got the assets' 404 page and a `POST` to any path got the assets' empty 405.

- The script forwards only the headers the route reads (`accept`, `content-type`, `last-event-id`, `mcp-protocol-version`, `mcp-session-id` and `user-agent`), so cookies, Cloudflare Access's headers and any `authorization` never reach Vercel. It drops `set-cookie` from the answer and moves a redirect on Vercel's host to the Worker's.
- Vercel's `*.vercel.app` URLs ask for Vercel SSO. The Worker gets past it with Vercel's Protection Bypass for Automation secret, as the secret `VERCEL_AUTOMATION_BYPASS_SECRET`: `wrangler secret put VERCEL_AUTOMATION_BYPASS_SECRET` in `apps/docs` for production, and the Preview base config for `main` and pull request previews, which don't inherit secrets or `vars` (`wrangler.jsonc` repeats `MCP_ORIGIN` under `previews`). Without the secret, or when Vercel turns the Worker away, `/api/*` answers 502 with a JSON-RPC error. With no `MCP_ORIGIN` it answers 503.
- Previews forward to Vercel's production, not to the pull request's own route, so a change to the MCP server shows on the Vercel preview, not the Worker's.
- The script imports nothing, since the deploy jobs run Wrangler from a sparse checkout with no install. Both list it in their `sparse-checkout`. `apps/docs/worker/index.test.ts` runs it against the route module itself.

## Docs MCP server

The docs site serves a Streamable HTTP MCP server at `https://todae.omsoo.design/api/mcp`, from `apps/docs/app/api/[transport]`. The [MCP server](apps/docs/app/(en)/mcp/page.mdx) docs page shows how to connect each client. The tools live in `apps/docs/lib/docs-mcp`:

- `list_components`, `get_component` and `when_to_use` read `@tounsoo/todae/schema/components.json` and the English pages, `apps/docs/app/(en)/**/page.mdx`. A missing "When to use" section returns `status: "missing"` and is not inferred.
- `get_docs_page` returns one English page by slug, `docsUrl` or a name it documents, with each `<Example of={…} />`'s code inlined by `withExampleCode`.
- `list_recipes` and `get_recipe` read the English pages under `apps/docs/app/(en)/recipes/`, so a new recipe page shows up with no change to the server.
- `list_tokens` and `get_token` read the token catalog, `@tounsoo/todae/tokens.json`.
- `get_contrast_pairs` runs `@tounsoo/todae/tokens-builder` on Todae's `tokens/` folder. `build_tokens` and `scaffold_design_system` write token files to a temporary folder and run the built `todae-tokens` CLI on them in a child process, stopped after 10 seconds, then remove the folder; a server instance runs at most two builds at once. `next.config.mjs` traces the tokens folder and the CLI into the route. Both return results and write nothing to the caller's machine.
- `get_guide` returns the English source of the pages in `GUIDES` (`lib/docs-mcp/guides.ts`).
- `get_changes` reads `packages/design-system/CHANGELOG.md`, which `next.config.mjs` traces into the route, since the npm package doesn't ship it.

## Graft

Graft is a dev tool at the repository root, not a runtime dependency. Its Cursor wiring lives in `.cursor/`: an always-apply rule, the MCP pin `@nanonets/graft@0.18.0` and hooks.

```sh
pnpm graft:build
pnpm graft:check
```

`graft/` and `.graft/` stay on the machine that built them. Don't commit them.

## License

Todae is [MIT](LICENSE) licensed.
