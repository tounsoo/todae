import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import eslintComments from '@eslint-community/eslint-plugin-eslint-comments';
import todae from './eslint/todae.mjs';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/.next/**', '**/.vercel/**', '**/.wrangler/**', '**/.cloudflare/**', '**/node_modules/**', '**/*.generated.*', 'apps/docs/next-env.d.ts', 'examples/ssr-smoke/next-env.d.ts', '.cursor/**', '.claude/**', '**/graft/**', '**/.graft/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks, 'eslint-comments': eslintComments, todae },
    rules: {
      'todae/private-api-jsdoc': 'error',
      // The classic hook rules. The React Compiler rules in the plugin's
      // recommended preset flag the latest-value ref pattern used across the
      // overlays, so they stay off until that pattern is reworked.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'eslint-comments/require-description': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/design-system/src/**/*.{ts,tsx}'],
    ignores: ['packages/design-system/src/**/*.test.ts', 'packages/design-system/src/**/*.test.tsx'],
    plugins: { todae },
    rules: {
      'todae/use-client-placement': 'error',
      'todae/focus-without-scroll': 'error',
      'todae/no-hidden-type': 'error',
      'todae/prop-naming': 'error',
      'todae/dev-only-diagnostics': 'error',
      // A native scrollbar over a scroller's edge took the pointer from ScrollEdges' arrows on a Mac (#533, #534),
      // so a pointer that scrolls as it moves over a part goes through src/internal/scrollerParts.ts.
      'todae/scroller-pointer': 'error',
    },
  },
  {
    // Hooks, overlay engines and mention sources sit under the components:
    // they take only types from components/, so no import cycle runs through
    // them. Shared helpers live in internal/.
    files: ['packages/design-system/src/{hooks,overlay,mentions}/**/*.{ts,tsx}'],
    ignores: ['packages/design-system/src/**/*.test.ts', 'packages/design-system/src/**/*.test.tsx'],
    rules: {
      'todae/layer-imports': [
        'error',
        {
          src: 'packages/design-system/src',
          deny: ['components', 'index', 'server'],
          allowTypeImports: true,
          message: 'Only types come from components/. Move shared code to internal/, or an overlay engine to overlay/.',
        },
      ],
    },
  },
  {
    // internal/ is the leaf every layer may import, so it imports nothing else in the package.
    files: ['packages/design-system/src/internal/**/*.{ts,tsx}'],
    ignores: ['packages/design-system/src/**/*.test.ts', 'packages/design-system/src/**/*.test.tsx'],
    rules: {
      'todae/layer-imports': [
        'error',
        { src: 'packages/design-system/src', allow: [], message: 'internal/ imports only React and other internal/ files.' },
      ],
    },
  },
  {
    // Test fixtures poke at loosely typed JSON and mixed element refs.
    files: ['**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // A browser test presses real keys in a real browser. Select all, copy, paste, undo and redo are Meta on
    // macOS and Control elsewhere, so {Control>}a selected nothing on a Mac and 33 tests failed there.
    files: ['**/*.browser.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        // Control with a, c, v, x, y or z, in either case, with Shift held before or after it or not. A shortcut a
        // product binds to Control itself, such as CommandPalette's Control+K, stays Control.
        ...['Literal[value=/(\\{Control>\\}(\\{Shift>\\})?|\\{Shift>\\}\\{Control>\\})[acvxyz]/i]', 'TemplateElement[value.raw=/(\\{Control>\\}(\\{Shift>\\})?|\\{Shift>\\}\\{Control>\\})[acvxyz]/i]'].map((selector) => ({
          selector,
          message:
            'Select all, cut, copy, paste, undo and redo are Meta on macOS. Press {ControlOrMeta>}…{/ControlOrMeta}, which Playwright sends as Meta on macOS and Control elsewhere.',
        })),
      ],
    },
  },
  {
    // An anchored overlay's placement and motion broke in WebKit and Firefox after tests that ran only in
    // Chromium (#525, #529), so its browser tests run and assert in every engine.
    files: ['packages/design-system/src/**/*.browser.test.{ts,tsx}'],
    plugins: { todae },
    rules: { 'todae/anchored-overlay-engines': 'error' },
  },
  {
    // TypeScript already checks undefined names.
    files: ['**/*.{ts,tsx}'],
    rules: { 'no-undef': 'off' },
  },
);
