import { cssVarName } from './serialize.ts';
import { TAILWIND_THEME_HEADER, byCodePoint, fail, type Layer } from './shared.ts';

export type TailwindToken = {
  path: string;
  type: string;
  layer: Layer;
};

function kebab(path: string): string {
  return path.replaceAll('.', '-');
}

function after(path: string, prefix: string): string | null {
  return path.startsWith(prefix) ? kebab(path.slice(prefix.length)) : null;
}

function tailwindVarName(token: TailwindToken, companyPaths?: ReadonlySet<string>): string | null {
  const isCompany = companyPaths?.has(token.path) ?? false;
  const isFoundation = token.layer === 'core' || token.layer === 'appearance' || token.layer === 'density';
  if (!isFoundation && !isCompany) return null;

  switch (token.type) {
    case 'color':
      return `--color-${after(token.path, 'color.') ?? kebab(token.path)}`;
    case 'dimension': {
      const space = after(token.path, 'space.');
      if (space) return `--spacing-${space}`;
      const radius = after(token.path, 'radius.');
      if (radius) return `--radius-${radius}`;
      const size = after(token.path, 'font.size.');
      if (size) return `--text-${size}`;
      const tracking = after(token.path, 'font.letter-spacing.');
      if (tracking) return `--tracking-${tracking}`;
      return null;
    }
    case 'fontFamily': {
      const family = after(token.path, 'font.family.');
      if (family) return `--font-${family}`;
      return isCompany ? `--font-${kebab(token.path)}` : null;
    }
    case 'fontWeight': {
      const weight = after(token.path, 'font.weight.');
      if (weight) return `--font-weight-${weight}`;
      return isCompany ? `--font-weight-${kebab(token.path)}` : null;
    }
    case 'number': {
      const leading = after(token.path, 'font.leading.');
      return leading ? `--leading-${leading}` : null;
    }
    case 'shadow': {
      const shadow = after(token.path, 'shadow.');
      if (shadow) return `--shadow-${shadow}`;
      return isCompany ? `--shadow-${kebab(token.path)}` : null;
    }
    case 'cubicBezier':
    case 'linearEasing': {
      const easing = after(token.path, 'motion.easing.');
      if (easing) return `--ease-${easing}`;
      return isCompany ? `--ease-${kebab(token.path)}` : null;
    }
    default:
      return null;
  }
}

/**
 * Emits a Tailwind CSS v4 `@theme inline` block mapping Todae's foundation
 * tokens (`core`, `appearance`, `density`) and company-added tokens in
 * `companyPaths` to their `--todae-*` custom properties, so utilities follow
 * `data-appearance` and `data-density`.
 */
export function emitTailwindTheme(tokens: readonly TailwindToken[], companyPaths?: ReadonlySet<string>): string {
  const mapped = new Map<string, { path: string; cssVar: string }>();
  for (const token of tokens) {
    const twVar = tailwindVarName(token, companyPaths);
    if (twVar === null) continue;
    const existing = mapped.get(twVar);
    if (existing) {
      if (existing.path !== token.path) {
        fail(
          `Tailwind theme variable "${twVar}" is produced by both "${existing.path}" and "${token.path}". Rename one token so each maps to a distinct Tailwind variable.`,
        );
      }
      continue;
    }
    mapped.set(twVar, { path: token.path, cssVar: cssVarName(token.path) });
  }
  const lines = [...mapped.entries()]
    .sort(([left], [right]) => byCodePoint(left, right))
    .map(([twVar, { cssVar }]) => `  ${twVar}: var(${cssVar});`);
  return `${TAILWIND_THEME_HEADER}\n@theme inline {\n${lines.join('\n')}\n}\n`;
}
