export function aimPopoverOrigin(popover: HTMLElement, anchor: Element): void {
  const p = unscaledBox(popover);
  // A popover already gone, with no exit to show, has no box to aim.
  if (!p) return;
  const a = anchor.getBoundingClientRect();
  const y = p.top + p.bottom < a.top + a.bottom ? 'bottom' : 'top';
  const x = Math.abs(p.right - a.right) < Math.abs(p.left - a.left) ? 'right' : 'left';
  popover.style.setProperty('--_origin', `${x} ${y}`);
}

export function aimTooltipOrigin(tooltip: HTMLElement, anchor: Element): void {
  const t = unscaledBox(tooltip);
  if (!t) return;
  const a = anchor.getBoundingClientRect();
  const y = t.top + t.bottom < a.top + a.bottom ? 'bottom' : 'top';
  tooltip.style.setProperty('--_origin', `center ${y}`);
}

function unscaledBox(el: HTMLElement): { top: number; right: number; bottom: number; left: number } | null {
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  const style = getComputedStyle(el);
  const [sx = 1, sy = sx] = style.scale === 'none' ? [] : style.scale.split(' ').map(Number);
  const [ox = 0, oy = 0] = style.transformOrigin.split(' ').map(parseFloat);
  // A scale it can't read or undo leaves the box as drawn.
  if (![sx, sy, ox, oy].every(Number.isFinite) || !sx || !sy) return r;
  const left = r.left - ox * (1 - sx);
  const top = r.top - oy * (1 - sy);
  return { top, right: left + r.width / sx, bottom: top + r.height / sy, left };
}

export function anchorNamed(popover: Element, name: string): HTMLElement | null {
  if (!name) return null;
  const root = popover.getRootNode() as Document | ShadowRoot;
  if (!root.querySelectorAll) return null;
  const named = root.querySelectorAll<HTMLElement>('[style*="anchor-name"]');
  for (let i = named.length - 1; i >= 0; i--) {
    const el = named[i]!;
    if (el.style.getPropertyValue('anchor-name').split(',').some((part) => part.trim() === name)) return el;
  }
  return null;
}
