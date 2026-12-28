import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { warnOnce } from '../internal/warnOnce.js';

export type FieldControlRole = 'control' | 'picker';

export type FieldControlEntry = {
  node: HTMLElement;
  role: FieldControlRole;
  takesName: boolean;
  toggle?: () => void;
};

export type FieldPicks = 'date' | 'time' | 'dateTime' | 'dateRange';

export type TextEntry = { value: string; maxLength?: number };

export type StepperEntry = {
  step: (direction: 1 | -1) => void;
  inputId: string;
  label: string;
  disabled: boolean;
  atMin: boolean;
  atMax: boolean;
};

export type FieldRegistry = {
  subscribe: (listener: () => void) => () => void;
  setControl: (owner: object, entry: FieldControlEntry | null) => void;
  hasControl: () => boolean;
  namedBy: (except?: object) => boolean;
  focusTarget: () => HTMLElement | null;
  toggleFor: (node: Element | null | undefined) => (() => void) | undefined;
  addChild: (child: FieldRegistry) => () => void;
  addCounter: () => () => void;
  hasCounter: () => boolean;
  publishText: (owner: object, entry: TextEntry | null) => void;
  text: () => TextEntry | null;
  seedText: (entry: TextEntry) => void;
  serverText: () => TextEntry | null;
  publishStepper: (owner: object, entry: StepperEntry) => boolean;
  withdrawStepper: (owner: object) => void;
  stepper: () => StepperEntry | null;
  publishPicks: (owner: object, picks: FieldPicks | null) => void;
  picks: () => FieldPicks | null;
  seedPicks: (picks: FieldPicks) => void;
  serverPicks: () => FieldPicks | null;
  onPick: (listener: () => void) => () => void;
  picked: () => void;
  onEditableChange: (listener: () => void) => () => void;
  editableChanged: () => void;
  lastPicker: () => HTMLElement | null;
  addValueInput: (input: HTMLInputElement) => () => void;
  firstValueInput: () => HTMLInputElement | null;
};

// Insertion order is mount order, so the last entry is the one that mounted last.
function lastEntry<T>(entries: Map<object, T>): T | null {
  let last: T | null = null;
  for (const entry of entries.values()) last = entry;
  return last;
}

const sameText = (a: TextEntry | null, b: TextEntry) => a !== null && a.value === b.value && a.maxLength === b.maxLength;

// One per Field.Root. Its methods live on the prototype and each collection is made on first use, so a
// field pays only for the parts it holds, however many kinds of part the registry serves.
class Store implements FieldRegistry {
  private listeners?: Set<() => void>;
  // Insertion order is mount order: a control that attaches again moves to the end.
  private controls?: Map<object, FieldControlEntry>;
  private valueInputs?: Set<HTMLInputElement>;
  private counters = 0;
  // Insertion order is mount order: the last entry is the one counted.
  private texts?: Map<object, TextEntry>;
  private children?: Set<FieldRegistry>;
  private seed: TextEntry | null = null;
  // Whether a text was ever committed: from then on, render seeds nothing.
  private committed = false;
  private stepperEntry: { owner: object; entry: StepperEntry } | null = null;
  private pickEntries?: Map<object, FieldPicks>;
  private pickSeed: FieldPicks | null = null;
  private picksCommitted = false;
  private pickListeners?: Set<() => void>;
  private editableListeners?: Set<() => void>;

  // An own property, so useSyncExternalStore can take it unbound.
  readonly subscribe = (listener: () => void) => {
    (this.listeners ??= new Set()).add(listener);
    return () => {
      this.listeners!.delete(listener);
    };
  };

  private notify() {
    if (this.listeners) for (const listener of this.listeners) listener();
  }

  setControl(owner: object, entry: FieldControlEntry | null) {
    const controls = (this.controls ??= new Map());
    const prev = controls.get(owner);
    if (!entry) {
      if (!prev) return;
      controls.delete(owner);
    } else if (prev?.node === entry.node) {
      if (prev.role === entry.role && prev.takesName === entry.takesName && prev.toggle === entry.toggle) return;
      controls.set(owner, entry);
    } else {
      controls.delete(owner);
      controls.set(owner, entry);
    }
    this.notify();
  }

  hasControl() {
    return this.controls ? [...this.controls.values()].some((entry) => entry.role === 'control') : false;
  }

  namedBy(except?: object) {
    return this.controls ? [...this.controls].some(([owner, entry]) => owner !== except && entry.takesName) : false;
  }

  focusTarget() {
    return this.lastOf('control') ?? this.lastOf('picker');
  }

  toggleFor(node: Element | null | undefined): (() => void) | undefined {
    if (!node) return undefined;
    if (this.controls) for (const entry of this.controls.values()) if (entry.node === node) return entry.toggle;
    if (this.children)
      for (const child of this.children) {
        const toggle = child.toggleFor(node);
        if (toggle) return toggle;
      }
    return undefined;
  }

  addChild(child: FieldRegistry) {
    const children = (this.children ??= new Set());
    children.add(child);
    return () => {
      children.delete(child);
    };
  }

