const TYPEAHEAD_RESET_MS = 500;

export type TypeaheadBuffer = { text: string; at: number };

export const emptyTypeahead = (): TypeaheadBuffer => ({ text: '', at: 0 });

export const isTypeaheadKey = (key: string): boolean => [...key].length === 1;

export const typingAhead = (buffer: TypeaheadBuffer, timeStamp: number): boolean =>
  buffer.text !== '' && timeStamp - buffer.at <= TYPEAHEAD_RESET_MS;

export function findTypeahead(
  buffer: TypeaheadBuffer,
  key: string,
  timeStamp: number,
  count: number,
  text: (index: number) => string,
  index: number,
  after: number,
): number {
  buffer.text = timeStamp - buffer.at > TYPEAHEAD_RESET_MS ? key : buffer.text + key;
  buffer.at = timeStamp;
  const query = buffer.text.toLowerCase();
  const chars = [...query];
  const cycling = chars.every((char) => char === chars[0]);
  const needle = cycling ? (chars[0] ?? query) : query;
  const start = cycling || index < 0 ? after : index;
  for (let step = 0; step < count; step++) {
    const at = (start + step) % count;
    if (text(at).startsWith(needle)) return at;
  }
  buffer.text = '';
  return -1;
}
