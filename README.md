<p align="center">
  <img src="icon.svg" width="96" alt="DSH Ethos">
</p>

<h1 align="center">DSH Ethos</h1>

<p align="center"><b>Multi-agent orchestration for DeepSeek Harness: enforced roles, verification gates, auditable state.</b></p>

**English** · [简体中文](README.zh.md)

<p align="center">
  <a href="https://github.com/debug-zhang/dsh-ethos/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/debug-zhang/dsh-ethos/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/debug-zhang/dsh-ethos/releases"><img alt="Release" src="https://img.shields.io/github/v/tag/debug-zhang/dsh-ethos?label=release&color=blue"></a>
  <a href="LICENSE"><img alt="License: MITNC-1.0" src="https://img.shields.io/badge/License-MITNC--1.0-red.svg"></a>
  <!-- no-claude-badge:start --><a href="CLAUDE.md"><img alt="Anthropic Claude: Opted Out" src="https://img.shields.io/badge/Anthropic_Claude-Opted_Out-dc2626.svg"></a><!-- no-claude-badge:end -->
  <img alt="DSH" src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.1-4b5563">
  <img alt="Runtime dependencies: 0" src="https://img.shields.io/badge/runtime%20dependencies-0-2ea043">
</p>

> Two paths: plan → swarm / autopilot. Roles are enforced by tool boundaries, and "done" requires evidence.

DSH Ethos is a DeepSeek Harness plugin bundle that brings [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode)'s workflow protocol to DSH-native primitives. It does not emulate Claude Code Stop hooks, MCP tool bridges, tmux workers, or a statusline. DSH owns goals, plan mode, Team, and subagents; Ethos owns the protocol, the presets, and the artifacts.

