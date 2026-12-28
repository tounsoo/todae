type ImeKeyEvent = { key: string; keyCode: number } & ({ isComposing: boolean } | { nativeEvent: { isComposing: boolean } });

const ENTER: readonly string[] = ['Enter'];

export function isImeKeyEvent(event: ImeKeyEvent, commitKeys: readonly string[] = ENTER): boolean {
  const composing = 'nativeEvent' in event ? event.nativeEvent.isComposing : event.isComposing;
  return composing || event.key === 'Process' || (event.keyCode === 229 && commitKeys.includes(event.key));
}
