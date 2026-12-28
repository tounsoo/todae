// JSDoc ships to users of the published library, so it belongs only on that public API.
// A JSDoc on an internal helper, a private workspace, or a name the package does not export
// is private-api-jsdoc. Remove the comment; names and types carry the meaning.
import { findRepoRoot, publicApi } from './public-api.mjs';

const MESSAGE =
  'JSDoc is only for the published library public API. Remove this comment; names and types carry the meaning.';

export default {
  meta: {
    type: 'problem',
    docs: { description: 'JSDoc is only for the published library public API' },
    schema: [],
    messages: { banned: MESSAGE },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    const root = findRepoRoot(filename);
    const api = root ? publicApi(root) : null;
    return {
      Program() {
        const source = context.sourceCode ?? context.getSourceCode();
        for (const comment of source.getAllComments()) {
          if (!isJsdoc(comment)) continue;
          if (documentsPublicApi(source, comment, filename, api)) continue;
          context.report({ loc: comment.loc, messageId: 'banned' });
        }
      },
    };
  },
};

function isJsdoc(comment) {
  return comment.type === 'Block' && comment.value.startsWith('*') && !comment.value.startsWith('!');
}

function documentsPublicApi(source, comment, filename, api) {
  if (!api) return false;
  const token = source.getTokenAfter(comment, { includeComments: false });
  if (!token) return false;
  const node = source.getNodeByRangeIndex(token.range[0]);
  if (!node) return false;
  const declared = declaredName(node);
  if (!declared) return false;
  if (declared.memberOf) {
    return api.has(filename, declared.memberOf);
  }
  return api.has(filename, declared.name);
}

function declaredName(node) {
  let current = node;
  while (current) {
    if (current.type === 'ExportNamedDeclaration' || current.type === 'ExportDefaultDeclaration') {
      if (current.type === 'ExportDefaultDeclaration') return { name: 'default' };
      return declaredName(current.declaration) ?? exportedSpecifier(current);
    }
    if (
      current.type === 'FunctionDeclaration' ||
      current.type === 'ClassDeclaration' ||
      current.type === 'TSInterfaceDeclaration' ||
      current.type === 'TSTypeAliasDeclaration' ||
      current.type === 'TSEnumDeclaration'
    ) {
      return current.id?.name ? { name: current.id.name } : null;
    }
    if (current.type === 'VariableDeclaration') {
      const id = current.declarations[0]?.id;
      return id?.type === 'Identifier' ? { name: id.name } : null;
    }
    if (current.type === 'VariableDeclarator') {
      return current.id?.type === 'Identifier' ? { name: current.id.name } : null;
    }
    if (
      current.type === 'TSPropertySignature' ||
      current.type === 'PropertyDefinition' ||
      current.type === 'TSMethodSignature' ||
      current.type === 'MethodDefinition'
    ) {
      const owner = enclosingTypeName(current);
      return owner ? { name: propertyName(current), memberOf: owner } : null;
    }
    current = current.parent;
  }
  return null;
}

function exportedSpecifier(node) {
  const spec = node.specifiers?.[0];
  if (spec?.exported?.type === 'Identifier') return { name: spec.exported.name };
  return null;
}

function enclosingTypeName(node) {
  let current = node.parent;
  while (current) {
    if (current.type === 'TSInterfaceDeclaration' || current.type === 'ClassDeclaration') return current.id?.name ?? null;
    if (current.type === 'TSTypeAliasDeclaration') return current.id?.name ?? null;
    if (current.type === 'TSTypeLiteral' && current.parent?.type === 'TSTypeAliasDeclaration') {
      return current.parent.id?.name ?? null;
    }
    current = current.parent;
  }
  return null;
}

function propertyName(node) {
  if (node.key?.type === 'Identifier') return node.key.name;
  if (node.key?.type === 'Literal') return String(node.key.value);
  return '';
}
