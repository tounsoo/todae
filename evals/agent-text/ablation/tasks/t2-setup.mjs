// Puts the tree back to before ec86e7c8 ("make skipDelay 0 always wait its show delay") for task t2, on top of
// the eval base. The same edits go into every condition. The hidden probe is the useTooltip test file as it
// stands on the eval base (t2-skipdelay.probe.test.tsx). Usage: node t2-setup.mjs <tree>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const tree = process.argv[2];
function edit(file, from, to) {
  const full = path.join(tree, file);
  const text = readFileSync(full, 'utf8');
  if (!text.includes(from)) throw new Error(`${file}: text to replace not found: ${from.slice(0, 80)}`);
  writeFileSync(full, text.replace(from, to));
}

edit('packages/design-system/src/overlay/tooltipWarmth.ts', '  if (windowMs <= 0) return false;\n', '');
edit('packages/design-system/src/hooks/useTooltip.meta.ts', ' 0 or less turns skipping off, so this tip always waits.', '');
edit(
  'packages/design-system/src/hooks/useTooltip.test.tsx',
  "render(<Pair showDelay={200} hideDelay={40} skipDelay={1} />);\n    const first = openHover('A', 200);\n    fireEvent.pointerLeave(first);\n    expect(screen.getByRole('tooltip', { name: 'Tip A' })).toBeTruthy();\n    fireEvent.pointerEnter(screen.getByRole('button', { name: 'B' }));\n    expect(screen.getByRole",
  "render(<Pair showDelay={200} hideDelay={40} skipDelay={0} />);\n    const first = openHover('A', 200);\n    fireEvent.pointerLeave(first);\n    expect(screen.getByRole('tooltip', { name: 'Tip A' })).toBeTruthy();\n    fireEvent.pointerEnter(screen.getByRole('button', { name: 'B' }));\n    expect(screen.getByRole",
);
{
  const file = 'packages/design-system/src/hooks/useTooltip.test.tsx';
  const full = path.join(tree, file);
  let text = readFileSync(full, 'utf8');
  for (const title of [
    "waits the show delay with skipDelay 0, even while another hover tip is open",
    'waits the show delay with skipDelay 0 when the pointer moves straight from an open tip',
  ]) {
    const start = text.indexOf(`  it('${title}'`);
    if (start < 0) throw new Error(`${file}: test not found: ${title}`);
    const end = text.indexOf('\n  });\n', start) + '\n  });\n'.length;
    text = text.slice(0, start) + text.slice(end).replace(/^\n/, '');
  }
  writeFileSync(full, text);
}
edit('apps/docs/app/(en)/utilities/use-tooltip/page.mdx', ', and a `skipDelay` of 0 turns skipping off, so that tip always waits.', '.');
edit('apps/docs/app/ko/utilities/use-tooltip/page.mdx', '이며, `skipDelay`가 0이면 건너뛰지 않으므로 그 팁은 항상 기다립니다.', '입니다.');
edit(
  'apps/docs/app/(en)/tooltip/page.mdx',
  'Slide from One to Three and each tip after the first opens at once, then land on Waits, which has `skipDelay={0}` and always waits, even straight from an open tip.',
  'Slide from One to Three and each tip after the first opens at once.',
);
edit(
  'apps/docs/app/ko/tooltip/page.mdx',
  'One에서 Three까지 이어서 지나가면 첫 팁 다음부터는 바로 열리고, `skipDelay={0}`인 Waits에 닿으면 열린 팁에서 곧바로 넘어와도 항상 다시 기다립니다.',
  'One에서 Three까지 이어서 지나가면 첫 팁 다음부터는 바로 열립니다.',
);
edit('apps/docs/examples/tooltip/TooltipWarmup.tsx', '      <WarmButton label="Waits" tip="Waits again" skipDelay={0} />\n', '');
edit('apps/docs/lib/i18n/props/ko.json', ' 0 or less turns skipping off, so this tip always waits.', '');
edit('apps/docs/lib/i18n/props/ko.json', ' 0 이하이면 건너뛰지 않으므로 이 팁은 항상 기다립니다.', '');
edit('packages/design-system/CHANGELOG.md', ' A `skipDelay` of 0 or less turns skipping off, so that tip always waits its show delay.', '');
