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

function kebabAfter(path: string, prefix: string): string | null {
  return path.startsWith(prefix) ? kebab(path.slice(prefix.length)) : null;
}

function prefixedVar(path: string, stripPrefix: string, twPrefix: string, isCompany: boolean): string | null {
  const rest = kebabAfter(path, stripPrefix);
  if (rest) return `${twPrefix}${rest}`;
  return isCompany ? `${twPrefix}${kebab(path)}` : null;
}

function tailwindVarName(token: TailwindToken, companyPaths?: ReadonlySet<string>): string | null {
  const isCompany = companyPaths?.has(token.path) ?? false;
  const isFoundation = token.layer === 'core' || token.layer === 'appearance' || token.layer === 'density';
  if (!isFoundation && !isCompany) return null;

  switch (token.type) {
    case 'color':
      if (!isCompany && token.layer !== 'appearance') return null;
      return `--color-${kebabAfter(token.path, 'color.') ?? kebab(token.path)}`;
    case 'dimension': {
      const space = kebabAfter(token.path, 'space.');
      if (space) return isCompany || token.layer === 'density' ? `--spacing-${space}` : null;
      const radius = kebabAfter(token.path, 'radius.');
      if (radius) return `--radius-${radius}`;
      const size = kebabAfter(token.path, 'font.size.');
      if (size) return `--text-${size}`;
      const tracking = kebabAfter(token.path, 'font.letter-spacing.');
      if (tracking) return `--tracking-${tracking}`;
      return null;
    }
    case 'fontFamily':
      return prefixedVar(token.path, 'font.family.', '--font-', isCompany);
    case 'fontWeight':
      return prefixedVar(token.path, 'font.weight.', '--font-weight-', isCompany);
    case 'number': {
      const leading = kebabAfter(token.path, 'font.leading.');
      return leading ? `--leading-${leading}` : null;
    }
    case 'shadow':
      return prefixedVar(token.path, 'shadow.', '--shadow-', isCompany);
    case 'cubicBezier':
    case 'linearEasing':
      return prefixedVar(token.path, 'motion.easing.', '--ease-', isCompany);
    default:
      return null;
  }
}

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
