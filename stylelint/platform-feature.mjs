import stylelint from 'stylelint';
import { classOf, walkFeatures } from './platform-features.mjs';

const ruleName = 'todae/platform-feature';

const messages = stylelint.utils.ruleMessages(ruleName, {
  unclassed: (feature) =>
    `Unexpected unclassed CSS feature "${feature}". Class it in stylelint/platform-features.mjs: PAGE with the link of its bullet on the Native platform page, which you add to apps/docs/app/(en)/platform/page.mdx and apps/docs/app/ko/platform/page.mdx; POLISH with what a browser without it does; or BASELINE when Chrome 128, Firefox 147 and Safari 26 all have it.`,
});

const rule = (primary) => (root, result) => {
  const valid = stylelint.utils.validateOptions(result, ruleName, { actual: primary, possible: [true] });
  if (!valid) return;
  const reported = new Set();
  walkFeatures(root, (feature, node) => {
    if (classOf(feature) !== undefined) return;
    // One report per feature and node, so a function used twice in a value reports once.
    const key = `${feature}\0${node.source?.start?.offset ?? ''}`;
    if (reported.has(key)) return;
    reported.add(key);
    stylelint.utils.report({ ruleName, result, message: messages.unclassed(feature), node, word: feature.replace(/^@|\(\)$/g, '') });
  });
};

rule.ruleName = ruleName;
rule.messages = messages;

export default stylelint.createPlugin(ruleName, rule);
