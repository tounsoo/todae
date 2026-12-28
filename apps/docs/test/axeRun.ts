import axe from 'axe-core';
import { AXE_OPTIONS, describeViolations, runAxe } from './axe.ts';

export async function axeViolations(root: Element = document.body): Promise<string[]> {
  return describeViolations(await runAxe(axe, root, AXE_OPTIONS));
}
