import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporalExports } from './temporal-exports.ts';

const srcDir = join(import.meta.dirname, '__fixtures__', 'temporal');
const names = ['Field.DateInput', 'Field.Icon', 'holdsOnly', 'iconOnly', 'typedMember'].map((name) => ({ name }));

describe('temporalExports', () => {
  const facts = temporalExports(names, { srcDir, indexFile: join(srcDir, 'index.ts') });

  it("follows a typed object's member into its code", () => {
    expect(facts.reads).toContain('typedMember');
  });

  it('follows one part of a namespace object, not its siblings', () => {
    expect(facts.reads).toContain('Field.DateInput');
    expect(facts.reads).not.toContain('iconOnly');
    expect(facts.reads).not.toContain('Field.Icon');
  });

  it('counts a Temporal type as a value, not a read', () => {
    expect(facts.values).toEqual(['holdsOnly']);
    expect(facts.reads).toEqual(['Field.DateInput', 'typedMember']);
  });
});
