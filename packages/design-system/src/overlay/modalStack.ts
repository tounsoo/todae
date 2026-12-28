const open: HTMLDialogElement[] = [];
const listeners = /* @__PURE__ */ new Set<(reshown: boolean) => void>();
// When each element was last shown, as a running count.
const shownAt = /* @__PURE__ */ new WeakMap<HTMLDialogElement, number>();
let shows = 0;
// One observer for every element, as its records come in the order the
// changes happened, also across elements. Elements stay observed, so their
// shows keep being counted.
let observer: MutationObserver | undefined;
const watchers = /* @__PURE__ */ new Map<HTMLDialogElement, Set<(shown: boolean) => void>>();

function notify(reshown = false): void {
  for (const listener of [...listeners]) listener(reshown);
}

function byShown(a: HTMLDialogElement, b: HTMLDialogElement): number {
  return (shownAt.get(a) ?? 0) - (shownAt.get(b) ?? 0);
}

function deliver(records: MutationRecord[]): void {
  const touched = new Map<HTMLDialogElement, boolean>();
  for (const record of records) {
    const el = record.target as HTMLDialogElement;
    // The open attribute was added: shown, counted in the order it happened.
    const added = record.oldValue === null;
    if (added) shownAt.set(el, ++shows);
    touched.set(el, Boolean(touched.get(el)) || added);
  }
  for (const [el, added] of touched) for (const watcher of [...(watchers.get(el) ?? [])]) watcher(added && el.open);
}

export function watchOpen(el: HTMLDialogElement, watcher: (shown: boolean) => void): () => void {
  observer ??= new MutationObserver(deliver);
  observer.observe(el, { attributes: true, attributeFilter: ['open'], attributeOldValue: true });
  const own = watchers.get(el) ?? new Set();
  own.add(watcher);
  watchers.set(el, own);
  return () => {
    own.delete(watcher);
    if (!own.size && watchers.get(el) === own) watchers.delete(el);
  };
}

export function flushOpens(): void {
  if (observer) deliver(observer.takeRecords());
}

export function pushModal(el: HTMLDialogElement, reshown = false): void {
  const index = open.indexOf(el);
  if (index !== -1 && !reshown) return;
  if (index !== -1) open.splice(index, 1);
  if (!shownAt.has(el)) shownAt.set(el, ++shows);
  open.push(el);
  open.sort(byShown);
  notify(reshown);
}

export function dropModal(el: HTMLDialogElement): void {
  const index = open.indexOf(el);
  if (index === -1) return;
  open.splice(index, 1);
  notify();
}

export function subscribeModals(listener: (reshown: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let modalPseudo: boolean | undefined;

export function isModal(dialog: Element): boolean {
  // An engine without :modal, such as jsdom, falls back to aria-modal. Asked
  // once, not tried: jsdom takes :modal, then recurses until its call stack
  // overflows, which takes most of a second each time.
  modalPseudo ??= typeof CSS !== 'undefined' && CSS.supports?.('selector(:modal)') === true;
  if (modalPseudo && dialog.matches(':modal')) return true;
  return dialog.getAttribute('aria-modal') === 'true';
}

export function frontModal(skip?: (el: HTMLDialogElement) => boolean): HTMLDialogElement | null {
  for (let i = open.length - 1; i >= 0; i--) {
    const el = open[i]!;
    if (el.isConnected && el.open && !skip?.(el)) return el;
  }
  return null;
}

export function heldModals(): readonly HTMLDialogElement[] {
  return open;
}
