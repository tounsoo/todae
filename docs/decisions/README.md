# Decisions

These files record dated decisions. Design-system rules stay in [ARCHITECTURE.md](../../ARCHITECTURE.md). A pull request that changes a decision or a spec edits the file here in the same pull request.

A decision whose Status starts with Active or Partly superseded is live. `pnpm check:self` fails when a live decision names a repo path that does not exist, or when this index lists a different status than the file. Strike a dead path (`~~...~~`) or rewrite it when a later decision removes it.

Copy [template.md](template.md) for a new decision. Name it `NNNN-short-slug.md` and use the next number. The newest number is first.

- [0020. Agent text stays only where a check cannot do its job](0020-agent-text-earns-its-place.md). Active, 2026-12-05.
- [0019. Day content and option details are part of the accessible name](0019-label-in-name-for-day-content-and-option-details.md). Active, 2026-11-27.
- [0018. Threads use Matt Pocock's skills in T3 Code, not pstack](0018-drop-pstack-for-matt-skills.md). Active, 2026-11-25.
- [0017. The base theme ships a critical Button variant](0017-critical-button-variant.md). Active, 2026-11-20.
- [0016. Shared agent rules live in the home repo](0016-shared-agent-rules-live-in-home.md). Partly superseded, 2026-11-16.
- [0015. Threads read a pinned pstack copy that a weekly workflow updates](0015-pinned-pstack-copy.md). Superseded, 2026-11-25.
- [0014. Typed inputs are Field parts, and pickers are composed](0014-typed-inputs-and-field-picker.md). Active, 2026-11-09.
- [0013. Motion comes from role and component tokens](0013-motion.md). Active, 2026-11-07.
- [0012. The docs build in GitHub Actions and deploy prebuilt to Vercel](0012-docs-build-in-github.md). Active, 2026-11-07.
- [0011. Performance is measured by an on-demand benchmark](0011-on-demand-benchmark.md). Active, 2026-11-06.
- [0010. The pixel screenshot baselines are removed](0010-pixel-baselines-removed.md). Active, 2026-11-04.
- [0009. Each docs example is one file, shown as its own code](0009-docs-example-files.md). Active, 2026-11-03.
- [0008. The bundle size check is removed](0008-bundle-size-check-removed.md). Active, 2026-11-02.
- [0007. Claude verifies with its own skill, and pull requests use a template](0007-claude-verify-and-pr-template.md). Partly superseded, 2026-11-02.
- [0006. Claude threads install pstack at thread start](0006-claude-threads-install-pstack.md). Superseded, 2026-11-25.
- [0005. Docs changes are checked with the verify procedure](0005-verify-procedure.md). Partly superseded, 2026-11-01.
- [0004. The bundle size budget is a tripwire](0004-size-budget-tripwire.md). Superseded, 2026-11-02.
- [0003. Separate font-size tokens for text and prose](0003-text-vs-prose-font-sizes.md). Active, 2026-10-25.
- [0002. 0.5.0 shipped; hold the M4 / 1.0 path until feedback](0002-hold-m4-1-0-after-0-5-0.md). Partly superseded, 2026-10-25.
- [0001. New coding goes to one plain cloud agent per PR](0001-per-pr-cloud-agents.md). Superseded, 2026-11-25.
