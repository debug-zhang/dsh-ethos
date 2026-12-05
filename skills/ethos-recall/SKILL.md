---
name: ethos-recall
description: Rebuild working context from project artifacts in trust order, with stale entries flagged.
whenToUse: A session resumes, context is lost, or the user asks what was decided or where the work stands.
---

# Ethos Recall

Reconstruct the working context from evidence, not memory. Read in trust order and label what is stale.

## Trust order

1. `AGENTS.md` and repository instructions — binding rules.
2. `.ethos/memory.md` — durable project facts and decisions.
3. `.ethos/notepad.md` — recent working notes; least durable.
4. `.ethos/plans/` — the approved plan and its open decisions.
5. `.ethos/handoffs/` — stage transitions, rejected alternatives, risks.
6. `.ethos/verification/` — what was actually proven, with artifacts.
7. `.ethos/wiki/` — reusable explanations and procedures.
8. `git status`, `git log --oneline -20`, and the current diff — what changed since the notes.

## Workflow

1. Read only the files relevant to the current question. Do not dump the whole artifact tree.
2. Reconstruct four things: the goal, the decisions made, the current state, and the next step.
3. Check freshness. If a note conflicts with the current code or git history, report the conflict and prefer the observable evidence.
4. Separate fact from inference. Mark an unverified recollection as `INCONCLUSIVE` or `unverified`.
5. If the context is insufficient, say what is missing and where it should have been recorded.

## Output

- Goal, decisions, current state, next step.
- Conflicts and stale entries.
- Missing artifacts that would make the next resume cheaper.
