---
name: ethos-verify
description: Prove a change with a re-run evidence matrix of command, exit code, and artifact.
whenToUse: Loaded by ethos-execute or by a standalone verifier child; it has no user command.
---

# Ethos Verify

Read-only: re-run every check yourself, and treat prose as zero evidence.

| Scenario | Exact command | Expected | Observed | Verdict | Artifact |
|---|---|---|---|---|---|
| <behavior> | <command> | <expected result> | <observed result> | PASS / FAIL / INCONCLUSIVE | `.ethos/verification/<name>.log` |

Run in this order: existing tests that cover the behavior, then typecheck or build, then the narrowest direct command, then manual or interactive validation.

- PASS needs the exact command, its exit code, and an artifact path under `.ethos/verification/`; a row without one is not PASS. Save the matrix there as `<slug>.md`; a swarm verifier names its verdict `verdict-task-<N>-round-<R>.md` and writes its commands, exit codes, PASS/FAIL, and numbered findings there.
- INCONCLUSIVE is not verified; never round it up, and never accept the author's prose in its place.
- Do not edit source. Run `git status --porcelain` before and after, and report any difference.
- Re-run at least one check the author did not name.
