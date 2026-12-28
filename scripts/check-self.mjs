import { checkAgentDocDupes } from './agent-doc-dupes.mjs';
import { checkAgentDocPaths } from './agent-doc-paths.mjs';
import { checkDecisions } from './decision-paths.mjs';
import { checkHomePaths, homeFiles } from './home-paths.mjs';
import { checkNoMajorRelease } from './no-major-release.mjs';
import { checkDocClaims } from './docs-claims.mjs';
import { checkArchitectureDocSync } from './architecture-doc-sync.mjs';
import { checkRepository, formatReport } from './self-correcting.mjs';

const root = process.cwd();
let failed = false;
function report(header, problems) {
  if (problems.length === 0) return;
  failed = true;
  console.error(header);
  for (const problem of problems) console.error(`- ${problem}`);
}

const self = checkRepository(root);
process.stdout.write(`${formatReport(self)}\n`);
report('self: the rule table, weeds log or suppressions are not valid:', self.problems);
report('decision-paths: docs/decisions is not valid:', checkDecisions(root));
report('no-major-release: a change would release 1.0.0:', checkNoMajorRelease(root));
report('agent-doc-paths: an agent doc names a repo path that does not exist:', checkAgentDocPaths(root));
report('agent-doc-dupes: two agent docs state the same sentence:', checkAgentDocDupes(root));
// Home is private, so CI has no copy of it; the home-path check runs wherever a home checkout exists.
const home = homeFiles(root);
if (home === null) console.log('home-paths: skipped, no tounsoo/home checkout (set TODAE_HOME to one).');
else report(`home-paths: an agent doc names a tounsoo/home file that home's ${home.ref} lacks:`, checkHomePaths(root, home.files));
report('docs-claims: the docs say something the code does not:', await checkDocClaims(root));
report('architecture-doc-sync: ARCHITECTURE.md or CONTRIBUTING.md is behind the code:', checkArchitectureDocSync(root));

if (failed) process.exit(1);
