# Parity with oh-my-claudecode

This document records what was carried over from [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) (OMC) and [oh-my-codex](https://github.com/Yeachan-Heo/oh-my-codex) (OMX), what was rewritten, and what was deliberately dropped. The trees it describes are pinned in **Upstream baselines** below. Parity here means **workflow and role-discipline parity**, not a 1:1 file count.

## Upstream baselines

One row per upstream tree this document is written against, with the decision applied to the upstream as a whole: `keep` = adopted as-is, `adapt` = principles carried and the Claude Code process shell rewritten, `drop` = surveyed and not carried. `Date` is the commit date of the tagged ref. `scripts/check.ts` parses this table offline: it asserts two rows, that both upstreams are named, and that each row carries a Markdown link to its `github.com` repository, a version-shaped ref, a full 40-character commit, an ISO date, one of the three decisions, and a stated reason — at least 20 characters for a `drop`. It also asserts that the `## Dropped` rows *name* — not justify — every skill from that OMC release this document previously left unaccounted for. What it cannot do is tell whether a commit, a date, or a disposition is true, or whether the upstream has moved since: drift is a network question and belongs to a scheduled job that does not exist yet.

| Upstream | Ref | Commit | Date | Decision | Why |
|---|---|---|---|---|---|
| [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) (OMC) | `v5.8.10` | `a1ae209c28689111e35f71886a04f4ebf61d3188` | 2026-12-01 | adapt | Workflow protocol, role discipline, and skill content were adapted; the hook, MCP, and tmux shell was replaced with DSH primitives. |
| [oh-my-codex](https://github.com/Yeachan-Heo/oh-my-codex) (OMX) | `v0.22.36` | `83858a5c892bdf2ae3838dd56c13234e9ea6d81b` | 2026-12-05 | drop | Codex-specific state CLI, plugin runtime, and model instructions; no skill was adopted. Its capability-lockfile idea informed the baseline table. |

## OMC in numbers

- 19 agents: 7 opus, 10 sonnet, 2 haiku; 9 are tool-level read-only (`agents/*.md` frontmatter, `docs/ARCHITECTURE.md:58-100`).
- About 85 skills, 21 commands, 11 hook events with 21 scripts, and 55 MCP tools (`docs/HOOKS.md:3`, `docs/REFERENCE.md:5`).
- Two install surfaces: a Claude Code plugin and an npm CLI.

Its architecture has four layers:

1. **Workflow protocol** — plan → execute / swarm / autopilot, with review and verification carried inside the paths.
2. **Role discipline** — read-only vs writable boundaries and model tiers per agent.
3. **Skill content** — the concrete procedures.
4. **Claude Code operations shell** — hook subprocess bridge, keyword injection, statusline HUD, MCP tool server, tmux workers, installer.

DSH Ethos keeps 1–3 and replaces 4 with DSH-native primitives.

## Direct migration

| OMC | Ethos | DSH mechanism |
|---|---|---|
| plan / omc-plan | `ethos-plan` | plan mode + ambiguity gate + three perspectives + ask_user_question |
| execute | `ethos-swarm` (single-lane mode) | native tools + subagent + evidence matrix |
| review | `ethos-review` | parallel subagents on standards and intent |
| verify | `ethos-swarm` (evidence matrix) | `.ethos/verification/` plus the internal `ethos-verify` contract |
| research | `ethos-research` | web tools + subagents |
| tdd / sdd | `ethos-swarm` test-first mode (execute script); spec sections in `ethos-plan` | discipline + spec artifacts |
| deep-interview | `ethos-plan` interview mode | ask_user_question + ambiguity scoring |
| ralplan | `ethos-plan` three-perspective mode | planner/architect/critic subagents |
| autopilot | `ethos-autopilot` | durable goal + phases + subagents |
| ralph | — | Dropped in v0.2.1: autopilot goal rounds carry persistence; there is no fresh-agent PRD loop |
| team | — | Dropped in v0.2.1: parallel work is a protocol rule, and `ethos-swarm` carries the write-scope and verifier discipline |
| — (no OMC counterpart) | `ethos-swarm` | Team board + parallel subagent lanes + `send_message` + `ethos-verify` |
| debug | `ethos-debug` | session/filesystem evidence |
| deepinit | `ethos-init` | hierarchical AGENTS.md |
| ai-slop-cleaner | `ethos-review` simplification axis + `ethos-swarm` cleanup | deletion-first cleanup |
| pr | `ethos-pr` | diff, evidence, `gh`, and the Respond half for red CI, review threads, and conflicts |
| skillify | `ethos-skillify` | write a DSH skill |
| remember/recall/wiki | `ethos-remember` | `.ethos/` files |
| 19 agents | 5 subagent presets + `ethos-roles` | `allowedAgentPresets` + persona |

## Adapted migration

| OMC | Ethos adaptation |
|---|---|
| keyword detector hook | No hook: trigger words live in the skill frontmatter `description` and `whenToUse`, which the `tool-skill` route reads. The `ethos` preset only registers the tool. |
| Stop hook continuation | DSH goal rounds. Autopilot creates a goal and runs phases; there is no stop-state machine. |
| haiku/sonnet/opus model tiers | No fixed aliases. The subagent tool exposes `modelSelection`; role briefs recommend a route, and the user owns the session model. |
| cancel state machine | `/ethos-cancel` plus a short skill: pause/clear the goal, leave plan mode, disable Team, clear `.ethos/state`. |
| verification TSV ledger | A per-session evidence matrix under `.ethos/verification/`, with command logs and exit codes. No concurrent ledger engine. |
| setup / doctor | `/ethos-setup` and `/ethos doctor`; project-local only, no global config edits. |
| HUD | Not implemented. DSH's GoalBar, Team panel, and Trajectory cover live visibility; a composer-dock badge is an optional follow-up. |
| notifications / session search / LSP / AST | Out of the orchestration core. Notifications belong to DSH webhook plugins; session search and LSP are separate optional capabilities. |
| graph / checkpoint / lookout | Not in the MVP. Workflow, git, and DSH approvals cover most of the value. |

## Dropped

| Category | What |
|---|---|
| Claude process shell | `hooks/hooks.json`, 21 hook scripts, `run.cjs`, `system-reminder` injection |
| Terminal orchestration | `omc team` tmux workers, project-session-manager, qa-tester's tmux, reply listener, five-hour guard, rate-limit wait |
| Tool bridge | 55 MCP tools, `.mcp.json`, in-process/standalone MCP servers, `ToolSearch` adaptation |
| Install/update | npm CLI installer, CLAUDE.md marker merging, plugin-market files, auto-update |
| Integrations | Telegram/Discord/Slack/OpenClaw, Jev judgment, session friction, cost telemetry |
| Methodology family | shipyard (drydock, harbor, loft, launch, intent, ask-navigator, map, figure-it-out, stacked-delivery, and related skills) |
| Niche skills | ketchup, bro, in-your-own-words, reframe, sharpen, arena, hillclimb, self-improve, autoresearch, trace, visual-verdict, statechart, TLA+/Lean/Kani, teach/how/why, diagram, personal-mode, reflect/refit/session-flow/show-me-your-work/what-did-i-get-done |
| Replaced by native DSH | ultragoal (DSH goal), cancel state machine (command), keyword detector (skill descriptions) |
| Non-core product | website, seminar, missions, receipts, shellmark, factory/graph runtimes, VS Code notes, Agent SDK exports |
| PR follow-through | `get-pr-comments`, `fix-ci`, `fix-merge-conflicts`, `babysit` — triage, classification, and evidence rules carried by the `ethos-pr` Respond half; the drive-to-merge loop and auto-merge are not carried |
| Engineering-discipline content | `minimal-code-discipline`, `minimal-prose-discipline`, `typescript-best-practices`, `technical-writing`, `agent-doc-discipline`, `principles` — rule text rather than a workflow: `ethos-review` already reviews against the repository's own standards, and a second standards list in the catalog would be a second source of truth |
| Single-purpose utilities | `architecture-survey`, `blast-radius`, `benchmark-checklist`, `interrogate`, `correct`, `release` — narrower than the workflow they would join; the useful part is one instruction already owned by `ethos-plan` (scope), `ethos-verify` (the acceptance check), and `ethos-pr` (delivery) |

## Why these numbers

| Dimension | OMC | Ethos | Reason |
|---|---|---|---|
| Skills | ~85 | 14 | Keep the four-piece workflow, memory, verification, and discipline; drop variants and methodology families that add maintenance without changing outcomes. |
| Agents | 19 | 6 presets + 19 briefs | A preset enforces capability; a brief carries domain knowledge. Conflating the two was OMC's `planner` mismatch (writable tools, prompt-only read-only claim). |
| Commands | 21 | 9 | Drop aliases, install/notification commands, and commands that only exist to serve the Claude shell. |
| Hooks | 11 events / 21 scripts | 1 listener | Only `agent/created` is needed, to attach protocol/state context to the `ethos` preset. |
| Tools | 55 MCP | 0 new | DSH's native tools and services already cover the orchestration surface. |

## Platform workarounds dropped

| OMC mechanism | What it worked around | DSH replacement |
|---|---|---|
| tmux panes | Claude Code cannot run non-Claude workers concurrently | `subagent` with provider/model, `workflow` fan-out |
| Stop-hook continuation | Claude Code stops at the end of a turn and has no cross-turn goal | DSH goal rounds |
| statusline HUD | No visual surface in the terminal | Web GUI GoalBar / Team panel / Trajectory |
| MCP state tools | Plugins had no built-in persistence API | session log, storage, goal, plan, team services |
| `ToolSearch` delayed loading | Claude delays MCP tool exposure | native tool registry |
| `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` probe | version-dependent delegation depth | explicit `maxDepth` |
| `/goal` guard and ultragoal | `/goal` can only be entered by the human | `create_goal` / `update_goal` tools |
| implicit Team after `TeamCreate` removal | half-removed native team tools | subagent tree + `send_message` |
| `AskUserQuestion` | Claude's human-question primitive | `ask_user_question` |

## Differentiation from existing DSH projects

Several DSH projects already explore this space, including `hawk2048/oh-my-dsh` (OMC-style skills and commands), `amplifthq/oh-my-dsh` (a curated distribution), `dsh-crew`, `dsh-ensemble`, `dsh-orchestrator`, and `dsh-council`. DSH Ethos does not compete on skill count or dispatcher breadth. Its differences are:

1. **Tool-level role enforcement** through five child presets, not prompt-only role text.
2. **Evidence gates**: the swarm's evidence matrix plus `/ethos doctor`.
3. **Auditable artifacts** under `.ethos/` for resume and review.
4. **Curated skill set** to keep the catalog cheap.
5. **No install-time build step and no dependencies**, so a GitHub install does not need `allowBuilds`.

## Attribution

OMC is MIT, Copyright (c) 2025 Yeachan Heo. Workflow concepts, role boundaries, and several skill structures are adapted; the implementation and wording are rewritten for DSH. See [NOTICE](../NOTICE).
