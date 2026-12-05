---
name: ethos-pr
description: Draft a pull request from the real diff, verification evidence, and open assumptions.
whenToUse: The user asks for a PR description, a change is ready for review, or a branch needs a delivery summary.
---

# Ethos PR

Write the PR a reviewer can trust. Do not push, open, or merge without explicit authorization.

## Workflow

1. **Establish the branch state.** Run `git status --short --branch`, `git log --oneline <base>..HEAD`, and `git diff --stat <base>...HEAD`. Confirm the base branch and that unrelated changes are not mixed in.
2. **Collect evidence.** Read `.ethos/verification/` and the plan/handoff artifacts. For any missing check, run it now and record the command and exit code. Do not claim a check that was not run.
3. **Draft the body.**
   - **What and why**: the problem, the outcome, and the user-visible effect.
   - **Changes**: grouped by subsystem, with the files that matter.
   - **Evidence**: commands, exit codes, and artifacts; include a small before/after when it clarifies.
   - **Risks and rollback**: compatibility, migration, feature flags, and how to revert.
   - **Open assumptions**: what a returning reviewer should check or veto.
4. **Keep it honest.** Call out unverified paths, pre-existing failures, and follow-up work. A short PR with real evidence beats a long PR with claims.
5. **Review the diff yourself** with `ethos-review` before proposing it; fix what it finds.
6. **Publish only on request.** If the user explicitly asked to open the PR, use `gh pr create` with the drafted body. Never merge, force-push, or change the base without a separate instruction.

## Rules

- No screenshots or logs containing secrets or personal data.
- No "tested locally" without the command and exit code.
- One PR, one coherent change; split unrelated work.
- Respect the repository's PR template and commit conventions.

## Output

- The draft body (or the PR URL, when authorized).
- Evidence summary and open assumptions.
- What was not verified.
