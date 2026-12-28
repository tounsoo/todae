import type { AxeResults, RunOptions } from 'axe-core';

export const AXE_OPTIONS: RunOptions = { rules: { 'color-contrast': { enabled: false } } };

export function describeViolations(result: AxeResults): string[] {
  return result.violations.map((v) => `${v.id}: ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ')).join('\n  ')}`);
}

export async function runAxe(axe: typeof import('axe-core'), root: Element | Document, options: RunOptions): Promise<AxeResults> {
  const rule = 'label-content-name-mismatch';
  const result = await axe.run(root, options);
  for (const violation of result.violations) {
    if (violation.id !== rule) continue;
    const kept: typeof violation.nodes = [];
    for (const node of violation.nodes) {
      // A selector inside a shadow root or a frame is a nested array; the recheck reads only a plain one.
      const target = node.target.length === 1 && typeof node.target[0] === 'string' ? node.target[0] : null;
      const item = target ? document.querySelector<HTMLElement>(target) : null;
      const groups = item?.matches('[role="treeitem"][aria-expanded="true"]')
        ? [...item.querySelectorAll<HTMLElement>(':scope > [role="group"]')].filter((group) => !group.hidden)
        : [];
      if (!item || groups.length === 0) {
        kept.push(node);
        continue;
      }
      // Setting hidden alone would not do: a group that closes stays drawn while
      // it shrinks and fades, and is not display: none after it. So the recheck
      // takes the open groups out of the layout outright.
      for (const group of groups) {
        group.hidden = true;
        group.style.setProperty('display', 'none');
      }
      try {
        const row = await axe.run(item, { runOnly: [rule], elementRef: true });
        if (row.violations.some((v) => v.nodes.some((n) => n.element === item))) kept.push(node);
      } finally {
        for (const group of groups) {
          group.hidden = false;
          group.style.removeProperty('display');
        }
      }
    }
    violation.nodes = kept;
  }
  result.violations = result.violations.filter((violation) => violation.nodes.length > 0);
  return result;
}
