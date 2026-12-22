import {
  useContext,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { activeIn } from '../internal/activeElement.js';
import { useDomId } from '../internal/domId.js';
import {
  FIELD_CONTROL_SELECTOR,
  FOCUSABLE_FIELD_CONTROL_SELECTOR,
  FieldContext,
  mergeDescribedBy,
} from './Field.context.js';
import { FieldsetContext, useFieldsetState } from './Fieldset.context.js';
import { ValidationScopeContext } from './Form.context.js';
import { useCustomValidity } from './customValidity.js';
import { useValidationScope } from './ValidationScope.js';
import { isValidityCarrier } from './validity.js';
import { composeHandlers, cx, useComposedRefs } from '../internal/props.js';
import styles from './Field.module.css';
import { createFieldRegistry, type FieldRegistry } from './fieldRegistry.js';

/**
 * `id`, `name` and the three naming ARIA props go to the input; every other
 * native attribute lands on the shell `div`.
 */
export type FieldRootProps = {
  disabled?: boolean;
  invalid?: boolean;
  /**
   * A message for a rule the browser can't check, set with
   * `setCustomValidity` on the field's control when that is a native
   * input, select or textarea, else on its value input. A read-only typed
   * input (Field.DateInput and its kin) gives it to its value input too,
   * which a form still checks. An empty string or undefined means the rule holds.
   */
  customValidity?: string;
  id?: string;
  name?: string;
  'aria-describedby'?: string;
  'aria-labelledby'?: string;
  'aria-label'?: string;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
  children?: ReactNode;
} & Omit<ComponentPropsWithRef<'div'>, 'id'>;

export type FieldIconProps = {
  children?: ReactNode;
  interactive?: boolean;
  className?: string;
} & ComponentPropsWithRef<'span'>;

export type FieldAffixProps = {
  children?: ReactNode;
  className?: string;
} & ComponentPropsWithRef<'span'>;

export function Icon({ interactive, className, ...props }: FieldIconProps) {
  return (
    <span
      {...props}
      aria-hidden={props['aria-hidden'] ?? (interactive ? undefined : true)}
      className={cx(styles.adornment, styles.icon, className)}
    />
  );
}

export function Affix({ className, ...props }: FieldAffixProps) {
  return <span {...props} className={cx(styles.adornment, className)} />;
}

function pickerOf(control: HTMLElement | undefined, registry: FieldRegistry): HTMLElement | null {
  if (control instanceof HTMLSelectElement) return isOpen(control) ? null : control;
  if (control && registry.toggleFor(control)) return control;
  return control && readOnlyTyped(control) ? registry.lastPicker() : null;
}

function readOnlyTyped(node: EventTarget | null): node is HTMLInputElement {
  return node instanceof HTMLInputElement && node.readOnly && node.hasAttribute('data-todae-typed-input');
}

function isOpen(control: HTMLSelectElement): boolean {
  try {
    return control.matches(':open');
  } catch {
    return false;
  }
}

function inAdornment(node: HTMLElement, shell: HTMLElement): boolean {
  for (let el = node.parentElement; el && el !== shell; el = el.parentElement) {
    if (styles.adornment && el.classList.contains(styles.adornment)) return true;
  }
  return false;
}

function inOwnPopover(target: EventTarget | null, shell: HTMLElement): boolean {
  const popover = target instanceof Element ? target.closest('[popover]') : null;
  return popover != null && shell.contains(popover);
}

function lineButtonOf(target: EventTarget | null, shell: HTMLElement): HTMLElement | null {
  const button = target instanceof Element ? target.closest<HTMLElement>(':is(button, a)[data-icon-only]') : null;
  return button?.parentElement === shell ? button : null;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      `button, a, [tabindex], [contenteditable]:not([contenteditable='false']), ${FIELD_CONTROL_SELECTOR}`,
    ),
  );
}

