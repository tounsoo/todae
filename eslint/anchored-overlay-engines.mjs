// An anchored overlay's placement and motion differ by engine: each one implements anchor positioning,
// position tries and their transitions on its own. #525 left a flipped submenu 13px off its menu in
// WebKit, and #529 found a Popover close that jumped in WebKit and a flip that slid from the far side in
// Firefox, each after a test that returned early outside Chromium. This rule fails a browser test of an
// anchored overlay that skips an engine, or skips its assertions there, by the engine's name.

const ANCHORED_EXPORTS = new Set([
  'Popover',
  'usePopover',
  'Tooltip',
  'useTooltip',
  'Menu',
  'ChipList',
  'useChipList',
  'Coachmark',
  'Mention',
  'MentionText',
  'useMentions',
]);

const ANCHORED_MODULE =
  /(?:^|\/)(?:components\/(?:Popover|Tooltip|Menu|ChipList|Coachmark|Mention|MentionText|Field\.Picker)|hooks\/(?:usePopover|useTooltip|useChipList|useMentions|useMentionPeek)|overlay\/(?:popover\w*|tooltip\w*|coachmark|usePopoverSync|anchorName))(?:\.[cm]?[jt]sx?)?$/;

const TEST_CALLS = new Set(['it', 'test', 'describe', 'suite']);
const SUITE_CALLS = new Set(['describe', 'suite']);

const SKIP_KEYS = new Set(['parent', 'loc', 'range', 'tokens', 'comments']);

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  if (visit(node) === false) return;
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) for (const child of value) walk(child, visit);
    else if (value && typeof value.type === 'string') walk(value, visit);
  }
}

const isFunction = (node) =>
  node?.type === 'FunctionDeclaration' || node?.type === 'FunctionExpression' || node?.type === 'ArrowFunctionExpression';

function rootName(node) {
  let current = node;
  while (current) {
    if (current.type === 'Identifier') return current.name;
    if (current.type === 'MemberExpression') current = current.object;
    else if (current.type === 'CallExpression') current = current.callee;
    else return null;
  }
  return null;
}

const isTestCallee = (callee) => TEST_CALLS.has(rootName(callee));

function isReference(node) {
  const parent = node.parent;
  if (!parent) return true;
  if (parent.type === 'MemberExpression' && parent.property === node && !parent.computed) return false;
  if (parent.type === 'Property' && parent.key === node && !parent.computed && !parent.shorthand) return false;
  if (parent.type === 'JSXAttribute' && parent.name === node) return false;
  if (parent.type === 'JSXMemberExpression' && parent.property === node) return false;
  return true;
}

