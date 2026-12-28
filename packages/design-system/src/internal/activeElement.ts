export function activeIn(el: Element): Element | null {
  const node = el.getRootNode();
  return node instanceof Document || node instanceof ShadowRoot ? node.activeElement : null;
}

function deepActive(doc: Document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

export function focusLost(doc: Document): boolean {
  const active = deepActive(doc);
  return !active || !active.isConnected || active === doc.body;
}