export function Root({
  disabled: disabledProp,
  invalid: invalidProp,
  customValidity,
  id,
  name,
  className,
  children,
  'aria-describedby': describedBy,
  'aria-labelledby': labelledBy,
  'aria-label': ariaLabel,
  onMouseDown: onMouseDownProp,
  onClick: onClickProp,
  ...props
}: FieldRootProps) {
  const { disabled, invalid, errorId } = useFieldsetState({ disabled: disabledProp, invalid: invalidProp });
  const autoId = useDomId();
  const hintId = useDomId();
  const shellRef = useRef<HTMLDivElement>(null);
  const shellComposed = useComposedRefs(shellRef, props.ref);
  const pendingPicker = useRef<HTMLElement | null>(null);
  const [registry] = useState(createFieldRegistry);
  const parentRegistry = useContext(FieldContext)?.registry;
  useLayoutEffect(() => parentRegistry?.addChild(registry), [parentRegistry, registry]);
  const inputId = id ?? autoId;
  useCustomValidity(shellRef, () => {
    const control = registry.focusTarget();
    const carrier = control && isValidityCarrier(control) ? control : null;
    const fixedTyped = carrier !== null && !carrier.willValidate && carrier.hasAttribute('data-todae-typed-input');
    return fixedTyped ? (registry.firstValueInput() ?? carrier) : (carrier ?? registry.firstValueInput());
  }, customValidity);
  const [, placeAgain] = useReducer((count: number) => count + 1, 0);
  useLayoutEffect(() => registry.onEditableChange(placeAgain), [registry]);
  const describedByWithError = mergeDescribedBy(describedBy, errorId);

  const ctx = useMemo(
    () => ({
      inputId,
      hintId,
      disabled: Boolean(disabled),
      invalid: Boolean(invalid),
      name,
      describedBy: describedByWithError,
      labelledBy,
      ariaLabel,
      shellRef,
      registry,
    }),
    [ariaLabel, describedByWithError, disabled, hintId, inputId, invalid, labelledBy, name, registry],
  );

  function onMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || disabled) return;
    const action = lineButtonOf(event.target, event.currentTarget);
    if (action) {
      const focused = activeIn(event.currentTarget);
      if (focused !== action && focused && event.currentTarget.contains(focused) && !action.matches(':disabled')) {
        event.preventDefault();
      }
      return;
    }
    if (readOnlyTyped(event.target) && !inAdornment(event.target, event.currentTarget)) {
      pendingPicker.current = registry.lastPicker();
      return;
    }
    if (isInteractiveTarget(event.target)) return;
    if (inOwnPopover(event.target, event.currentTarget)) return;
    event.preventDefault();
    const current = registry.focusTarget();
    const usable = (node: HTMLElement) =>
      node.matches(FOCUSABLE_FIELD_CONTROL_SELECTOR) && !inAdornment(node, event.currentTarget);
    const control = current?.isConnected && usable(current)
      ? current
      : [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE_FIELD_CONTROL_SELECTOR)].find(usable);
    control?.focus();
    pendingPicker.current = pickerOf(control, registry);
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    const picker = pendingPicker.current;
    pendingPicker.current = null;
    if (!picker?.isConnected || event.detail === 0) return;
    if (isInteractiveTarget(event.target) && !readOnlyTyped(event.target)) return;
    if (!(picker instanceof HTMLSelectElement)) {
      registry.toggleFor(picker)?.();
      return;
    }
    try {
      picker.showPicker?.();
    } catch {
      return;
    }
  }

  return (
    <FieldContext.Provider value={ctx}>
      <div
        {...props}
        ref={shellComposed}
        className={cx(styles.shell, className)}
        data-disabled={disabled ? '' : undefined}
        data-invalid={invalid ? '' : undefined}
        onMouseDown={(event: MouseEvent<HTMLDivElement>) => {
          pendingPicker.current = null;
          composeHandlers(onMouseDownProp, onMouseDown)(event);
        }}
        onClick={(event: MouseEvent<HTMLDivElement>) => {
          composeHandlers(onClickProp, onClick)(event);
          pendingPicker.current = null;
        }}
      >
        {children}
      </div>
    </FieldContext.Provider>
  );
}

export type FieldRowProps = {
  children?: ReactNode;
  className?: string;
} & ComponentPropsWithRef<'div'>;

export function Row({ className, ...props }: FieldRowProps) {
  return <div {...props} className={cx(styles.row, className)} />;
}

export type FieldGroupProps = {
  children?: ReactNode;
  className?: string;
} & ComponentPropsWithRef<'div'>;

/**
 * Puts a label or caption field.label.gap above the control; Description and
 * ErrorMessage keep the distances they have outside a group. Inside a
 * Form.Root it is a validation scope: its controls' native problems show in an
 * `ErrorMessage.Root` with no `id`.
 */
export function Group({ className, ref, onChangeCapture, onFocus, onBlur, ...props }: FieldGroupProps) {
  const outer = useContext(FieldsetContext);
  const groupRef = useRef<HTMLDivElement>(null);
  const refs = useComposedRefs(groupRef, ref);
  const scope = useValidationScope(groupRef, { onChangeCapture, onFocus, onBlur });
  const { extend } = scope;
  const ctx = useMemo(() => extend(outer), [extend, outer]);
  return (
    <ValidationScopeContext.Provider value={scope.value}>
      <FieldsetContext.Provider value={ctx}>
        <div {...props} {...scope.props} ref={refs} className={cx(styles.group, className)} />
      </FieldsetContext.Provider>
    </ValidationScopeContext.Provider>
  );
}
