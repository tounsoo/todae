import { cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Stack } from './Stack.js';

afterEach(cleanup);

describe('Stack.Root', () => {
  it('renders a span when as="span" for phrasing content inside buttons', () => {
    const ref = createRef<HTMLSpanElement>();
    render(
      <button type="button">
        <Stack.Root ref={ref} as="span" direction="row" align="center" gap="condensed">
          <span>Icon</span>
          <span>Label</span>
        </Stack.Root>
      </button>,
    );

    const button = screen.getByRole('button');
    expect(ref.current?.tagName).toBe('SPAN');
    expect(ref.current?.getAttribute('data-gap')).toBe('condensed');
    expect(ref.current?.getAttribute('data-align')).toBe('center');
    expect(button.contains(ref.current)).toBe(true);
  });

  it('keeps role="list" on ul and ol elements and defaults to div', () => {
    render(
      <>
        <Stack.Root data-testid="default">Default</Stack.Root>
        <Stack.Root as="ul" aria-label="Items">
          <li>One</li>
        </Stack.Root>
      </>,
    );

    expect(screen.getByTestId('default').tagName).toBe('DIV');
    expect(screen.getByRole('list', { name: 'Items' }).tagName).toBe('UL');
  });
});
