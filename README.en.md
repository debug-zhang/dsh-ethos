# DSH Ethos

**Multi-agent orchestration for DeepSeek Harness: roles, gates, evidence.**

DSH Ethos brings oh-my-claudecode's core workflow protocol to DSH-native primitives: `plan → execute → review → verify`, plus autopilot, ralph, ralplan, deep-interview, and team. It does not emulate Claude Code Stop hooks, MCP tool bridges, tmux workers, or a statusline. DSH owns goals, plan mode, Team, and the native ralph loop; Ethos owns the protocol and the artifacts.

## Why DSH Ethos

| Difference | How |
|---|---|
| Roles are enforced | Five subagent presets compose tools so read-only roles cannot write or shell |
| Completion is evidence | `/ethos-verify` requires commands, exit codes, and artifact files |
| State is auditable | Plans, handoffs, verification, memory, and wiki under `.ethos/` |
| Curated, not maximal | 22 skills to keep the catalog cheap and the workflows sharp |
| Zero-build install | Plain JS, no dependencies, no `prepare`; GitHub install needs no `allowBuilds` |
| Native mapping | goal / plan / team / ralph / subagent / workflow |

## Install

Requires DeepSeek Harness `0.2.2-rc.5` or the same minor line, and `pnpm` on `PATH`.

```sh
dsh plugin --profile web add github:debug-zhang/dsh-ethos
```

From a local checkout:

```sh
dsh plugin --profile web add /absolute/path/to/dsh-ethos
```

Or use **Plugins → Add plugin** in the Web UI and select the checkout. Restart the profile, or let HMR recompose it.

Remove:

```sh
dsh plugin --profile web remove dsh-ethos
```

## First run

1. Create a new Session and select the **DSH Ethos** preset.
2. Run `/ethos` for status and commands.
3. Run `/ethos-setup` to create the project `.ethos/` workspace.
4. Pick a workflow:
   - `/ethos-plan <task>` — plan before code, in plan mode.
   - `/ethos-execute <task>` — carry an approved task to working code.
   - `/ethos-verify` — prove the change with an evidence matrix.
   - `/ethos-autopilot <idea>` — phased autonomous work with a durable goal.
   - `/ethos-ralph <task>` — PRD plus fresh-agent rounds.
   - `/ethos-team <task>` — staged team pipeline on the shared task board.

Natural language works too: "autopilot a REST API", "ralplan this migration", "team fix the TypeScript errors". Skill descriptions carry the triggers.

## Commands

| Command | Purpose |
|---|---|
| `/ethos` | Mode, goal, plan, team, artifact paths |
| `/ethos-setup` | Create `.ethos/` and its local gitignore |
| `/ethos-doctor` | Check presets, skills, commands, state, git, optional `gh` |
| `/ethos-plan` | Enter plan mode and run `ethos-plan` |
| `/ethos-execute` | Run `ethos-execute` |
| `/ethos-review` | Independent standards and intent review |
| `/ethos-verify` | Evidence matrix |
| `/ethos-autopilot` | Six-phase autonomous workflow with a durable goal |
| `/ethos-ralph` | PRD with the native ralph loop |
| `/ethos-ralplan` | Planner → architect → critic consensus |
| `/ethos-interview` | Socratic interview with an ambiguity gate |
| `/ethos-team` | Enable Team mode and run the staged pipeline |
| `/ethos-remember` | Write durable memory or a wiki page |
| `/ethos-cancel` | Clear goal, plan, team, and state |

## Skills

**Workflow**: `ethos-plan`, `ethos-execute`, `ethos-review`, `ethos-verify`, `ethos-autopilot`, `ethos-ralph`, `ethos-ralplan`, `ethos-deep-interview`, `ethos-team`, `ethos-cancel`.

**Memory**: `ethos-remember`, `ethos-recall`, `ethos-wiki`.

**Discipline**: `ethos-debug`, `ethos-research`, `ethos-tdd`, `ethos-sdd`, `ethos-init`, `ethos-slop-cleaner`, `ethos-pr`, `ethos-skillify`.

**Roles**: `ethos-roles` (19 briefs plus the preset map).

## Presets

| Preset | Use | Tool boundary |
|---|---|---|
| `ethos` | Main Session | Full tools plus goal/plan/team/ralph/workflow |
| `ethos-explore` | Read-only discovery | No write, edit, or shell |
| `ethos-plan` | Read-only planning | No write or edit; web available |
| `ethos-exec` | Implementation | Shell, filesystem, jobs, todo |
| `ethos-review` | Read-only review | No write, edit, or shell |
| `ethos-verify` | Verification | Shell, read-only filesystem, jobs, todo |

The main preset exposes the five child presets through `allowedAgentPresets`, so the model chooses `agent_preset` per task instead of relying on a prompt-only boundary.

## Artifacts

```text
.ethos/
├─ state/<sessionId>.json   # Ethos mode/phase/task (local)
├─ plans/*.md               # Plans and consensus plans
├─ handoffs/*.md            # Stage handoffs
├─ specs/*.md               # Interview/SDD specs
├─ verification/*.md        # Evidence matrices and command logs
├─ research/*.md            # Research notes
├─ memory.md                # Durable project memory (commit)
├─ notepad.md               # Working notes (local)
└─ wiki/*.md                # Reusable knowledge (commit)
```

`ETHOS_STATE_DIR` moves the state root outside the workspace. Transient state, plans, handoffs, and verification are ignored by `.ethos/.gitignore`; `memory.md` and `wiki/` stay shareable.

## Relationship to oh-my-claudecode

DSH Ethos is inspired by [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) (MIT, Copyright (c) 2025 Yeachan Heo) — its workflow protocol, role boundaries, and several skill structures — and rewrites them for DSH. It does not copy the hook, MCP tool, tmux, or installer code. See [docs/PARITY.md](docs/PARITY.md) for the full keep/adapt/drop matrix.

## Boundaries

- Not a distribution, not a profile takeover, no standalone CLI.
- No Claude Code hook compatibility layer, MCP tool bridge, tmux worker, or statusline.
- No changes to global `~/.dsh` configuration; only the project `.ethos/` directory.
- HUD, plugin-market index, and npm publishing are optional follow-ups.

## Development

```sh
node --test tests/*.test.mjs
node scripts/check.mjs
npm pack --dry-run
```

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
