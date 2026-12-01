/// <reference lib="esnext.temporal" preserve="true" />
// A fixture for scripts/temporal-exports.test.ts: each export is one taint rule's case.

// A typed object's member: its type declares `run`, and its code is in the object.
type Runner = { run(): string };
const runner: Runner = { run: () => Temporal.Now.plainDateISO().toString() };
export function typedMember() {
  return runner.run();
}

// A namespace object: reaching one part doesn't reach its siblings.
function DateInput() {
  return Temporal.Now.plainDateISO().toString();
}
function Icon() {
  return 'icon';
}
export const Field = { DateInput, Icon } as const;
export function iconOnly() {
  return Field.Icon();
}

// A Temporal type in a parameter holds a value, and reads nothing.
export function holdsOnly(value: Temporal.PlainDate) {
  return String(value.day);
}
