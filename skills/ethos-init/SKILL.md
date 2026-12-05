---
name: ethos-init
description: Generate or refresh hierarchical AGENTS.md documentation from the actual repository.
whenToUse: A repository has no AGENTS.md, or its agent instructions are stale or too shallow.
---

# Ethos Init

Write the context an agent needs to work correctly, grounded in the repository.

## Workflow

1. **Survey.** Map the top-level layout, entry points, build/test/lint commands, and the areas with non-obvious conventions. Use `glob`, `grep`, and `read`.
2. **Verify commands.** Read `package.json`, `Makefile`, `justfile`, CI configuration, or the project's own docs. Run each command with `--help` or a safe target; do not document a command you did not confirm exists.
3. **Choose the hierarchy.**
   - Root `AGENTS.md`: project purpose, commands, architecture map, cross-cutting conventions, where to look.
   - Subdirectory `AGENTS.md`: only for an area whose local rules differ or whose map is too large for the root.
   - Do not duplicate content; link to the deeper file.
4. **Write for an agent, not a brochure.** Use short, checkable rules. Include:
   - The command that proves a change works.
   - The files or modules that own each concern.
   - Known traps and the reason for each convention.
   - Where generated code lives and what must not be edited by hand.
5. **Preserve existing knowledge.** If `AGENTS.md` exists, read it first, keep valid local rules, and propose a diff instead of overwriting silently. Ask before replacing a large user-authored section.
6. **Verify.** Read the result back; check every relative path and command. Report what was inferred versus confirmed.

## Rules

- No invented commands, paths, or architecture claims.
- No secrets, credentials, or machine-specific absolute paths.
- Keep the root file focused; depth belongs in subdirectory files.
- Mark uncertain conventions as `TBD` with the evidence needed, rather than presenting a guess as a rule.

## Output

- Files created or updated.
- Commands verified and their evidence.
- Open questions that need a human decision.
