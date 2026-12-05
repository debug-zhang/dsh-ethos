---
name: ethos-ralplan
description: Reach a consensus plan through independent planner, architect, and critic passes.
whenToUse: The user asks for ralplan, consensus planning, or a high-risk plan that needs independent review.
---

# Ethos Ralplan

Produce one plan that survives three independent perspectives. Do not implement.

## Round 1 — Draft

Start one `subagent` with `agent_preset: ethos-plan` and a brief:

- The task and any known constraints.
- Inspect the repository read-only.
- Return a draft plan with goal, success criteria, options, risks, and verification commands.
- Include a short decision summary: principles, decision drivers, at least two viable options, and the reason for the preferred one.

Write the returned draft to `.ethos/plans/ralplan-draft.md`; if that file already exists, write `<yyyymmdd-hhmm>-ralplan-draft.md` beside it instead and never overwrite an earlier round.

## Round 2 — Independent challenge

Start two children in one message, each with the draft path but not each other's output:

- `ethos-plan` as **architect**: test the module boundaries, interfaces, data flow, and failure modes. Propose a materially different option if one is better.
- `ethos-review` as **critic**: find gaps, untestable criteria, hidden coupling, missing edge cases, and reversibility problems.

Do not let the architect and critic merge their verdicts; the planner owns synthesis. Collect both completion notices before proceeding.

## Round 3 — Synthesis and approval

- As the planner, reconcile the two reports. Keep what survives; state explicitly what was rejected and why.
- Write the final plan to `.ethos/plans/ralplan-<slug>.md`.
- Present it with `ask_user_question` (Approve / Revise / Ask for options). Do not start execution without approval.
- Bound the loop to three rounds. If the perspectives still conflict on a material decision, present the conflict and the two options instead of forcing a false consensus.

## Rules

- Planning is read-only: no source edits, commits, pushes, or implementation delegation.
- Every claim about the code cites a file and line.
- Every acceptance criterion is testable.
- One plan, one owner: the planner synthesizes; the architect and critic do not edit the plan directly.

## Output

- The final plan, the rejected alternatives, and the open questions.
- The exact next action: approve, revise, or execute.
