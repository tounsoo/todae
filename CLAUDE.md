@AGENTS.md

## Claude only

- Prove a change with `.claude/skills/verify/SKILL.md` before opening a pull request and before each push of new work.
- `Agent` has no `readonly` parameter. When a subagent must not write, say in its prompt not to edit files, commit or push.
- Thread and subagent briefs use `.claude/task-prompt.md`.
