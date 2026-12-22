import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkUsage } from '../../../lib/docs-mcp/check-usage';
import { tokensOf } from '../../../lib/docs-mcp/units';

const { POST } = await import('./route');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const SKILL_PATH = resolve(ROOT, 'skills/todae/SKILL.md');
const SKILL = readFileSync(SKILL_PATH, 'utf8');
const PKG = JSON.parse(readFileSync(resolve(ROOT, 'packages/design-system/package.json'), 'utf8')) as {
  exports: Record<string, unknown>;
};
const CLI_SOURCE = readFileSync(resolve(ROOT, 'packages/design-system/scripts/tokens/cli.ts'), 'utf8');

const FENCE = /^```(\w+)?\n([\s\S]*?)^```/gm;
const SNAKE_CASE = /`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g;
const SUBPATH = /`@tounsoo\/todae\/([a-z0-9./-]+)`/gi;
const CLI_CMD = /`todae-tokens ([a-z][a-z0-9-]*)`/g;

async function registeredToolNames(): Promise<Set<string>> {
  const response = await POST(
    new Request('https://todae.local/api/mcp', {
      method: 'POST',
      headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      duplex: 'half',
    } as RequestInit),
  );
  const text = await response.text();
  const data = text.split('\n').find((line) => line.startsWith('data: '))?.slice('data: '.length) ?? text;
  const body = JSON.parse(data) as { result?: { tools?: Array<{ name: string }> } };
  return new Set((body.result?.tools ?? []).map((tool) => tool.name));
}

describe('consumer agent skill (skills/todae/SKILL.md)', () => {
  it('has valid Agent Skill frontmatter and stays concise', () => {
    const match = SKILL.match(/^---\n([\s\S]*?)\n---\n/);
    expect(match).not.toBeNull();
    const frontmatter = match![1]!;
    expect(frontmatter).toMatch(/^name:\s*todae$/m);
    expect(frontmatter).toMatch(/^description:\s*.{20,}$/m);
    expect(SKILL.split('\n').length).toBeLessThanOrEqual(120);
    expect(tokensOf(SKILL.length)).toBeLessThanOrEqual(1500);
  });

  it('names only registered MCP tools, real package subpaths, and real todae-tokens subcommands', async () => {
    const tools = await registeredToolNames();
    const withoutFences = SKILL.replace(FENCE, '');

    const mentionedTools = [...withoutFences.matchAll(SNAKE_CASE)]
      .map((m) => m[1]!)
      .filter((name) => name !== 'node_modules');
    expect(mentionedTools.length).toBeGreaterThan(0);
    for (const toolName of mentionedTools) {
      expect(tools.has(toolName), `unknown MCP tool "${toolName}" in SKILL.md`).toBe(true);
    }

    const exportedSubpaths = new Set(Object.keys(PKG.exports).filter((k) => k.startsWith('./')).map((k) => k.slice(2)));
    const mentionedSubpaths = [...withoutFences.matchAll(SUBPATH)].map((m) => m[1]!);
    expect(mentionedSubpaths.length).toBeGreaterThan(0);
    for (const subpath of mentionedSubpaths) {
      expect(exportedSubpaths.has(subpath), `unknown package subpath "@tounsoo/todae/${subpath}" in SKILL.md`).toBe(true);
    }

    const mentionedCmds = [...withoutFences.matchAll(CLI_CMD)].map((m) => m[1]!);
    expect(mentionedCmds.length).toBeGreaterThan(0);
    for (const cmd of mentionedCmds) {
      expect(CLI_SOURCE, `unknown todae-tokens subcommand "${cmd}" in SKILL.md`).toContain(`'${cmd}'`);
    }
  });

  it('contains only valid TSX and CSS code examples according to checkUsage', () => {
    const blocks = [...SKILL.matchAll(FENCE)];
    const tsxBlocks = blocks.filter((m) => m[1] === 'tsx').map((m) => m[2]!);
    const cssBlocks = blocks.filter((m) => m[1] === 'css').map((m) => m[2]!);

    expect(tsxBlocks.length).toBeGreaterThan(0);
    expect(cssBlocks.length).toBeGreaterThan(0);

    for (const code of tsxBlocks) {
      const result = checkUsage({ code });
      expect(result.issues, code).toEqual([]);
      expect(result.ok).toBe(true);
    }
    for (const css of cssBlocks) {
      const result = checkUsage({ css });
      expect(result.issues, css).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });
});
