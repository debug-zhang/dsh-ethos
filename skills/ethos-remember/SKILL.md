---
name: ethos-remember
description: Turn session knowledge into durable project memory, notepad notes, or wiki pages.
whenToUse: The user asks to remember something, or a decision, gotcha, or reusable procedure should survive the session.
---

# Ethos Remember

Persist what matters, in the right place. Never store secrets, raw transcripts, or machine-specific paths.

## Where it goes

| Artifact | Use it for | Commit? |
|---|---|---|
| `.ethos/memory.md` | Durable project facts, decisions, commands, ownership, gotchas | Usually yes |
| `.ethos/notepad.md` | Working notes and open threads for the current effort | Usually local |
| `.ethos/wiki/<topic>.md` | Reusable explanations, procedures, and references | Yes |
| `AGENTS.md` | Rules every agent must follow | Yes, but ask first |

## Workflow

1. **Read first.** Read `.ethos/memory.md`, `.ethos/notepad.md`, `.ethos/wiki/index.md`, and the relevant `AGENTS.md`. Do not duplicate an existing entry; update it or link to it.
2. **Classify the knowledge.**
   - A fact that changes future work → `memory.md`.
   - A temporary thread, hypothesis, or open question → `notepad.md`.
   - A procedure or explanation worth reusing → a wiki page with an index link.
   - A hard rule that must bind every agent → propose an `AGENTS.md` edit; do not write it without the user's consent.
3. **Write the entry.** Use a stable heading and include:
   - Date and source (file, command, or user statement).
   - The fact or decision in one or two sentences.
   - Why it matters and when to revisit it.
4. **Keep it small.** Prefer deletion and linking over duplication. A memory entry that cannot be checked should be labeled as an assumption.
5. **Verify the edit** by reading the file back. Report the changed paths.

## Rules

- Append or update; never silently overwrite an entry you did not read.
- No secrets, tokens, cookies, personal data, or full logs.
- Do not turn a temporary workaround into a durable rule without saying so.

## Output

- What was recorded and where.
- What was intentionally not recorded, and why.
