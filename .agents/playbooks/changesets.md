---
when: A todae pull request that changes what @tounsoo/todae ships, or that trips the changeset check.
---

### Changesets

[Changesets](../../CONTRIBUTING.md#changesets) says when a change needs one and how to word it. `pnpm changeset` alone asks questions in a terminal, so write it with `pnpm changeset --patch @tounsoo/todae -m "…"`, or `--minor` for a breaking change. Never `--major`.
