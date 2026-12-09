---
name: ethos-plan
description: Plan a change before code — classify the request, choose a lane, write a verifiable plan, and gate it on approval.
whenToUse: The user asks to plan, or the task is vague, high-risk, cross-subsystem, or spec-level and code should wait for approval.
---

# Ethos Plan

Turn an intent into a decision-complete plan before any code. Planning is read-only; no source edit, commit, or implementation delegation happens before approval.

## When

- The user runs `/ethos-plan`, asks for a plan, or revises a plan that was rejected.
- The task is vague, high-risk, cross-subsystem, or needs an explicit spec before code.
- The user approved a plan in this session and the next step is deciding how to execute it.

## Decision table

| Situation | Lane | Rule |
|---|---|---|
| Vague: no file or symbol anchors, several plausible scopes, or a product idea | Interview | Ask one focused question at a time with `ask_user_question` (2-4 options). Score Goal, Constraints, Acceptance, and Context from 0 to 1 as `ambiguity = 1 - (0.35*Goal + 0.25*Constraints + 0.25*Acceptance + 0.15*Context)`; stop at `≤ 0.20`. |
| Clear: concrete files, symbols, and acceptance checks | Direct | Plan in this context. Skip the interview and say why the request is already specific. |
| High-risk or cross-subsystem: public contract, migration, security, or several subsystems | Three perspectives | An `ethos-plan` planner drafts; an `ethos-plan` architect and an `ethos-review` critic review independently in one message; the planner synthesizes. Max 3 rounds. |
| Spec-level: acceptance cannot yet be stated as observable checks | Spec first | Write `.ethos/specs/<slug>.md` with checkable acceptance criteria and non-goals, then plan against that spec. |

## Steps

1. **Ground in the repository.** Read `AGENTS.md`, the files the task touches, nearby tests, and the build and test commands. Use `glob`, `grep`, and `read`; do not ask for facts you can inspect.
2. **Classify the request.** Pick exactly one row of the decision table and state the classification in one sentence.
3. **Choose the lane.** For the interview lane, inspect before asking and stop at ambiguity `≤ 0.20`; for three perspectives, start the architect and critic in one message with the draft path, keep their verdicts separate, and synthesize yourself; for spec-level, write the acceptance criteria first.
4. **Write the plan.** It must state the goal and success criteria; slices with disjoint write scopes; file-level changes; failure modes and rollback; exact verification commands; rejected alternatives and why; assumptions and open decisions. Every criterion must be observable.
5. **Gate on approval.** In plan mode call `exit_plan_mode` with the complete markdown plan. Outside plan mode, present the plan and call `ask_user_question` with Approve / Revise. Planning stays read-only.
6. **Persist after approval.** Write `.ethos/plans/<slug>.md`. Leave `.ethos/state` to the command that started the mode; never hand-write it. On rejection, incorporate the feedback and re-present.
7. **Close with `Next:`.** Select one line under the Next rule below and make it the last line of the plan.

### Next rule

Variables:

- `A` — every acceptance criterion is checkable by an observable command or a named manual check.
- `S` — the number of independent slices.
- `W` — the slices' write scopes do not overlap.
- `D` — slice dependencies can be expressed with `blocked_by` without two slices writing the same file.
- `P` — the work spans multiple phases: build, then verification, then handoff.
- `U` — the user chose unattended execution.

Four rules, evaluated in order; the first match wins and stops:

- `A=false` → `Next: swarm (1 slice)`. The swarm first turns the missing acceptance into a command or a named manual check; it does not build against an unobservable criterion.
- `U=true` and `A=true` and `P=true` → `Next: autopilot`
- `S>=2` and `W=true` and `D=true` and `A=true` → `Next: swarm (<S> slices, disjoint write scopes)` with the real slice count, for example `Next: swarm (3 slices, disjoint write scopes)`
- Otherwise → `Next: swarm (1 slice)`

The two legal outputs are `Next: autopilot` and `Next: swarm (<S> slices, disjoint write scopes)` with the real slice count; a single slice is legal and written as `Next: swarm (1 slice)`, and swarm runs it in single-lane mode. `Next:` must be the last line of the plan body; comments and every other section go before it. The line is a suggestion: whichever command the user types is authoritative.

## Evidence

- Plan artifact: `.ethos/plans/<slug>.md`; the selected `Next:` is its last line.
- Exact read-only checks:

  ```sh
  wc -l .ethos/plans/<slug>.md
  tail -n 1 .ethos/plans/<slug>.md
  git status --porcelain .ethos
  ```

  The last line must equal the selected `Next:` form, and `git status` must show plan or spec artifacts only, no source edits.
- The plan's verification commands are the evidence contract swarm will run. They must be copy-pasteable and name the expected exit codes.
- Approval lives in the conversation: the `exit_plan_mode` result or the `ask_user_question` answer. A plan header is not approval.

## Stop

- Approval is missing, rejected, or pending: stop; do not edit source or delegate implementation.
- Plan mode is still on: do not hand off to a write path; wait for the approval gate to close it.
- Three perspective rounds still conflict on a material decision: stop and present the conflict with both options; do not force consensus.
- Ten interview rounds without reaching `≤ 0.20`: stop and record the unknowns as open decisions.
- Report the plan path, chosen lane, approval status, open decisions, and the `Next:` line. Never claim approval you did not receive.
