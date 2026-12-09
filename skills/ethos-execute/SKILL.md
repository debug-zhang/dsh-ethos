---
name: ethos-execute
description: Implement an approved task with test-first units, cleanup, a full-suite run, and an evidence matrix.
whenToUse: Loaded by the swarm single-lane mode; there is no user command.
---

# Ethos Execute

This is the internal playbook for the swarm single-lane mode: `/ethos-swarm` loads it for a one-slice job, and there is no user entry point. Take an approved task to working code, then prove it with an evidence matrix. The author produces evidence; a separate verifier accepts it. Authors never issue their own PASS.

When the swarm loads this playbook in single-lane mode, the independent verifier is **unconditional**: the Decision table row that limits verification to public-contract, security, manual, fixed-FAIL, or >3-file work applies only when this skill is used on its own. Under the swarm, every single-lane change gets a verifier verdict.

## When

- Loaded by the swarm single-lane mode after `/ethos-plan` approval, an approved spec, or a clear task the user asked you to build now.
- The user asks to implement, execute, test-first, clean up, fix a finding, or verify a change.
- The scope is not approved or still unclear: stop and plan first.

## Decision table

| Situation | Mode | Rule |
|---|---|---|
| One clear, small change with no new behavior | Direct | Make the smallest correct edit. Reuse existing utilities and patterns; add no dependency without explicit approval. |
| New behavior with a clear seam | Test-first | Write one failing test, run it, and confirm it fails for the expected reason (not an import or syntax error); then the smallest green implementation, then refactor green. |
| Working code carries redundant guards, one-caller abstractions, dead branches, or stale comments | Cleanup | Establish the test baseline, delete before rewriting, one batch at a time, and run the tests after each batch. Preserve behavior. |
| Two or more independent units with disjoint write scopes | Parallel units | Batch `subagent` calls with `agent_preset: ethos-exec` in one message. The Lead keeps shared files: manifests and locks, `README*`, `CHANGELOG.md`, `docs/`, `dist/`, `.github/`. |
| Public contract, security or destructive operation, a manual acceptance row, a fixed FAIL, or more than 3 files touched | Independent verifier | Start a `subagent` with `agent_preset: ethos-verify`. Give it the behavior and exact commands, not your conclusions. |

## Steps

1. **Confirm approval and scope.** Restate the task and acceptance criteria. If either is missing or unapproved, stop and run `ethos-plan`.
2. **Decompose.** Use `todo_write` with one item per concrete step; mark an item in progress only while working on it.
3. **Make the smallest reversible change per unit.** Follow the decision table: test-first for a new seam, delete-first for cleanup, disjoint parallel lanes for independent units. No placeholder TODO, `test.skip`, `.only`, stub test, or unimplemented branch.
4. **Run the narrowest check after each unit.** Capture the exact command and exit code. Do not claim a pass from an earlier run or from a sibling lane's report.
5. **Integrate and run the full relevant suite.** Review the combined diff, then run the project's full test, typecheck, build, and lint commands; fix regressions before moving on.
6. **Write the evidence matrix.** One row per acceptance item under `.ethos/verification/<slug>.md`; raw output goes beside it as `.ethos/verification/<slug>.log`.
7. **Get an independent verification.** For every trigger in the table's last row, hand the behavior and commands to a fresh `ethos-verify` child and record its verdict. Fix numbered findings before claiming completion.

## Evidence

Verification order: existing tests that cover the behavior, then typecheck or build, then a narrow direct command or focused reproduction, then manual validation when automation cannot reach the behavior.

The matrix is the exit condition, not an optional report. Save it to `.ethos/verification/<slug>.md`:

| Scenario | Exact command | Exit code | Expected | Observed | Verdict | Artifact |
|---|---|---|---|---|---|---|
| ... | ... | ... | ... | ... | PASS / FAIL / INCONCLUSIVE | `.ethos/verification/<slug>.log` |

- A PASS row must name an artifact a reader can open. Prose is not an artifact; a row without an artifact path is not PASS.
- INCONCLUSIVE does not count as verified. Keep the failed or missing evidence visible.
- No matrix, or a matrix missing an acceptance row, means the work is not done.
- Capture output with the real command, for example: `<command> > .ethos/verification/<slug>.log 2>&1; echo "exit=$?" >> .ethos/verification/<slug>.log`.

## Stop

- The same error survives 3 rounds: stop and report the symptom, the commands, and the evidence instead of looping.
- A verifier returns FAIL and the finding is not fixed: do not claim completion; fix it and re-verify, or report the residual defect.
- A requirement has no realistic verification path: say so explicitly, mark it INCONCLUSIVE, and do not mark the task done.
- Scope changes, an irreversible decision, or an unapproved dependency: stop and present the options.
- Report files changed, exact commands with exit codes, artifact paths, PASS/FAIL/INCONCLUSIVE rows, and what remains unverified.
