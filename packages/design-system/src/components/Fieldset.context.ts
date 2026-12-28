import { createContext, useContext } from 'react';

export type FieldsetContextValue = {
  disabled: boolean;
  invalid: boolean;
  errorId?: string;
};

const NONE: FieldsetContextValue = { disabled: false, invalid: false };

export const FieldsetContext = /* @__PURE__ */ createContext<FieldsetContextValue>(NONE);

export const FieldsetLegendContext = /* @__PURE__ */ createContext<FieldsetContextValue>(NONE);

export function useFieldsetState(own: { disabled?: boolean; invalid?: boolean }): FieldsetContextValue {
  const fieldset = useContext(FieldsetContext);
  const invalid = own.invalid ?? fieldset.invalid;
  return {
    disabled: Boolean(own.disabled) || fieldset.disabled,
    invalid,
    // A control that opted out of invalid is not described by the error either.
    errorId: invalid ? fieldset.errorId : undefined,
  };
}
