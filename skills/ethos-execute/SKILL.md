---
name: ethos-execute
description: Carry an approved task through to working, verified code with small reversible changes.
whenToUse: The task is understood and approved; the job is to build it.
---

# Ethos Execute

Take an approved task to working code with evidence that it works.

## Workflow

1. **Confirm the task is buildable.** If the scope is still unclear or unapproved, stop and run `ethos-plan`.
2. **Break the work into independent units.** Use `todo_write` with one item per concrete step. Mark items in progress only when you are working on them.
3. **Choose the smallest coordination that fits.**
   - One unit: implement directly.
   - Several independent units: start `subagent` calls with `agent_preset: ethos-exec` together in one message, then integrate.
   - Long or unbounded: use a DSH goal or the `ethos-ralph` skill.
   - Coordinated parallel workers: use `ethos-team`.
4. **Implement the smallest correct change per unit.** Reuse existing utilities and patterns. Do not add dependencies without explicit approval. Keep diffs reversible.
5. **Verify as you go.** Run the narrowest relevant test or command after each unit and capture the exit code. Do not claim a pass from a previous run.
6. **Integrate and re-check.** Review the combined diff, run the full relevant test/build/lint pass, and fix regressions.
7. **Close with evidence.** Complete the todo list only when the work and checks are done. For a substantial change, hand off to `ethos-review` and `ethos-verify` before declaring completion.

## Rules

- No placeholder TODOs, `test.skip`, `.only`, stub tests, or unimplemented branches.
- Authoring and approval are separate passes; do not self-approve a substantial change.
- If a check fails, report it plainly instead of weakening the check.
- If blocked, stop and state the concrete blocker, the evidence, and the next viable option.

## Output

- Files changed and what changed.
- Commands run, with exit codes.
- What remains open or unverified.
