# Install and operate DSH Ethos

## Requirements

- DeepSeek Harness `0.2.2-rc.5` or the same minor line. The bundle declares `engines.dsh: ">=0.2.2-rc.5 <0.3.0"`; a different major/minor is refused at install and at profile startup.
- A profile that composes the `commands` and `skills` services (the Web, Desktop, and Standard-style profiles do; a minimal headless profile may not).
- `pnpm` on `PATH` for `dsh plugin`.
- No build tools needed to install, no native addons, no `allowBuilds` approval.

## Install

Replace `<name>` with the profile you use (`web`, `desktop`, `tui`, …).

From GitHub:

```sh
dsh plugin --profile <name> add github:debug-zhang/dsh-ethos
```

From a local checkout:

```sh
dsh plugin --profile <name> add /absolute/path/to/dsh-ethos
```

From the Web UI: **Plugins → Add plugin**, then choose the checkout directory. Confirm the **DSH Ethos** row and enable it.

The install links or copies the package, adds it to the profile's `dsh.profile.bundles`, and activates the host row. If the profile uses HMR, the change applies live; otherwise restart the profile.

## Verify

A row in the composed tree is not proof that anything registered: v0.1.4 and v0.1.5 listed `ethos-host` on every profile and registered 0 skills. Verify registrations, not row presence.

1. Open **Plugins** and confirm `dsh-ethos` is installed and enabled.
2. From a checkout, run the packaged-install checks against a throwaway profile:

   ```sh
   npm ci
   npm run build
   npm run check:pack        # tarball: skills=23 commands=15 rows=7 presets=6
   npm run verify:install    # dsh plugin add into a temp DSH_HOME: skills=23 commands=15
   ```

   `verify:install` prints `SKIP: <reason>` and exits `2` when it cannot find a DSH CLI; it never reports a pass it did not observe, and it refuses (exit `1`) to run unless `DSH_HOME` is under the OS temporary directory. If your shell exports a real `DSH_HOME`, run it as `DSH_HOME=$(mktemp -d) npm run verify:install`.
3. For the profile you actually use, start a new Session, choose the **DSH Ethos** preset, then run:

   ```text
   /ethos-doctor
   ```

   Expect the registration and write rows green on a healthy install — `PASS ethos skills: shipped 23, all registered`, `PASS ethos commands (15): all registered`, `PASS presets (6)`, and `PASS .ethos writable`. `WARN` for a missing git repository, `gh`, or `DSH_INSTALL_DIR` is expected in a bare directory.

   In a project that has no `.ethos/` yet, this first run samples the scaffold before repairing it, so it also shows `WARN artifact contract: missing memory.md, notepad.md, wiki/index.md`. `/ethos-doctor` creates the workspace during that same run, so a second run (or one after `/ethos-setup`) shows `PASS artifact contract: 3 files present`. The `stale sessions` row is `PASS … 0 older than 7d` on both runs: a workspace with no `state/` directory has no sessions, which is not the same as one that cannot be measured.

   `stale sessions` counts non-idle session files under `.ethos/state/` untouched for more than seven days; it reports them and never deletes. A missing `state/` directory counts as zero; a directory that exists but cannot be listed is reported as `unreadable` rather than as a zero nobody measured. `artifact contract` samples the `memory.md`, `notepad.md`, and `wiki/index.md` starters before `/ethos-doctor` repairs them, so its `WARN` names what was missing instead of hiding it.

`dsh --profile <name> --dump-config` is still useful to confirm the host row mounts `dist/index.js`, but it only prints the composed tree. It cannot tell you that 23 skills and 15 commands registered, so do not treat it as the pass signal.

## First run

```text
/ethos-setup
/ethos
```

`/ethos-setup` creates `.ethos/` with `state/`, `plans/`, `handoffs/`, `specs/`, `verification/`, `research/`, `wiki/`, starter `memory.md`, `notepad.md`, and `wiki/index.md` files, a local `.gitignore`, and `config.json`. It does not modify `AGENTS.md`; add a pointer line yourself if you want one:

