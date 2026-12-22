/**
 * Points `popover`'s transform origin at the corner of `anchor` it opened
 * from, so its open scale grows out of its trigger: the bottom when it sits
 * above the anchor, and the edge it lines up with. Physical, as
 * `transform-origin` is. Call it once the popover shows. It compares the box
 * the popover lays out in, with any scale under way taken back out: scaled
 * toward its default left top origin, a popover lined up with its trigger's
 * right edge and about as wide as it would measure closer on the left and
 * grow from the wrong side. That is every such popover in right-to-left
 * text, and one that flipped to the other side in left-to-right text.
 */
export function aimPopoverOrigin(popover: HTMLElement, anchor: Element): void {
  const p = unscaledBox(popover);
  // A popover already gone, with no exit to show, has no box to aim.
  if (!p) return;
  const a = anchor.getBoundingClientRect();
  const y = p.top + p.bottom < a.top + a.bottom ? 'bottom' : 'top';
  const x = Math.abs(p.right - a.right) < Math.abs(p.left - a.left) ? 'right' : 'left';
  popover.style.setProperty('--_origin', `${x} ${y}`);
}

/**
 * Points `tooltip`'s transform origin at the center of the edge facing
 * `anchor`, so a cold-open scale grows out of its trigger: `center bottom`
 * when the tip sits above the anchor (default) and `center top` when flipped
 * below it. Physical, as `transform-origin` is. Uses `unscaledBox` so an
 * in-flight scale never biases the measurement.
 */
export function aimTooltipOrigin(tooltip: HTMLElement, anchor: Element): void {
  const t = unscaledBox(tooltip);
  if (!t) return;
  const a = anchor.getBoundingClientRect();
  const y = t.top + t.bottom < a.top + a.bottom ? 'bottom' : 'top';
  tooltip.style.setProperty('--_origin', `center ${y}`);
}

/**
 * `el`'s border box in the viewport before its `scale`: the rendered box
 * grown back about its transform origin, whose computed value is in pixels
 * from the box's own corner. Null when it has no box.
 */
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

/**
 * The element `popover` was placed by when it was placed by `name`, such as
 * a word a list of suggestions sits by: the last one in its tree whose own
 * inline `anchor-name` list holds `name`, as CSS picks the last. A name set
 * from a stylesheet is not found, and the popover keeps its default origin.
 */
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
