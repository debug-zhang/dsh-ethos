---
name: ethos-cancel
description: Stop Ethos modes cleanly and verify that goal, plan, the Team board, and state were released.
whenToUse: The user says cancel, stop, abort, or wants to leave an active Ethos mode.
---

# Ethos Cancel

Cancellation is a human command with side effects. The authoritative path is `/ethos-cancel`, which clears the goal, leaves plan mode, turns off the Team board, and deletes the session state file.

## Workflow

1. If the user has not already run `/ethos-cancel`, ask them to run it. Do not pretend a model-side message can turn off plan mode or the Team board.
2. If the command has run, verify the result:
   - `get_goal` reports no active goal (or a paused/cleared phase).
   - The session is no longer in plan mode (the UI shows the mode control off).
   - Team mode is off, so its board is gone; list any child still running and ask the user to interrupt it from the Agents panel. The subagent control tools cannot force-stop a child.
   - `.ethos/state/<session>.json` is gone or reports `mode: idle`.
3. Preserve durable artifacts. Cancellation clears transient state; it does not delete `.ethos/plans/`, `.ethos/handoffs/`, `.ethos/verification/`, `memory.md`, or `wiki/`.
4. Report what was cancelled and what remains for a resume.

## Rules

- Do not delete user files or work artifacts during cancellation.
- Do not claim the session is clean if a child agent is still running.
- If a goal is blocked rather than active, record the blocker in the closeout instead of silently clearing it.

## Output

- What was stopped.
- What was preserved.
- The next step: resume, replan, or stop.
