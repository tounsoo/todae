---
when: Changing, adding or translating a docs page under apps/docs on todae.
---

### Docs translation

The docs tests fail, naming the fix, when a Korean page or prop description falls behind its English. [`apps/docs/TRANSLATING.md`](../../apps/docs/TRANSLATING.md) has the rules. What no test can check:

1. Write Korean in the polite declarative form (합니다체), with the same headings and blocks as the English, and keep component, prop, hook and token names in English.
2. Stamp with `pnpm --filter docs i18n:stamp ko <slug>` only once the Korean says what the English now says. A stamp records only the English, so never stamp just to make the test pass.
