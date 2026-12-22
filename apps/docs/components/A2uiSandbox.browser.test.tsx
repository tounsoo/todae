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
  it('keeps primary button labels readable with no block children and passes axe across samples, combobox tab, and modal', async () => {
    await page.viewport(1280, 900);
    render(
      <Providers>
        <div className="layout">
          <div className="sidebar" aria-hidden="true" />
          <main>
            <div className="docs-prose">
              <A2uiSandbox />
            </div>
          </main>
        </div>
      </Providers>,
    );
    await frame();
    expect(await axeViolations()).toEqual([]);

    const preview = screen.getByRole('region', { name: 'Live Todae preview' });
    const editorPane = document.querySelector<HTMLElement>('.a2ui-editor-pane')!;
    const previewPane = document.querySelector<HTMLElement>('.a2ui-preview-pane')!;
    expect(previewPane.getBoundingClientRect().left).toBeGreaterThan(editorPane.getBoundingClientRect().left);

    const saveButton = within(preview).getByRole('button', { name: 'Save' });
    expect(saveButton.querySelector('p')).toBeNull();
    const saveLabel = saveButton.querySelector('span')!;
    expect(getComputedStyle(saveLabel).color).not.toBe(getComputedStyle(saveButton).backgroundColor);

    await userEvent.selectOptions(screen.getByLabelText('Brand preset'), 'anvil');
    await userEvent.click(within(screen.getByRole('group', { name: 'Appearance' })).getByRole('button', { name: 'dark' }));
    await userEvent.selectOptions(screen.getByLabelText('Sample surface'), 'deploy');
    await frame();
    expect(await axeViolations()).toEqual([]);

    await userEvent.selectOptions(screen.getByLabelText('Sample surface'), 'review');
    await frame();
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(within(preview).getByRole('tab', { name: 'Reviewers' }));
    await frame();
    expect(within(preview).getByLabelText('Assign reviewers')).toBeTruthy();
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(within(preview).getByRole('button', { name: 'Approve…' }));
    await frame();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(await axeViolations()).toEqual([]);
  });
});
