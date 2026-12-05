# Inventory of agent-facing text

Before (57ef6b6): 41 files, 364405 bytes. Before the strict call (45d5bbbe): 40 files, 332953 bytes. After (this branch): 6 files, 255718 bytes (30% less than 57ef6b6, 23% less than 45d5bbbe).

1907 claims, classed by a separate model (Sonnet, read-only tools) on 57ef6b6: restates code, types, CI or another doc 67%, mechanically enforceable 11% (of which 30% a check already enforced), irreducible judgment 22%, by estimated claim bytes. The per-claim records are in `claims/`.

| File | Bytes before | Bytes at 45d5bbbe | Bytes after | Claims | Restates | Enforceable | Judgment |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `.agents/playbooks/changesets.md` | 1037 | 396 | deleted | 10 | 56% | 5% | 39% |
| `.agents/playbooks/docs-translation.md` | 1326 | 668 | deleted | 13 | 26% | 64% | 11% |
| `.agents/playbooks/tokens.md` | 1486 | 591 | deleted | 11 | 58% | 19% | 23% |
| `.claude/skills/verify/SKILL.md` | 16548 | deleted | deleted | 79 | 76% | 13% | 11% |
| `.claude/task-prompt.md` | 2565 | deleted | deleted | 32 | 19% | 25% | 56% |
| `.cursor/rules/graft.mdc` | 2709 | 2709 | deleted | 19 | 44% | 13% | 44% |
| `.cursor/skills/verify/SKILL.md` | 8094 | 8112 | deleted | 61 | 76% | 5% | 19% |
| `.cursor/skills/verify/features/README.md` | 2285 | 2285 | deleted | 25 | 44% | 35% | 21% |
| `.cursor/skills/verify/features/button.md` | 1667 | 1667 | deleted | 17 | 68% | 17% | 15% |
| `.cursor/skills/verify/features/header.md` | 2260 | 2260 | deleted | 21 | 95% | 3% | 3% |
| `.cursor/skills/verify/features/home.md` | 2256 | 2256 | deleted | 22 | 88% | 10% | 2% |
| `.cursor/skills/verify/features/playground.md` | 1733 | 1733 | deleted | 17 | 79% | 15% | 7% |
| `.github/pull_request_template.md` | 1101 | 1101 | 1037 | 12 | 18% | 35% | 47% |
| `AGENTS.md` | 20031 | 10327 | 7266 | 72 | 73% | 9% | 18% |
| `ARCHITECTURE.md` | 211924 | 210898 | 210557 | 885 | 68% | 11% | 21% |
| `CLAUDE.md` | 1142 | 11 | 11 | 10 | 89% | 0% | 11% |
| `CONTRIBUTING.md` | 31512 | 31208 | 30300 | 138 | 68% | 7% | 24% |
| `GLOSSARY.md` | 5989 | 5902 | deleted | 55 | 76% | 18% | 5% |
| `apps/docs/TRANSLATING.md` | 6547 | 6547 | 6547 | 42 | 66% | 20% | 14% |
| `docs/decisions/0001-per-pr-cloud-agents.md` | 574 | 574 | deleted | 8 | 57% | 0% | 43% |
| `docs/decisions/0002-hold-m4-1-0-after-0-5-0.md` | 520 | 520 | deleted | 8 | 61% | 0% | 39% |
| `docs/decisions/0003-text-vs-prose-font-sizes.md` | 387 | 387 | deleted | 7 | 42% | 0% | 58% |
| `docs/decisions/0004-size-budget-tripwire.md` | 707 | 707 | deleted | 11 | 40% | 0% | 60% |
| `docs/decisions/0005-verify-procedure.md` | 3098 | 3157 | deleted | 25 | 68% | 10% | 22% |
| `docs/decisions/0006-claude-threads-install-pstack.md` | 2111 | 2111 | deleted | 21 | 52% | 11% | 38% |
| `docs/decisions/0007-claude-verify-and-pr-template.md` | 1824 | 2010 | deleted | 18 | 58% | 9% | 33% |
| `docs/decisions/0008-bundle-size-check-removed.md` | 665 | 665 | deleted | 7 | 36% | 0% | 64% |
| `docs/decisions/0009-docs-example-files.md` | 940 | 940 | deleted | 11 | 8% | 28% | 64% |
| `docs/decisions/0010-pixel-baselines-removed.md` | 1371 | 1371 | deleted | 10 | 58% | 0% | 42% |
| `docs/decisions/0011-on-demand-benchmark.md` | 1799 | 1799 | deleted | 16 | 29% | 27% | 44% |
| `docs/decisions/0012-docs-build-in-github.md` | 6700 | 6700 | deleted | 37 | 56% | 0% | 44% |
| `docs/decisions/0013-motion.md` | 3066 | 3066 | deleted | 24 | 78% | 14% | 9% |
| `docs/decisions/0014-typed-inputs-and-field-picker.md` | 1393 | 1393 | deleted | 13 | 10% | 51% | 38% |
| `docs/decisions/0015-pinned-pstack-copy.md` | 3147 | 3147 | deleted | 24 | 70% | 0% | 30% |
| `docs/decisions/0016-shared-agent-rules-live-in-home.md` | 2886 | 2792 | deleted | 22 | 51% | 2% | 46% |
| `docs/decisions/0017-critical-button-variant.md` | 1509 | 1509 | deleted | 15 | 63% | 0% | 37% |
| `docs/decisions/0018-drop-pstack-for-matt-skills.md` | 3766 | 3766 | deleted | 33 | 41% | 7% | 52% |
| `docs/decisions/0019-label-in-name-for-day-content-and-option-details.md` | 2405 | 2405 | deleted | 18 | 25% | 28% | 48% |
| `docs/decisions/README.md` | 2883 | 3015 | deleted | 29 | 89% | 6% | 5% |
| `docs/decisions/template.md` | 253 | 253 | deleted | 7 | 0% | 75% | 25% |
| `packages/design-system/.cursor/rules/graft.mdc` | 189 | 189 | deleted | 2 | 79% | 0% | 21% |
| `docs/decisions/0020-agent-text-earns-its-place.md` | new | 1806 | deleted | | | | |
