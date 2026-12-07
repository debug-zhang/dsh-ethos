---
name: ethos-swarm
description: Run a flat parallel swarm on the Team board with peer messaging and an independent verifier.
whenToUse: The user asks for a swarm, parallel lanes, peer-coordinated workers, or a task too large for one context.
---

# Ethos Swarm

A swarm is several workers on independent slices, a verifier in the room from the start, and a thin Lead. The Lead does not relay messages: workers and the verifier talk to each other with `send_message`. Everyone inherits the session model by default; the Lead does not select a different route, and there is no second orchestrator model.

## When to use it

- Use it for work with at least two independent slices, or for a read-only audit of two or more targets, when a single context or serial execution is the bottleneck. Start one worker per slice; the default is four workers plus one verifier when the task has four slices.
- Do not use it for one file, a two-minute change, or work that cannot be split. Stop and use `ethos-execute` for sequential implementation, or `ethos-review` for a single review.
- One loop per session. Do not start a goal, the `ralph` tool, a plan, or `/ethos-team` while a swarm is running.

## Preflight

Stop before spawning if any check fails; report the failed check instead of improvising.

1. The session is the DSH Ethos preset: `subagent` exposes `agent_preset` with the ethos presets, and the Ethos protocol context is present. A Standard session cannot set lane presets, so stop and ask the user to switch. `/ethos-swarm` refuses it, and a directly loaded skill must refuse it too.
2. `team_task_list` is callable, so Team mode is on. The command enabled it; if the tool is missing, stop.
3. No goal is active, paused, or blocked, and plan mode is off. The command refuses these; re-check before writing tasks.
4. There are at least two independent slices with disjoint write scopes, or at least two read-only audit targets. If not, stop and name `ethos-execute` for sequential write work, or `ethos-review` for a single review.
5. The tree will have at most 10 active children by protocol. Start one worker per independent slice, up to four workers by default, plus one verifier (5 active). Expand beyond four only while the verifier keeps up and the write scopes stay disjoint; never exceed 10 active. This bundle sets the runtime `maxActiveSubagents` pool to 11: 10 protocol slots plus one spare for a replacement. A profile patch that lowers it wins; the pool belongs to this tree, and every top-level session has its own.
6. Shared files are Lead-owned and excluded from every worker scope: package manifests and locks, `README*`, `CHANGELOG.md`, `docs/`, `dist/`, `.github/`.

## Baseline before spawning

Run the top-level check once, before any worker edits: the repository's test command, `git rev-parse HEAD`, and `git status --porcelain`. Save the command, exit code, last 20 lines, the commit, and the clean/dirty state to `.ethos/verification/swarm-baseline.log`. The verifier checks this artifact; it must predate every worker change.

## Lane types

- A **write lane** uses `agent_preset: ethos-exec` and gets a disjoint write scope, code changes, and an evidence file.
- A **read-only audit lane** uses `agent_preset: ethos-explore` or `ethos-review`. It has no shell and no write tool: it reads, cites `path:line`, and returns its findings in the final message. It must not edit anything.
- An **audit lane that must run commands** uses `ethos-verify` (shell plus read-only source tools). It still must not edit source, and the Lead records its command output.
- The **verifier** also uses `ethos-verify`, but it is a separate child with the verification brief.
- The `subagent` default is `ethos-exec`, so name the preset explicitly for every audit lane. Never start an audit target on a writable lane.

## Create the tasks

- One `team_task_create` per slice. The description is the whole brief, at most 2 KB; put evidence in files, not in the description.
- A write task carries its `write_scopes`. An audit task carries none and says `read-only` in its subject and description.
- `write_scopes` are workspace-relative prefixes, never absolute and never containing `..`. Make them disjoint. Overlap only produces a warning, not a lock.
- Use `blocked_by` only for a real ordering dependency, and do not spawn a lane before its blockers are complete. Task readiness does not wake anyone.

## Worker brief

```text
OWN: task-<N> — <one-line outcome>
WRITE: <workspace-relative prefixes>; edit only inside them
READ: the whole repository; change nothing outside OWN
NEVER: shared files; .ethos coordination artifacts; subagents; skipped or weakened tests; TODO/stub;
       complete before the verifier passes; <explicitly forbidden paths>
DONE MEANS: <exact command>; exit code 0; evidence at .ethos/verification/<lane>-task-<N>.log;
       every claim cites path:line; unmeasured numbers say "not measured"
FLOW: team_task_get -> team_task_update(claim) -> work -> narrow checks -> evidence ->
      send_message to the verifier ("ready: task-N, evidence <path>") -> wait for PASS or FAIL
HANDSHAKE: first turn: team_task_list, then send_message to lead ("lane <name> ready, task <id>")
PARK: when no message needs an answer, end the turn; do not poll the board, do not use wait_agent
PEER: message only the agent who must act; one recipient per call; no acknowledgements, no broadcasts
```

