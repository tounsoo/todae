import { commands } from 'vitest/browser';

type MouseStep = { type: 'move'; x: number; y: number } | { type: 'down' } | { type: 'up' };

declare module 'vitest/browser' {
  interface BrowserCommands {
    mouse: (steps: MouseStep[]) => Promise<void>;
  }
}

export const mouse = {
  move: (x: number, y: number) => commands.mouse([{ type: 'move', x, y }]),
  down: () => commands.mouse([{ type: 'down' }]),
  up: () => commands.mouse([{ type: 'up' }]),
  path: (points: readonly (readonly [number, number])[]) => commands.mouse(points.map(([x, y]) => ({ type: 'move', x, y }))),
};