```markdown
For multi-agent work, use dsh-ethos (`/ethos`).
```

Pick a workflow:

| Intent | Command |
|---|---|
| Plan first | `/ethos-plan <task>` |
| Execute an approved task | `/ethos-execute <task>` |
| Prove a change | `/ethos-verify` |
| Independent review | `/ethos-review` |
| End-to-end autonomy | `/ethos-autopilot <idea>` |
| Persistence loop | `/ethos-ralph <task>` |
| Consensus plan | `/ethos-ralplan <task>` |
| Clarify a vague idea | `/ethos-interview <idea>` |
| Coordinated workers | `/ethos-team <task>` |
| Parallel swarm with an independent verifier | `/ethos-swarm <task>` |
| Save knowledge | `/ethos-remember <note>` |
| Stop | `/ethos-cancel` |

Natural language also works; the skills carry trigger words in their descriptions. For a swarm, the Web Team panel is the live observation surface: it shows the task board, owners, and write-scope warnings. `/ethos` shows the swarm mode and the Team flag; the final report lives in `.ethos/handoffs/swarm-final.md`. `/ethos-swarm` refuses a Session whose preset is not `ethos`, and the skill's preflight refuses it too if the skill is loaded directly. A live swarm run is the manual acceptance test and is **not measured** by the repository checks: those cover the command and the preset composition, not a running swarm. The swarm starts one worker per slice, up to four workers plus one verifier by default (5 active), and caps the tree at 10 active children. `cordis.patch.yml` sets the host `maxActiveSubagents` pool to 11: 10 protocol slots plus one spare for a replacement. This is a profile-wide setting; each top-level session tree gets its own 11-slot pool, and a later profile patch that sets the value wins.

## Update

```sh
dsh plugin --profile <name> remove dsh-ethos
dsh plugin --profile <name> add github:debug-zhang/dsh-ethos
```

Or use **Plugins → Update** when the update is available. Pin a commit for reproducible installations:

```sh
dsh plugin --profile <name> add github:debug-zhang/dsh-ethos#<40-char-commit>
```

HMR can stop the old plugin and load the new one; without HMR, restart the process. A running Session keeps its original composition; verify changes in a new Session.

## Uninstall

```sh
dsh plugin --profile <name> remove dsh-ethos
```

This removes the bundle, its commands, and its skills. `.ethos/` is project data and is not deleted; remove it manually if you want a clean project.

## Standard preset compatibility

The host plugin registers the `ethos-*` skills and `/ethos-*` commands at profile scope, so a Standard-preset Session can load the skills and run most commands. The following differences are real:

| Capability | Standard preset | DSH Ethos preset |
|---|---|---|
| 23 skills and 15 commands | Yes, global | Yes, global |
| `/ethos-plan`, `/ethos-execute`, `/ethos-review`, `/ethos-verify` | Yes, but role boundaries are prompt-only | Yes, with child presets |
| `/ethos-autopilot` | Yes; the goal tools are already in Standard | Yes, plus the Ethos protocol context |
| `/ethos-team` | Yes when Team mode and the team tools are present | Yes |
| `/ethos-swarm` | No: requires the DSH Ethos preset, because the Standard subagent has no `agent_preset` field | Yes, with preset-selected lanes and an `ethos-verify` verifier |
| `/ethos-ralph` | Degraded: no native `ralph` tool, the skill falls back to manual subagent rounds | Yes, native `ralph` |
| `agent_preset: ethos-*` on `subagent` | No; Standard's subagent schema has no preset field | Yes, via `allowedAgentPresets` |
| `ethos:protocol` and `ethos:state` prompt context | No; only when a skill loads | Yes, attached to the Session |
| Ethos persona | No | Yes |

Use the **DSH Ethos** preset for the intended role-enforced workflows. `/ethos-swarm` is enforced at both the command and the skill preflight; it has no Standard fallback. The Standard preset is fine for a quick `/ethos-plan`, `/ethos-verify`, memory, or setup/doctor command, with the limitations above.

