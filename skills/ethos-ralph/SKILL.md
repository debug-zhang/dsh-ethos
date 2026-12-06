---
name: ethos-ralph
description: Persist through a PRD of user stories with fresh-agent rounds and real verification.
whenToUse: The user explicitly asks for ralph, a persistence loop, or work that must not stop until verified.
---

# Ethos Ralph

A PRD-driven persistence loop. The native `ralph` tool provides fresh-agent rounds; this skill owns the PRD, the feedback baseline, and the final verification.

## Build the PRD

Create `.ethos/prd.json` before the first round:

```json
{
  "version": 1,
  "objective": "<one sentence>",
  "repoQualityClass": "prototype | production | library",
  "repoQualityClassBasis": "<the one fact this class was inferred from>",
  "feedbackCommands": ["npm test", "npm run build", "npm run lint"],
  "stories": [
    {
      "id": "US-001",
      "title": "<observable outcome>",
      "acceptance": ["<testable criterion>", "<testable criterion>"],
      "passes": false,
      "evidence": []
    }
  ]
}
```

- Derive `feedbackCommands` from the repository's actual scripts; run them once and record the pre-existing failures in `.ethos/prd-baseline.json`.
- A story is `passes: true` only when fresh command output proves every acceptance criterion. A worker report is not evidence.
- If a criterion is empirically wrong, amend it with the measured correction, reason, and evidence; keep the original text in `criterionAmendments`. Never silently delete a criterion.
- Set `repoQualityClass` once, before the first round, and record why in `repoQualityClassBasis`: one fact about this repository — does CI run more than lint and unit tests, does it publish to a registry, does it expose a public surface. Ask the user; when headless, infer it and write the fact down so the inference can be contested.

## Quality classes

The class changes what each story must prove. It never changes how a verdict is reached: `passes: true` still needs fresh command output for every criterion, and no class lets a criterion go unproven.

- `prototype` — one command may prove several criteria when it exercises all of them; the story names it in `evidence`, and the full `feedbackCommands` run once before reporting `complete`. A criterion that command does not exercise needs its own.
- `production` — the default bar, with nothing relaxed: every criterion is proven by fresh output, and the feedback commands and their baseline come from the steps above.
- `library` — `production`, plus one criterion per story that changes a public surface (exported symbol, CLI flag, config key, wire format, error code) proving the previously documented behavior still works, or an explicit breaking-change note in `.ethos/handoffs/ralph.md`.

## Run the loop

1. Call the native `ralph` tool with an objective that names the PRD path and the rules:
   `Work through .ethos/prd.json. A round may only mark a story passed when fresh command output proves its acceptance criteria. Return continue, complete, or blocked with evidence.`
   Use `maxRounds: 2` per call so you can verify between chunks.
2. After each call, read the returned report. Run the feedback commands yourself. Compare against the baseline: only new failures block a story; pre-existing failures are recorded warnings.
3. Update `.ethos/prd.json` with evidence paths and `passes` only for proven stories. If the same failure repeats twice, fix it directly or stop and report it.
4. Repeat until every story passes or the loop is blocked. Bound the total to the configured round cap.

If the native `ralph` tool is unavailable, fall back to sequential fresh `subagent` rounds with `agent_preset: ethos-exec`: each round gets the objective, the PRD path, and the previous bounded report only.

## Finish

- Run one final feedback pass and an independent `ethos-review` subagent against the PRD acceptance criteria.
- Write a closeout to `.ethos/handoffs/ralph.md`: stories, evidence, residual failures, assumptions.
- Report `complete` only when every story is proven; otherwise report `blocked` with the concrete reason. Do not start a competing goal or Team board.
