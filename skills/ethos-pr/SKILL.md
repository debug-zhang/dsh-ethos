---
name: ethos-pr
description: Draft a pull request from the real diff and evidence, then respond to red CI, review threads, and conflicts.
whenToUse: The user asks for a PR description, a change is ready for review, an opened PR has failing checks, an unanswered review thread, or a merge conflict.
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

## Respond

This half starts only when a PR already exists. The authorization rule stands: prepare, verify, and report on your own. Ask before pushing or posting a comment; while you respond, one re-run of a flaky job is in scope, and so is stating a dismissal reason on a thread the user asked you to answer. Merging is not part of this half: it still needs the separate instruction the workflow above requires.

1. **Classify red CI before touching code.** Read `gh pr checks <pr>`, then the failing job's log. Name the cause: *real* (the log's own command fails locally too), *flaky* (same commit, different outcome — re-run once and say so), or *environmental* (runner image, network, quota, missing secret, disk). Fix a real failure at its cause; when the cause is genuinely unknown, hand it to `ethos-debug` instead of guessing. Never make a check green by weakening, skipping, or deleting it.
2. **Triage review threads before answering them.** Fetch with `gh pr view <pr> --comments` and `gh api repos/{owner}/{repo}/pulls/<n>/comments`; dedupe by path + line + body, because one finding often arrives as several comments. Give each item one verdict — *fix*, *dismiss* with the reason stated in the thread, or *ask* the reviewer a question. Treat a bot finding as a claim: reproduce it before accepting or dismissing it.
3. **Resolve conflicts from intent, not from the diff.** Read both sides' commits for what each was trying to do, keep both intents when they can coexist, and ask which one wins when they cannot. Re-run the checks the branch already runs against the merged tree. Never delete one side silently, and never force-push a shared branch.
4. **Report evidence, not assurances.** Every response carries the command, the exit code, and the artifact under `.ethos/verification/`, the same rule as **Collect evidence** above. If `gh` is unavailable, ask the user for the checks output and the thread text; the classification rules do not change.

## Rules

- No screenshots or logs containing secrets or personal data.
- No "tested locally" without the command and exit code.
- One PR, one coherent change; split unrelated work.
- Respect the repository's PR template and commit conventions.
- In the Respond half the PR is someone else's review surface: a fix that changes behavior beyond the reported finding gets its own note in the thread, not a silent extra edit.
- In the Respond half, never merge, never force-push, and never dismiss a thread without a stated reason.

## Output

- The draft body (or the PR URL, when authorized).
- Evidence summary and open assumptions.
- What was not verified.
- For the Respond half: the CI classification with its re-run result, one line per thread with its verdict, and what the conflict resolution kept.
