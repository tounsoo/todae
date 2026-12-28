import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import type { Reporter, SerializedError, TestModule, TestRunEndReason, Vitest } from 'vitest/node';

export interface BrowserResults {
  reason: TestRunEndReason;
  unhandledErrors: string[];
  outside: { file: string; suite: string; errors: string[] }[];
  tests: { file: string; name: string; state: 'passed' | 'failed' | 'skipped' | 'pending'; errors: string[] }[];
}

const message = (error: SerializedError) => error.message || error.name || String(error);

export default class BrowserResultsReporter implements Reporter {
  private root = process.cwd();

  onInit(vitest: Vitest) {
    this.root = vitest.config.root;
  }

  onTestRunEnd(testModules: ReadonlyArray<TestModule>, unhandledErrors: ReadonlyArray<SerializedError>, reason: TestRunEndReason) {
    const out = process.env.BROWSER_RESULTS;
    if (!out) throw new Error('browser-results-reporter: set BROWSER_RESULTS to the file to write.');
    const results: BrowserResults = { reason, unhandledErrors: unhandledErrors.map(message), outside: [], tests: [] };
    for (const module of testModules) {
      const file = relative(this.root, module.moduleId).split('\\').join('/');
      for (const scope of [module, ...module.children.allSuites()]) {
        const errors = scope.errors().map(message);
        if (errors.length) results.outside.push({ file, suite: scope.type === 'suite' ? scope.fullName : '', errors });
      }
      for (const test of module.children.allTests()) {
        const result = test.result();
        results.tests.push({ file, name: test.fullName, state: result.state, errors: (result.errors ?? []).map(message) });
      }
    }
    const path = resolve(this.root, out);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(results, null, 2)}\n`);
  }
}
