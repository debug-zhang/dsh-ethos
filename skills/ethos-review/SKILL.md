---
name: ethos-review
description: Review a change on independent standards, intent, and simplification axes, with reproduced findings.
whenToUse: Work exists and needs a defect, risk, or simplification review before it ships.
---

# Ethos Review

Evaluate work that already exists. Review never authors the change it judges.

## Workflow

1. **Establish the change and its intent.** If a shell is available, run `git status --short --branch` and `git diff`; as an `ethos-review` child you may not have one, so ask the parent for the diff and read the changed files directly. Find the task, spec, or acceptance criteria the change was meant to satisfy.
2. **Discover the standards.** Look for `AGENTS.md`, `CONTRIBUTING.md`, `docs/standards/`, lint/type/test configuration, and nearby conventions. Review against what exists, not an assumed standard.
3. **Use three axes for a substantial diff.**
   - **Standards axis**: the diff against the repository's documented standards and judgment-call smells that tooling does not enforce.
   - **Intent axis**: the diff against the task or acceptance criteria — missing or partial requirements, unrequested behavior, regressions.
   - **Simplification axis**: what should be deleted rather than redesigned — redundant guards, over-abstraction, dead branches, noise comments.
   Start one independent `subagent` call with `agent_preset: ethos-review` per axis in one message. Keep each brief under ~400 words and give it one axis only. Aggregate the verdicts separately; do not cross-rank them.
   A small diff can be one pass.
4. **Check in this order:** correctness (logic, edges, error paths, concurrency), risk (security boundaries, destructive operations, data integrity), reuse (existing utilities ignored), simplification (what should be deleted, not redesigned), coverage (behavior shipping untested).
5. **Verify each finding.** Re-read the code and reproduce the failure or the concrete risk. A plausible claim that does not reproduce is noise.
6. **Report most-severe first.** Each finding gets file, line, a concrete failure scenario, and a suggested direction. State severity honestly; do not pad the list. "No findings" is valid.

## Rules

- The reviewer must not be the author's same active context.
- Advisory by default. Hard gates (release, security, destructive operations) stay separate and fail closed.
- Do not report style preferences that the repository's tooling already enforces.
- The simplification axis is deletion-first: name the code to remove — a guard no input can trigger, an abstraction with one caller, a dead branch, a comment that restates the code — and the check that proves behavior is preserved. No new dependencies, no behavior change, and no cleanup mixed into feature work.

## Output

- Findings, most-severe first.
- What was checked and found clean.
- What could not be assessed, and why.
