import type { SVGProps } from 'react';

export const BRAND_VIEWBOX = '0 -3 96 96';

const BLOCKS = [
  [17, 28, 4, 42],
  [33, 28, 4, 42],
  [59, 28, 4, 42],
  [75, 28, 4, 42],
  [10, 70, 76, 9],
  [40, 79, 16, 5],
] as const;

const ROOF = 'M3 27C22 34 74 34 93 27C86 26 80 22 77 15L79 11Q48 15 17 11L19 15C16 22 10 26 3 27Z';

const RIDGE = 'M24 16Q48 19 72 16';
export const RIDGE_MIN_SIZE = 26;

type BrandMarkProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'viewBox' | 'width' | 'height'> & {
  size: number;
  color?: string;
  background?: string;
};

export function BrandMark({ size, color = 'currentColor', background, ...props }: BrandMarkProps) {
  return (
    <svg width={size} height={size} viewBox={BRAND_VIEWBOX} fill={color} {...props}>
      {BLOCKS.map(([x, y, width, height]) => (
        <rect key={`${x},${y}`} x={x} y={y} width={width} height={height} />
      ))}
      <path d={ROOF} />
      {background && size >= RIDGE_MIN_SIZE && <path d={RIDGE} fill="none" stroke={background} strokeWidth={1.8} />}
    </svg>
  );
}

export function faviconSvg({ light, dark }: { light: string; dark: string }): string {
  const blocks = BLOCKS.map(([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_VIEWBOX}">` +
    `<style>*{fill:${light}}@media (prefers-color-scheme:dark){*{fill:${dark}}}</style>` +
    `${blocks}<path d="${ROOF}"/></svg>`
  );
}
