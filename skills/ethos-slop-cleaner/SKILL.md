---
name: ethos-slop-cleaner
description: Remove AI-generated code slop with a deletion-first, test-backed cleanup pass.
whenToUse: Code works but carries redundant guards, over-abstraction, dead branches, or noisy comments.
---

# Ethos Slop Cleaner

Remove what does not earn its place. Preserve behavior; prove it with tests.

## Find the slop

Look for:

- Guards that cannot trigger, duplicate validation, or fallbacks with no real failure mode.
- Abstractions with one caller, speculative options, and indirection that hides a one-line operation.
- Dead branches, commented-out code, unused exports, and stale TODOs.
- Duplicated logic that should call the existing utility.
- Comments that restate the code or narrate the author's process.
- Dependencies added for one trivial helper.

## Workflow

1. **Establish the safety net.** Run the existing tests for the area and save the baseline. If coverage is missing, add a characterization test before deleting behavior.
2. **Write a cleanup plan.** List each candidate with the reason and the risk. Group by file.
3. **Delete first, then simplify.** Make one focused batch at a time. Prefer removing a guard or an abstraction over rewriting it.
4. **Run the tests after each batch.** If a deletion breaks behavior, restore only the necessary part.
5. **Keep the diff reviewable.** Do not mix refactoring with feature work, formatting churn, or renames that obscure the change.
6. **Hand off to review.** A cleanup is authored work; use `ethos-review` for an independent pass when the diff is substantial.

## Rules

- Behavior preservation is the bar; "cleaner" is not a reason to change behavior.
- Do not touch unrelated files or public APIs without an explicit scope.
- If a simplification needs a design decision, stop and present the options instead of choosing silently.
- No new dependencies for cleanup.

## Output

- What was deleted or simplified, and why.
- Test commands and exit codes before and after.
- What was considered and left alone.
