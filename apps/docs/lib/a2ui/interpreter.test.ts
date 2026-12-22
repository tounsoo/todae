import { describe, expect, it } from 'vitest';
import {
  buildSurfaceTree,
  extractBindingPath,
  getAtPath,
  joinPointer,
  parseA2uiMessages,
  resolveActionEvent,
  resolveDynamicValue,
  setAtPath,
} from './interpreter';
import { A2UI_SAMPLES, formatA2uiSample } from './presets';

describe('A2UI v1.0 interpreter', () => {
  it('parses every built-in sample payload cleanly with no warnings', () => {
    for (const sample of A2UI_SAMPLES) {
      const result = parseA2uiMessages(formatA2uiSample(sample.id));
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.warnings).toEqual([]);
        expect(result.surfaces).toHaveLength(1);
        expect(result.surfaces[0]!.components[result.surfaces[0]!.rootId]).toBeDefined();
      }
    }
  });

  it('resolves and updates JSON Pointer paths including escaped segments', () => {
    const start = { user: { name: 'Ada' }, 'a/b': { 'c~d': 42 } };
    expect(getAtPath(start, '/user/name')).toBe('Ada');
    expect(getAtPath(start, '/a~1b/c~0d')).toBe(42);
    const updated = setAtPath(start, '/user/role', 'Admin');
    expect(getAtPath(updated, '/user/role')).toBe('Admin');
    expect(getAtPath(start, '/user/role')).toBeUndefined();
    expect(setAtPath(start, '/', { replaced: true })).toEqual({ replaced: true });
  });

  it('rejects prototype pollution keys in pointers and component ids', () => {
    expect(getAtPath({}, '/__proto__/polluted')).toBeUndefined();
    const original = { ok: true };
    expect(setAtPath(original, '/constructor/prototype/polluted', true)).toBe(original);
    const badId = parseA2uiMessages(
      JSON.stringify([
        { version: '1.0', createSurface: { surfaceId: 'main' } },
        { version: '1.0', updateComponents: { surfaceId: 'main', components: [{ id: '__proto__', component: 'Text', text: 'x' }] } },
      ]),
    );
    expect(badId.ok).toBe(false);
  });

  it('supports basePath on @path and path bindings and resolves action contexts', () => {
    const data = { items: [{ title: 'First' }, { title: 'Second' }] };
    expect(joinPointer('/items/1', '/title')).toBe('/items/1/title');
    expect(extractBindingPath({ '@path': '/title' }, '/items/1')).toBe('/items/1/title');
    expect(resolveDynamicValue({ path: '/title' }, data, '/items/0')).toBe('First');
    const event = resolveActionEvent(
      { event: { name: 'select', context: { title: { '@path': '/title' }, static: 7 } } },
      'main',
      data,
      '/items/1',
    );
    expect(event).toEqual({ surfaceId: 'main', name: 'select', context: { title: 'Second', static: 7 } });
  });

  it('handles deleteSurface and rejects non-v1.0 or non-array payloads', () => {
    const deleted = parseA2uiMessages(
      JSON.stringify([
        { version: '1.0', createSurface: { surfaceId: 'temp' } },
        { version: '1.0', deleteSurface: { surfaceId: 'temp' } },
      ]),
    );
    expect(deleted).toEqual({ ok: true, surfaces: [], warnings: [] });

    expect(parseA2uiMessages('{bad').ok).toBe(false);
    expect(parseA2uiMessages('{}').ok).toBe(false);
    expect(parseA2uiMessages(JSON.stringify([{ version: '0.8', createSurface: { surfaceId: 'x' } }])).ok).toBe(false);
  });

  it('rejects non-RFC 6901 array indices and out-of-bounds sparse array writes', () => {
    const list = ['a', 'b'];
    expect(getAtPath(list, '//')).toBeUndefined();
    expect(getAtPath(list, '/00')).toBeUndefined();
    expect(getAtPath(list, '/1e0')).toBeUndefined();
    expect(getAtPath(list, '/ 0 ')).toBeUndefined();
    expect(getAtPath(list, '/0')).toBe('a');

    expect(setAtPath(list, '/99999999', 'boom')).toBe(list);
    expect(setAtPath(list, '/00', 'boom')).toBe(list);
    expect(setAtPath(list, '/2', 'c')).toEqual(['a', 'b', 'c']);
  });

  it('caps diamond DAG expansion cleanly via buildSurfaceTree', () => {
    const components = [];
    for (let i = 0; i < 12; i++) {
      components.push({ id: `n${i}`, component: 'Column', children: [`n${i + 1}`, `n${i + 1}`] });
    }
    components.push({ id: 'n12', component: 'Text', text: 'leaf' });
    const parsed = parseA2uiMessages(
      JSON.stringify([
        { version: '1.0', createSurface: { surfaceId: 'dag', rootId: 'n0' } },
        { version: '1.0', updateComponents: { surfaceId: 'dag', components } },
      ]),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const tree = buildSurfaceTree(parsed.surfaces[0]!, 20);
    let count = 0;
    const walk = (node: typeof tree) => {
      if (!node || node.kind !== 'node') return;
      count += 1;
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);
    expect(count).toBe(20);
  });
});
