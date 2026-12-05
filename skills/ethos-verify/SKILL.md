---
name: ethos-verify
description: Prove a change works with an evidence matrix and real command output.
whenToUse: Before claiming completion, or when the user wants confidence that a change works.
---

# Ethos Verify

Turn "it should work" into evidence a reader can open.

## Workflow

1. **Name the behavior to prove.** Write one sentence per requirement or acceptance criterion. If the requirement is missing, say so instead of inventing one.
2. **Use the verification order.**
   - Existing tests that cover the behavior.
   - Typecheck or build.
   - Narrow direct commands or a focused reproduction.
   - Manual or interactive validation when automation cannot reach the behavior.
3. **Run the checks and keep the artifacts.** For each check, write the command output and exit code to a file under `.ethos/verification/`, for example:
   `npm test > .ethos/verification/unit.log 2>&1; echo "exit=$?" >> .ethos/verification/unit.log`
   A prose claim is not an artifact.
4. **Build the evidence matrix** and save it to `.ethos/verification/<slug>.md`:

   | Scenario | Exact command | Expected | Observed | Verdict | Artifact |
   |---|---|---|---|---|---|
   | ... | ... | ... | ... | PASS / FAIL / INCONCLUSIVE | path |

   A row without an artifact path is not PASS. INCONCLUSIVE does not count as verified.
5. **Check both directions:** nothing the task owes is missing, and nothing beyond its scope was done.
6. **Independent pass for a high-risk change.** Start a `subagent` with `agent_preset: ethos-verify` and give it the behavior and commands; do not hand it your conclusions.

## Rules

- Do not say a change is complete without evidence.
- If a check fails, include the failure and the exit code clearly.
- If no realistic verification path exists, say so explicitly.
- Treat uncertainty as not verified. A green status or a complete-looking manifest counts only when it covers every stated requirement.

## Output

- What was verified, with commands and exit codes.
- What passed, what failed, and what remains unverified.
- The artifact paths.
