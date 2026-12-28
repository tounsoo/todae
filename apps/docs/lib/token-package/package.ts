export type TokenEntry = { kind: 'set'; name: string } | { kind: 'modifier'; name: string; context: string };

export type PackageToken = { path: string; type: string; value: unknown; entry: TokenEntry };

export type PackageSeed = { entry: TokenEntry; tree: Record<string, unknown>; text?: string };

export const TOKENS_FOLDER = 'tokens';
export const BUILD_COMMAND = `npx --no todae-tokens build --resolver ./${TOKENS_FOLDER}/resolver.json`;

export function rowEntry(row: { context: string | null; entry: { kind: 'set' | 'modifier'; name: string; context?: string } }): TokenEntry {
  if (row.entry.kind === 'set') return { kind: 'set', name: row.entry.name };
  return { kind: 'modifier', name: row.entry.name, context: row.entry.context ?? row.context ?? '' };
}

export function ownRoot(name: string): string {
  return name.split('-').join('');
}

export type PackageInput = {
  name: string;
  description?: string;
  tokens?: readonly PackageToken[];
  seeds?: readonly PackageSeed[];
};

type DevTodae = Record<string, unknown>;

export const TODAE_ENTRIES: readonly { kind: 'set' | 'modifier'; name: string; extension: DevTodae }[] = [
  { kind: 'set', name: 'core', extension: { layer: 'core' } },
  {
    kind: 'modifier',
    name: 'appearance',
    extension: { layer: 'appearance', attribute: 'data-appearance', root: true, colorScheme: true },
  },
  {
    kind: 'modifier',
    name: 'density',
    extension: { layer: 'density', rules: ['density-space'], attribute: 'data-density', root: true },
  },
  {
    kind: 'modifier',
    name: 'motion',
    extension: { layer: 'motion', rules: ['motion-preset'], attribute: 'data-motion', inputs: true },
  },
  { kind: 'set', name: 'focus', extension: { layer: 'contract' } },
  { kind: 'set', name: 'button', extension: { layer: 'contract' } },
  {
    kind: 'modifier',
    name: 'buttonVariant',
    extension: { layer: 'contract', attribute: 'data-button-variant', alias: true },
  },
  { kind: 'set', name: 'contract', extension: { layer: 'contract' } },
];

const RESOLVER_SCHEMA = 'https://www.designtokens.org/schemas/2025.10/resolver.json';

export function entryFile(entry: TokenEntry): string {
  if (entry.kind === 'set') return `${entry.name}.json`;
  if (entry.name === 'buttonVariant') return `button.${entry.context}.json`;
  return `${entry.name}/${entry.context}.json`;
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function isGroup(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !('$value' in value);
}

function place(root: Record<string, unknown>, path: string, node: unknown): void {
  const segments = path.split('.');
  let group = root;
  for (const segment of segments.slice(0, -1)) {
    const next = group[segment];
    if (!isGroup(next)) group[segment] = {};
    group = group[segment] as Record<string, unknown>;
  }
  group[segments[segments.length - 1] as string] = node;
}

function entryKey(entry: TokenEntry): string {
  return entry.kind === 'set' ? `set:${entry.name}` : `modifier:${entry.name}:${entry.context}`;
}

export function readsAppearance(entry: { kind: string; name: string }): boolean {
  if (rank(entry) <= rank({ kind: 'modifier', name: 'appearance' })) return false;
  if (entry.kind === 'set') return true;
  const known = TODAE_ENTRIES.find((candidate) => candidate.kind === 'modifier' && candidate.name === entry.name);
  return known === undefined || known.extension.alias === true;
}

function rank(entry: { kind: string; name: string }): number {
  const index = TODAE_ENTRIES.findIndex((known) => known.kind === entry.kind && known.name === entry.name);
  return index === -1 ? TODAE_ENTRIES.length : index;
}

export function tokenPackage({ name, description, tokens = [], seeds = [] }: PackageInput): Record<string, string> {
  const files = new Map<string, { entry: TokenEntry; tree: Record<string, unknown>; text?: string }>();
  const fileFor = (entry: TokenEntry) => {
    const key = entryKey(entry);
    let file = files.get(key);
    if (!file) {
      file = { entry, tree: {} };
      files.set(key, file);
    }
    return file;
  };
  for (const seed of seeds) {
    const file = fileFor(seed.entry);
    Object.assign(file.tree, structuredClone(seed.tree));
    file.text = seed.text;
  }
  // Files keep the order the caller lists entries in, such as light before dark, within Todae's order.
  for (const token of tokens) fileFor(token.entry);
  for (const token of [...tokens].sort((a, b) => a.path.localeCompare(b.path))) {
    const file = fileFor(token.entry);
    file.text = undefined;
    place(file.tree, token.path, { $type: token.type, $value: token.value });
  }

  const ordered = [...files.values()].sort((a, b) => rank(a.entry) - rank(b.entry));

  const sets: Record<string, unknown> = {};
  const modifiers: Record<string, { contexts: Record<string, { $ref: string }[]>; $extensions?: unknown }> = {};
  const order: { $ref: string }[] = [];
  for (const { entry } of ordered) {
    const known = TODAE_ENTRIES.find((candidate) => candidate.kind === entry.kind && candidate.name === entry.name);
    const extensions = { 'dev.todae': known?.extension ?? { layer: 'contract' } };
    const ref = { $ref: `./${entryFile(entry)}` };
    if (entry.kind === 'set') {
      sets[entry.name] = { sources: [ref], $extensions: extensions };
      order.push({ $ref: `#/sets/${entry.name}` });
    } else {
      const modifier = modifiers[entry.name];
      if (modifier) modifier.contexts[entry.context] = [ref];
      else {
        modifiers[entry.name] = { contexts: { [entry.context]: [ref] }, $extensions: extensions };
        order.push({ $ref: `#/modifiers/${entry.name}` });
      }
    }
  }

  const resolver = {
    $schema: RESOLVER_SCHEMA,
    name,
    version: '2025.10',
    ...(description ? { description } : {}),
    sets,
    modifiers,
    resolutionOrder: order,
  };
  const out: Record<string, string> = { 'resolver.json': json(resolver) };
  for (const file of ordered) out[entryFile(file.entry)] = file.text ?? json(file.tree);
  return out;
}
