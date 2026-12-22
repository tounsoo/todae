/// <reference types="@vitest/browser-playwright" />
import { cleanup, render, screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import '@tounsoo/todae/todae.css';
import '../app/globals.css';
import { A2uiSandbox } from './A2uiSandbox';
import { Providers } from './Providers';
import { axeViolations } from '../test/axeRun';

afterEach(cleanup);

const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

describe('A2uiSandbox in browser', () => {
  it('passes axe across samples, dark preset, and modal interaction', async () => {
    await page.viewport(1280, 900);
    render(
      <Providers>
        <main>
          <A2uiSandbox />
        </main>
      </Providers>,
    );
    await frame();
    expect(await axeViolations()).toEqual([]);

    await userEvent.selectOptions(screen.getByLabelText('Brand preset'), 'anvil');
    await userEvent.click(within(screen.getByRole('group', { name: 'Appearance' })).getByRole('button', { name: 'dark' }));
    await userEvent.selectOptions(screen.getByLabelText('Sample surface'), 'deploy');
    await frame();
    expect(await axeViolations()).toEqual([]);

    await userEvent.selectOptions(screen.getByLabelText('Sample surface'), 'review');
    await frame();
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(within(screen.getByRole('region', { name: 'Live Todae preview' })).getByRole('button', { name: 'Approve…' }));
    await frame();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(await axeViolations()).toEqual([]);
  });
});
