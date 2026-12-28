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

function isTypeDirective(comment) {
  const text = comment.value.replace(/^\*+/, '').replace(/\*+\/?$/, '').replace(/^\s*\*\s?/gm, '').trim();
  return /^@type\b/.test(text);
}

function documentsPublicApi(source, comment, filename, api) {
  if (!api) return false;
  if (isTypeDirective(comment)) return true;
  if (comment.range[0] <= 1 && api.isEntryFile?.(filename)) return true;
  const token = source.getTokenAfter(comment, { includeComments: false });
  if (!token) return false;
  const node = source.getNodeByRangeIndex(token.range[0]);
  if (!node) return false;
  const declared = declaredName(node);
  if (!declared) return false;
  if (declared.name && api.isPublicFile(filename) && mentionedByPublicType(source, filename, declared.name, api)) {
    return true;
  }
  if (declared.member) {
    return api.isPublicFile(filename) || (declared.memberOf ? api.has(filename, declared.memberOf) : false);
  }
  if (!immediatelyDocuments(comment, node)) return false;
  if (declared.typeLike && api.isPublicFile(filename)) return true;
  return api.has(filename, declared.name);
}

function mentionedByPublicType(source, filename, name, api) {
  const text = source.getText();
  const typeNames = [...(api.files.get(filename) ?? [])];
  return typeNames.some((typeName) => {
    if (typeName === name || typeName === '*') return false;
    const block = new RegExp(`export (?:type|interface) ${typeName}\\b[\\s\\S]*?(?=\\nexport |$)`);
    const match = block.exec(text);
    return Boolean(match && match[0].includes(name));
  });
}

function immediatelyDocuments(comment, node) {
  let current = node;
  while (current) {
    if (current.range && current.range[0] >= comment.range[1]) {
      return (
        current.type === 'ExportNamedDeclaration' ||
        current.type === 'ExportDefaultDeclaration' ||
        current.type === 'FunctionDeclaration' ||
        current.type === 'TSDeclareFunction' ||
        current.type === 'ClassDeclaration' ||
        current.type === 'TSInterfaceDeclaration' ||
        current.type === 'TSTypeAliasDeclaration' ||
        current.type === 'TSEnumDeclaration' ||
        current.type === 'VariableDeclaration' ||
        current.type === 'VariableDeclarator'
      );
    }
    current = current.parent;
  }
  return false;
}

function declaredName(node) {
  let current = node;
  while (current) {
    if (current.type === 'ExportNamedDeclaration' || current.type === 'ExportDefaultDeclaration') {
      if (current.type === 'ExportDefaultDeclaration') return { name: 'default' };
      return declaredName(current.declaration) ?? exportedSpecifier(current);
    }
    if (current.type === 'FunctionDeclaration' || current.type === 'TSDeclareFunction' || current.type === 'ClassDeclaration') {
      return current.id?.name ? { name: current.id.name } : null;
    }
    if (
      current.type === 'TSInterfaceDeclaration' ||
      current.type === 'TSTypeAliasDeclaration' ||
      current.type === 'TSEnumDeclaration'
    ) {
      return current.id?.name ? { name: current.id.name, typeLike: true } : null;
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
      return { name: propertyName(current), member: true, memberOf: enclosingTypeName(current) };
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
    current = current.parent;
  }
  return null;
}

function propertyName(node) {
  if (node.key?.type === 'Identifier') return node.key.name;
  if (node.key?.type === 'Literal') return String(node.key.value);
  return '';
}
