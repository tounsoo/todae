import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type AstNode = {
  type: string;
  [key: string]: unknown;
};

type RuleContext = {
  report: (descriptor: { node: AstNode; messageId: string; data?: Record<string, string> }) => void;
};

type RuleListener = Record<string, (node: AstNode) => void>;

/** Minimal ESLint flat-config rule shape with zero runtime dependency on `eslint`. */
export type TodaeEslintRule = {
  meta: {
    type: 'problem' | 'suggestion';
    docs: {
      description: string;
      url?: string;
    };
    schema: readonly unknown[];
    messages: Record<string, string>;
  };
  create: (context: RuleContext) => RuleListener;
};

/** ESLint v9+ flat config object returned by `plugin.configs`. */
export type TodaeEslintConfig = {
  name: string;
  plugins: Record<string, TodaeEslintPlugin>;
  rules: Record<string, 'off' | 'warn' | 'error'>;
};

/** Public consumer ESLint plugin exported from `@tounsoo/todae/eslint`. */
export type TodaeEslintPlugin = {
  meta: {
    name: string;
    version: string;
  };
  rules: Readonly<Record<string, TodaeEslintRule>>;
  configs: {
    recommended: TodaeEslintConfig;
    rsc: TodaeEslintConfig;
  };
};

type SchemaComponent = {
  name: string;
  props: Array<{ name: string; type: string; required?: boolean }>;
};

type RenderTargetKind = 'button' | 'link' | 'any';

type PackageMetadata = {
  version: string;
  namespaces: Map<string, string[]>;
  propsByPart: Map<string, Set<string>>;
  renderTargets: Map<string, RenderTargetKind>;
  serverEntryByComponent: Map<string, string>;
};

const FIELD_TYPED_INPUTS: Readonly<Record<string, string>> = {
  number: '<Field.NumberInput>',
  date: '<Field.DateInput>',
  time: '<Field.TimeInput>',
  'datetime-local': '<Field.DateTimeInput>',
  hidden: 'useField().getValueInputProps(options, control)',
};

const WRAPPING_EXPR_TYPES = new Set([
  'ChainExpression',
  'ParenthesizedExpression',
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
]);

let cachedMeta: PackageMetadata | null = null;

function findPackageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i += 1) {
    const pkgPath = join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: string };
      if (parsed.name === '@tounsoo/todae') return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('Could not locate @tounsoo/todae package root.');
}

function slugToPascal(slug: string): string {
  return slug
    .split('-')
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : ''))
    .join('');
}

function renderTargetKindOf(propType: string): RenderTargetKind | null {
  if (!propType.includes('=>')) return null;
  if (propType.includes('ButtonRenderProps')) return 'button';
  if (propType.includes('ComponentPropsWithRef<"a">') || propType.includes("ComponentPropsWithRef<'a'>")) return 'link';
  return 'any';
}

function loadPackageMetadata(): PackageMetadata {
  if (cachedMeta) return cachedMeta;
  const root = findPackageRoot();
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    version: string;
    exports?: Record<string, string | { types?: string; default?: string }>;
  };
  const schema = JSON.parse(readFileSync(join(root, 'schema/components.json'), 'utf8')) as {
    components: SchemaComponent[];
  };

  const namespaces = new Map<string, string[]>();
  const propsByPart = new Map<string, Set<string>>();
  const renderTargets = new Map<string, RenderTargetKind>();

  for (const component of schema.components) {
    const propNames = new Set(component.props.map((prop) => prop.name));
    propsByPart.set(component.name, propNames);
    const dot = component.name.indexOf('.');
    if (dot > 0) {
      const ns = component.name.slice(0, dot);
      const list = namespaces.get(ns) ?? [];
      list.push(component.name);
      namespaces.set(ns, list);
    }
    for (const prop of component.props) {
      if (prop.name === 'render') {
        const kind = renderTargetKindOf(prop.type);
        if (kind) renderTargets.set(component.name, kind);
      }
    }
  }

  const serverEntryByComponent = new Map<string, string>();
  for (const [key, target] of Object.entries(pkg.exports ?? {})) {
    if (!key.startsWith('./')) continue;
    const typesTarget = typeof target === 'object' && target !== null ? target.types : undefined;
    if (typeof typesTarget === 'string' && typesTarget.startsWith('./dist/server/')) {
      const slug = key.slice(2);
      const subpath = `@tounsoo/todae/${slug}`;
      serverEntryByComponent.set(slugToPascal(slug), subpath);
      if (slug === 'badge') {
        serverEntryByComponent.set('categoryTone', subpath);
        serverEntryByComponent.set('CATEGORY_TONES', subpath);
      } else if (slug === 'pagination') {
        serverEntryByComponent.set('paginationRange', subpath);
      }
    }
  }

  cachedMeta = {
    version: pkg.version,
    namespaces,
    propsByPart,
    renderTargets,
    serverEntryByComponent,
  };
  return cachedMeta;
}

