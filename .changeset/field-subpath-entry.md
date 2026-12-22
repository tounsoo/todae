---
'@tounsoo/todae': patch
---

Added the `@tounsoo/todae/field` subpath entry so `import * as Field from '@tounsoo/todae/field'` tree-shakes unused `Field` controls while keeping the same `Field.*` JSX.
