# DSH Ethos — plugin details

DSH Ethos is a DeepSeek Harness bundle that gives multi-agent work **role boundaries, verification gates, and auditable state**.

## What it provides

- **23 skills**: the plan / execute / review / verify set, autopilot, ralph, ralplan, deep interview, team, swarm, memory and engineering-discipline skills, plus 19 role briefs.
- **15 `/ethos-*` commands**: workflow entry points, setup, doctor, and cancel.
- **6 agent presets**: the main `ethos` preset and five child presets with different tool boundaries (explore, plan, exec, review, verify).
- **`.ethos/` artifacts**: plans, handoffs, specs, verification, research, memory, wiki.
- **One `agent/created` listener**: attaches the protocol and state context only to Sessions whose preset is `ethos`.

## Usage

After installing, create a Session, select the **DSH Ethos** preset, and run:

```text
/ethos                 # status
/ethos-setup           # create .ethos/
/ethos-plan <task>     # plan first
/ethos-execute <task>  # then build
/ethos-verify          # close with evidence
```

Skills also trigger from natural language. Their descriptions carry the trigger words, and the model loads them with the `skill` tool.

## Design boundaries

- No profile takeover, no standalone CLI, no distribution.
- No Claude Code hook compatibility layer, MCP tool bridge, tmux worker, or statusline.
- No changes to global `~/.dsh` configuration; only the project `.ethos/` is written.
- Goals, plan mode, Team, and ralph stay owned by DSH; Ethos records mode, phase, and artifact paths.

## Requirements

- DeepSeek Harness `0.2.2-rc.5` or the same minor series (declared in `engines.dsh`).
- `pnpm` on `PATH` (used by `dsh plugin`).
- No `prepare` and no install-time build: the compiled `dist/` ships in the package. No runtime dependencies, so a GitHub install needs no `allowBuilds`.

## Uninstall

```sh
dsh plugin --profile <name> remove dsh-ethos
```

`.ethos/` is project data and is not deleted on uninstall; remove it by hand if you want to.

## Known limitations

- Needs a profile that provides the `commands` and `skills` services (Web / Desktop / Standard class); a minimal headless or SDK profile may not activate the host plugin.
- `agent_preset` selection applies only to in-process spawns; fork and external subagent backends do not accept preset selection.
- Child presets do not bundle the skill loader, so a child agent receives a self-contained brief instead.
- Command output is English-only today.
- No HUD; DSH's GoalBar, Team panel, and Trajectory cover live visibility.
- No in-browser Slot visual verification; the plugin detail page and icon follow the installed build.
