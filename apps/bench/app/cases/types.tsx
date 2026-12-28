import type * as Todae from '@tounsoo/todae';
import type { ReactElement } from 'react';

export type CaseProps = { copies: number; tick: number };

export type Scenario = {
  id: string;
  title: string;
  copies?: readonly number[];
  Case: (props: CaseProps) => ReactElement;
  interact?: (container: HTMLElement) => void;
};

type Exports = typeof Todae;
type Name = Extract<keyof Exports, string>;

export type Hook = Extract<Name, `use${string}`>;

export type Component = {
  [K in Name]: K extends Hook ? never : K extends Capitalize<K> ? (K extends Uppercase<K> ? never : K) : never;
}[Name];

export type FieldPart = `Field.${Extract<keyof Exports['Field'], string>}`;

export type Part = Component | Hook | FieldPart;

export type Coverage = readonly Scenario[] | { via: Part } | { skip: string };

export type CoverageGroup = Partial<Record<Part, Coverage>>;

export const PAGE_SIZES = [1, 10] as const;

export const range = (copies: number) => Array.from({ length: copies }, (_, index) => index);

export function first<T extends Element>(container: HTMLElement, selector: string): T {
  const element = container.querySelector<T>(selector);
  if (!element) throw new Error(`no element matches ${selector}`);
  return element;
}

export const click = (selector: string) => (container: HTMLElement) => first<HTMLElement>(container, selector).click();

export const focus = (selector: string) => (container: HTMLElement) => first<HTMLElement>(container, selector).focus();

export type ItemProps = { index: number; tick: number };

export const many = (Item: (props: ItemProps) => ReactElement) =>
  function ManyCase({ copies, tick }: CaseProps) {
    return (
      <>
        {range(copies).map((index) => (
          <Item key={index} index={index} tick={tick} />
        ))}
      </>
    );
  };
