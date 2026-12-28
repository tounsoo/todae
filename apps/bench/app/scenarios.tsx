import { Preview } from '../../docs/components/playground/Preview.tsx';
import { COVERAGE } from './coverage.ts';
import { click, range, type Coverage, type Scenario } from './cases/types.tsx';

export type { CaseProps, Scenario } from './cases/types.tsx';

const own = (coverage: Coverage): readonly Scenario[] => (Array.isArray(coverage) ? coverage : []);

const BASELINE: Scenario = {
  id: 'html-button',
  title: 'Plain HTML button (baseline)',
  Case: ({ copies, tick }) => (
    <>
      {range(copies).map((index) => (
        <button key={index} type="button">
          Save {index} {tick}
        </button>
      ))}
    </>
  ),
  interact: click('button'),
};

const BILLING: Scenario = {
  id: 'billing-page',
  title: 'Billing playground page (docs demo)',
  copies: [1],
  // The update switches the page's language, which re-renders all of it.
  Case: ({ tick }) => <Preview locale={tick % 2 === 0 ? 'en' : 'ko'} />,
  interact: click('input[type="checkbox"], [role="switch"]'),
};

export const SCENARIOS: readonly Scenario[] = [BASELINE, ...Object.values(COVERAGE).flatMap(own), BILLING];
