---
name: ethos-plan
description: Plan a change before code — scope, evidence, risks, and an approval gate.
whenToUse: The user asks to plan, or the task is broad, ambiguous, or cross-cutting.
---

# Ethos Plan

Turn an intent into a decision-complete plan. Do not implement before the user approves it.

## Workflow

1. **Ground the plan in the repository.** Read `AGENTS.md`, the files the task touches, nearby tests, and the project's build/test commands. Use `glob`, `grep`, and `read`. Do not ask the user for facts you can inspect.
2. **Classify the request.**
   - **Clear**: concrete anchors (files, functions, acceptance checks). Plan directly.
   - **Vague**: no anchors, several plausible scopes, or a product idea. Interview first, one focused question at a time with `ask_user_question` (2-4 options). Gather codebase facts before asking about them.
3. **Choose the lightest planning lane.**
   - Small, local change: plan in this context.
   - Cross-boundary design: delegate an independent analysis to `subagent` with `agent_preset: ethos-plan`, then reconcile.
   - High-risk or multi-subsystem: run `ethos-ralplan` instead of a single pass.
4. **Write the plan.** It must state:
   - Goal and success criteria.
   - Changes grouped by subsystem, with file paths.
   - Public API, schema, data-flow, and migration changes.
   - Edge cases, failure modes, rollback.
   - Tests and the exact verification commands.
   - Explicit assumptions; rejected alternatives and why.
5. **Present for approval.** In plan mode, call `exit_plan_mode` with the complete markdown plan. Outside plan mode, present the plan and use `ask_user_question` with Approve / Revise.
6. **After approval**, write the plan to `.ethos/plans/<slug>.md`, update `.ethos/state` through the next command or skill, then hand off to `ethos-execute`.

## Rules

- Planning is read-only. Do not edit source, commit, push, or delegate implementation before approval.
- Prefer existing utilities and patterns over new machinery.
- A plan without verification commands is incomplete.
- If the user rejects the plan, incorporate the feedback and present again; do not start coding.

## Output

- The plan itself, in the requested language.
- Open questions and assumptions.
- The next action: approve, interview, or execute.
