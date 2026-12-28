export function blurBeforeCleanup(): void {
  for (const input of document.querySelectorAll<HTMLInputElement>('input[data-todae-value-input]')) {
    if (!input.disabled) input.focus();
  }
  const active = document.activeElement;
  // Not the body: blurring it can take focus from the whole frame, and the next test's keys with it.
  if (active instanceof HTMLElement && active !== document.body) active.blur();
}
