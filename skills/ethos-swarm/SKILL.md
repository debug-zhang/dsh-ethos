---
name: ethos-swarm
description: Run a flat parallel swarm on the Team board with peer messaging and an independent verifier.
whenToUse: The user asks for a swarm, parallel lanes, peer-coordinated workers, or a task too large for one context.
---

# Ethos Swarm

A swarm is several workers on independent slices, a verifier in the room from the start, and a thin Lead. Its shape is **fan-out + blackboard + hierarchy**: the Lead fans out lanes, the Team board is the blackboard, and the Lead is the only integrator. The Lead is also the planner; do not add a second orchestrator model. The Lead does not relay messages: workers and the verifier talk to each other with `send_message`. Everyone inherits the session model by default.

## When to use it

- Use it for work with at least one independent slice, or for a read-only audit of one or more targets, when a single context or serial execution is the bottleneck. One slice is a legal degenerate mode: the Lead implements it or delegates it to one `ethos-exec` worker, and a separate verifier still rules on it (see Lane modes). Start one worker per slice; the default is four workers plus one verifier when the task has four slices.
- Fit test before spawning: every slice must have all four at once — (a) a write scope disjoint from every other lane, (b) an exact acceptance check the Lead fixed before spawning — a command for a write lane, a named `path:line` evidence list for a no-shell audit lane — (c) a `START FROM` anchor, and (d) a border map naming the shared files and interfaces around the slice. If any slice has no observable check or its borders are too wide, enter single-lane mode and load the `ethos-execute` playbook for sequential work, or `ethos-plan` when the split is still unclear.
- Do not fan out for one file, a two-minute change, or work that cannot be split. One core change that touches every file, and a second step that needs the first step's output, are single-agent work; enter single-lane mode with the `ethos-execute` playbook, or use `ethos-review` instead.
- One loop per session. Do not start a goal, a plan, or another loop while a swarm is running.

## Lane modes

- **One slice:** the Lead implements it directly, or delegates it to one `ethos-exec` worker, then a separate `ethos-verify` child must return the verdict. Do not open a parallel lane and do not create a Team board task. The author never signs off on its own work. This degenerate swarm is the single-lane mode that loads the `ethos-execute` playbook.
- **Single-lane verdict artifact:** there is no task number, so the verifier writes `.ethos/verification/verdict-single-lane-round-<R>.md` and replies `VERDICT: PASS lane=single round=<n>`. The closeout checks that file the same way it checks a task verdict; a missing file is not a pass.
- **Single-lane waits.** After spawning the verifier, call `wait_agent` until it finishes, then read the verdict file. Do not end the turn or send a final answer before that: the verifier runs in the background, and a turn that ends first leaves the run without a closeout. Multi-lane runs may end the turn while lanes work, but they too must not answer finally before the verdicts and the handoff exist.
- **Two or more slices:** the flow below runs unchanged — one worker per slice, a verifier in the room from the start, the Team board as the blackboard, and the Lead as the only integrator.

## Preflight

Stop before spawning if any check fails; report the failed check instead of improvising.

1. The session is the DSH Ethos preset: `subagent` exposes `agent_preset` with the ethos presets, and the Ethos protocol context is present. A Standard session cannot set lane presets, so stop and ask the user to switch. `/ethos-swarm` refuses it, and a directly loaded skill must refuse it too.
2. `team_task_list` is callable, so Team mode is on. The command enabled it; if the tool is missing, stop.
3. No goal is active, paused, or blocked, and plan mode is off. The command refuses these; re-check before writing tasks.
4. At least one independent slice passes the fit test above, all four conditions per slice. If not, enter single-lane mode with the `ethos-execute` playbook for sequential write work, or name `ethos-review` for a single review.
5. The tree will have at most 10 active children by protocol. Start one worker per independent slice, up to four workers by default, plus one verifier (5 active). Expand beyond four only while the verifier keeps up and the write scopes stay disjoint; never exceed 10 active. This bundle sets the runtime `maxActiveSubagents` pool to 11: 10 protocol slots plus one spare for a replacement. A profile patch that lowers it wins; the pool belongs to this tree, and every top-level session has its own.
6. Shared files are Lead-owned and excluded from every worker scope: package manifests and locks, `README*`, `CHANGELOG.md`, `docs/`, `dist/`, `.github/`. The border map names them; a slice that cannot name its borders is not ready.