For a read-only audit lane, replace the WRITE line with `WRITE: none; report only`. An `ethos-explore`/`ethos-review` lane has no shell, so it cannot run commands and must not claim it did; it returns findings with `path:line`, and the Lead records them. An audit lane that needs commands uses `ethos-verify` and reports the exact command and exit code; the Lead writes the artifact. That lane runs `git status --porcelain` before and after its commands and reports any change, so it cannot silently pollute the diff.


## The worker loop

1. Handshake: confirm the board is visible, then message the Lead.
2. Claim with `team_task_get` and the current revision. On a stale or already-claimed error, re-read; never overwrite another owner.
3. Work only inside OWN. Run the narrowest check as you go and write the evidence file. A read-only audit lane without a shell cannot write or run anything: it returns findings, and the Lead records them. An `ethos-verify` audit lane runs `git status --porcelain` before and after and reports any change.
4. Send the verifier a short request: task id, changed files, exact commands, exit codes, evidence paths, risks. At most 15 lines.
5. Keep the task `in_progress` until the verifier replies `VERDICT: PASS`. Only then `complete` it and send the Lead a summary of at most 10 lines.
6. On `VERDICT: FAIL`, fix the numbered findings and ask again. Three rounds maximum; after that, stop and report the residual defect.

End the turn when nothing needs an answer. An idle worker costs nothing; `send_message` from a peer starts its next turn. Completion notices go to the Lead, not to peers, so every reply to a peer must be an explicit `send_message`.

## The verifier loop

The verifier is a separate child with a fresh context and the `ethos-verify` preset: shell plus read-only source tools. The shell can still write files, so read-only is a tool-surface and protocol constraint, not a sandbox. It is independent in procedure, not in model weights.

- On a request, read the task, the baseline, and every path the author cited.
- Re-run the commands the author claims, then at least one command the author's brief did not name, for example the full test suite, the type check, or `git diff --check`. Quote exit codes and the last 20 lines.
- Check the diff against the task's write scopes, skipped or weakened tests, TODO/stub leftovers, and both directions of the acceptance criteria: nothing missing, nothing extra.
- Do not accept the author's prose as evidence. Do not run commands that rewrite the tree, such as a build that regenerates `dist/`; the Lead builds. Run `git status --porcelain` before and after the review and report any change.
- Reply with `VERDICT: PASS task=<id> round=<n>` plus evidence, or `VERDICT: FAIL task=<id> round=<n>` plus a numbered list naming a command, file, or behavior per item.
- Message the author and the Lead. Do not edit shared artifacts.

## Shared state

There is no board file. Do not create `.ethos/swarm/board.md`, do not add a board subcommand, and do not treat a prose summary as state. The Team task board is the only shared task state, the Web Team panel is the live view, and `/ethos` shows the mode and Team flag. Evidence lives under `.ethos/verification/`; the final handoff is `.ethos/handoffs/swarm-final.md`.

## Integration and closeout

1. Wait until every task is complete and every PASS is recorded.
2. The Lead applies shared-file and integration changes, runs the build, and checks `git status --porcelain -- dist`.
3. Spawn a fresh verifier for the final diff. Do not reuse the in-loop verifier's context.
4. Write `.ethos/handoffs/swarm-final.md`: what shipped, task ids and owners, evidence paths, verdicts, residual risks, and anything unverified.
5. Do not claim success from a worker's self-report, and do not treat a missing artifact as a pass.

## Cancel

`/ethos-cancel` clears the goal, plan, Team selection, and state. It does not force-stop running children; interrupt them from the Agents panel. The session remains usable and can spawn again.

## Failure handling

- A worker with no messaging tool: the handshake never arrives. Stop the expansion and confirm the installed bundle's child presets carry `tool-subagent-control`. The repository's `tests/presets.test.ts` checks the source patch, not a profile override; `/ethos-doctor` does not inspect child tools. Update the bundle and restart rather than falling back to a Lead-only relay.
- A stuck or token-exhausted worker: steer once with `send_message`; if it stays idle, ask the user to interrupt it, then reassign or reopen the task. Check the diff for half-written work.
- Write-scope overlap: stop the later claim, serialize the slices, or split them again; never auto-merge.
- Team mode turned off mid-run: workers lose board tools. Stop new work, ask the user to re-enable Team, and resume from the board; do not clear state.
- Capacity exhausted: reduce lanes and wait for existing children. At the 10-active protocol cap, stop a stalled child from the Agents panel to free a slot; the 11-slot pool has one spare for a replacement.
- A verifier that quotes the author instead of running commands is not verifying. Ask for a command and an exit code, or treat the result as inconclusive.

## Cost

Parallelism costs tokens; the exact multiplier for this harness is **not measured**. A live swarm is the acceptance test for this protocol: the repository's static checks exercise the command and the preset composition, not a running swarm, so runtime behavior and cost are **not measured** here. The default is one worker per slice, up to four workers plus a verifier (5 active) when the task has four independent slices; the cap is 10 active and the runtime pool is 11 (one spare). That is enough to overlap real work without a notification storm. Idle workers are free, but every settlement wakes the Lead, so keep summaries short and handle one notice at a time.
