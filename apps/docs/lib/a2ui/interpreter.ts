export const BASIC_CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

export type A2uiComponent = {
  id: string;
  component: string;
  [key: string]: unknown;
};

export type A2uiChildRef = string | { id: string; basePath?: string };

export type A2uiSurfaceState = {
  id: string;
  catalogId: string;
  rootId: string;
  components: Record<string, A2uiComponent>;
  data: unknown;
};

export type A2uiParseResult =
  | { ok: true; surfaces: A2uiSurfaceState[]; warnings: string[] }
  | { ok: false; error: string };

export type A2uiActionEvent = {
  surfaceId: string;
  name: string;
  context: Record<string, unknown>;
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unescapeSegment(segment: string): string {
  return segment.replaceAll('~1', '/').replaceAll('~0', '~');
}

export function splitPointer(pointer: string): string[] | null {
  if (pointer === '' || pointer === '/') return [];
  if (!pointer.startsWith('/')) return null;
  const segments = pointer.slice(1).split('/').map(unescapeSegment);
  for (const segment of segments) {
    if (FORBIDDEN_KEYS.has(segment)) return null;
  }
  return segments;
}

export function joinPointer(basePath: string | undefined, path: string): string {
  if (!basePath || basePath === '/') return path;
  const trimmedBase = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;
  if (path === '' || path === '/') return trimmedBase;
  return path.startsWith('/') ? `${trimmedBase}${path}` : `${trimmedBase}/${path}`;
}

const ARRAY_INDEX = /^(?:0|[1-9]\d*)$/;

function parseArrayIndex(segment: string): number | null {
  if (!ARRAY_INDEX.test(segment)) return null;
  const index = Number(segment);
  return Number.isSafeInteger(index) ? index : null;
}

export function getAtPath(data: unknown, pointer: string): unknown {
  const segments = splitPointer(pointer);
  if (segments === null) return undefined;
  let current: unknown = data;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      const index = parseArrayIndex(segment);
      if (index === null || index >= current.length) return undefined;
      current = current[index];
    } else if (isPlainRecord(current) && Object.hasOwn(current, segment)) {
      current = current[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

export function setAtPath(data: unknown, pointer: string, value: unknown): unknown {
  const segments = splitPointer(pointer);
  if (segments === null) return data;
  if (segments.length === 0) return value;

  function assign(current: unknown, depth: number): unknown {
    const key = segments![depth]!;
    const isLeaf = depth === segments!.length - 1;
    if (Array.isArray(current)) {
      const index = parseArrayIndex(key);
      if (index === null || index > current.length) return current;
      const copy = [...current];
      copy[index] = isLeaf ? value : assign(copy[index], depth + 1);
      return copy;
    }
    const base = isPlainRecord(current) ? current : {};
    return {
      ...base,
      [key]: isLeaf ? value : assign(Object.hasOwn(base, key) ? base[key] : undefined, depth + 1),
    };
  }

  return assign(data, 0);
}

export function extractBindingPath(value: unknown, basePath?: string): string | null {
  if (!isPlainRecord(value)) return null;
  const raw = typeof value['@path'] === 'string' ? value['@path'] : typeof value.path === 'string' ? value.path : null;
  if (raw === null) return null;
  const resolved = joinPointer(basePath, raw);
  return splitPointer(resolved) === null ? null : resolved;
}

export function resolveDynamicValue(value: unknown, data: unknown, basePath?: string): unknown {
  const path = extractBindingPath(value, basePath);
  if (path !== null) return getAtPath(data, path);
  return value;
}

export function resolveActionEvent(
  action: unknown,
  surfaceId: string,
  data: unknown,
  basePath?: string,
): A2uiActionEvent | null {
  if (!isPlainRecord(action)) return null;
  const event = isPlainRecord(action.event) ? action.event : action;
  if (typeof event.name !== 'string' || event.name.trim() === '') return null;
  const rawContext = isPlainRecord(event.context) ? event.context : {};
  const context: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(rawContext)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    context[key] = resolveDynamicValue(entry, data, basePath);
  }
  return { surfaceId, name: event.name, context };
}

export function parseA2uiMessages(source: string): A2uiParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }

  if (!Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON array of A2UI v1.0 messages.' };
  }

  const surfaces = new Map<string, A2uiSurfaceState>();
  const warnings: string[] = [];

  for (let index = 0; index < parsed.length; index++) {
    const message = parsed[index];
    if (!isPlainRecord(message)) {
      return { ok: false, error: `Message ${index} must be an object.` };
    }
    if (message.version !== '1.0') {
      return { ok: false, error: `Message ${index} must set "version": "1.0".` };
    }

    if (isPlainRecord(message.createSurface)) {
      const surfaceId = message.createSurface.surfaceId;
      if (typeof surfaceId !== 'string' || surfaceId.trim() === '') {
        return { ok: false, error: `Message ${index} createSurface requires a non-empty surfaceId.` };
      }
      const catalogId =
        typeof message.createSurface.catalogId === 'string' && message.createSurface.catalogId.trim() !== ''
          ? message.createSurface.catalogId
          : BASIC_CATALOG_ID;
      const rootId =
        typeof message.createSurface.rootId === 'string' && message.createSurface.rootId.trim() !== ''
          ? message.createSurface.rootId
          : 'root';
      surfaces.set(surfaceId, { id: surfaceId, catalogId, rootId, components: Object.create(null) as Record<string, A2uiComponent>, data: {} });
      continue;
    }

    if (isPlainRecord(message.deleteSurface)) {
      const surfaceId = message.deleteSurface.surfaceId;
      if (typeof surfaceId !== 'string' || surfaceId.trim() === '') {
        return { ok: false, error: `Message ${index} deleteSurface requires a non-empty surfaceId.` };
      }
      surfaces.delete(surfaceId);
      continue;
    }

    if (isPlainRecord(message.updateComponents)) {
      const surfaceId = message.updateComponents.surfaceId;
      const components = message.updateComponents.components;
      if (typeof surfaceId !== 'string' || !Array.isArray(components)) {
        return { ok: false, error: `Message ${index} updateComponents requires surfaceId and a components array.` };
      }
      const surface = surfaces.get(surfaceId);
      if (!surface) {
        warnings.push(`Message ${index} references unknown surface "${surfaceId}".`);
        continue;
      }
      for (const item of components) {
        if (!isPlainRecord(item) || typeof item.id !== 'string' || typeof item.component !== 'string') {
          return { ok: false, error: `Message ${index} contains a component without string id and component fields.` };
        }
        if (FORBIDDEN_KEYS.has(item.id)) {
          return { ok: false, error: `Message ${index} uses a reserved component id "${item.id}".` };
        }
        surface.components[item.id] = item as A2uiComponent;
      }
      continue;
    }

    if (isPlainRecord(message.updateDataModel)) {
      const surfaceId = message.updateDataModel.surfaceId;
      if (typeof surfaceId !== 'string') {
        return { ok: false, error: `Message ${index} updateDataModel requires surfaceId.` };
      }
      const surface = surfaces.get(surfaceId);
      if (!surface) {
        warnings.push(`Message ${index} references unknown surface "${surfaceId}".`);
        continue;
      }
      const pointer = typeof message.updateDataModel.path === 'string' ? message.updateDataModel.path : '/';
      if (splitPointer(pointer) === null) {
        return { ok: false, error: `Message ${index} has an invalid JSON Pointer path "${pointer}".` };
      }
      surface.data = setAtPath(surface.data, pointer, message.updateDataModel.value);
      continue;
    }

    warnings.push(`Message ${index} has no recognized v1.0 operation.`);
  }

  return { ok: true, surfaces: [...surfaces.values()], warnings };
}

