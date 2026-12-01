// Filmstrips for PR #543. Timing is slowed to 2400ms, linear, for the stills only.
// usage: node capture.cjs <projectDir for playwright> <outDir>
const path = require('node:path');
const fs = require('node:fs');
const pw = require('node:module').createRequire(process.argv[2] + '/')('playwright');
const OUT = process.argv[3];
const ONLY = process.argv[4];
const BASES = { after: 'http://localhost:4101', before: 'http://localhost:4102' };
const DURATION = 2400;
const STOPS = [0.1, 0.3, 0.5, 0.7, 1];

const SLOW = `:root, :root * {${['tree', 'disclosure', 'conversation', 'nav']
  .flatMap((c) => ['enter', 'exit'].flatMap((p) => [
    `--_todae-${c}-motion-duration-${p}: ${DURATION}ms !important;`,
    `--_todae-${c}-motion-easing-${p}: linear !important;`,
  ]))
  .join('')}}`;

/** Each scenario: the page, the example to frame, the crop, and the clicks, each of which makes a strip. */
const SCENARIOS = {
  tree: {
    path: '/tree',
    example: (page) => page.locator('.example', { has: page.getByRole('tree', { name: 'Files' }) }).first(),
    width: 330,
    steps: [
      { name: 'close', label: 'click src: closes', click: (ex) => ex.getByRole('treeitem', { name: 'src', exact: true }).locator(':scope > div').click() },
      { name: 'open', label: 'click src again: opens', click: (ex) => ex.getByRole('treeitem', { name: 'src', exact: true }).locator(':scope > div').click() },
      { name: 'nested-close', label: 'click components: nested group closes', click: (ex) => ex.getByRole('treeitem', { name: 'components', exact: true }).locator(':scope > div').click() },
      { name: 'nested-open', label: 'click components again: nested group opens', click: (ex) => ex.getByRole('treeitem', { name: 'components', exact: true }).locator(':scope > div').click() },
    ],
    probe: (ex) => ex.evaluate((el) => [...el.querySelectorAll('[role=treeitem]')].map((li) => {
      const row = li.querySelector(':scope > div').getBoundingClientRect();
      const group = li.querySelector(':scope > [role=group]');
      const g = group?.getBoundingClientRect();
      return { name: li.querySelector(':scope > div').textContent, rowTop: +row.top.toFixed(2), rowH: +row.height.toFixed(2), liH: +li.getBoundingClientRect().height.toFixed(2), groupH: g ? +g.height.toFixed(2) : null, groupOpacity: group ? getComputedStyle(group).opacity : null };
    })),
  },
  disclosure: {
    path: '/disclosure',
    example: (page) => page.locator('.example-block', { has: page.locator('summary', { hasText: 'What is Todae?' }) }).first(),
    width: 460,
    steps: [
      { name: 'close', label: 'click the open item: closes', click: (ex) => ex.locator('summary', { hasText: 'What is Todae?' }).click() },
      { name: 'open', label: 'click it again: opens', click: (ex) => ex.locator('summary', { hasText: 'What is Todae?' }).click() },
      { name: 'switch', label: 'click another item: one opens as one closes', click: (ex) => ex.locator('summary', { hasText: 'Does it ship icons?' }).click() },
    ],
    probe: (ex) => ex.evaluate((el) => [...el.querySelectorAll('details')].map((d) => {
      const s = d.querySelector('summary').getBoundingClientRect();
      return { name: d.querySelector('summary').textContent, open: d.open, sumTop: +s.top.toFixed(2), sumH: +s.height.toFixed(2), detailsH: +d.getBoundingClientRect().height.toFixed(2) };
    })),
  },
  conversation: {
    path: '/conversation',
    example: (page) => page.locator('.example-block', { has: page.getByRole('button', { name: 'Ask for a long reply' }) }).first(),
    width: 460,
    steps: [
      { name: 'feed-up', label: 'ask for a reply: the feed moves up', click: (ex) => ex.getByRole('button', { name: 'Ask for a long reply' }).click() },
    ],
    probe: (ex) => ex.evaluate((el) => {
      const items = [...el.querySelectorAll('[data-todae-message], [class*="Message-module"][class*="root"]')];
      return items.map((m) => { const r = m.getBoundingClientRect(); return { text: m.textContent.slice(0, 24), top: +r.top.toFixed(2), h: +r.height.toFixed(2), opacity: getComputedStyle(m).opacity }; });
    }),
  },
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(engine, which, scenarioName, reduced) {
  const scenario = SCENARIOS[scenarioName];
  const browser = await pw[engine].launch();
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  await page.goto(BASES[which] + scenario.path, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: SLOW });
  const ex = scenario.example(page);
  await ex.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70));
  await wait(400);
  const box = await ex.boundingBox();
  const clip = { x: box.x, y: box.y, width: Math.min(scenario.width, box.width), height: box.height };
  const tag = `${which}-${scenarioName}-${engine}${reduced ? '-reduced' : ''}`;
  const result = [];
  for (const step of scenario.steps) {
    const frames = [];
    const shot = async (label) => {
      const file = path.join(OUT, 'frames', `${tag}-${step.name}-${label}.png`);
      const at = Date.now();
      const geometry = await scenario.probe(ex);
      await page.screenshot({ path: file, clip });
      frames.push({ label, file, geometry, took: Date.now() - at });
    };
    await shot('before');
    await step.click(ex);
    const start = Date.now();
    for (const stop of STOPS) {
      const due = start + stop * DURATION;
      if (due > Date.now()) await wait(due - Date.now());
      await shot(`${Math.round(stop * 100)}%`);
      frames.at(-1).elapsed = Date.now() - start;
    }
    await wait(scenarioName === 'conversation' ? 6000 : 1500);
    await shot('settled');
    result.push({ step: step.name, label: step.label, frames });
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'frames', `${tag}.json`), JSON.stringify({ tag, which, engine, scenario: scenarioName, reduced, steps: result }, null, 1));
  console.log('done', tag);
}

(async () => {
  fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
  const jobs = [];
  for (const which of ['after', 'before'])
    for (const scenario of ['tree', 'disclosure', 'conversation'])
      for (const engine of ['chromium', 'webkit', 'firefox']) jobs.push([engine, which, scenario, false]);
  jobs.push(['chromium', 'after', 'tree', true], ['webkit', 'after', 'tree', true], ['firefox', 'after', 'tree', true]);
  for (const job of jobs) {
    const tag = `${job[1]}-${job[2]}-${job[0]}${job[3] ? '-reduced' : ''}`;
    if (ONLY && !new RegExp(ONLY).test(tag)) continue;
    try { await run(...job); } catch (error) { console.log('FAILED', tag, String(error).split('\n')[0]); }
  }
})();