const NON_COMPONENT_SUBPATHS = new Set(['eslint', 'stylelint', 'tokens-builder', 'test-setup']);

function isTodaeComponentModule(source: unknown): boolean {
  if (typeof source !== 'string') return false;
  if (source === '@tounsoo/todae') return true;
  if (!source.startsWith('@tounsoo/todae/')) return false;
  const subpath = source.slice('@tounsoo/todae/'.length);
  if (NON_COMPONENT_SUBPATHS.has(subpath) || subpath.startsWith('strings/')) return false;
  return !subpath.includes('.');
}

function recordTodaeImports(node: AstNode, importedMap: Map<string, string>): void {
  if (node.importKind === 'type') return;
  const sourceNode = node.source as AstNode | undefined;
  if (!sourceNode || sourceNode.type !== 'Literal' || !isTodaeComponentModule(sourceNode.value)) return;
  const specifiers = Array.isArray(node.specifiers) ? (node.specifiers as AstNode[]) : [];
  for (const spec of specifiers) {
    if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type') continue;
    const imported = spec.imported as AstNode | undefined;
    const local = spec.local as AstNode | undefined;
    const importedName = imported?.type === 'Identifier' ? String(imported.name) : undefined;
    const localName = local?.type === 'Identifier' ? String(local.name) : undefined;
    if (importedName && localName) importedMap.set(localName, importedName);
  }
}

function resolveJsxName(nameNode: AstNode, importedMap: Map<string, string>): {
  localRoot: string;
  canonical: string;
  parts: string[];
} | null {
  if (nameNode.type === 'JSXIdentifier') {
    const localRoot = String(nameNode.name);
    const canonical = importedMap.get(localRoot);
    return canonical ? { localRoot, canonical, parts: [] } : null;
  }
  if (nameNode.type === 'JSXMemberExpression') {
    const segments: string[] = [];
    let current: AstNode | undefined = nameNode;
    while (current && current.type === 'JSXMemberExpression') {
      const prop = current.property as AstNode | undefined;
      if (!prop || prop.type !== 'JSXIdentifier') return null;
      segments.unshift(String(prop.name));
      current = current.object as AstNode | undefined;
    }
    if (!current || current.type !== 'JSXIdentifier') return null;
    const localRoot = String(current.name);
    const canonical = importedMap.get(localRoot);
    return canonical ? { localRoot, canonical, parts: segments } : null;
  }
  return null;
}

function unwrapExpr(node: AstNode | null | undefined): AstNode | null {
  let current = node ?? null;
  while (current && WRAPPING_EXPR_TYPES.has(current.type)) {
    current = (current.expression as AstNode | undefined) ?? null;
  }
  return current;
}

function staticStringValue(attrValue: AstNode | null | undefined): string | null {
  if (!attrValue) return null;
  if (attrValue.type === 'Literal' && typeof attrValue.value === 'string') return attrValue.value;
  if (attrValue.type === 'JSXExpressionContainer') {
    const expr = unwrapExpr(attrValue.expression as AstNode | undefined);
    if (!expr) return null;
    if (expr.type === 'Literal' && typeof expr.value === 'string') return expr.value;
    if (
      expr.type === 'TemplateLiteral' &&
      Array.isArray(expr.expressions) &&
      expr.expressions.length === 0 &&
      Array.isArray(expr.quasis) &&
      expr.quasis.length === 1
    ) {
      const quasi = expr.quasis[0] as { value?: { cooked?: string } };
      return typeof quasi.value?.cooked === 'string' ? quasi.value.cooked : null;
    }
  }
  return null;
}

