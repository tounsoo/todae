import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commentBody, MARKER, previewName, previewNameFromDetailsUrl, previewUrl, workersBuildsRun } from './workers-preview.mjs';

const details = (name, worker = 'todae') =>
  `https://dash.cloudflare.com/39ee26fedb9778c480787cb4e871f0ed/workers/services/view/${worker}/production/previews/${name}/builds/8ebeae50-c719-4aed-92b7-0d84d9b10a9c`;

// The expected names are what wrangler 4.170.0's generatePreviewAlias returns for the same branch and Worker.
test('a branch becomes the preview name Workers Builds gave it', () => {
  // #560 and #558: the previews Workers Builds made.
  assert.equal(previewName('wb-comment-test', 'todae'), 'wb-comment-test');
  assert.equal(previewName('claude/worker-serves-docs-mcp', 'todae'), 'claude-worker-serves-docs-mcp');
  assert.equal(previewName('t3/Fix_Thing', 'todae'), 't3-fix-thing');
  assert.equal(previewName('--a//b__c--', 'todae'), 'a-b-c');
  assert.equal(previewName('a.b.c', 'todae'), 'a-b-c');
});

test('a name that cannot start with a letter has no preview name', () => {
  assert.equal(previewName('123-fix', 'todae'), undefined);
  assert.equal(previewName('/', 'todae'), undefined);
});

test('a name too long for one DNS label keeps its start and a hash of the branch', () => {
  // 63 - "todae".length - 1 = 57 characters fit.
  assert.equal(previewName('a'.repeat(57), 'todae'), 'a'.repeat(57));
  assert.equal(previewName('a'.repeat(58), 'todae'), `${'a'.repeat(52)}-d5c0`);
  assert.equal(
    previewName('dependabot/npm_and_yarn/apps/docs/next-16.2.1-and-more-things-here', 'todae'),
    'dependabot-npm-and-yarn-apps-docs-next-16-2-1-and-mo-8819',
  );
  const long = previewName(`feature/${'x'.repeat(80)}`, 'todae');
  assert.equal(`${long}-todae`.length, 63);
});

test('the check run names the preview Workers Builds made', () => {
  assert.equal(previewNameFromDetailsUrl(details('claude-worker-serves-docs-mcp'), 'todae'), 'claude-worker-serves-docs-mcp');
  assert.equal(previewNameFromDetailsUrl(details('wb-comment-test', 'other'), 'todae'), undefined);
  assert.equal(previewNameFromDetailsUrl(details('Not_A_Label'), 'todae'), undefined);
  assert.equal(previewNameFromDetailsUrl('https://example.com/previews/x/builds/1', 'todae'), undefined);
  assert.equal(previewNameFromDetailsUrl(undefined, 'todae'), undefined);
});

test('the newest Workers Builds run for the Worker is the one read', () => {
  const runs = [
    { id: 1, name: 'Workers Builds: todae', app: { slug: 'cloudflare-workers-and-pages' } },
    { id: 3, name: 'Workers Builds: todae', app: { slug: 'someone-else' } },
    { id: 2, name: 'Workers Builds: todae', app: { slug: 'cloudflare-workers-and-pages' } },
    { id: 4, name: 'Workers Builds: fernway', app: { slug: 'cloudflare-workers-and-pages' } },
  ];
  assert.equal(workersBuildsRun(runs, 'todae').id, 2);
  assert.equal(workersBuildsRun([], 'todae'), undefined);
});

test('the URL is the preview name, the Worker and the subdomain', () => {
  assert.equal(previewUrl('wb-comment-test', 'todae', 'tounsoo'), 'https://wb-comment-test-todae.tounsoo.workers.dev');
  assert.equal(previewUrl(undefined, 'todae', 'tounsoo'), undefined);
});

const url = 'https://wb-comment-test-todae.tounsoo.workers.dev';
const sha = '012382ba087efbac5fe2df8485cd86f545c0aadd';
const base = { sha, url, worker: 'todae', waitedMinutes: 20 };

test('a passing build links the preview and says Access gates it', () => {
  const body = commentBody({ ...base, run: { status: 'completed', conclusion: 'success', details_url: details('wb-comment-test') } });
  assert.ok(body.startsWith(`${MARKER}\n`));
  assert.match(body, new RegExp(`Cloudflare Worker preview for ${sha}: ${url}\n`));
  assert.match(body, /Cloudflare Access gates/);
});

test('a failed build says so instead of offering the URL as live', () => {
  const body = commentBody({ ...base, run: { status: 'completed', conclusion: 'failure', details_url: details('wb-comment-test') } });
  assert.ok(body.startsWith(`${MARKER}\n`));
  assert.match(body, /did not deploy/);
  assert.match(body, /ended `failure`/);
  assert.match(body, /does not show this commit/);
  assert.doesNotMatch(body, /Cloudflare Worker preview for/);
});

test('a build that had not reported says how long it waited', () => {
  for (const run of [undefined, { status: 'in_progress', conclusion: null }]) {
    const body = commentBody({ ...base, run });
    assert.ok(body.startsWith(`${MARKER}\n`));
    assert.match(body, /after 20 minutes/);
    assert.match(body, /may not show this commit yet/);
    assert.doesNotMatch(body, /Cloudflare Worker preview for/);
  }
});

test('a passing build with no preview name says so', () => {
  const body = commentBody({ ...base, url: undefined, run: { status: 'completed', conclusion: 'success' } });
  assert.match(body, /could not be worked out/);
});