  addCounter() {
    this.counters += 1;
    this.notify();
    return () => {
      this.counters -= 1;
      this.notify();
    };
  }

  hasCounter() {
    return this.counters > 0;
  }

  publishText(owner: object, entry: TextEntry | null) {
    if (!entry) {
      if (!this.texts?.delete(owner)) return;
    } else {
      const texts = (this.texts ??= new Map());
      const prev = texts.get(owner) ?? null;
      if (prev && sameText(prev, entry)) return;
      // The seed the server rendered with, when it matches, so hydration's markup stays the same object.
      texts.set(owner, sameText(this.seed, entry) ? this.seed! : entry);
      this.committed = true;
    }
    this.seed = null;
    this.notify();
  }

  text() {
    return this.texts ? lastEntry(this.texts) : null;
  }

  seedText(entry: TextEntry) {
    if (this.committed || sameText(this.seed, entry)) return;
    this.seed = entry;
  }

  serverText() {
    return this.text() ?? this.seed;
  }

  publishStepper(owner: object, entry: StepperEntry) {
    const stepper = this.stepperEntry;
    const replaced = stepper !== null && stepper.owner !== owner;
    if (stepper?.owner === owner && stepper.entry === entry) return false;
    this.stepperEntry = { owner, entry };
    this.notify();
    return replaced;
  }

  withdrawStepper(owner: object) {
    if (this.stepperEntry?.owner !== owner) return;
    this.stepperEntry = null;
    this.notify();
  }

  stepper() {
    return this.stepperEntry?.entry ?? null;
  }

  publishPicks(owner: object, entry: FieldPicks | null) {
    if (!entry) {
      if (!this.pickEntries?.delete(owner)) return;
    } else {
      const picks = (this.pickEntries ??= new Map());
      if (picks.get(owner) === entry) return;
      picks.set(owner, entry);
      this.picksCommitted = true;
    }
    this.pickSeed = null;
    this.notify();
  }

  picks() {
    return this.pickEntries ? lastEntry(this.pickEntries) : null;
  }

  seedPicks(entry: FieldPicks) {
    if (!this.picksCommitted) this.pickSeed = entry;
  }

  serverPicks() {
    return this.picks() ?? this.pickSeed;
  }

  onPick(listener: () => void) {
    const listeners = (this.pickListeners ??= new Set());
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  picked() {
    if (this.pickListeners) for (const listener of [...this.pickListeners]) listener();
  }

  onEditableChange(listener: () => void) {
    const listeners = (this.editableListeners ??= new Set());
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  editableChanged() {
    if (this.editableListeners) for (const listener of [...this.editableListeners]) listener();
  }

  lastPicker() {
    return this.lastOf('picker');
  }

  private lastOf(role: FieldControlRole): HTMLElement | null {
    let found: HTMLElement | null = null;
    if (this.controls) for (const entry of this.controls.values()) if (entry.role === role) found = entry.node;
    return found;
  }

  addValueInput(input: HTMLInputElement) {
    const inputs = (this.valueInputs ??= new Set());
    inputs.add(input);
    return () => {
      inputs.delete(input);
    };
  }

  firstValueInput() {
    let first: HTMLInputElement | null = null;
    if (this.valueInputs)
      for (const input of this.valueInputs) {
        if (!input.isConnected) continue;
        if (!first || first.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_PRECEDING) first = input;
      }
    return first;
  }
}

export function createFieldRegistry(): FieldRegistry {
  return new Store();
}

export function useRegistryValue<T>(
  registry: FieldRegistry,
  read: (registry: FieldRegistry) => T,
  server: (registry: FieldRegistry) => T,
): T {
  return useSyncExternalStore(
    registry.subscribe,
    () => read(registry),
    () => server(registry),
  );
}

export const hasControl = (registry: FieldRegistry) => registry.hasControl();
export const hasCounter = (registry: FieldRegistry) => registry.hasCounter();
export const readStepper = (registry: FieldRegistry) => registry.stepper();
export const serverNo = () => false;

export const readPicks = (registry: FieldRegistry) => registry.picks();
export const readServerPicks = (registry: FieldRegistry) => registry.serverPicks();

export function usePublishPicks(registry: FieldRegistry, entry: FieldPicks): void {
  const [owner] = useState(() => ({}));
  registry.seedPicks(entry);
  useLayoutEffect(() => registry.publishPicks(owner, entry), [registry, owner, entry]);
  useLayoutEffect(() => () => registry.publishPicks(owner, null), [registry, owner]);
}

export function usePublishStepper(registry: FieldRegistry, entry: StepperEntry): void {
  const [owner] = useState(() => ({}));
  useLayoutEffect(() => {
    if (registry.publishStepper(owner, entry)) {
      warnOnce('number-input-twice', 'Field.Root holds more than one Field.NumberInput, so Field.Increment and Field.Decrement step only the last one. Give each its own Field.Root.');
    }
  }, [registry, owner, entry]);
  useLayoutEffect(() => () => registry.withdrawStepper(owner), [registry, owner]);
}
