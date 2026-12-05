---
name: ethos-tdd
description: Build one behavior at a time with a failing test first, then the smallest green implementation.
whenToUse: The user asks for TDD, test-first, red-green, or a behavior with a clear seam.
---

# Ethos TDD

One test, one implementation, one refactor. No test is written after the code it is supposed to judge.

## Workflow

1. **Agree the seams.** Name the public behavior and where the test lives. Probe the existing suite and conventions with `grep` and `read`.
2. **Write one failing test.** It asserts the smallest observable behavior at the agreed seam. Run it and confirm it fails for the expected reason, not a syntax or import error.
3. **Implement the smallest green change.** Do not anticipate the next test. Run the test again and confirm it passes.
4. **Refactor with the test green.** Remove duplication, improve names, and keep the behavior. Re-run the test after every meaningful refactor.
5. **Repeat** for the next behavior. Keep the commits or diffs reviewable.
6. **Run the full relevant suite** at the end and capture the exit code.

## Rules

- Never write `test.skip`, `.only`, a stub assertion, or a test that cannot fail.
- A test that passes before the implementation proves nothing; check the red step.
- Do not weaken an assertion to make it pass; fix the implementation or change the requirement explicitly.
- If the behavior cannot be tested at a seam, say why and agree on the closest observable check.

## Output

- The behaviors covered and the tests added.
- The red and green evidence, with commands and exit codes.
- What remains untested.
