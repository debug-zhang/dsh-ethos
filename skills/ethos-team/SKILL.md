---
name: ethos-team
description: Run the staged team pipeline on DSH's shared task board with independent roles.
whenToUse: The user asks for team, coordinated parallel workers, or work that needs a shared task DAG.
---

# Ethos Team

Run `plan → prd → exec → verify → fix` on DSH's native Team board. Team mode must be on; `/ethos-team` enables it and starts this skill.

This is the staged pipeline: one lane at a time, a stable task graph, verification after execution. For flat parallel lanes with peer messaging and a verifier present from the start, use `/ethos-swarm`; do not run both in one session.

If the `team_task_*` tools are not in your catalog, Team mode is off. Ask the user to run `/ethos-team`, or continue as a plain `ethos-execute`/`ethos-autopilot` workflow without the shared board. Do not pretend to create tasks that no tool can record.

## Stage 0 — Plan

- Start `ethos-explore` and `ethos-plan` children to map the work and produce a task graph. Do not create tasks until the graph is concrete.
- Each task needs a subject, a complete description with acceptance criteria, optional `blocked_by`, and advisory `write_scopes` (workspace-relative file or directory prefixes).
- Create tasks with `team_task_create`. Keep the graph small enough to finish; split work that cannot be verified independently.

## Stage 1 — PRD

- Add the acceptance criteria and the exact verification command to each task description. If a task cannot be verified, rewrite it.
- Write the stabilized task list to `.ethos/plans/team-prd.md` and a short handoff to `.ethos/handoffs/team-plan.md` (decided, rejected, risks, files, remaining).

## Stage 2 — Exec

- Spawn teammates with `subagent` and `agent_preset: ethos-exec`, one per independent lane; give each the task ids it owns and the relevant files.
- Teammates claim their task with `team_task_update` (`action: claim`), do the work, and complete it with evidence.
- Use `send_message` for coordination and `list_agents` to see the tree. Do not poll `team_task_list` in a tight loop; re-read at stage boundaries.
- The lead integrates shared-file changes and keeps write scopes disjoint. Never let two workers edit the same files without an explicit handoff.

## Stage 3 — Verify

- Start `ethos-verify` children for the acceptance checks and `ethos-review` children for standards and intent.
- A task is complete only when its verification passes. If it fails, create a fix task with the failure evidence and move to Stage 4.

## Stage 4 — Fix

- Spawn `ethos-exec` children for the fix tasks. Bound the loop to three fix rounds; after that, stop and report the surviving defects.
- Re-run the failed verification axis, not the whole suite blindly.

## Closeout

- Exit when every task is complete and verified, or when a terminal blocker is proven.
- Write `.ethos/handoffs/team-final.md` with shipped work, evidence, residual risks, and open assumptions.
- Report the task ids, the verification artifacts, and anything unverified. Do not claim team success from a worker's self-report.
