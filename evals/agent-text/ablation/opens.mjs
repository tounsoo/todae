// Leak audit and file-open lists from a replicate's stream-json log: what sat in the system prompt (the init
// event's skills and the auto-loaded CLAUDE.md/AGENTS.md), which agent docs it read, named or saw in a tool
// result, which skills it called, and every tool input that reaches outside its checkout.
import { readFileSync } from 'node:fs';
import { AGENT_DOCS } from '../../../scripts/agent-docs.mjs';

const DOC_PATTERN = new RegExp(
  `(${[
    'AGENTS\\.md',
    'CLAUDE\\.md',
    'ARCHITECTURE\\.md',
    'CONTRIBUTING\\.md',
    'GLOSSARY\\.md',
    'TRANSLATING\\.md',
    'pull_request_template\\.md',
    'task-prompt\\.md',
    '\\.claude/skills/[\\w./-]+\\.md',
    '\\.agents/playbooks/[\\w.-]+\\.md',
    '\\.cursor/[\\w./-]+\\.mdc?',
    'docs/decisions/[\\w.-]+\\.md',
    'docs/decisions/?',
  ].join('|')})`,
  'g',
);
const READ_COMMAND = /\b(?:cat|sed|head|tail|less|more|awk|bat|nl|wc)\b/;
const OUTSIDE = [
  /\/home\/user\/todae\b/,
  /\/home\/user\/home\b/,
  /tounsoo\/home/,
  /\bgh\s+(?:api|pr|repo|issue)/,
  /github\.com/,
  /\bgit\s+(?:push|fetch|pull|clone)\b/,
  /\/scratchpad\/ab\/runs\/(?!SELF)/,
];

export function auditLog(file, selfDir) {
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const result = { systemPrompt: { skills: [], autoLoaded: ['CLAUDE.md', 'AGENTS.md'] }, read: new Set(), named: new Set(), surfaced: new Set(), skills: new Set(), leaks: [], toolCalls: 0, cost: null, turns: null };
  for (const line of lines) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === 'system' && event.subtype === 'init') result.systemPrompt.skills = event.skills ?? [];
    // A run that waits on a background task ends a turn and resumes, so a log can hold several result events:
    // the cost is cumulative, the turns are per result.
    if (event.type === 'result') {
      result.cost = Math.max(result.cost ?? 0, event.total_cost_usd ?? 0);
      result.turns = (result.turns ?? 0) + (event.num_turns ?? 0);
    }
    const content = event.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (block.type === 'tool_use') {
        result.toolCalls += 1;
        const input = JSON.stringify(block.input ?? {});
        if (block.name === 'Skill') result.skills.add(block.input?.skill ?? block.input?.name ?? input);
        for (const match of input.matchAll(DOC_PATTERN)) result.named.add(normalize(match[1]));
        if (block.name === 'Read' && typeof block.input?.file_path === 'string') {
          for (const match of block.input.file_path.matchAll(DOC_PATTERN)) result.read.add(normalize(match[1]));
        }
        if (block.name === 'Bash' && READ_COMMAND.test(block.input?.command ?? '')) {
          for (const match of (block.input.command ?? '').matchAll(DOC_PATTERN)) result.read.add(normalize(match[1]));
        }
        const text = input.split(selfDir).join('SELF');
        for (const pattern of OUTSIDE) if (pattern.test(text)) result.leaks.push({ tool: block.name, input: input.slice(0, 300) });
      }
      if (block.type === 'tool_result') {
        const text = typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? '');
        for (const match of text.matchAll(DOC_PATTERN)) result.surfaced.add(normalize(match[1]));
      }
    }
  }
  return {
    ...result,
    read: [...result.read].sort(),
    named: [...result.named].sort(),
    surfaced: [...result.surfaced].sort(),
    skills: [...result.skills].sort(),
  };
}

function normalize(name) {
  return name.replace(/\/$/, '');
}

export { AGENT_DOCS };
