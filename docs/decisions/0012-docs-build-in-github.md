# 0012. The docs build in GitHub Actions and deploy prebuilt to Vercel

- **Date:** 2026-11-07
- **Status:** Active
- **Source:** Ben, 2026-11-07: "Since Todae is public, and public does not pay for CI, can we build in Github fully so we can save build on Vercel" and "Yes, build on GitHub".

## Decision

`.github/workflows/docs-deploy.yml` builds the docs site with `vercel build` on GitHub's runners and uploads the output with `vercel deploy --prebuilt`. Pull requests from this repository that are ready for review, and `main`, get preview deployments, and `docs-stable` deploys to production, as before. A draft gets no preview until it is marked ready, as the [2026-11-25 amendment](#amendment) records. Vercel still hosts everything, including the docs MCP server and the link preview card routes, which need a server. Pull requests from forks get no preview, since building them with the deploy token would hand their code the token.

The switch happens in two steps, so previews never stop:

1. This workflow ships while Vercel's own Git builds still run. Without the `VERCEL_TOKEN` secret it skips with a notice.
2. Once the secret is set and the workflow has deployed a pull request preview, a `main` preview and a `docs-stable` production deployment, a follow-up pull request adds `"git": { "deploymentEnabled": false }` to `apps/docs/vercel.json` and drops its `ignoreCommand`. From then on Vercel builds nothing. Ben asked for it on 2026-11-07 ("Do it as a PR") once the pull request and `main` deployments had come from the workflow.

## Why

The repository is public, so GitHub Actions minutes on standard runners cost nothing, while every Vercel build counts against the plan's build minutes. Keeping Vercel as the host, rather than moving to a static host such as Cloudflare, keeps the MCP server and the link preview routes working without porting them, and keeps preview URLs, deployment protection and the verify skills' Vercel checks as they are.

## Amendment

- **Date:** 2026-11-25
- **Source:** Ben approved the docs follow-up after #508.

A draft gets no preview. Gate skips the deploy with a notice and the job still passes, and marking the pull request ready deploys one at once. A push to a ready pull request deploys one too. Pull requests that are ready for review, and `main`, still get preview deployments.

## Amendment: a Cloudflare Worker beside Vercel

- **Date:** 2026-12-03
- **Source:** Ben's brief for #552: "add Cloudflare Workers deploys to Todae, mirroring exactly what tounsoo/p-2026 PR #123 did", with "wrangler deploy --message <sha> on push to main and wrangler preview --name pr-<n> on pull requests", and "Keep the existing Vercel deploy working, since the custom domain stays on Vercel."

Vercel no longer hosts every copy of the docs. An assets-only Cloudflare Worker named `todae` (`apps/docs/wrangler.jsonc`) also serves the prerendered site, from the build that CI's `docs` job tested. `ci.yml` deployed it on every push to `main` (the next amendment moves production to `docs-stable`) and previews each ready pull request from this repository as `pr-<n>`, and `.github/workflows/cloudflare-preview-cleanup.yml` deletes the preview when the pull request closes. Vercel keeps `todae.omsoo.design`, production from `docs-stable`, and the MCP server, which the Worker doesn't serve. Cloudflare Access gates the Worker's workers.dev URLs, so the public docs still follow npm releases. CONTRIBUTING.md (Cloudflare Worker) says how it works.

## Amendment: the Worker's production follows docs-stable

- **Date:** 2026-12-03
- **Source:** Ben, after #552 merged: "For Todae, main is not the deploy branch. Todae production (Vercel) deploys from the `docs-stable` branch, which the release workflow moves. A push to `main` only makes a Vercel preview. So PR #553 (and the merged #552 design) is wrong: production `wrangler deploy` must NOT run on a `main` push."

The Worker now deploys the way Vercel does. ~~`.github/workflows/cloudflare-deploy.yml`~~ (removed by the [Workers Builds amendment](#amendment-workers-builds-deploys-the-worker)) runs `wrangler deploy` on each push to `docs-stable`, from that commit, so the Worker's production also follows npm releases. `release.yml` moves `docs-stable` with the release app's token, and pushes made with it start workflows, as they start `docs-deploy.yml`. A push to `main` gets the Worker preview `main`, as it gets a Vercel preview, and pull requests keep `pr-<n>`.

## Amendment: the Worker serves the MCP server

- **Date:** 2026-12-03
- **Source:** Ben, after `todae.omsoo.design` moved to the Worker: "the `todae` Cloudflare Worker serves the docs MCP server itself at /api/mcp, with no dependency on Vercel at runtime", with "Keep Vercel's route working unchanged until Vercel is decommissioned."

The Worker is no longer assets-only. A script, prebuilt by the docs build and deployed with `no_bundle`, runs first for `/api/*` and serves the MCP route from the same code as Vercel's (`apps/docs/lib/docs-mcp/route.ts`). The docs it reads ship beside it as text modules. Every other path is still served from the assets. `build_tokens` and `scaffold_design_system` build in the Worker's process, since a Worker can't start a child process, so the Worker's CPU and memory limits stand in for the CLI's 10-second and 256 MB ones. Vercel keeps its own copy of the route until it is decommissioned. CONTRIBUTING.md (Cloudflare Worker) says how it works.

## Amendment: Workers Builds deploys the Worker

- **Date:** 2026-12-03
- **Source:** Ben's brief after #559 and #560: "Workers Builds (Cloudflare Git integration) now deploys production from the docs-stable branch and builds a branch preview on every push to a non-production branch", with "Remove that duplication, and keep a custom PR comment that now points at the Workers Builds branch preview URL."

GitHub Actions no longer deploys the Worker. Workers Builds deploys production from `docs-stable` and a Preview of every other branch, named after the branch, and deletes a branch's Preview when its pull request closes and the branch is deleted. `cloudflare-deploy.yml` and the `deploy-cloudflare` job in `ci.yml` are gone, and with them the `docs-cloudflare` artifact. The Worker now deploys a build Cloudflare made, not the one CI's `docs` job tested. Workers Builds posts no pull request comment, so `ci.yml` keeps `cloudflare-preview-comment`: it waits for the check run `Workers Builds: todae` on the head commit and links the branch Preview, or says the build failed or is late. `cloudflare-preview-cleanup.yml` deletes only the legacy `pr-<n>` Previews, until none is left. CONTRIBUTING.md (Cloudflare Worker) says how it works.