**Search discipline.** The working directory is already the repository root; do not prefix bash commands with `cd`. Use the `grep`, `read`, and `glob` tools for inspection instead of shell `grep`, `sed`, or `cat` when a single lookup suffices.

## Baseline and acceptance suite before spawning

Before any worker edits, write the acceptance file and run the baseline once.

1. Write `.ethos/verification/swarm-acceptance.md`: the whole-run commands a verifier can re-run (test suite, typecheck, `node scripts/check.ts`, pack check), the `[Lead-run]` build and `dist` checks, and the run's non-goals. If the repository has no such check, write "repository has no such check"; never invent a command. This file is the contract the verifier uses, not a worker's self-report.
2. Run the baseline: the top-level test command, `git rev-parse HEAD`, and `git status --porcelain`. Save the command, exit code, last 20 lines, the commit, and the clean/dirty state to `.ethos/verification/swarm-baseline.log`.

The baseline must predate every worker change; the verifier checks its contents and that ordering. `.ethos/verification/` is gitignored, so these artifacts are local evidence: `git status` cannot prove them and the handoff must say where they live.

## Lane types

- A **write lane** uses `agent_preset: ethos-exec` and gets a disjoint write scope, code changes, and an evidence file.
- A **read-only audit lane** uses `agent_preset: ethos-explore` or `ethos-review`. It has no shell and no write tool: it reads, cites `path:line`, and returns its findings in the final message. It must not edit anything.
- An **audit lane that must run commands** uses `ethos-verify` (shell plus read-only source tools). It still must not edit source, and the Lead records its command output.
- The **verifier** also uses `ethos-verify`, but it is a separate child with the verification brief.
- The `subagent` default is `ethos-exec`, so name the preset explicitly for every audit lane. Never start an audit target on a writable lane.

## Create the tasks

- One `team_task_create` per slice. The description is the whole brief, at most 2 KB; put evidence in files, not in the description.
- Every task description carries the exact acceptance check(s), its `START FROM` anchor, and its borders by path. A command or `path:line` evidence list the verifier cannot re-check is not acceptance.
- A write task carries its `write_scopes`. An audit task carries none and says `read-only` in its subject and description.
- `write_scopes` are workspace-relative prefixes, never absolute and never containing `..`. Make them disjoint. Overlap only produces a warning, not a lock.
- Use `blocked_by` only for a real ordering dependency, and do not spawn a lane before its blockers are complete. Task readiness does not wake anyone.
- There is no public channel: a lane that hits a dead end or learns a constraint writes one line back into its own task description (`DEAD END:` or `CONSTRAINT:`), and the Lead quotes it in later briefs.
- Single-lane mode has no board task: skip this section, keep the acceptance file and the baseline, and have the separate verifier write its verdict artifact.

## Worker brief

