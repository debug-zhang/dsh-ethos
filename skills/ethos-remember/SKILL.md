---
name: ethos-remember
description: Recall project context, write durable memory, notepad, or wiki entries, and lint knowledge without silent rewrites.
whenToUse: The user asks to remember, recall, resume context, or lint and tidy the project knowledge base.
---

# Ethos Remember

Persist and recover what matters, in the right place. Read before writing; lint reports, never rewrites.

## When

- `recall`: a session resumes, context was lost, or the user asks what was decided or where the work stands.
- `write`: a decision, gotcha, command, or reusable procedure should outlive the session.
- `lint`: the user asks whether the knowledge base is consistent, linked, and current.

## Decision table

| Action | Use it when | Rule |
|---|---|---|
| `recall` | Context must be rebuilt from evidence | Read-only rebuild in trust order: `AGENTS.md` → `.ethos/memory.md` → `.ethos/notepad.md` → `.ethos/plans/` → `.ethos/handoffs/` → `.ethos/verification/` → `.ethos/wiki/` → `git status` and `git log --oneline -20`. Reconstruct goal, decisions, current state, next step. |
| `write` | Knowledge should survive the session | Choose one landing: `.ethos/memory.md` for durable facts, decisions, commands, gotchas; `.ethos/notepad.md` for working notes and open threads; `.ethos/wiki/<topic>.md` for reusable explanations and procedures plus an `index.md` link. Read the target, append or update with date and source, read it back. |
| `lint` | The knowledge base needs checking | Report only: broken relative links, pages missing from `index.md`, duplicate topics, claims without a source, pages over roughly 200 lines, stale or conflicting entries. Do not silently rewrite. |

## Steps

1. **Read before writing.** Read `AGENTS.md`, the target artifact, and any overlapping entries. Do not duplicate an entry you can update or link.
2. **Choose the action and landing** from the decision table. For a hard rule that must bind every agent, propose an `AGENTS.md` edit instead of writing it.
3. **Recall in trust order.** Read only what the question needs; reconstruct the goal, decisions, current state, and next step; separate fact from inference and mark stale notes.
4. **Write one entry.** Use a stable heading with the date, source, the fact or decision in one or two sentences, and why it matters. Update the wiki index and relative links, then read the file back.
5. **Lint without editing.** List findings with paths and line references, including each conflict with both sides; fix nothing unless the user asks for a repair pass.

## Evidence

- Read-only actions: run `git status --porcelain .ethos` before and after; the two outputs must be identical. Cite sources as `path:line`.
- Write actions: report every changed path and show `git status --porcelain .ethos`; a read-back of the new heading is the proof it landed.
- Wiki writes additionally show the updated `.ethos/wiki/index.md` line.
- Lint actions: findings with `path:line`; no changed paths.
- Recall output separates `fact` from `inference` or `INCONCLUSIVE`.

## Stop

- A secret, token, cookie, personal data, or a full log: do not write it; report what was withheld and why.
- Knowledge conflicts with the code or git history: the code wins; mark the entry for repair and say so instead of overwriting evidence.
- An `AGENTS.md` change is needed: ask first and stop until the user consents.
- The source cannot be checked: record it as an assumption, not a fact.
- Report the action, paths changed or "none (read-only)", conflicts and stale entries, and anything intentionally not recorded.