## Troubleshooting

### The plugin is installed but `/ethos` is unknown

- The host row needs `commands` and `skills` services. Check the profile composition with `dsh --profile <name> --dump-config`.
- Confirm `ethos-host` is active in **Plugins**.
- Start a new Session; command registration does not retroactively change an already-created Agent's catalog.

### The preset is missing

- The bundle patch is an ordered list. Confirm `presets/ethos.patch.yml` and `presets/agents.patch.yml` are present and packaged.
- A profile patch that overrides `preset-ethos` with a broken `config` wins over the bundle; check `cordis.patch.yml`.
- A version refusal appears as a skipped bundle; match the `engines.dsh` range.

### Skills are not in the catalog

- `tool-skill` must be composed in the selected preset.
- `/ethos-doctor` reports `PASS ethos skills: shipped 23, all registered` when the registry sees every packaged name.
- A project or user skill with the same `ethos-*` name can shadow a packaged one; rename or remove it.

### `/ethos-autopilot` says a goal is already active

- One loop authority per Session. `/ethos-autopilot`, `/ethos-ralph`, `/ethos-team`, and `/ethos-swarm` refuse when a goal or a recorded mode still marks a loop on this Session, and the refusal names what it found — the goal's phase, or the mode — together with the target you asked for.
- `/ethos-cancel` is the way out: it clears the goal, leaves plan mode, disables Team, and clears `.ethos/state`. Until you cancel, a loop that already finished still holds the Session, so the sequence for a second loop is `cancel → start`, not `start` twice.
- Cancelling also drops a paused or blocked goal's remaining round budget, because it clears the goal along with the recorded mode.
- The gate reads only the most recently recorded mode, and the pass commands — `/ethos-plan`, `/ethos-execute`, `/ethos-review`, `/ethos-verify`, `/ethos-ralplan`, `/ethos-interview` — overwrite that record without stopping the loop behind it. Running one of those in between is the only way a second loop starts without a cancel; it is not a supported way to do it.

### Team commands are missing

- Team tools appear only while Team mode is enabled. Run `/ethos-team` or `/ethos-swarm`, or enable Team in the Session UI.
- Team is a subagent-tree feature; a profile without `agentTeams`/`tool-agent-team` cannot use it.
- Swarm lanes need the child presets' `tool-subagent-control`. The repository's `tests/presets.test.ts` checks the source patch; `/ethos-doctor` does not inspect child tools, so a profile override that removes it is only visible when a lane's handshake fails.

### The follow-up turn did not start

The command result says so explicitly. Check the Session is interactive and the Agent is live; then type the task as a normal message and load the named skill manually. This is a limitation of the command plane, not a silent success.

### State permissions

- `.ethos` is created under the Session working directory. Ensure it is writable.
- Set `ETHOS_STATE_DIR` to an absolute path to move state elsewhere.
- A malformed state file is treated as idle and rewritten on the next command.

## Local development

```sh
npm ci
npm run typecheck
npm run build
node --test tests/*.test.ts
node scripts/check.ts
npm pack --dry-run
```

Install a checkout directly with `dsh plugin ... add /absolute/path`. For an isolated test profile:

```sh
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" "$DSH_INSTALL_DIR/lib/bin.js" \
  --profile ethos-test --from-default-profile web --dump-config
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" "$DSH_INSTALL_DIR/lib/bin.js" \
  --profile ethos-test add /absolute/path/to/dsh-ethos
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" "$DSH_INSTALL_DIR/lib/bin.js" \
  --profile ethos-test --dump-config | grep -E 'ethos-host|preset-ethos'
```

Remove `~/.dsh/profiles/ethos-test` when finished.

## Version compatibility

- The bundle declares `engines.dsh`; installation and startup refuse an incompatible range.
- No `peerDependencies` are declared, so the bundle does not pull a second copy of DSH packages.
- Upgrading DSH to a new minor may require a bundle update; re-run `/ethos-doctor` and `--dump-config` after the upgrade.
