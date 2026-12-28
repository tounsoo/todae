import { createContext, useContext } from 'react';

export const PickContext = /* @__PURE__ */ createContext<((complete: boolean) => void) | null>(null);

export const usePicked = () => useContext(PickContext);

export const PICKER_FOCUS = '[data-todae-calendar-cell][tabindex="0"], [role="listbox"]';
