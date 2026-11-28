'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ComponentProps, type CSSProperties } from 'react';
import { useComposedRefs } from '../internal/props.js';
import { failureKey, overrideContrastFailures, overrideContrastMessage } from './overrideContrast.js';
import {
  themeOverrideStyle,
  type ThemeOverride,
  type ThemeOverrideTypes,
  type ThemeOverrideValue,
} from './themeOverride.js';

export type Appearance = 'system' | 'light' | 'dark';
export type ResolvedAppearance = 'light' | 'dark';

export type ThemeProviderProps<Extra extends string = never> = {
  /** Defaults to the enclosing ThemeProvider's appearance, or `system` with none. */
  appearance?: Appearance;
  overrides?: ThemeOverride & { [K in NoInfer<Extra>]?: ThemeOverrideValue };
  /** Types for extra override keys, such as a company's generated `THEME_OVERRIDE_TYPES`. */
  overrideTypes?: ThemeOverrideTypes<Extra>;
} & ComponentProps<'div'>;

const QUERY = '(prefers-color-scheme: dark)';
// `declared` is null with no provider above, so the outermost one defaults to system.
const AppearanceContext = /* @__PURE__ */ createContext<{ declared: Appearance | null; resolved: ResolvedAppearance }>({
  declared: null,
  resolved: 'light',
});

function subscribe(onStoreChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}

function getSnapshot(): ResolvedAppearance {
  return window.matchMedia(QUERY).matches ? 'dark' : 'light';
}

function getServerSnapshot(): ResolvedAppearance {
  return 'light';
}

const REDUCE = '(prefers-reduced-motion: reduce)';

function subscribeReduce(onStoreChange: () => void) {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}

// A spring override follows the reduced-motion setting here, since an inline
// style can't hold a media query. The server writes the spring as given.
const reducesMotion = () => window.matchMedia(REDUCE).matches;
const serverReduces = () => false;

/** The custom properties the overrides set, with their values and the caller's own value for any they replace. */
function contrastInputs(vars: Record<string, string>, inputs: Record<string, string>, style: CSSProperties | undefined) {
  const names = [...Object.keys(vars), ...Object.keys(inputs)];
  const own = (style ?? {}) as Record<string, unknown>;
  const underneath: Record<string, string> = {};
  for (const name of names) {
    const value = own[name];
    // React sets no property for null, a boolean or an empty string.
    if (value !== undefined && value !== null && typeof value !== 'boolean' && value !== '') underneath[name] = String(value);
  }
  // `values` is only in the key so a changed value re-runs the check.
  return { names, values: vars, underneath };
}

export function ThemeProvider<Extra extends string = never>({
  appearance: ownAppearance,
  overrides,
  overrideTypes,
  style,
  ref,
  ...props
}: ThemeProviderProps<Extra>) {
  // A nested provider that only sets overrides keeps the appearance around it.
  const enclosing = useContext(AppearanceContext).declared;
  const appearance = ownAppearance ?? enclosing ?? 'system';
  const system = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const resolved: ResolvedAppearance = appearance === 'system' ? system : appearance;
  const context = useMemo(() => ({ declared: appearance, resolved }), [appearance, resolved]);
  // Kept while the overrides and the style are the same objects, so a render
  // of the provider for any other reason builds no new style.
  const reducedMotion = useSyncExternalStore(subscribeReduce, reducesMotion, serverReduces);
  const vars = useMemo(() => themeOverrideStyle(overrides, overrideTypes, { reducedMotion }), [overrides, overrideTypes, reducedMotion]);
  // Each override also sets its private --_todae-* input. Component tokens,
  // re-declared on every provider, read it first, so their overrides survive
  // nested providers; tokens that vary by appearance or density never read it.
  const inputs = useMemo(
    () => Object.fromEntries(Object.entries(vars).map(([name, value]) => [`--_${name.slice(2)}`, value])),
    [vars],
  );
  const ownStyle = useMemo(() => ({ ...style, ...vars, ...inputs }) as CSSProperties, [style, vars, inputs]);
  const element = useRef<HTMLDivElement>(null);
  const composedRef = useComposedRefs(element, ref);
  // In development, check Todae's contrast pairs whenever the overrides change. The
  // key carries what the effect needs as one string, so it re-runs only on a change.
  // Each check names NODE_ENV itself, so a production build drops the checker.
  const contrastKey =
    process.env.NODE_ENV !== 'production' && Object.keys(vars).length > 0 ? JSON.stringify(contrastInputs(vars, inputs, style)) : '';
  const warned = useRef<string | null>(null);
  useEffect(() => {
    // A block, not an early return: esbuild drops the checker only when the
    // whole body sits under the production test.
    if (process.env.NODE_ENV !== 'production') {
      if (!element.current) return;
      if (contrastKey === '') {
        warned.current = null;
        return;
      }
      const { names, underneath } = JSON.parse(contrastKey) as ReturnType<typeof contrastInputs>;
      // During hydration `resolved` is still the server's guess, so read the appearance as it renders now.
      const now = appearance === 'system' ? getSnapshot() : appearance;
      const failures = overrideContrastFailures(element.current, names, underneath);
      const key = failures.length === 0 ? null : `${now}:${failureKey(failures)}`;
      // A ref survives StrictMode's second mount, so the same failing pairs warn once.
      if (key && key !== warned.current) console.warn(overrideContrastMessage(failures, now));
      warned.current = key;
    }
  }, [contrastKey, appearance, resolved]);
  return (
    <AppearanceContext.Provider value={context}>
      <div
        {...props}
        ref={composedRef}
        style={ownStyle}
        // "system" resolves in CSS through prefers-color-scheme, so a
        // server-rendered page is dark from the first paint.
        data-appearance={appearance}
      />
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): ResolvedAppearance {
  return useContext(AppearanceContext).resolved;
}
