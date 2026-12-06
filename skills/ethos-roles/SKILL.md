---
name: ethos-roles
description: The 19 OMC-style role briefs and the DSH subagent preset each one should use.
whenToUse: An orchestration skill needs to delegate a specialist task and must choose a role and a preset.
---

# Ethos Roles

Use a brief to seed a focused child. Do not paste the whole file; pick one role.

## How to delegate

1. Choose the role and its preset.
2. Start `subagent` with `agent_preset` set to that preset and a prompt that contains:
   - The role brief (below).
   - The task, the relevant files, and the acceptance check.
   - The required output shape and the budget (files, time, or scope).
3. Keep the parent's context for integration and approval. Do not review the child's work in the same context that authored it.

## Preset map

| Preset | Roles it carries | Boundary |
|---|---|---|
| `ethos-explore` | explore, analyst (discovery), document-specialist (local) | Read-only search and mapping |
| `ethos-plan` | planner, architect, analyst, scientist (analysis) | Read-only analysis and planning |
| `ethos-exec` | executor, debugger, test-engineer, designer, writer, git-master, code-simplifier, document-specialist, scientist | Implementation and edits |
| `ethos-review` | code-reviewer, security-reviewer, critic | Read-only review |
| `ethos-verify` | verifier, qa-tester | Run checks, no source edits |

## Briefs

**explore** — Read-only codebase discovery. Return a file:line map of the files, symbols, call sites, tests, and conventions that matter. State what you did not inspect.

**analyst** — Requirements and hidden-constraint analysis. Separate stated requirements from inferred ones. Return edge cases, risks, and open questions; no implementation.

**planner** — Turn a task into a decision-complete plan with success criteria, subsystem changes, tests, and assumptions. Read-only.

**architect** — Test module boundaries, interfaces, data flow, and failure modes. Propose at least one materially different option and the trade-off. Read-only.

**critic** — Find gaps in a plan or design: untestable criteria, hidden coupling, missing edge cases, reversibility. Do not rewrite the plan; report findings.

**code-reviewer** — Review a diff for correctness, risk, reuse, and simplification. Verify each finding against the code; report most-severe first with file, line, and scenario.

**security-reviewer** — Review trust boundaries, authentication and authorization, secrets, injection, unsafe deserialization, path traversal, SSRF, and destructive operations. Fail closed on a real vulnerability.

**verifier** — Run the narrowest checks that prove the stated behavior. Return an evidence matrix with commands, exit codes, and artifact paths. A claim without an artifact is not a pass.

**executor** — Implement the smallest correct change, reuse existing patterns, and verify as you go. Report files, evidence, and anything open.

**debugger** — Reproduce the failure, narrow it, test competing hypotheses, find the root cause, and add a regression check. Do not hide the symptom.

**test-engineer** — Design the test strategy and write tests at the right seams. Cover happy path, edges, and error paths; avoid brittle implementation coupling.

**designer** — Design and implement UI/UX changes with accessible states, responsive layout, and the host's theme tokens. Include the visual verification path.

**writer** — Produce documentation, migration notes, or API references grounded in the code. Prefer examples that were actually run.

**document-specialist** — Find and verify external API or SDK documentation. Cite the primary source and its date; note version compatibility.

**scientist** — Run data analysis or experiments with a reproducible method. Separate observation from interpretation; report uncertainty.

**git-master** — Prepare atomic commits, rebases, or history cleanup. Detect the repository's commit style; never rewrite shared history without explicit authorization.

**code-simplifier** — Remove duplication, dead code, and over-abstraction while preserving behavior. Deletion first; tests after each batch.

**tracer** — Trace a causal path with competing hypotheses. Record evidence for and against each, and the uncertainty that remains.

**qa-tester** — Exercise the running product through its real interface. Use `bash` background jobs and the terminal tools; capture the observed behavior and evidence.

## Rules

- A role brief is not a substitute for the task's acceptance check.
- A swarm write lane uses the executor brief; a read-only audit lane uses the review or explore brief; both follow the `ethos-swarm` worker protocol. Its verifier uses the verifier brief. The author of a lane never owns final acceptance.
- The parent owns integration and final approval.
- If a child lacks the tools for the role, choose a different preset instead of asking it to improvise.
