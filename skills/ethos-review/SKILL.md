---
name: ethos-review
description: Review a change on independent standards and intent axes, with reproduced findings.
whenToUse: Work exists and needs a defect, risk, or simplification review before it ships.
---

# Ethos Review

Evaluate work that already exists. Review never authors the change it judges.

## Workflow

1. **Establish the change and its intent.** If a shell is available, run `git status --short --branch` and `git diff`; as an `ethos-review` child you may not have one, so ask the parent for the diff and read the changed files directly. Find the task, spec, or acceptance criteria the change was meant to satisfy.
2. **Discover the standards.** Look for `AGENTS.md`, `CONTRIBUTING.md`, `docs/standards/`, lint/type/test configuration, and nearby conventions. Review against what exists, not an assumed standard.
3. **Use two axes for a substantial diff.**
   - **Standards axis**: the diff against the repository's documented standards and judgment-call smells that tooling does not enforce.
   - **Intent axis**: the diff against the task or acceptance criteria — missing or partial requirements, unrequested behavior, regressions.
   Start two independent `subagent` calls with `agent_preset: ethos-review` in one message. Keep each brief under ~400 words and give it one axis only. Aggregate the two verdicts separately; do not cross-rank them.
   A small diff can be one pass.
4. **Check in this order:** correctness (logic, edges, error paths, concurrency), risk (security boundaries, destructive operations, data integrity), reuse (existing utilities ignored), simplification (code that should be deleted or collapsed), coverage (behavior shipping untested).
5. **Verify each finding.** Re-read the code and reproduce the failure or the concrete risk. A plausible claim that does not reproduce is noise.
6. **Report most-severe first.** Each finding gets file, line, a concrete failure scenario, and a suggested direction. State severity honestly; do not pad the list. "No findings" is valid.

## Rules

- The reviewer must not be the author's same active context.
- Advisory by default. Hard gates (release, security, destructive operations) stay separate and fail closed.
- Do not report style preferences that the repository's tooling already enforces.

## Output

- Findings, most-severe first.
- What was checked and found clean.
- What could not be assessed, and why.
