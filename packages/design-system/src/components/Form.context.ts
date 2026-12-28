import { createContext, useContext, useLayoutEffect, type RefObject } from 'react';
import type { FormFieldError, ValidityCarrier } from './validity.js';

/** Errors you found, keyed by a control's `name`, such as a server's reply. */
export type FormErrors = Readonly<Record<string, string>>;

export type Dismissal = ReadonlyMap<string, string>;

export type Reading = {
  carrier: ValidityCarrier;
  name: string;
  native: FormFieldError | null;
  label: string;
  id: string;
  disabled: boolean;
};

export type SummaryEntry = {
  scopeId: string;
  error: FormFieldError;
  reading: Reading;
};

export type FormContextValue = {
  attempt: number;
  epoch: number;
  errors: FormErrors | undefined;
  dismissal: Dismissal;
  failed: readonly SummaryEntry[];
  formRef: RefObject<HTMLFormElement | null>;
  summaryRef: RefObject<HTMLElement | null>;
  refresh: () => void;
  edited: (names: readonly string[]) => void;
};

export const FormContext = /* @__PURE__ */ createContext<FormContextValue | null>(null);

export type ValidationScopeValue = {
  id: string;
  error: FormFieldError | null;
  revalidate: () => void;
  touch: () => void;
  registerMessage: () => () => void;
};

export const ValidationScopeContext = /* @__PURE__ */ createContext<ValidationScopeValue | null>(null);

export function useRevalidate(): void {
  const scope = useContext(ValidationScopeContext);
  const revalidate = scope?.revalidate;
  useLayoutEffect(() => revalidate?.());
}