```text
OWN: task-<N> — <one-line outcome>
WRITE: <workspace-relative prefixes>; edit only inside them
READ: the whole repository; change nothing outside OWN
START FROM: <file:line or evidence artifact that anchors this slice; do not re-derive it>
BORDERS: <shared files and interfaces; Lead-owned, do not edit>
NEVER: shared files; .ethos coordination artifacts; subagents; skipped or weakened tests; TODO/stub;
       call complete yourself (the Lead completes after the PASS artifact); <explicitly forbidden paths>
DONE MEANS: <exact acceptance commands in the task description>; exit code 0;
       evidence at .ethos/verification/<lane>-task-<N>.log; every claim cites path:line;
       unmeasured numbers say "not measured"
PUBLISH: on a dead end or a new constraint, write one DEAD END:/CONSTRAINT: line back into the task
RE-READ: before you report ready, re-read the task and the latest verdict on disk
FLOW: team_task_get -> team_task_update(claim) -> work -> narrow checks -> evidence ->
      send_message to the verifier ("ready: task-N, evidence <path>") -> wait for PASS or FAIL ->
      send_message to the Lead ("ready to complete task-N")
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
5. Keep the task `in_progress` until the verifier's PASS artifact exists. Then message the Lead `ready to complete task-N`; **do not call `complete`**. Lead completes the task after checking the PASS artifact.
6. A known FAIL or INCONCLUSIVE blocks ready: never report ready while one is open. The same failure a second time stops the lane and reports the residual defect. Three verifier rounds maximum.
7. Before reporting ready, re-read the task description and the newest verdict file; a lane that missed a changed constraint is not done.

End the turn when nothing needs an answer. An idle worker costs nothing; `send_message` from a peer starts its next turn. Completion notices go to the Lead, not to peers, so every reply to a peer must be an explicit `send_message`.

## The verifier loop

The verifier is a separate child with a fresh context and the `ethos-verify` preset: shell plus read-only source tools. The shell can still write files, so read-only is a tool-surface and protocol constraint, not a sandbox. It is independent in procedure, not in model weights.

- On a request, read the task, the Lead's acceptance file, the baseline, and every path the author cited. The acceptance file is the contract; a task description the author edited is not evidence.
- Re-run the commands the author claims, then at least one command the acceptance file did not name, for example the full test suite, the type check, or `git diff --check`. Quote exit codes and the last 20 lines.
- Check the diff against the task's write scopes, skipped or weakened tests, TODO/stub leftovers, and both directions of the acceptance criteria: nothing missing, nothing extra.
- Write the verdict to `.ethos/verification/verdict-task-<N>-round-<R>.md` (`verdict-single-lane-round-<R>.md` in single-lane mode): every command, exit code, evidence path, PASS/FAIL, and numbered findings. A verdict without those is INCONCLUSIVE.
- Do not accept the author's prose as evidence. Do not run commands that rewrite the tree, such as a build that regenerates `dist/`; the Lead builds. Run `git status --porcelain` before and after the review and report any change.
- Reply with `VERDICT: PASS task=<id> round=<n>` or `VERDICT: FAIL task=<id> round=<n>` plus the artifact path; the message is not a substitute for the file.
- Message the author and the Lead. Do not complete tasks; the Lead completes after the PASS artifact.

## Shared state

There is no board file. Do not create `.ethos/swarm/board.md`, do not add a board subcommand, and do not treat a prose summary as state. The Team task board is the only shared task state, the Web Team panel is the live view, and `/ethos` shows the mode and Team flag.

`.ethos/verification/swarm-run.md` is the Lead's checkpoint, not a second board: one row per task with id, owner, status, verdict, evidence, and blockers, updated at spawn, after every verdict, and at integration. The Team board wins any conflict. `.ethos/verification/` is gitignored, so the baseline, verdicts, and run ledger are local evidence: prove them with `test -f`, not `git status`, and say so in the handoff. The final handoff is `.ethos/handoffs/swarm-final.md`.

## Integration and closeout

1. Run the union diff audit first: `git status --porcelain` covers staged and untracked paths, so do not rely on `git diff --name-only` alone. Every changed path must fall inside some lane's write scope or the Lead-owned shared files; an out-of-scope path stops the closeout until it is attributed.
2. Run the liveness sweep below, then check that every completed task has a PASS verdict artifact, and that single-lane mode has `verdict-single-lane-round-<R>.md`. Complete any task whose PASS artifact checks out; `reopen` a completed task with no PASS artifact and run it again.
3. The Lead applies shared-file and integration changes, runs the build, and checks `git status --porcelain -- dist`.
4. Spawn a fresh verifier for the final diff. Do not reuse the in-loop verifier's context. It re-runs the non-rewriting part of the acceptance suite, checks the baseline predates the changes, checks that every completed task has a `verdict-task-<N>-round-<R>.md` PASS artifact (or `verdict-single-lane-round-<R>.md` in single-lane mode), and checks that `git status --porcelain` lists only expected files; it checks the build only through `git status --porcelain -- dist` and the artifacts.
5. Write `.ethos/handoffs/swarm-final.md`: what shipped, task ids and owners, evidence paths, verdicts, residual risks, and anything unverified. Every mode writes it, including single-lane runs with no task ids; a run whose turn ended before this file exists is not done.
6. Do not claim success from a worker's self-report, and do not treat a missing artifact as a pass.

## Liveness sweep and takeover

Run `team_task_list` plus `list_agents` at every milestone and before final verification. `inactive` is not a verdict: it only means no turn is executing.

- An `in_progress` task whose owner is inactive and has no PASS artifact: message the owner first and ask. If it answers, the owner `release`s the task; if it stays silent, the Lead `reassign`s it to a new worker. Do not `reopen` it: `reopen` applies only to `completed` tasks.
- A stuck or looping worker: ask the user to interrupt it from the Agents panel. The replacement gets a `TAKEOVER` brief: read the evidence and diff already on disk, do not revert landed work, re-run every claim the previous lane made, then follow the worker loop. Check the diff for half-written work.
- Task changes do not wake anyone, so a sweep is an explicit call at each milestone, not a subscription.

## Cancel

`/ethos-cancel` clears the goal, plan, Team selection, and state. It does not force-stop running children; interrupt them from the Agents panel. The session remains usable and can spawn again.

## Failure handling

- A worker with no messaging tool: the handshake never arrives. Stop the expansion and confirm the installed bundle's child presets carry `tool-subagent-control`. The repository's `tests/presets.test.ts` checks the source patch, not a profile override. Update the bundle and restart rather than falling back to a Lead-only relay.
- A missing tool or a denied command: stop and report it. Do not substitute an improvised mechanism; the preflight contract is fail-closed.
- A stuck or token-exhausted worker: steer once with `send_message`; if it stays idle, run the liveness sweep above for interrupt, takeover, release, or reassign. Check the diff for half-written work.
- Write-scope overlap: stop the later claim, serialize the slices, or split them again; never auto-merge.
- Team mode turned off mid-run: workers lose board tools. Stop new work, ask the user to re-enable Team, and resume from the board; do not clear state.
- Capacity exhausted: reduce lanes and wait for existing children. At the 10-active protocol cap, stop a stalled child from the Agents panel to free a slot; the 11-slot pool has one spare for a replacement.
- A verifier that quotes the author instead of running commands is not verifying. Ask for a command and an exit code, or treat the result as inconclusive.

## Cost and limits

Parallelism costs tokens; the exact multiplier for this harness is **not measured**. There is no dollar cap, no token budget, and no 90% wind-down: the only stop rules are executable — one worker per slice (four workers plus one verifier by default), 10 active children, three verifier rounds per task, one task per slice (the board's 256-task limit is a hard cap, not a target), and a user wall-clock deadline recorded in `swarm-run.md`; when the deadline passes, stop starting new lanes and finish the handoff.

There is no per-agent sandbox, no public channel, and no cross-family reviewer: the workspace is shared, write scopes are advisory, and the verifier's shell can write, so the union diff audit is the boundary check. The profile has one provider (`deepseek-official`); the verifier is independent in procedure, not in statistical terms. A live swarm is the acceptance test for this protocol: the repository's static checks exercise the command and the preset composition, not a running swarm, so runtime behavior and token cost are **not measured** here.
