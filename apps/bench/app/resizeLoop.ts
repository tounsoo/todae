export function isResizeLoop(message: unknown): boolean {
  return typeof message === 'string' && message.startsWith('ResizeObserver loop');
}
