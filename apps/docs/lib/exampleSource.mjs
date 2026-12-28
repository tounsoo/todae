// Plain JavaScript: next.config.mjs, its MDX plugin and its webpack loader load it before TypeScript is compiled.

export function exampleSource(text) {
  return text.replace(/^'use client';\n+/, '').trimEnd();
}