export const MAX_RENDER_NODES = 250;

export type SurfaceTreeNode =
  | { kind: 'cycle'; id: string }
  | {
      kind: 'node';
      component: A2uiComponent;
      basePath?: string;
      child?: SurfaceTreeNode | null;
      children?: SurfaceTreeNode[];
      tabs?: { title: unknown; child: SurfaceTreeNode | null }[];
      trigger?: SurfaceTreeNode | null;
      content?: SurfaceTreeNode | null;
    };

function resolveChildRef(ref: unknown, fallbackBase?: string): { id: string; basePath?: string } | null {
  if (typeof ref === 'string') return { id: ref, basePath: fallbackBase };
  if (isPlainRecord(ref) && typeof ref.id === 'string') {
    return { id: ref.id, basePath: typeof ref.basePath === 'string' ? ref.basePath : fallbackBase };
  }
  return null;
}

export function buildSurfaceTree(
  surface: A2uiSurfaceState,
  maxNodes = MAX_RENDER_NODES,
): SurfaceTreeNode | null {
  let remaining = maxNodes;

  function visit(targetId: string, basePath: string | undefined, ancestors: ReadonlySet<string>): SurfaceTreeNode | null {
    if (ancestors.has(targetId)) return { kind: 'cycle', id: targetId };
    if (remaining <= 0) return null;
    const component = Object.hasOwn(surface.components, targetId) ? surface.components[targetId] : undefined;
    if (!component) return null;
    remaining -= 1;

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(targetId);

    const visitRef = (ref: unknown): SurfaceTreeNode | null => {
      const target = resolveChildRef(ref, basePath);
      return target ? visit(target.id, target.basePath, nextAncestors) : null;
    };

    const result: Extract<SurfaceTreeNode, { kind: 'node' }> = {
      kind: 'node',
      component,
      basePath,
    };

    if (component.component === 'Card' || component.component === 'Button') {
      result.child = visitRef(component.child);
    } else if (component.component === 'Row' || component.component === 'Column' || component.component === 'List') {
      const refs = Array.isArray(component.children) ? component.children : [];
      result.children = refs.map(visitRef).filter((entry): entry is SurfaceTreeNode => entry !== null);
    } else if (component.component === 'Tabs') {
      const rawTabs = Array.isArray(component.tabs) ? component.tabs : [];
      result.tabs = rawTabs
        .filter((entry): entry is Record<string, unknown> => isPlainRecord(entry))
        .map((entry) => ({ title: entry.title, child: visitRef(entry.child) }));
    } else if (component.component === 'Modal') {
      result.trigger = visitRef(component.trigger);
      result.content = visitRef(component.content);
    }

    return result;
  }

  return visit(surface.rootId, undefined, new Set());
}
