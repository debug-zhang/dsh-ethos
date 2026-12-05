---
name: ethos-skillify
description: Turn a repeatable session workflow into a reviewable DSH skill file.
whenToUse: A procedure worked and should become reusable instead of being re-derived next time.
---

# Ethos Skillify

Extract the procedure, not the story.

## Workflow

1. **Identify the repeatable core.** Name the trigger, the inputs, the steps that must happen in order, the checks that prove each step, and the stop conditions. Drop task-specific details that would not generalize.
2. **Choose the scope.**
   - Project: `.dsh/skills/<name>/SKILL.md` (committed with the repository; DSH scans it).
   - User: `~/.dsh/skills/<name>/SKILL.md` (available in every project).
   Ask the user when the scope is not obvious; default to project.
3. **Write the skill.** Use this shape:

   ```markdown
   ---
   name: <kebab-case>
   description: <one routing sentence, under 120 characters>
   whenToUse: <when the model should load it>
   ---

   # <Title>

   One sentence: what this skill achieves.

   ## Workflow
   1. ...
   2. ...

   ## Rules
   - ...

   ## Output
   - ...
   ```

4. **Make each step checkable.** Replace "verify it works" with the exact command, expected result, and artifact path.
5. **Remove what is not reusable.** No session ids, temporary paths, personal preferences, secrets, or one-off acceptance criteria.
6. **Validate.** Confirm the name is kebab-case, the description is a single routing sentence, and the body has no unresolved placeholders. Read the file back.
7. **Prove it loads.** Ask the model to load the skill with the `skill` tool, or use the skill catalog to confirm the name and description appear.

## Rules

- Do not copy a transcript into a skill.
- Do not encode a workaround as a rule unless the reason and the exit condition are stated.
- One skill, one job. Split a workflow with independent jobs.
- The user owns the final wording; present the draft before writing if the skill will be shared.

## Output

- The skill path and a one-line summary.
- The checks that prove it loads.
- What was intentionally left out.
