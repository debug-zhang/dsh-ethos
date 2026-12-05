---
name: ethos-debug
description: Diagnose a failure from evidence, find the root cause, and prove the fix with a regression check.
whenToUse: A test, build, command, or runtime behavior fails and the cause is not obvious.
---

# Ethos Debug

Find the cause before changing code.

## Workflow

1. **Reproduce.** Run the smallest command that shows the failure. Capture stdout, stderr, and the exit code in `.ethos/verification/debug-<slug>.log`. If it does not reproduce, say so and gather the missing environment facts.
2. **Establish the change surface.** Run `git status --short --branch` and inspect the diff and the last relevant commits. A failure that started after a change is evidence.
3. **Narrow the failure.** Read the error, the stack, the failing assertion, and the code path. Use `grep` for the symbol and `read` for the surrounding module. Remove variables one at a time; do not change several things at once.
4. **Form competing hypotheses.** For each, state the prediction it makes and the cheapest test that would refute it. Test the highest-information hypothesis first.
5. **Distinguish symptom from cause.** A guard that hides the error is not a fix. Ask what invariant was violated and why.
6. **Fix the root cause.** Make the smallest correct change. Add a regression test that fails without the fix and passes with it.
7. **Verify.** Run the narrow regression, then the nearest broader suite. Record the exit codes. Report unrelated pre-existing failures separately.

## Stop conditions

- The failure cannot be reproduced: report the evidence gap and the environment facts needed.
- The cause is outside the repository: identify the external system and the concrete failing contract.
- The fix would require an irreversible or out-of-scope change: stop and present options.

## Output

- The reproduction command and evidence.
- The root cause, with file and line.
- The fix and the regression proof.
- What remains uncertain.
