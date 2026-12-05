---
name: ethos-deep-interview
description: Clarify a vague request with one question at a time until ambiguity is low enough to plan.
whenToUse: The request is vague, the user is unsure of requirements, or a wrong assumption would be expensive.
---

# Ethos Deep Interview

Reduce ambiguity before any code is written. Ask one focused question at a time; never batch questions.

## Measure ambiguity

Score four dimensions from 0 to 1 after each answer:

| Dimension | Weight | What it measures |
|---|---|---|
| Goal | 0.35 | The outcome and the user of the outcome are specific. |
| Constraints | 0.25 | Platform, compatibility, deadline, budget, and non-goals are known. |
| Acceptance | 0.25 | Success can be checked by an observable behavior or command. |
| Context | 0.15 | Existing code, data, and integrations that shape the solution are known. |

`ambiguity = 1 - (0.35*goal + 0.25*constraints + 0.25*acceptance + 0.15*context)`.

Proceed to planning when ambiguity is at or below **0.20**. If the request is already specific, say so and skip the interview.

## Workflow

1. **Round 0 — topology.** Map the request into 3-6 components and list the unknowns. Do not ask about the most-described component only; check the whole map.
2. **Inspect before asking.** Use `read`, `grep`, and `glob` to answer codebase questions yourself. Ask the user only for preferences, business constraints, and decisions that inspection cannot resolve.
3. **Ask one question** with `ask_user_question`, 2-4 concrete options plus room for a custom answer. State why the answer matters and how it changes the plan.
4. **Update the scores and the map** after each answer. If an answer opens a new unknown, add it to the map.
5. **Challenge round.** After the main loop, ask up to three adversarial questions: what would make this fail, what is explicitly out of scope, and what would a returning reviewer veto.
6. **Stop** at ambiguity ≤ 0.20, or at 10 rounds with a warning. A hard cap of 20 rounds means the request needs a human decision, not more questions.
7. **Write the spec** to `.ethos/specs/deep-interview-<slug>.md`: goal, users, constraints, acceptance criteria, non-goals, assumptions, risks, and open decisions.
8. **Ask for execution approval** with `ask_user_question`. On approval, hand off to `ethos-plan` or `ethos-execute`; without approval, stop at the spec.

## Rules

- One question per turn. No questionnaires.
- Never guess silently; an unanswered question becomes a recorded assumption, not an invented requirement.
- Do not write production code during the interview.
- The spec is the deliverable; a vague spec is a failed interview.

## Output

- The ambiguity score and the remaining unknowns.
- The spec path.
- The approval decision and the next workflow.
