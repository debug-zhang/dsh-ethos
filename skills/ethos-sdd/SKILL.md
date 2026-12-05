---
name: ethos-sdd
description: Spec-driven delivery — interview, spec with acceptance criteria, plan, test-first execution.
whenToUse: A feature or change needs an explicit spec and an approval gate before implementation.
---

# Ethos SDD

Write the contract before the code.

## Stages

1. **Interview.** Clarify the goal, users, constraints, and success checks. Use `ask_user_question` one question at a time. For a genuinely vague request, run `ethos-deep-interview` first.
2. **Spec.** Write `.ethos/specs/<slug>/spec.md`:
   - Problem and outcome.
   - Users and scenarios.
   - Acceptance criteria, each with an observable check.
   - Non-goals and constraints.
   - Assumptions and open questions.
   Do not include implementation details that the plan owns.
3. **Plan.** Write `.ethos/specs/<slug>/plan.md`:
   - Subsystem changes and file paths.
   - Test seams and the first failing test.
   - Rollout, compatibility, and rollback.
   - The exact verification commands.
4. **Approval.** Present the spec and plan; use `ask_user_question` with Approve / Revise. Do not implement before approval.
5. **Execute test-first.** Follow `ethos-tdd` for the first seam, then `ethos-execute` for the remaining work. Update the spec if an acceptance criterion proves wrong; record the amendment and the evidence.
6. **Verify.** Run the acceptance checks and save the evidence under `.ethos/verification/`. Hand the result to `ethos-review` for an independent pass.

## Rules

- The spec is the source of truth for scope; the plan is the source of truth for sequence.
- Every acceptance criterion must be checkable. "Works well" is not a criterion.
- A change to scope is a spec amendment, not an implementation detail.
- No code before the approval gate unless the user explicitly waives it in this turn.

## Output

- Spec and plan paths.
- The approval decision.
- Verification evidence and remaining risk.
