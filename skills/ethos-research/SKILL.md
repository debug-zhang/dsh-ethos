---
name: ethos-research
description: Answer an open question with local evidence, web sources, and explicit uncertainty.
whenToUse: The user asks to investigate, compare, or find current external information before deciding.
---

# Ethos Research

Return grounded findings, not a plausible essay.

## Workflow

1. **Define the question.** Write the decision it supports and the facts that would change the answer.
2. **Search locally first.** Use `grep`, `glob`, and `read` for repository evidence: code, docs, issues, tests, and prior decisions in `.ethos/`.
3. **Split independent angles.** For a broad question, start 2-3 `subagent` calls with `agent_preset: ethos-explore` (repository) or `ethos-plan` (external/analysis) in one message. Give each one angle and a required output shape.
4. **Use the web when freshness matters.** `web_search` for discovery, `web_fetch` for the primary source. Prefer official documentation, source code, changelogs, and standards over aggregator posts.
5. **Evaluate the source.** Record the URL, the publication or commit date, and whether it is primary. A blog that repeats an unsourced claim is weak evidence.
6. **Separate fact from inference.** Quote or cite what the source actually says; label your interpretation.
7. **Synthesize.** Answer the question first, then the evidence, then the alternatives and the uncertainty. Save longer findings to `.ethos/research/<slug>.md` and link the sources.

## Rules

- Do not present a search snippet as if you read the source.
- Do not hide a conflicting source; report the conflict.
- If the evidence is insufficient, say so and name what would settle it.
- Current facts need a date; a source without a date is weaker.

## Output

- The answer in one or two sentences.
- Evidence with citations and dates.
- Conflicts, gaps, and the recommended next check.
