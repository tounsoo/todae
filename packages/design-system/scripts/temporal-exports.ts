// Which public exports need Temporal, read from the code with TypeScript.
//
// - `values`: an export whose parameters, props or return type hold a
//   Temporal value, such as `Calendar.Root`'s `value` or `formatDateRange`'s
//   `range` of two `Temporal.PlainDate`s.
// - `reads`: an export whose code, or code it calls or renders inside the
//   package, reads the global `Temporal` object at run time, such as
//   `Temporal.PlainDate.from(…)`. A type annotation is not a read.
//
// The names are those of the metas (`Calendar.Root`, `formatDate`), so they
// match the schema and the docs. `scripts/docs-claims.mjs` at the repo root checks the docs
// lists against them.
import { join } from 'node:path';
import ts from 'typescript';

const root = join(import.meta.dirname, '..');

export type TemporalExports = { values: string[]; reads: string[] };
/** The code to read: the package's own by default, or a test fixture's. */
export type TemporalSource = { srcDir: string; indexFile: string };
const PACKAGE_SOURCE: TemporalSource = { srcDir: join(root, 'src'), indexFile: join(root, 'src', 'index.ts') };

type InSource = (node: ts.Node) => boolean;

const isTemporalLib = (file: string) => /lib\.[\w.]*temporal[\w.]*\.d\.ts$/i.test(file);

function program(indexFile: string) {
  const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile);
  const options = ts.parseJsonConfigFileContent(config.config, ts.sys, root).options;
  return ts.createProgram([indexFile], options);
}

/** The symbol of `X` or of part `X.Y` of the main entry. */
function exportSymbol(checker: ts.TypeChecker, source: ts.SourceFile, name: string): ts.Symbol | undefined {
  const [head, part] = name.split('.');
  const module = checker.getSymbolAtLocation(source)!;
  const exported = checker.getExportsOfModule(module).find((s) => s.name === head);
  if (!exported) return undefined;
  const symbol = resolve(checker, exported);
  if (part === undefined) return symbol;
  return checker.getTypeOfSymbolAtLocation(symbol, source).getProperty(part);
}

function resolve(checker: ts.TypeChecker, symbol: ts.Symbol) {
  return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

/** True when the type, through its signatures, members, unions and type arguments declared in the package, holds a Temporal type. */
function holdsTemporal(checker: ts.TypeChecker, start: ts.Type, at: ts.Node, inSource: InSource): boolean {
  const seen = new Set<ts.Type>();
  const visit = (type: ts.Type): boolean => {
    if (seen.has(type)) return false;
    seen.add(type);
    const symbol = type.aliasSymbol ?? type.getSymbol();
    if (symbol?.declarations?.some((d) => isTemporalLib(d.getSourceFile().fileName))) return true;
    if (type.isUnionOrIntersection()) return type.types.some(visit);
    for (const signature of [...type.getCallSignatures(), ...type.getConstructSignatures()]) {
      if (visit(signature.getReturnType())) return true;
      for (const param of signature.getParameters()) if (visit(checker.getTypeOfSymbolAtLocation(param, at))) return true;
    }
    const args = (type.aliasTypeArguments ?? []).concat(
      type.flags & ts.TypeFlags.Object && (type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference
        ? checker.getTypeArguments(type as ts.TypeReference)
        : [],
    );
    if (args.some(visit)) return true;
    for (const property of type.getProperties()) {
      // Members from React or the DOM, such as an input's attributes, hold no Temporal.
      if (!property.declarations?.some(inSource)) continue;
      if (visit(checker.getTypeOfSymbolAtLocation(property, at))) return true;
    }
    return false;
  };
  return visit(start);
}

/** True when code reachable from the declarations reads the global Temporal at run time. */
function readsTemporal(checker: ts.TypeChecker, declarations: readonly ts.Declaration[], inSource: InSource): boolean {
  const seen = new Set<ts.Node>();
  const queue: ts.Node[] = declarations.filter(inSource);
  while (queue.length > 0) {
    const node = queue.pop()!;
    if (seen.has(node)) continue;
    seen.add(node);
    let found = false;
    const walk = (child: ts.Node): void => {
      if (found || ts.isTypeNode(child) || ts.isTypeAliasDeclaration(child) || ts.isInterfaceDeclaration(child)) return;
      if (ts.isImportDeclaration(child) || ts.isExportDeclaration(child)) return;
      if (ts.isIdentifier(child)) {
        // `{ Root }` names the property; the value is the `Root` in scope.
        const raw = ts.isShorthandPropertyAssignment(child.parent)
          ? checker.getShorthandAssignmentValueSymbol(child.parent)
          : checker.getSymbolAtLocation(child);
        if (raw) {
          const symbol = resolve(checker, raw);
          if (symbol.name === 'Temporal' && symbol.declarations?.some((d) => isTemporalLib(d.getSourceFile().fileName))) {
            found = true;
            return;
          }
          // In `Field.Icon` or `<Field.Icon>`, follow the part, not the whole `Field` object with its other parts.
          const access = child.parent;
          const part =
            ts.isPropertyAccessExpression(access) && access.expression === child ? checker.getSymbolAtLocation(access.name) : undefined;
          // A part declared only by a type, such as a typed object's member, has its code in the object.
          const followsPart = part?.declarations?.some((d) => inSource(d) && !ts.isTypeElement(d)) ?? false;
          if (!followsPart) for (const declaration of symbol.declarations ?? []) if (inSource(declaration)) queue.push(declaration);
        }
      }
      ts.forEachChild(child, walk);
    };
    ts.forEachChild(node, walk);
    if (found) return true;
  }
  return false;
}

/** The meta names whose exports hold or read Temporal, each list sorted. */
export function temporalExports(metas: readonly { name: string }[], code: TemporalSource = PACKAGE_SOURCE): TemporalExports {
  const inSource: InSource = (node) => node.getSourceFile().fileName.startsWith(code.srcDir);
  const built = program(code.indexFile);
  const checker = built.getTypeChecker();
  const source = built.getSourceFile(code.indexFile)!;
  const values: string[] = [];
  const reads: string[] = [];
  for (const { name } of metas) {
    const symbol = exportSymbol(checker, source, name);
    if (!symbol) continue;
    if (holdsTemporal(checker, checker.getTypeOfSymbolAtLocation(symbol, source), source, inSource)) values.push(name);
    if (readsTemporal(checker, symbol.declarations ?? [], inSource)) reads.push(name);
  }
  return { values: values.sort(), reads: reads.sort() };
}