const anchoredRule = {
  meta: {
    type: 'problem',
    docs: { description: 'A browser test of an anchored overlay runs and asserts in Chromium, Firefox and WebKit.' },
    schema: [],
    messages: {
      skipsEngine:
        'This browser test of an anchored overlay (Popover, Tooltip, Menu, ChipList, Field.Picker, Coachmark, Mention) {{how}} by server.browser. ' +
        'Its placement and motion broke in WebKit and Firefox after tests that ran only in Chromium (#525, #529). ' +
        'Assert in every engine. Where an engine truly differs, give it its own expected value or tolerance, such as ' +
        "`expect(gap).toBeCloseTo(server.browser === 'webkit' ? 1.5 : 1)`, and put a known Firefox failure on the quarantine in " +
        'packages/design-system/scripts/firefox-quarantine.ts. A test that drives Chromium\'s CDP session (`cdp()`) may run in Chromium only.',
    },
  },
  create(context) {
    const anchoredNames = new Set();
    const fieldNames = new Set();
    let targets = null;
    function targetsOf(identifier) {
      if (!targets) {
        targets = new Map();
        for (const scope of context.sourceCode.scopeManager.scopes) {
          for (const reference of scope.references) {
            const variable = reference.resolved;
            if (!variable) continue;
            const nodes = [];
            for (const def of variable.defs) {
              if (def.type === 'FunctionName') nodes.push(def.node);
              else if (def.type === 'Variable' && def.node.init) nodes.push(def.node.init);
            }
            for (const write of variable.references) if (write.writeExpr && write.writeExpr !== reference.identifier) nodes.push(write.writeExpr);
            targets.set(reference.identifier, nodes);
          }
        }
      }
      return targets.get(identifier) ?? [];
    }

    function reaches(node, match, seen = new Set()) {
      if (seen.has(node)) return false;
      seen.add(node);
      let found = false;
      walk(node, (child) => {
        if (found) return false;
        if (match(child)) {
          found = true;
          return false;
        }
        if (child.type === 'Identifier' || child.type === 'JSXIdentifier') {
          for (const target of targetsOf(child)) {
            if (reaches(target, match, seen)) {
              found = true;
              return false;
            }
          }
        }
        return undefined;
      });
      return found;
    }

    const anchored = (node) =>
      reaches(node, (child) => {
        if ((child.type === 'Identifier' || child.type === 'JSXIdentifier') && isReference(child)) return anchoredNames.has(child.name);
        if (child.type !== 'MemberExpression' && child.type !== 'JSXMemberExpression') return false;
        const { object, property } = child;
        return fieldNames.has(object.name) && typeof property.name === 'string' && property.name.endsWith('Picker');
      });

    const readsEngine = (node) =>
      reaches(node, (child) => {
        if (child.type !== 'MemberExpression' || child.computed || child.property.type !== 'Identifier') return false;
        const object = rootName(child.object);
        return (object === 'server' && child.property.name === 'browser') || (object === 'navigator' && child.property.name === 'userAgent');
      });

    const drivesCdp = (node) => reaches(node, (child) => child.type === 'Identifier' && child.name === 'cdp' && isReference(child));

    function holds(node, match) {
      let found = false;
      walk(node, (child) => {
        if (found) return false;
        if (child !== node && isFunction(child)) return false;
        if (match(child)) found = true;
        return undefined;
      });
      return found;
    }

    const isExpect = (child) => child.type === 'CallExpression' && rootName(child.callee) === 'expect';

    const asserts = (node) => !!node && reaches(node, isExpect);

    const isSkip = (child) =>
      child.type === 'CallExpression' &&
      (rootName(child.callee) === 'skip' || (child.callee.type === 'MemberExpression' && !child.callee.computed && child.callee.property.name === 'skip'));

    function enclosingFunction(node) {
      for (let current = node.parent; current; current = current.parent) if (isFunction(current)) return current;
      return null;
    }

    function leaves(node, gate) {
      if (!node) return false;
      if (holds(node, isSkip)) return true;
      if (!holds(node, (child) => child.type === 'ReturnStatement')) return false;
      const around = enclosingFunction(gate);
      return !!around && asserts(around.body);
    }

    const skipsAssertions = (gate, one, other) => leaves(one, gate) || leaves(other, gate) || asserts(one) !== asserts(other);

    const lastFunction = (call) => [...call.arguments].reverse().find(isFunction) ?? null;

    const testAliases = new Set();
    const suiteAliases = new Set();
    const isTestCall = (call) => call?.type === 'CallExpression' && (isTestCallee(call.callee) || testAliases.has(rootName(call.callee)));
    const testCalls = [];

    function testsIn(body) {
      const inner = testCalls.map(lastFunction).filter((fn) => fn && fn !== body && fn.range[0] >= body.range[0] && fn.range[1] <= body.range[1]);
      const leavesOnly = inner.filter((fn) => !inner.some((other) => other !== fn && other.range[0] >= fn.range[0] && other.range[1] <= fn.range[1]));
      return leavesOnly.length > 0 ? leavesOnly : [body];
    }

    const anchoredTests = (bodies) => bodies.flatMap(testsIn).some((body) => !drivesCdp(body) && anchored(body));

    function isSuiteCall(call) {
      const name = rootName(call.callee);
      if (SUITE_CALLS.has(name)) return true;
      if (!testAliases.has(name)) return false;
      return suiteAliases.has(name);
    }

    function bodiesRunning(node) {
      let helper = null;
      for (let current = node.parent; current; current = current.parent) {
        if (!isFunction(current)) continue;
        const call = current.parent;
        if (isTestCall(call) && call.arguments.includes(current)) {
          if (!isSuiteCall(call)) return [current];
          if (!helper) return [current];
          break;
        }
        const passed = call?.type === 'CallExpression' && call.arguments.includes(current);
        if (!passed) helper = current;
      }
      if (!helper) return [];
      return testCalls
        .filter((call) => !isSuiteCall(call))
        .map(lastFunction)
        .filter((fn) => fn && !(fn.range[0] <= helper.range[0] && fn.range[1] >= helper.range[1]))
        .filter((fn) => reaches(fn, (child) => child === helper));
    }

    function outerCall(node) {
      let current = node;
      let call = null;
      while (current.parent) {
        const parent = current.parent;
        if (parent.type === 'MemberExpression' && parent.object === current) current = parent;
        else if (parent.type === 'CallExpression' && parent.callee === current) {
          current = parent;
          call = parent;
        } else break;
      }
      return { call, top: current };
    }

    function report(node, bodies, how) {
      if (anchoredTests(bodies)) context.report({ node, messageId: 'skipsEngine', data: { how } });
    }

    const gates = [];

    return {
      ImportDeclaration(node) {
        if (node.importKind === 'type') return;
        const whole = typeof node.source.value === 'string' && ANCHORED_MODULE.test(node.source.value);
        for (const specifier of node.specifiers) {
          if (specifier.importKind === 'type') continue;
          const imported = specifier.type === 'ImportSpecifier' ? (specifier.imported.name ?? specifier.imported.value) : null;
          if (whole || (imported && ANCHORED_EXPORTS.has(imported))) anchoredNames.add(specifier.local.name);
          if (imported === 'Field') fieldNames.add(specifier.local.name);
        }
      },
      VariableDeclarator(node) {
        if (node.id.type === 'Identifier' && node.init && TEST_CALLS.has(rootName(node.init))) {
          testAliases.add(node.id.name);
          if (SUITE_CALLS.has(rootName(node.init))) suiteAliases.add(node.id.name);
        }
      },
      CallExpression(node) {
        testCalls.push(node);
        const callee = node.callee;
        if (callee.type !== 'MemberExpression' || callee.computed || !isTestCallee(callee)) return;
        if (callee.property.name !== 'runIf' && callee.property.name !== 'skipIf') return;
        if (!node.arguments[0]) return;
        gates.push({ kind: 'call', node });
      },
      IfStatement(node) {
        gates.push({ kind: 'if', node });
      },
      ConditionalExpression(node) {
        gates.push({ kind: 'branch', node, test: node.test, branches: [node.consequent, node.alternate] });
      },
      LogicalExpression(node) {
        if (node.operator === '&&' || node.operator === '||') gates.push({ kind: 'branch', node, test: node.left, branches: [node.right] });
      },
      'Program:exit'() {
        for (let i = testCalls.length - 1; i >= 0; i -= 1) if (!isTestCall(testCalls[i]) || !lastFunction(testCalls[i])) testCalls.splice(i, 1);
        for (const gate of gates) {
          const { node } = gate;
          if (gate.kind === 'call') {
            if (!readsEngine(node.arguments[0])) continue;
            const how = node.callee.property.name === 'runIf' ? 'runs in one engine only' : 'skips an engine';
            const { call, top } = outerCall(node);
            const declarator = top.parent;
            if (call && call !== node && lastFunction(call)) {
              report(node, [lastFunction(call)], how);
            } else if (declarator?.type === 'VariableDeclarator' && declarator.init === top && declarator.id.type === 'Identifier') {
              const name = declarator.id.name;
              report(node, testCalls.filter((use) => rootName(use.callee) === name).map(lastFunction), how);
            }
            continue;
          }
          const test = gate.kind === 'if' ? node.test : gate.test;
          if (!readsEngine(test)) continue;
          const [one, other] = gate.kind === 'if' ? [node.consequent, node.alternate] : gate.branches;
          if (!skipsAssertions(node, one, other)) continue;
          report(test, bodiesRunning(node), 'skips its assertions in an engine');
        }
      },
    };
  },
};

export default anchoredRule;
