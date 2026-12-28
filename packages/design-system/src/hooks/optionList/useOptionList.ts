import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OptionListOptionProps } from '../../components/OptionList.js';
import { optionDomId } from '../../internal/optionDomId.js';
import { warnOnce } from '../../internal/warnOnce.js';
import { defaultFilterOptions } from './filter.js';
import { createAsyncGate, type AsyncLoad } from './load.js';
import type { ComboboxFilterOptions, ComboboxOption } from './types.js';

export type OptionListConfig = {
  listboxId: string;
  options?: readonly ComboboxOption[];
  loadOptions?: AsyncLoad;
  loadKey?: string | number;
  query: string | null;
  filterOptions?: ComboboxFilterOptions;
  scope?: string;
  canPick?: (option: ComboboxOption) => boolean;
  trailing?: (options: readonly ComboboxOption[]) => string | null;
  preferred?: string | null;
};

export type OptionListMove = 1 | -1 | 'first' | 'last';

export type OptionList = {
  options: readonly ComboboxOption[];
  trailing: string | null;
  enabledValues: readonly string[];
  listIsCurrent: boolean;
  loading: boolean;
  error: unknown | null;
  isEmpty: boolean;
  retry: () => void;
  reset: () => void;
  activeValue: string | null;
  activeId: string | null;
  highlight: (value: string | null) => void;
  move: (to: OptionListMove) => void;
  listboxProps: {
    id: string;
    activeValue: string | null;
    onActiveValueChange: (value: string | null) => void;
    tabIndex: -1;
  };
  getOptionProps: (option: ComboboxOption) => OptionListOptionProps;
};

type Loaded = {
  scope: string;
  query: string;
  key: string | number | undefined;
  run: number;
  options: readonly ComboboxOption[];
  error: unknown | null;
  pending: boolean;
};

const EMPTY: readonly ComboboxOption[] = [];

export function useOptionList(config: OptionListConfig): OptionList {
  const { listboxId, loadKey, canPick, preferred = null } = config;
  const query = config.query === null ? null : config.query.trim();
  const scope = config.scope ?? '';
  const filterOptions = config.filterOptions ?? defaultFilterOptions;
  const hasLoader = Boolean(config.loadOptions);
  if (process.env.NODE_ENV !== 'production' && hasLoader && config.filterOptions !== undefined) {
    warnOnce(
      'option-list-filter-with-loader',
      'todae: filterOptions is ignored while loadOptions is set. The rows show as the loader returns them, so match the query in the loader.',
    );
  }
  const [gate] = useState(createAsyncGate);
  // Bumped by retry and reset, so the same query loads again.
  const [run, setRun] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // The chosen row, and the query it was chosen under.
  const [active, setActive] = useState<{ scope: string; query: string | null; value: string } | null>(null);

  // The loader is read when a load starts, so an inline function loads once per query.
  const loader = useRef(config.loadOptions);
  loader.current = config.loadOptions;

  useEffect(() => {
    if (!hasLoader || query === null) return;
    const read = loader.current;
    if (!read) return;
    // The rows stay on show, but are no longer this query's answer.
    setLoaded((last) => (last === null || last.pending ? last : { ...last, pending: true }));
    void gate.next(query, read).then((result) => {
      if (!gate.isCurrent(result.gen)) return;
      if ('error' in result && result.aborted) return;
      // A failed load still settles its query, with no rows.
      setLoaded(
        'error' in result
          ? { scope, query, key: loadKey, run, options: EMPTY, error: result.error, pending: false }
          : { scope, query, key: loadKey, run, options: result.result, error: null, pending: false },
      );
    });
  }, [gate, hasLoader, loadKey, query, run, scope]);

  useEffect(() => () => gate.abort(), [gate]);

  const ownScope = loaded !== null && loaded.scope === scope ? loaded : null;
  const current =
    hasLoader &&
    query !== null &&
    ownScope !== null &&
    !ownScope.pending &&
    ownScope.query === query &&
    Object.is(ownScope.key, loadKey) &&
    ownScope.run === run
      ? ownScope
      : null;
  const listIsCurrent = !hasLoader || current !== null;
  const loading = hasLoader && query !== null && current === null;
  const error = current?.error ?? null;

  const source = hasLoader ? (ownScope?.options ?? EMPTY) : (config.options ?? EMPTY);
  const options = useMemo(
    () => (query === null ? EMPTY : hasLoader ? source : filterOptions(source, query)),
    [filterOptions, hasLoader, query, source],
  );
  const trailing = listIsCurrent && query !== null && config.trailing ? config.trailing(options) : null;
  const enabledValues = useMemo(() => {
    const values = options
      .filter((option) => !option.disabled && (!canPick || canPick(option)))
      .map((option) => option.value);
    if (trailing !== null) values.push(trailing);
    return values;
  }, [canPick, options, trailing]);

  // A highlight belongs to the text it was chosen under: new text starts again at its own first
  // row, so a ranking filterOptions puts its best match under Enter. It is also forgotten once its
  // row leaves the list, so it does not come back with it.
  const own = active !== null && active.scope === scope ? active : null;
  const chosen = own !== null && own.query === query && enabledValues.includes(own.value) ? own.value : null;
  if (own !== null && chosen === null) setActive(null);
  // Until this query's own list is in, no row is active unless one was chosen while it loads.
  const activeValue =
    chosen !== null && enabledValues.includes(chosen) && (listIsCurrent || active?.query === query)
      ? chosen
      : !listIsCurrent
        ? null
        : preferred !== null && enabledValues.includes(preferred)
          ? preferred
          : (enabledValues[0] ?? null);
  const activeId = activeValue === null ? null : optionDomId(listboxId, activeValue);

  // Read at call time, so highlight keeps its identity as the query changes.
  const queryNow = useRef(query);
  queryNow.current = query;
  const highlight = useCallback(
    (value: string | null) => setActive(value === null ? null : { scope, query: queryNow.current, value }),
    [scope],
  );

  // With no active row, down goes to the first row and up to the last, as the
  // ARIA combobox pattern has it. Otherwise the highlight stops at either end.
  const move = useCallback(
    (to: OptionListMove) => {
      const last = enabledValues.length - 1;
      if (last < 0) return;
      let index: number;
      if (to === 'first') index = 0;
      else if (to === 'last') index = last;
      else {
        const at = activeValue === null ? -1 : enabledValues.indexOf(activeValue);
        index = at === -1 ? (to > 0 ? 0 : last) : Math.min(Math.max(at + to, 0), last);
      }
      highlight(enabledValues[index] ?? null);
    },
    [activeValue, enabledValues, highlight],
  );

  const retry = useCallback(() => setRun((count) => count + 1), []);
  const reset = useCallback(() => {
    setLoaded(null);
    setActive(null);
    setRun((count) => count + 1);
  }, []);

  const listboxProps = useMemo(
    () => ({ id: listboxId, activeValue, onActiveValueChange: highlight, tabIndex: -1 as const }),
    [activeValue, highlight, listboxId],
  );

  const getOptionProps = useCallback(
    (option: ComboboxOption): OptionListOptionProps => ({
      value: option.value,
      children: option.label,
      disabled: option.disabled || (canPick !== undefined && !canPick(option)) || undefined,
    }),
    [canPick],
  );

  return {
    options,
    trailing,
    enabledValues,
    listIsCurrent,
    loading,
    error,
    isEmpty: listIsCurrent && query !== null && options.length === 0 && trailing === null && error == null,
    retry,
    reset,
    activeValue,
    activeId,
    highlight,
    move,
    listboxProps,
    getOptionProps,
  };
}
