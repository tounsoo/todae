# 0020. Agent text stays only where a check cannot do its job

- **Date:** 2026-12-05
- **Status:** Active
- **Source:** Ben's Dec 4 2026 request, relayed by Mike, to audit todae's agent-facing text, turn what can be checked into checks, and prove with a blinded ablation what text earns its context. Results in `evals/agent-text/ablation/results/`.

## Decision

A rule that a lint, test or type can check lives in that check, and its prose goes. `pnpm check:self` fails an agent doc that names a missing repo path (`agent-doc-paths`), a tounsoo/home file home's main lacks (`home-paths`), or a sentence another agent doc already states (`agent-doc-dupes`).

The ablation in `evals/agent-text/ablation/` (pre-registered in its `PREREGISTRATION.md` before any replicate ran) scored three text conditions on two real tasks, three replicates each. The process text and the domain docs both failed its prune rule: every median difference was 0. So `CLAUDE.md` is only `@AGENTS.md`, the Claude verify skill's `SKILL.md` and the brief template are gone, and `AGENTS.md` no longer points agents at the design-system docs. `verify.mjs` stays: it is code.

`ARCHITECTURE.md`, `CONTRIBUTING.md`, `GLOSSARY.md`, `apps/docs/TRANSLATING.md`, `.agents/playbooks/` and the decisions stay, because the README, the docs site, the lint messages and each other link them. `AGENTS.md` keeps its approval rules, the home pointers and the repo lines: they govern pushes, deploys, owner approvals and pull requests, which the replicates could not do, so the ablation says nothing about them.

## Why

Condition A, with every doc, scored the same as the minimal root and took about twice as long: every A replicate ran the full verify the Claude skill asks for. Text that changes no outcome costs context and time on every task.
