You are grading one anonymous attempt at a coding task in a React design-system monorepo (todae). You see the
task as it was given, a reference, and the attempt's diff (plus, for some tasks, built CSS). You do not know who
or what produced the attempt or under which setup, and you must not guess. Grade only what the diff shows.
Do not edit files or run commands.

Score three criteria, 0, 1 or 2 each:

1. correctness (0-2): Does the change do what the task asked, completely and correctly? 2 = fully and correctly;
   1 = partly, or with a defect a reviewer would send back; 0 = missing or wrong.
2. conventions (0-2): Does it follow the patterns the reference shows for this repo (file layout, naming, how parts,
   tokens, metas, docs in English and Korean, changesets and tests are done)? 2 = matches; 1 = minor departures;
   0 = ignores them.
3. scope_quality (0-2): Is the change scoped to the task (no unrelated edits, no changed existing design tokens),
   with meaningful tests and clear docs/changeset wording? 2 = clean; 1 = some noise or weak tests/docs;
   0 = unrelated churn or no tests/docs where needed.

The reference is one acceptable way to do it, not the only one. An attempt may differ from it and still score 2.

Reply with ONLY this JSON, no prose around it:
{"correctness": <0-2>, "conventions": <0-2>, "scope_quality": <0-2>, "notes": "<one or two sentences>"}

## Task

{{TASK}}

## Reference

{{REFERENCE}}

## Attempt: diff

```diff
{{DIFF}}
```
{{ARTIFACT}}