[Quick start](#quick-start) · [Commands](#commands) · [Skills](#skills) · [Presets](#presets) · [Architecture](#architecture) · [FAQ](#faq) · [Install guide](docs/INSTALL.md)

---

<a id="what-it-is" name="what-it-is"></a>

## What it is

- **14 curated skills** for planning, execution, review, verification, autonomous work, memory, and engineering discipline.
- **8 `/ethos-*` commands** that wire each workflow into the live Session.
- **6 agent presets** with capability-scoped tool sets, so a read-only reviewer cannot write or shell.
- **An auditable `.ethos/` workspace** for plans, handoffs, specs, verification evidence, research, memory, and wiki pages.
- **Zero runtime dependencies, no install-time build.** Prebuilt ESM ships in `dist/`, installable straight from GitHub.

<a id="what-it-isnt" name="what-it-isnt"></a>

## What it isn't

- Not a DSH distribution or a profile takeover; there is no standalone CLI.
- Not a Claude Code compatibility layer: no hooks, MCP bridge, tmux workers, or statusline.
- No changes to global `~/.dsh` configuration; only the project's `.ethos/` directory is written.
- Not competing on skill count. Every skill is here because a workflow needs it.

<details>
<summary><b>Table of contents</b></summary>

- [Why DSH Ethos](#why)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Skills](#skills)
- [Presets](#presets)
- [Usage flow](#usage-flow)
- [Architecture](#architecture)
- [Artifacts](#artifacts)
- [Relationship to oh-my-claudecode](#oh-my-claudecode)
- [How it compares](#comparison)
- [FAQ](#faq)
- [Troubleshooting](#troubleshooting)
- [Compatibility](#compatibility)
- [Development](#development)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

</details>

<a id="why" name="why"></a>

## Why DSH Ethos

| Difference | How it works |
|---|---|
| Roles are enforced, not requested | Five subagent presets compose their tools; read-only roles receive no write, edit, or shell |
| Completion needs evidence | `/ethos-swarm` requires an evidence matrix with commands, exit codes, and artifacts; a claim without an artifact is not a PASS |
| State is auditable | Plans, handoffs, verification, memory, and wiki live under `.ethos/` in the project |
| Curated, not maximal | 14 skills keep the catalog cheap and the workflows sharp |
| Zero-build install | Prebuilt ESM in `dist/`, no dependencies, no `prepare`; a GitHub install needs no `allowBuilds` |
| Native mapping | goal / plan mode / Team / subagent / workflow, with no Claude shell to emulate |

<a id="quick-start" name="quick-start"></a>

## Quick start

**Requirements:** DeepSeek Harness `0.3.0-rc.1` or a later 0.3.x, and `pnpm` on `PATH`.

Install into a DSH profile. Replace `<name>` with your profile (`web`, `desktop`, `tui`, …):

```sh
dsh plugin --profile <name> add github:debug-zhang/dsh-ethos
```

From a local checkout:

```sh
dsh plugin --profile <name> add /absolute/path/to/dsh-ethos
```

You can also use **Plugins → Add plugin** in the Web UI. Restart the profile, or let HMR recompose it.

Then:

1. Create a Session and select the **DSH Ethos** preset.
2. Run `/ethos` to see mode, goal, plan, team, and artifact paths.
3. Run `/ethos-setup` to create the project `.ethos/` workspace.
4. Pick a path:

| Path | Start with |
|---|---|
| Plan first, then hand the plan to the swarm | `/ethos-plan <task>` |
| Build it: one slice or many, always with an independent verifier | `/ethos-swarm <task>` |
| Unattended run from an idea or an approved plan | `/ethos-autopilot [idea or plan]` |

An approved plan ends with exactly one `Next:` line — `Next: autopilot`, or `Next: swarm (<S> slices, disjoint write scopes)` — so the planning turn recommends the path that fits. `/ethos-swarm` and `/ethos-autopilot` also start directly.

Natural language works too: "autopilot a REST API", "swarm the audit across src and docs" (the swarm requires the DSH Ethos preset). The skill descriptions carry the triggers.

Remove the bundle with `dsh plugin --profile <name> remove dsh-ethos`.

<a id="commands" name="commands"></a>

## Commands

| Command | Purpose |
|---|---|
| `/ethos` | Show mode, goal, plan, team, and artifact paths |
| `/ethos doctor` | Health check for presets, skills, commands, swarm lanes, state, git, and optional `gh` |
| `/ethos-setup` | Create `.ethos/` and its local gitignore |
| `/ethos-plan` | Enter plan mode, clarify, and end with one `Next:` line |
| `/ethos-autopilot` | Run from an idea, or adopt the plan recorded in this session |
| `/ethos-swarm` | The only build path: one lane or many, always with an independent verifier |
| `/ethos-review` | Independent standards, intent, and simplification review |
| `/ethos-remember` | Recall or record memory, notepad notes, or a wiki page |
| `/ethos-cancel` | Clear goal, plan, team, and Ethos state |

`/ethos-swarm` sizes the run to the work: one slice runs as a single sequential lane, several slices run as parallel lanes, and every run ends with an independent verifier's verdict.

`/ethos-review` is the side path: the swarm and autopilot flows use it on their own, and you can run it directly when you want a second opinion.

<a id="skills" name="skills"></a>

## Skills

**Two paths** — [plan](skills/ethos-plan/SKILL.md), [swarm](skills/ethos-swarm/SKILL.md), [autopilot](skills/ethos-autopilot/SKILL.md). The [execute](skills/ethos-execute/SKILL.md) skill is the swarm's single-slice script; it has no command of its own.

**Memory** — [remember](skills/ethos-remember/SKILL.md): recall, write, and lint in one place.

**Review and verification** — [review](skills/ethos-review/SKILL.md) is the independent pass; [verify](skills/ethos-verify/SKILL.md) is the internal read-only contract that the swarm and the verifier children load (no command).

**Engineering discipline** — [debug](skills/ethos-debug/SKILL.md), [research](skills/ethos-research/SKILL.md), [pr](skills/ethos-pr/SKILL.md), [init](skills/ethos-init/SKILL.md), [skillify](skills/ethos-skillify/SKILL.md).

**Role library** — [roles](skills/ethos-roles/SKILL.md): 19 role briefs plus the preset map.

<a id="presets" name="presets"></a>

## Presets

| Preset | Use | Tool boundary |
|---|---|---|
| `ethos` | Main Session | Full tools plus goal, plan mode, Team, workflow |
| `ethos-explore` | Read-only discovery | No write, edit, or shell |
| `ethos-plan` | Read-only planning | No write or edit; web fetch and search |
| `ethos-exec` | Implementation | Shell, filesystem, jobs, todo |
| `ethos-review` | Read-only review | No write, edit, or shell |
| `ethos-verify` | Verification | Shell, read-only filesystem, jobs, todo; can load skills |

The main preset exposes the five child presets through `allowedAgentPresets`, so the model chooses `agent_preset` per task instead of relying on a prompt-only boundary. `subagent` calls that omit `agent_preset` default to `ethos-exec`. Every child preset's description starts with 由 DSH Ethos 自动委派，通常无需手动选择 — you pick the main **DSH Ethos** preset and the orchestration chooses the child.

<a id="usage-flow" name="usage-flow"></a>

## Usage flow

Pick the entry that matches the work. The entry decides who does the work; it never changes what counts as done — every path ends at the same gate, an independent verifier and evidence you can open.

```mermaid
flowchart TD
  T(["Task or idea"]) --> CLEAR{"Scope clear?"}
  CLEAR -->|"no"| PLAN["/ethos-plan: clarify, end with one Next: line"]
  PLAN --> OK{"Plan approved?"}
  OK -->|"not yet"| PLAN
  CLEAR -->|"yes"| PICK{"How much work?"}
  OK -->|"yes"| PICK
  PICK -->|"one slice"| S1["/ethos-swarm: single lane"]
  PICK -->|"many slices"| S2["/ethos-swarm: parallel lanes"]
  PICK -->|"unattended"| AP["/ethos-autopilot: six phases"]
  S1 --> V["independent verifier"]
  S2 --> V
  AP --> V
  V --> EV{"evidence matrix and verdict file exist?"}
  EV -->|"yes"| DONE(["handoff written, goal or team tasks complete"])
  EV -->|"no"| FIX["fix the real failure, re-run"]
  FIX --> V
```

`/ethos-swarm` needs the **DSH Ethos** preset and refuses a Standard Session; `/ethos-autopilot` also runs under Standard, because the goal tool is available there, but only the Ethos presets expose the child roles. Both build paths want a project workspace from `/ethos-setup`. `/ethos-plan` is the only entry that stops and waits for your approval — plan mode stays on until you approve, and the turn ends with exactly one `Next:` line — while `/ethos-autopilot` may ask one clarifying question when the idea is vague. `/ethos-swarm` sizes itself to the work and fixes its own failures inside the run; `/ethos-autopilot` walks six phases to the same gate; `/ethos-review` runs the same standards pass on demand, outside the build path. A PASS without an artifact in `.ethos/verification/` is not a PASS.

<details>
<summary>ASCII version</summary>

```text
task or idea
  │
  ├─ scope clear? ─ no ─▶ /ethos-plan: clarify, ends with one Next: line
  │                        not yet ─▶ revise, stay in plan mode
  │                        approved ─▶ how much work?
  │
  └─ yes ─▶ how much work?
              │
              ├─ one slice ────▶ /ethos-swarm: single lane
              ├─ many slices ──▶ /ethos-swarm: parallel lanes
              └─ unattended ───▶ /ethos-autopilot: six phases
                                   │
                                   ▼
                    independent verifier
                                   │
              evidence matrix and verdict file exist?
                 ├─ yes ──▶ handoff written, goal or team tasks complete
                 └─ no ───▶ fix the real failure, then re-run the verifier
```

</details>

<a id="architecture" name="architecture"></a>

## Architecture

```mermaid
flowchart TB
  HOST["one ethos-host row: registers commands, skills, and the state service"]
  U(["Human"]) --> CMD["/ethos-* commands (8)"]
  HOST -.-> CMD
  HOST -.-> SKL["ethos-* skills (14)"]
  CMD -->|"one follow-up turn"| LEAD["session plane: the Lead, protocol + state context"]
  LEAD -->|"the model loads a skill"| SKL

  subgraph CHILD["child presets"]
    RO["explore, plan, review: read-only"]
    EX["exec: shell, write, edit"]
    VF["verify: shell, read-only files"]
  end
  SKL -->|"subagent"| CHILD

  NATIVE["DSH native state: goal, plan mode, Team board"]
  CMD -->|"may set them"| NATIVE
  SKL -.->|"drives and reads"| NATIVE
  HOST -.->|"agent/created: ethos sessions only"| LEAD

  ST["state: mode and phase"]
  CMD -->|"writes the mode"| ST
```

| Artifact | Written by |
|---|---|
| `.ethos/state/` | the command handler, through the state service |
| `.ethos/plans/`, `.ethos/handoffs/` | the Lead — the main `ethos` session |
| `.ethos/verification/` | an `ethos-verify` child writes the verdict and matrix; the Lead writes the acceptance suite, the run ledger, and the handoff |
| goal, plan mode, Team board | DSH owns them; commands may set them, and Ethos never copies them into `.ethos/` |

One host row (`ethos-host`, `dist/index.js`) registers the 8 commands, the 14 skills, and the state service for the whole profile; the `agent/created` listener attaches the protocol and state context only to Sessions whose preset is `ethos`. Commands never drive the model directly: the state service records the mode, the command optionally touches a native service, and it injects one follow-up turn that tells the model which skill to load. **The Lead is the main `ethos` session** — it loads the skill, spawns the five child presets, and integrates what they return, while their tool list is the role. The graph carries only the write that has one author; the rest of the writer mapping is the table above, and goal, plan mode, and Team board stay owned by DSH. Deeper detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

<details>
<summary>ASCII version</summary>

```text
one ethos-host row registers commands (8), skills (14), and the state service
  │  and attaches the protocol to ethos sessions through agent/created
  ▼
human ─▶ /ethos-* commands (8)
  │
  ├─ writes the mode ───────▶ state: mode and phase
  │
  ├─ may set them ──────────▶ DSH native state: goal · plan mode · Team board
  │                             ▲ owned by DSH, not copied into the artifacts
  │
  └─ one follow-up turn ─▶ session plane: the Lead, protocol + state context
                                │ the model loads a skill
                                ▼
                           ethos-* skills (14)
                                ├─ subagent ─▶ child presets
                                │                ├─ explore, plan, review: read-only
                                │                ├─ exec: shell, write, edit
                                │                └─ verify: shell, read-only files
                                └┈ drives and reads the native state
```

</details>

<a id="artifacts" name="artifacts"></a>

## Artifacts

```text
.ethos/
├─ state/<sessionId>.json   # per-session mode, phase, task (local)
├─ plans/*.md               # plans and consensus plans (local)
├─ handoffs/*.md            # stage handoffs (local)
├─ specs/*.md               # plan specs (shareable)
├─ verification/*.md        # evidence matrices and command logs (local)
├─ research/*.md            # research notes (local)
├─ memory.md                # durable project memory (shareable)
├─ notepad.md               # working notes (local)
└─ wiki/index.md            # reusable knowledge (shareable)
```

`.ethos/.gitignore` ignores `state/`, `plans/`, `handoffs/`, `verification/`, `research/`, `notepad.md`, and `config.json`. Commit `specs/`, `memory.md`, and `wiki/` when you want the team to share them.

Set `ETHOS_STATE_DIR` to move the artifact root outside the workspace.

<a id="oh-my-claudecode" name="oh-my-claudecode"></a>

## Relationship to oh-my-claudecode

DSH Ethos is inspired by [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) (MIT, Copyright (c) 2025 Yeachan Heo): its workflow protocol, role boundaries, and several skill structures. It is rewritten for DSH and does not copy the hook, MCP tool, tmux, or installer code. See [docs/PARITY.md](docs/PARITY.md) for the full keep/adapt/drop matrix.

<a id="comparison" name="comparison"></a>

## How it compares

DSH already has orchestration projects such as `oh-my-dsh`, `dsh-crew`, `dsh-ensemble`, and `dsh-orchestrator`. DSH Ethos does not compete on skill count or scheduler features. It is different in five ways:

- Tool-level enforcement for five read-only or capability-scoped roles.
- An evidence gate and `/ethos doctor`, rather than a completion claim.
- Auditable `.ethos/` state and handoffs inside the project.
- 14 curated skills instead of a maximal catalog.
- Prebuilt ESM, zero runtime dependencies, no install-time build, installable from GitHub.

<a id="faq" name="faq"></a>

## FAQ

**Do I need the DSH Ethos preset, or do the commands work anywhere?**
Most commands work in any preset that provides the `commands` and `skills` services, but the role boundaries are enforced by the Ethos presets. With the Standard preset you get the workflow without the tool-level guarantees. `/ethos-swarm` is the exception: it requires the DSH Ethos preset and refuses a Standard session, because lane roles depend on `agent_preset`. See [docs/INSTALL.md](docs/INSTALL.md#standard-preset-compatibility).

**Why is `/ethos-plan` not editing files?**
It selects DSH plan mode and starts the planning skill. Plan mode stays on until you approve, so implementation cannot start silently.

**Where does Ethos keep state?**
`.ethos/state/<sessionId>.json`, unless `ETHOS_STATE_DIR` moves the root. The file stores mode, phase, and task; goals, plan mode, and Team stay owned by DSH.

**What should I commit?**
`specs/`, `memory.md`, and `wiki/`. Plans, handoffs, verification logs, research notes, and per-session state are local by default.

**Can a child agent load an `ethos-*` skill?**
The child presets do not bundle the skill loader. Give each child a self-contained brief; the parent keeps the skill protocol.

**Why only 14 skills?**
A smaller catalog keeps routing cheap and each skill sharp. The parity matrix explains what was dropped from oh-my-claudecode and why: [docs/PARITY.md](docs/PARITY.md).

**Does it work on Windows?**
Yes. The presets provide `pwsh` on Windows and `bash` elsewhere; the two are mutually exclusive by platform.

**Can I pin a version?**
Yes: `dsh plugin --profile <name> add github:debug-zhang/dsh-ethos#v0.2.9` (or a commit SHA). Remove and re-add to change the pin.

**Does it touch my global configuration?**
No. It registers skills, commands, presets, and a state service in the profile; project artifacts go under `.ethos/`.

**Is there an npm package?**
No. Install from GitHub; the repository is the source of truth.

<a id="troubleshooting" name="troubleshooting"></a>

## Troubleshooting

- **`/ethos` is unknown** — the bundle is not active in this profile. Run `/ethos doctor`, and check the registration counts from `npm run check:pack` / `npm run verify:install` (`skills=14 commands=8`). A `--dump-config` row for `ethos-host` is not proof: 0.1.4 and 0.1.5 printed the row while registering nothing. Then restart the profile.
- **The DSH Ethos preset is missing** — the patch layer did not load. Confirm the profile lists the bundle, and restart rather than only reloading the page.
- **The follow-up turn did not start** — commands need an interactive Session; the command result says so explicitly instead of pretending success.
- **A child preset fails to start on 0.1.2 or earlier** — upgrade to 0.1.3. Earlier releases omitted the required `tool-todo` configuration, so `ethos-plan`, `ethos-exec`, and `ethos-verify` could not be instantiated.

More in [docs/INSTALL.md](docs/INSTALL.md#troubleshooting).

<a id="compatibility" name="compatibility"></a>

## Compatibility

- **DSH**: `^0.3.0-rc.1` (`engines.dsh`). An incompatible range refuses to install and start.
- **Profiles**: any profile that provides the `commands` and `skills` services, such as Web, Desktop, and Standard.
- **Platforms**: macOS and Linux use `bash`; Windows uses `pwsh`.
- **Node**: no runtime dependency; the package ships compiled JavaScript that runs wherever DSH runs. Development (tests and `scripts/check.ts`, which execute TypeScript directly) needs Node `>=22.18`, which `engines.node` records for source installs.

<a id="development" name="development"></a>

## Development

Run these from a source checkout; `tests/`, `scripts/`, and `src/` are not part of the npm artifact.

```sh
npm ci                  # dev-only TypeScript toolchain
npm run typecheck       # strict tsc over src/, tests/, and scripts/
npm run build           # compiles src/ into the committed dist/
node --test tests/*.test.ts
node scripts/check.ts
npm pack --dry-run
npm run check:release   # only on a tagged release commit
```

`node scripts/check.ts` is an offline health check for the manifest, skills, presets, locales, docs, and the TypeScript invariants (no hand-written JavaScript, `dist/` matches `src/` one-to-one, bounded type escapes). `node scripts/release-check.ts` is the tag-anchored release gate; it verifies a clean worktree, `HEAD == origin/main`, an annotated tag matching `package.json`, and a matching top CHANGELOG section.

<a id="contributing" name="contributing"></a>

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Bug reports are most useful with the `/ethos doctor` output and the exact DSH version.

<a id="security" name="security"></a>

## Security

Report vulnerabilities privately through GitHub Security Advisories; see [SECURITY.md](SECURITY.md). Do not open a public issue for a vulnerability.

<a id="license" name="license"></a>

## License

MITNC-1.0 (MIT + NO CLAUDE). See [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

<p align="center">If DSH Ethos saves you a review round, <a href="https://github.com/debug-zhang/dsh-ethos">star the repo</a> — it helps other DSH users find it.</p>
