import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { isImeKeyEvent } from '../internal/ime.js';
import { frontModal, isModal } from './modalStack.js';

type Entry = {
  handle: () => void;
  takes: (target: Element | null) => boolean;
  passesKey: (event: KeyboardEvent) => boolean;
  element: () => Element | null;
  popup: boolean;
  closeRequests: boolean;
};

export function handledInside(event: KeyboardEvent): boolean {
  return event.defaultPrevented;
}

const stack: Entry[] = [];
const watchers = /* @__PURE__ */ new Set<() => void>();
let listening = false;

function innermost(layers: readonly Entry[]): Entry | undefined {
  let top = layers.at(-1);
  while (top !== undefined) {
    const outer = top.element();
    if (!outer) return top;
    let inner: Entry | undefined;
    for (let i = layers.length - 1; i >= 0 && inner === undefined; i--) {
      const el = layers[i]!.element();
      if (el && el !== outer && outer.contains(el)) inner = layers[i];
    }
    if (inner === undefined) return top;
    top = inner;
  }
  return undefined;
}

function contains(outer: Entry, inner: Entry): boolean {
  const el = inner.element();
  return Boolean(el && outer.element()?.contains(el));
}

function select(enabled: readonly Entry[]): Entry | undefined {
  const popups = enabled.filter((entry) => entry.popup && entry.element());
  return innermost(enabled.filter((entry) => entry.popup || popups.every((popup) => contains(popup, entry))));
}

function modalsInFront(target: EventTarget | null): Element[] {
  let node = target instanceof Element ? target.closest('dialog[open]') : null;
  while (node && !isModal(node)) node = node.parentElement?.closest('dialog[open]') ?? null;
  if (node) return [node];
  const front = frontModal();
  if (front) return [front];
  return [...document.querySelectorAll('dialog[open]')].filter(isModal);
}

function inside(scope: Element, entry: Entry): boolean {
  const el = entry.element();
  return Boolean(el && scope.contains(el));
}

function candidates(scope: readonly Element[] | null, target: Element | null, event?: KeyboardEvent): Entry[] {
  return stack.filter(
    (entry) =>
      (scope === null || scope.some((el) => inside(el, entry))) &&
      (event ? !entry.passesKey(event) : entry.closeRequests) &&
      entry.takes(target),
  );
}

function onKeyDown(event: KeyboardEvent) {
  // An Escape that cancels an IME composition, such as a Korean or Japanese
  // word, is the field's, so no layer closes on it.
  if (event.key !== 'Escape' || isImeKeyEvent(event)) return;
  // A layer outside the modal dialog the key was pressed in sits behind it
  // and is inert. Escape belongs to the dialog's own close request.
  const modals = modalsInFront(event.target);
  const target = event.target instanceof Element ? event.target : null;
  const top = select(candidates(modals.length > 0 ? modals : null, target, event));
  if (!top) return;
  event.preventDefault();
  top.handle();
}

export function takeCloseRequest(dialog: Element): boolean {
  const top = select(candidates([dialog], dialog.ownerDocument.activeElement));
  top?.handle();
  return top !== undefined;
}

function subscribe(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

export function useLayerInside(element: Element | null): boolean {
  return useSyncExternalStore(
    subscribe,
    () => element !== null && stack.some((entry) => entry.closeRequests && inside(element, entry)),
    () => false,
  );
}

function push(entry: Entry): () => void {
  stack.push(entry);
  if (!listening) {
    document.addEventListener('keydown', onKeyDown);
    listening = true;
  }
  for (const watcher of [...watchers]) watcher();
  return () => {
    const index = stack.indexOf(entry);
    if (index !== -1) stack.splice(index, 1);
    if (stack.length === 0 && listening) {
      document.removeEventListener('keydown', onKeyDown);
      listening = false;
    }
    for (const watcher of [...watchers]) watcher();
  };
}

export function useEscapeKey(
  active: boolean,
  enabled: boolean | ((target: Element | null) => boolean),
  handler: () => void,
  elementRef: RefObject<Element | null>,
  {
    popup = true,
    closeRequests = true,
    passesKey,
  }: { popup?: boolean; closeRequests?: boolean; passesKey?: (event: KeyboardEvent) => boolean } = {},
): void {
  const latest = useRef({ handler, enabled, passesKey });
  latest.current = { handler, enabled, passesKey };
  // Keyed on `active` only: toggling `enabled` must not move the layer above overlays opened later.
  useEffect(() => {
    if (!active) return;
    return push({
      handle: () => latest.current.handler(),
      takes: (target) => {
        const on = latest.current.enabled;
        return typeof on === 'function' ? on(target) : on;
      },
      passesKey: (event) => latest.current.passesKey?.(event) === true,
      element: () => elementRef.current,
      popup,
      closeRequests,
    });
  }, [active, elementRef, popup, closeRequests]);
}
