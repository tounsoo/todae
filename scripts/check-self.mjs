import { checkAgentDocDupes } from './agent-doc-dupes.mjs';
import { checkAgentDocPaths } from './agent-doc-paths.mjs';
import { checkDecisions } from './decision-paths.mjs';
import { checkHomePaths, homeFiles } from './home-paths.mjs';
import { checkNoMajorRelease } from './no-major-release.mjs';
import { checkDocClaims } from './docs-claims.mjs';
import { checkRepository, formatReport } from './self-correcting.mjs';

const report = checkRepository(process.cwd());
process.stdout.write(`${formatReport(report)}\n`);
if (report.problems.length > 0) {
  console.error('self: the rule table, weeds log or suppressions are not valid:');
  for (const problem of report.problems) console.error(`- ${problem}`);
}

const decisions = checkDecisions(process.cwd());
if (decisions.length > 0) {
  console.error('decision-paths: docs/decisions is not valid:');
  for (const problem of decisions) console.error(`- ${problem}`);
}

const releases = checkNoMajorRelease(process.cwd());
if (releases.length > 0) {
  console.error('no-major-release: a change would release 1.0.0:');
  for (const problem of releases) console.error(`- ${problem}`);
}

// Home is private, so CI has no copy of it; the home-path check runs wherever a home checkout exists.
const home = homeFiles(process.cwd());
if (home === null) console.log('home-paths: skipped, no tounsoo/home checkout (set TODAE_HOME to one).');
const agentDocs = [
  ...checkAgentDocPaths(process.cwd()),
  ...checkAgentDocDupes(process.cwd()),
  ...(home === null ? [] : checkHomePaths(process.cwd(), home.files)),
];
if (agentDocs.length > 0) {
  console.error('agent-docs: an agent doc names a missing repo or home path, or repeats another doc:');
  for (const problem of agentDocs) console.error(`- ${problem}`);
}

const claims = await checkDocClaims(process.cwd());
if (claims.length > 0) {
  console.error('docs-claims: the docs say something the code does not:');
  for (const problem of claims) console.error(`- ${problem}`);
}

if (report.problems.length > 0 || decisions.length > 0 || releases.length > 0 || agentDocs.length > 0 || claims.length > 0) process.exit(1);
