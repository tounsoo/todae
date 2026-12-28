import { apcaContrast, compositeSrgb, type Rgb, type Rgba } from '../color/apca.js';

export const PAINTED_TEXT_MIN = { text: 60, large: 45 } as const;

let context: CanvasRenderingContext2D | null = null;

function toRgba(color: string): Rgba {
  if (!context) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('paintedContrast: no 2D canvas');
    context.globalCompositeOperation = 'copy';
  }
  const ink = context;
  const paint = (start: string) => {
    ink.fillStyle = start;
    ink.fillStyle = color;
    ink.fillRect(0, 0, 1, 1);
    return ink.getImageData(0, 0, 1, 1).data;
  };
  // A canvas keeps its last fill style when it can't parse a color, so a color
  // this engine's canvas can't read would come out as the start color.
  const [r, g, b, a] = paint('#000');
  const [r2, g2, b2] = paint('#fff');
  if (r !== r2 || g !== g2 || b !== b2) throw new Error(`paintedContrast: this browser's canvas can't read the computed color ${color}`);
  return [r! / 255, g! / 255, b! / 255, a! / 255];
}

function backdropOf(el: Element): Rgb | null {
  const layers: Rgba[] = [];
  for (let node: Element | null = el; node; node = node.parentElement) {
    const layer = toRgba(getComputedStyle(node).backgroundColor);
    if (layer[3] === 0) continue;
    if (layer[3] === 1) {
      let painted: Rgb = [layer[0], layer[1], layer[2]];
      for (const top of layers.reverse()) painted = compositeSrgb(top, painted);
      return painted;
    }
    layers.push(layer);
  }
  return null;
}

function faded(el: Element): boolean {
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (Number.parseFloat(getComputedStyle(node).opacity) < 1) return true;
  }
  return false;
}

const DISABLED = ':disabled, [aria-disabled="true"], [data-disabled]';

function paintsText(el: Element): boolean {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el.value.trim() !== '' && !['checkbox', 'radio', 'range', 'color', 'hidden'].includes(el.type);
  }
  return [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
}

function large(style: CSSStyleDeclaration): boolean {
  const size = Number.parseFloat(style.fontSize);
  return size >= 24 || (size >= 18.67 && Number(style.fontWeight) >= 700);
}

function describe(el: Element): string {
  const text = (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : el.textContent ?? '').trim();
  const classes = [...el.classList].map((c) => `.${c}`).join('');
  return `${el.tagName.toLowerCase()}${classes} "${text.slice(0, 30)}"`;
}

export type PaintedContrast = { low: string[]; checked: Element[] };

export function paintedContrast(root: ParentNode = document.body): PaintedContrast {
  const low: string[] = [];
  const checked: Element[] = [];
  for (const el of root.querySelectorAll('*')) {
    if (!paintsText(el) || el.closest(DISABLED)) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const box = el.getBoundingClientRect();
    // Visually hidden text paints nothing a reader sees.
    if (box.width <= 1 || box.height <= 1) continue;
    const style = getComputedStyle(el);
    const ink = toRgba(style.color);
    if (ink[3] === 0 || faded(el)) continue;
    const backdrop = backdropOf(el);
    if (!backdrop) continue;
    checked.push(el);
    const lc = Math.abs(apcaContrast(compositeSrgb(ink, backdrop), backdrop));
    const min = large(style) ? PAINTED_TEXT_MIN.large : PAINTED_TEXT_MIN.text;
    if (lc < min) low.push(`${describe(el)}: Lc ${lc.toFixed(1)}, below ${min}`);
  }
  return { low, checked };
}
