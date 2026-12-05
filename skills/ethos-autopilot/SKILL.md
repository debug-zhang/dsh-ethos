---
name: ethos-autopilot
description: Run a phased autonomous workflow from idea to verified code with a durable goal.
whenToUse: The user wants end-to-end autonomous execution from an idea or a multi-phase task.
---

# Ethos Autopilot

Run the full lifecycle: expansion, planning, execution, QA, validation, closeout. One loop authority: the DSH goal. Do not also start ralph or Team.

## Before phase 0

- Call `get_goal`. If there is no goal, call `create_goal` with the objective and `max_goal_rounds: 12`. If a goal already exists, adopt it; do not create a second one.
- Never hand-write `.ethos/state/*.json`: only the command that started the mode writes state. Track phase progress with `todo_write`.
- Use `todo_write` for the phase plan once execution starts.

## Phase 0 — Expansion

- If the request is vague (no files, functions, or acceptance anchors), run `ethos-deep-interview` first, or ask one focused question. Do not guess silently.
- Otherwise start two independent `subagent` calls with `agent_preset: ethos-plan` in one message: one extracts requirements and constraints, one maps the technical surface and risks.
- Write the combined spec to `.ethos/plans/autopilot-spec.md`: goal, users, constraints, acceptance criteria, non-goals, assumptions, open decisions.
- For every guess you would have asked about, record it under `## Assumptions` with basis and reversibility. An irreversible, surprising decision belongs in `.ethos/plans/autopilot-open-decisions.md`, not in the implementation.

## Phase 1 — Planning

- Use `ethos-plan` or a `ethos-plan` subagent to turn the spec into an implementation plan with verification commands.
- Start one `ethos-review` subagent to critique the plan for gaps, risk, and untestable criteria.
- Write the plan to `.ethos/plans/autopilot-plan.md`. If the user is available, present it and get approval before Phase 2.

## Phase 2 — Execution

- Decompose into independent units. Run independent units through `subagent` with `agent_preset: ethos-exec` in parallel; integrate the results yourself.
- Use the `workflow` tool for a large, clearly parallel fan-out, and `ethos-team` when the work needs a shared task board.
- Keep the todo list current. Verify each unit with its narrowest check before moving on.

## Phase 3 — QA

- Run build, lint, typecheck, and test commands. Repeat up to five cycles, fixing real failures.
- If the same error survives three cycles, stop and report the fundamental issue instead of looping.
- Treat skipped tests and disabled checks as blockers, not passes.

## Phase 4 — Validation

- Start three independent children in one message: `ethos-review` (standards), `ethos-review` (intent), and `ethos-verify` (evidence).
- All must pass. Fix findings, then re-run the failed axis. Bound re-validation to three rounds; if it still fails, report the blocker.
- For security-sensitive work, add a second `ethos-review` child with a security brief.

## Phase 5 — Closeout

- Run the final `ethos-verify`; save the evidence matrix under `.ethos/verification/`.
- Write a short handoff to `.ethos/handoffs/autopilot.md`: what shipped, evidence, rejected alternatives, remaining risks, open assumptions.
- Call `update_goal` with `complete` only when the objective is actually achieved. If a concrete blocker persists, use `blocked` with the reason.
- End the mode with `/ethos-cancel` only after the closeout is written.

## Stop conditions

- The same QA error persists across three cycles.
- Validation fails after three re-validation rounds.
- The user says stop or cancels.
- A required decision is irreversible and the user is unavailable.

Report the concrete blocker, the evidence, and the next viable option. Do not claim completion from a worker's self-report alone.
