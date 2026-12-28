import type { ComboboxFilterOptions } from './types.js';

export const defaultFilterOptions: ComboboxFilterOptions = (options, query) => {
  const needle = query.toLowerCase();
  return needle === '' ? options : options.filter((option) => option.label.toLowerCase().includes(needle));
};