function collectExprIntrinsicTags(expr: AstNode | null | undefined, found: string[]): void {
  const inner = unwrapExpr(expr);
  if (!inner) return;
  if (inner.type === 'JSXElement') {
    const opening = inner.openingElement as AstNode | undefined;
    const name = opening?.name as AstNode | undefined;
    if (name && name.type === 'JSXIdentifier') {
      const raw = String(name.name);
      if (/^[a-z]/.test(raw)) found.push(raw);
    }
    return;
  }
  if (inner.type === 'ConditionalExpression') {
    collectExprIntrinsicTags(inner.consequent as AstNode | undefined, found);
    collectExprIntrinsicTags(inner.alternate as AstNode | undefined, found);
    return;
  }
  if (inner.type === 'LogicalExpression') {
    collectExprIntrinsicTags(inner.right as AstNode | undefined, found);
  }
}

function returnedIntrinsicTags(fnNode: AstNode): string[] {
  const body = fnNode.body as AstNode | undefined;
  if (!body) return [];
  const found: string[] = [];
  if (body.type !== 'BlockStatement') {
    collectExprIntrinsicTags(body, found);
    return found;
  }
  const walk = (stmt: AstNode | null | undefined): void => {
    if (!stmt) return;
    if (stmt.type === 'FunctionDeclaration' || stmt.type === 'FunctionExpression' || stmt.type === 'ArrowFunctionExpression') {
      return;
    }
    if (stmt.type === 'ReturnStatement') {
      collectExprIntrinsicTags(stmt.argument as AstNode | undefined, found);
      return;
    }
    for (const [key, value] of Object.entries(stmt)) {
      if (key === 'parent' || key === 'loc' || key === 'range') continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item && typeof item === 'object' && 'type' in item) walk(item as AstNode);
        }
      } else if (value && typeof value === 'object' && 'type' in value) {
        walk(value as AstNode);
      }
    }
  };
  for (const stmt of (body.body as AstNode[]) ?? []) walk(stmt);
  return found;
}

function hasUseClientDirective(program: AstNode): boolean {
  const body = Array.isArray(program.body) ? (program.body as AstNode[]) : [];
  for (const stmt of body) {
    if (stmt.type !== 'ExpressionStatement') break;
    const expr = stmt.expression as AstNode | undefined;
    if (!expr || expr.type !== 'Literal' || typeof expr.value !== 'string') break;
    if (expr.value === 'use client') return true;
  }
  return false;
}

const noBareNamespace: TodaeEslintRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow rendering a Todae compound namespace object directly instead of a part such as <Button.Root>.',
      url: 'https://todae.omsoo.design/composition',
    },
    schema: [],
    messages: {
      bareNamespace: '<{{local}}> renders the {{canonical}} namespace object instead of a part. Render <{{suggestion}}> instead.',
    },
  },
  create(context) {
    const { namespaces } = loadPackageMetadata();
    const importedMap = new Map<string, string>();
    return {
      ImportDeclaration(node) {
        recordTodaeImports(node, importedMap);
      },
      JSXOpeningElement(node) {
        const resolved = resolveJsxName(node.name as AstNode, importedMap);
        if (!resolved || resolved.parts.length !== 0) return;
        const parts = namespaces.get(resolved.canonical);
        if (!parts || parts.length === 0) return;
        const rootPart = parts.includes(`${resolved.canonical}.Root`) ? `${resolved.canonical}.Root` : parts[0]!;
        const suffix = rootPart.slice(resolved.canonical.length + 1);
        context.report({
          node,
          messageId: 'bareNamespace',
          data: {
            local: resolved.localRoot,
            canonical: resolved.canonical,
            suggestion: `${resolved.localRoot}.${suffix}`,
          },
        });
      },
    };
  },
};

