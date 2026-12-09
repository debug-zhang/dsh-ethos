---
name: ethos-autopilot
description: Run a fresh idea or a just-approved plan through six autonomous phases to verified, handed-off code.
whenToUse: The user asks for autopilot or unattended execution, or wants to continue a plan approved in this session.
---

# Ethos Autopilot

One loop authority: the DSH goal. Autopilot and swarm never invoke each other; while autopilot runs, do not start a swarm, a second goal, or another loop.

## When

- `/ethos-autopilot` receives a fresh idea, or follows a `/ethos-plan` approval from this session.
- A multi-phase task should run unattended with one goal and one evidence trail.
- One small edit: use swarm in single-lane mode. Parallel writable slices are a separate entry; autopilot does not call swarm.

## Decision table

| Situation | Entry | Rule |
|---|---|---|
| This session just approved a plan (`state.task` from `/ethos-plan`, updated within 24h) | Phase 2 | Adopt it, skip Phase 0 and Phase 1, and read the newest file in `.ethos/plans/` for details. Confirm plan mode is off before the first edit. |
| Fresh idea with no file or acceptance anchors | Phase 0 interview | Ask one focused question at a time; do not guess silently. |
| Fresh idea with anchors but no spec | Phase 0 expansion | Start two independent `subagent` calls with `agent_preset: ethos-plan` in one message, then write the spec. |
| QA failure during Phase 3 | Phase 3 | Fix real failures for at most 5 cycles; the same error after 3 cycles is a stop condition. |
| Validation finding during Phase 4 | Phase 4 | Fix it and re-run only the failed axis, for at most 3 re-validation rounds. |

## Steps

1. **Establish the loop and adopt when eligible.** Call `get_goal`; if none, call `create_goal` with the objective and `max_goal_rounds: 12`; if one exists, adopt it and never create a second. If this session just approved a plan (`state.task` from `/ethos-plan`, updated within 24h), start at Phase 2, skip Phase 0 and Phase 1, and read the newest file in `.ethos/plans/` for details. Confirm plan mode is off before the first edit. Never hand-write `.ethos/state`; the command owns it.
2. **Phase 0 — Expansion.** For a vague request, ask one focused question at a time. Otherwise start two independent `subagent` calls with `agent_preset: ethos-plan` in one message: one extracts requirements and constraints, one maps the technical surface and risks. Write `.ethos/plans/autopilot-spec.md`: goal, users, constraints, acceptance criteria, non-goals, assumptions, open decisions.
3. **Phase 1 — Planning.** Turn the spec into a plan with exact verification commands; start one `ethos-review` child to critique gaps, risk, and untestable criteria. Write `.ethos/plans/autopilot-plan.md`; if the user is available, present it for approval before Phase 2.
4. **Phase 2 — Execution.** Decompose with `todo_write`; run independent units as `subagent` calls with `agent_preset: ethos-exec` in one message and integrate them yourself. Keep the todo list current; run each unit's narrowest check before moving on.
5. **Phase 3 — QA.** Run build, lint, typecheck, and tests. Fix real failures for at most 5 cycles; if the same error survives 3 cycles, stop and report the fundamental issue. Skipped tests and disabled checks are blockers, not passes.
6. **Phase 4 — Validation.** Start three independent children in one message: two `ethos-review` (standards axis, intent axis) and one `ethos-verify` (evidence). All three must pass. Fix findings and re-run only the failed axis; at most 3 re-validation rounds, then report the blocker.
7. **Phase 5 — Closeout.** Run the final `ethos-verify`, save the matrix under `.ethos/verification/`, and write `.ethos/handoffs/autopilot.md`: what shipped, evidence, rejected alternatives, residual risks, open assumptions. Call `update_goal` with `complete` only when the objective is proven; otherwise `blocked` with the reason. Run `/ethos-cancel` only after the handoff is written.

## Evidence

- Adoption: the command follow-up naming the adopted task and its approval time, plus the newest `.ethos/plans/*.md` file read for details.
- Plan artifacts: `.ethos/plans/autopilot-spec.md` and `.ethos/plans/autopilot-plan.md`.
- Matrix and log: `.ethos/verification/autopilot.md` and `.ethos/verification/autopilot.log`, one row per acceptance item, with the exact command and exit code.
- Handoff: `.ethos/handoffs/autopilot.md`.
- Goal state: `get_goal` reports completed or blocked only after the final verify artifact exists.
- Child summaries are not evidence; open their artifact paths.

## Stop

- The same QA error after 3 cycles, or validation still failing after 3 rounds: stop and report the concrete blocker.
- Plan mode is still on before the first edit: stop and ask the user to finish approval; do not write files.
- An irreversible decision needs the absent user: stop and record the open decision in the handoff.
- The user says stop, or another loop or active goal already owns the session: stop; suggest `/ethos-cancel` before starting over.
- Report the phase, blocker, exact evidence, and the next viable option. Never mark the goal complete from a child's self-report.
