---
when: Any change on todae that touches a design token, the token source in packages/design-system/tokens, or the generated token files.
---

### Tokens

1. Ask before you edit anything under `packages/design-system/tokens/`: adding, removing, renaming or retyping a token, and changing its value, all need Ben's approval in his own message.
2. The checks that fail on a token change name their fix (`pnpm tokens:check`, `pnpm tokens:api:check`, the changeset check). The Token consumers job does not fail: read its summary on the pull request and check each component it lists yourself.