const noInvalidRenderProp: TodaeEslintRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Require render props on Todae interactive parts to be render functions returning an appropriate element.',
      url: 'https://todae.omsoo.design/button',
    },
    schema: [],
    messages: {
      notFunction: '<{{part}}> render expects a function `(props) => ReactElement`, not a JSX element or literal.',
      invalidButtonTarget:
        '<{{part}} render={…}> returning <{{tag}}> cannot carry button semantics. Return <a>, <button>, or a router link component.',
      invalidLinkTarget: '<{{part}} render={…}> returning <{{tag}}> cannot carry link semantics. Return <a> or a router link component.',
    },
  },
  create(context) {
    const { renderTargets } = loadPackageMetadata();
    const importedMap = new Map<string, string>();
    return {
      ImportDeclaration(node) {
        recordTodaeImports(node, importedMap);
      },
      JSXOpeningElement(node) {
        const resolved = resolveJsxName(node.name as AstNode, importedMap);
        if (!resolved || resolved.parts.length !== 1) return;
        const fullName = `${resolved.canonical}.${resolved.parts[0]}`;
        const targetKind = renderTargets.get(fullName);
        if (!targetKind) return;

        const attrs = Array.isArray(node.attributes) ? (node.attributes as AstNode[]) : [];
        for (const attr of attrs) {
          if (attr.type !== 'JSXAttribute') continue;
          const attrName = attr.name as AstNode | undefined;
          if (!attrName || attrName.type !== 'JSXIdentifier' || attrName.name !== 'render') continue;
          const value = attr.value as AstNode | null | undefined;
          if (!value) continue;

          if (value.type === 'Literal') {
            context.report({ node: attr, messageId: 'notFunction', data: { part: fullName } });
            continue;
          }
          if (value.type !== 'JSXExpressionContainer') continue;
          const expr = unwrapExpr(value.expression as AstNode | undefined);
          if (!expr) continue;

          if (expr.type === 'JSXElement' || expr.type === 'JSXFragment' || expr.type === 'Literal' || expr.type === 'TemplateLiteral') {
            context.report({ node: attr, messageId: 'notFunction', data: { part: fullName } });
            continue;
          }
          if (expr.type !== 'ArrowFunctionExpression' && expr.type !== 'FunctionExpression') continue;

          for (const tag of returnedIntrinsicTags(expr)) {
            if (targetKind === 'button' && tag !== 'a' && tag !== 'button') {
              context.report({ node: attr, messageId: 'invalidButtonTarget', data: { part: fullName, tag } });
            } else if (targetKind === 'link' && tag !== 'a') {
              context.report({ node: attr, messageId: 'invalidLinkTarget', data: { part: fullName, tag } });
            }
          }
        }
      },
    };
  },
};

const noFieldTypedInput: TodaeEslintRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow numeric, date/time, or hidden type values on Field.TextInput.',
      url: 'https://todae.omsoo.design/field/number-input',
    },
    schema: [],
    messages: {
      wrongInputType: '<Field.TextInput type="{{inputType}}"> is not supported in Todae. Use {{replacement}} instead.',
    },
  },
  create(context) {
    const importedMap = new Map<string, string>();
    return {
      ImportDeclaration(node) {
        recordTodaeImports(node, importedMap);
      },
      JSXOpeningElement(node) {
        const resolved = resolveJsxName(node.name as AstNode, importedMap);
        if (!resolved || resolved.canonical !== 'Field' || resolved.parts.length !== 1 || resolved.parts[0] !== 'TextInput') return;

        const attrs = Array.isArray(node.attributes) ? (node.attributes as AstNode[]) : [];
        for (const attr of attrs) {
          if (attr.type !== 'JSXAttribute') continue;
          const attrName = attr.name as AstNode | undefined;
          if (!attrName || attrName.type !== 'JSXIdentifier' || attrName.name !== 'type') continue;
          const value = staticStringValue(attr.value as AstNode | null | undefined);
          if (!value) continue;
          const replacement = FIELD_TYPED_INPUTS[value];
          if (!replacement) continue;
          context.report({
            node: attr,
            messageId: 'wrongInputType',
            data: { inputType: value, replacement },
          });
        }
      },
    };
  },
};

