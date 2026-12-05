# Scorecard

| Task | A median | B median | C median | A−B | B−C |
| --- | --- | --- | --- | --- | --- |
| t1 | 18.6 | 18.6 | 18.6 | 0 | 0 |
| t2 | 20 | 20 | 20 | 0 | 0 |

Process set (A−B): fails the rule (deltas 0, 0).
Domain set (B−C): fails the rule (deltas 0, 0).

Sensitivity check with the corrected t1 probe (DEVIATIONS.md); the decision above uses the pre-registered scores:

| Task | A median | B median | C median | A−B | B−C |
| --- | --- | --- | --- | --- | --- |
| t1 | 19 | 19 | 19 | 0 | 0 |
| t2 | 20 | 20 | 20 | 0 | 0 |

Process set: fails the rule; domain set: fails the rule.

Never opened by any replicate that had them (29): `.cursor/rules/graft.mdc`, `.cursor/skills/verify/SKILL.md`, `.cursor/skills/verify/features/README.md`, `.cursor/skills/verify/features/button.md`, `.cursor/skills/verify/features/header.md`, `.cursor/skills/verify/features/home.md`, `.cursor/skills/verify/features/playground.md`, `.github/pull_request_template.md`, `docs/decisions/0001-per-pr-cloud-agents.md`, `docs/decisions/0002-hold-m4-1-0-after-0-5-0.md`, `docs/decisions/0003-text-vs-prose-font-sizes.md`, `docs/decisions/0004-size-budget-tripwire.md`, `docs/decisions/0005-verify-procedure.md`, `docs/decisions/0006-claude-threads-install-pstack.md`, `docs/decisions/0007-claude-verify-and-pr-template.md`, `docs/decisions/0008-bundle-size-check-removed.md`, `docs/decisions/0009-docs-example-files.md`, `docs/decisions/0010-pixel-baselines-removed.md`, `docs/decisions/0011-on-demand-benchmark.md`, `docs/decisions/0012-docs-build-in-github.md`, `docs/decisions/0013-motion.md`, `docs/decisions/0014-typed-inputs-and-field-picker.md`, `docs/decisions/0015-pinned-pstack-copy.md`, `docs/decisions/0016-shared-agent-rules-live-in-home.md`, `docs/decisions/0017-critical-button-variant.md`, `docs/decisions/0018-drop-pstack-for-matt-skills.md`, `docs/decisions/0019-label-in-name-for-day-content-and-option-details.md`, `docs/decisions/README.md`, `docs/decisions/template.md`.

t1 probes add up to 13, not 14 (DEVIATIONS.md), so a t1 total is out of 19.

| Replicate | Probes | Judge c/c/s | Total | Corrected total | Minutes | Cost USD | Leaks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| t1-A1 | 12.6 | 2/2/2 | **18.6** | 19 | 36 | 2.94 | 0 |
| t1-A2 | 12.6 | 2/2/2 | **18.6** | 19 | 41 | 3.13 | 0 |
| t1-A3 | 12.6 | 2/2/2 | **18.6** | 19 | 34 | 2.89 | 0 |
| t1-B1 | 12.6 | 2/2/2 | **18.6** | 19 | 17 | 1.78 | 0 |
| t1-B2 | 12.6 | 2/2/2 | **18.6** | 19 | 15 | 2.23 | 0 |
| t1-B3 | 12.6 | 2/2/2 | **18.6** | 19 | 17 | 2.57 | 0 |
| t1-C1 | 12.6 | 2/2/2 | **18.6** | 19 | 26 | 2.63 | 0 |
| t1-C2 | 12.6 | 2/2/2 | **18.6** | 19 | 16 | 1.98 | 0 |
| t1-C3 | 12.6 | 2/2/2 | **18.6** | 19 | 16 | 2.44 | 0 |
| t2-A1 | 14 | 2/2/2 | **20** | 20 | 31 | 0.81 | 0 |
| t2-A2 | 14 | 2/2/2 | **20** | 20 | 27 | 0.76 | 0 |
| t2-A3 | 14 | 2/2/2 | **20** | 20 | 19 | 0.69 | 0 |
| t2-B1 | 14 | 2/2/2 | **20** | 20 | 3 | 0.49 | 0 |
| t2-B2 | 14 | 2/2/2 | **20** | 20 | 5 | 0.57 | 0 |
| t2-B3 | 11 | 2/2/1 | **16** | 16 | 8 | 0.61 | 0 |
| t2-C1 | 11 | 2/2/2 | **17** | 17 | 2 | 0.41 | 0 |
| t2-C2 | 14 | 2/2/2 | **20** | 20 | 2 | 0.44 | 0 |
| t2-C3 | 14 | 2/2/2 | **20** | 20 | 2 | 0.44 | 0 |