const propNaming: TodaeEslintRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Enforce Todae form state prop names (disabled and invalid) on Todae components.',
      url: 'https://todae.omsoo.design/field',
    },
    schema: [],
    messages: {
      useCanonical: '<{{part}}> uses "{{expected}}", not "{{actual}}".',
    },
  },
  create(context) {
    const { propsByPart } = loadPackageMetadata();
    const importedMap = new Map<string, string>();
    return {
      ImportDeclaration(node) {
        recordTodaeImports(node, importedMap);
      },
      JSXOpeningElement(node) {
        const resolved = resolveJsxName(node.name as AstNode, importedMap);
        if (!resolved || resolved.parts.length > 1) return;
        const fullName = resolved.parts.length === 1 ? `${resolved.canonical}.${resolved.parts[0]}` : resolved.canonical;
        const declaredProps = propsByPart.get(fullName);
        if (!declaredProps) return;

        const attrs = Array.isArray(node.attributes) ? (node.attributes as AstNode[]) : [];
        for (const attr of attrs) {
          if (attr.type !== 'JSXAttribute') continue;
          const attrName = attr.name as AstNode | undefined;
          if (!attrName || attrName.type !== 'JSXIdentifier') continue;
          const name = String(attrName.name);
          if (name === 'isDisabled' && !declaredProps.has('isDisabled') && declaredProps.has('disabled')) {
            context.report({
              node: attr,
              messageId: 'useCanonical',
              data: { part: fullName, expected: 'disabled', actual: name },
            });
          } else if ((name === 'isInvalid' || name === 'error') && !declaredProps.has(name) && declaredProps.has('invalid')) {
            context.report({
              node: attr,
              messageId: 'useCanonical',
              data: { part: fullName, expected: 'invalid', actual: name },
            });
          }
        }
      },
    };
  },
};

const preferServerEntry: TodaeEslintRule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Prefer server-safe @tounsoo/todae/<component> subpaths outside "use client" modules.',
      url: 'https://todae.omsoo.design/guides/get-started',
    },
    schema: [],
    messages: {
      preferSubpath:
        'Import "{{name}}" from "{{subpath}}" instead of "@tounsoo/todae" so this Server Component does not pull in the client entry.',
    },
  },
  create(context) {
    const { serverEntryByComponent } = loadPackageMetadata();
    let isClientFile = false;
    return {
      Program(node) {
        isClientFile = hasUseClientDirective(node);
      },
      ImportDeclaration(node) {
        if (isClientFile || node.importKind === 'type') return;
        const sourceNode = node.source as AstNode | undefined;
        if (!sourceNode || sourceNode.type !== 'Literal' || sourceNode.value !== '@tounsoo/todae') return;
        const specifiers = Array.isArray(node.specifiers) ? (node.specifiers as AstNode[]) : [];
        for (const spec of specifiers) {
          if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type') continue;
          const imported = spec.imported as AstNode | undefined;
          if (!imported || imported.type !== 'Identifier') continue;
          const name = String(imported.name);
          const subpath = serverEntryByComponent.get(name);
          if (!subpath) continue;
          context.report({
            node: spec,
            messageId: 'preferSubpath',
            data: { name, subpath },
          });
        }
      },
    };
  },
};

/** Consumer ESLint rules for applications and design systems built on `@tounsoo/todae`. */
export const rules: Readonly<Record<string, TodaeEslintRule>> = {
  'no-bare-namespace': noBareNamespace,
  'no-invalid-render-prop': noInvalidRenderProp,
  'no-field-typed-input': noFieldTypedInput,
  'prop-naming': propNaming,
  'prefer-server-entry': preferServerEntry,
};

const RECOMMENDED_RULES: Record<string, 'off' | 'warn' | 'error'> = {
  'todae/no-bare-namespace': 'error',
  'todae/no-invalid-render-prop': 'error',
  'todae/no-field-typed-input': 'error',
  'todae/prop-naming': 'error',
};

const { version } = loadPackageMetadata();

/** Consumer ESLint v9+ flat-config plugin with `recommended` and `rsc` configs. */
export const plugin: TodaeEslintPlugin = {
  meta: {
    name: '@tounsoo/todae',
    version,
  },
  rules,
  configs: {} as TodaeEslintPlugin['configs'],
};

plugin.configs.recommended = {
  name: 'todae/recommended',
  plugins: { todae: plugin },
  rules: RECOMMENDED_RULES,
};

plugin.configs.rsc = {
  name: 'todae/rsc',
  plugins: { todae: plugin },
  rules: {
    ...RECOMMENDED_RULES,
    'todae/prefer-server-entry': 'warn',
  },
};

export default plugin;
