<p align="center">
  <img src="icon.svg" width="96" alt="DSH Ethos">
</p>

<h1 align="center">DSH Ethos</h1>

<p align="center"><b>Multi-agent orchestration for DeepSeek Harness: enforced roles, verification gates, auditable state.</b></p>

**English** · [简体中文](README.zh.md)

<p align="center">
  <a href="https://github.com/debug-zhang/dsh-ethos/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/debug-zhang/dsh-ethos/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/debug-zhang/dsh-ethos/releases"><img alt="Release" src="https://img.shields.io/github/v/tag/debug-zhang/dsh-ethos?label=release&color=blue"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/debug-zhang/dsh-ethos"></a>
  <img alt="DSH" src="https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5%20%3C0.3.0-4b5563">
  <img alt="Runtime dependencies: 0" src="https://img.shields.io/badge/runtime%20dependencies-0-2ea043">
</p>

> Plan → execute → review → verify. Roles are enforced by tool boundaries, and "done" requires evidence.

DSH Ethos is a DeepSeek Harness plugin bundle that brings [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode)'s workflow protocol to DSH-native primitives. It does not emulate Claude Code Stop hooks, MCP tool bridges, tmux workers, or a statusline. DSH owns goals, plan mode, Team, and the native ralph loop; Ethos owns the protocol, the presets, and the artifacts.

[Quick start](#quick-start) · [Commands](#commands) · [Skills](#skills) · [Presets](#presets) · [Architecture](#architecture) · [FAQ](#faq) · [Install guide](docs/INSTALL.md)

---

<a id="what-it-is" name="what-it-is"></a>

## What it is

- **23 curated skills** for planning, execution, review, verification, autonomous work, memory, and engineering discipline.
- **15 `/ethos-*` commands** that wire each workflow into the live Session.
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
| Completion needs evidence | `/ethos-verify` requires commands, exit codes, and artifact files; a claim without an artifact is not a PASS |
| State is auditable | Plans, handoffs, verification, memory, and wiki live under `.ethos/` in the project |
| Curated, not maximal | 23 skills keep the catalog cheap and the workflows sharp |
| Zero-build install | Prebuilt ESM in `dist/`, no dependencies, no `prepare`; a GitHub install needs no `allowBuilds` |
| Native mapping | goal / plan mode / Team / ralph / subagent / workflow, with no Claude shell to emulate |

<a id="quick-start" name="quick-start"></a>

## Quick start

**Requirements:** DeepSeek Harness `0.2.2-rc.5` (same minor series) and `pnpm` on `PATH`.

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
4. Pick a workflow:

| Workflow | Start with |
|---|---|
| Plan before code | `/ethos-plan <task>` |
| Carry an approved task to verified code | `/ethos-execute <task>` |
| Independent review | `/ethos-review` |
| Evidence matrix | `/ethos-verify` |
| Autonomous work with a durable goal | `/ethos-autopilot <idea>` |
| PRD plus fresh-agent rounds | `/ethos-ralph <task>` |
| Consensus planning | `/ethos-ralplan <task>` |
| Socratic clarification | `/ethos-interview <idea>` |
| Staged team pipeline | `/ethos-team <task>` |
| Flat parallel swarm with an independent verifier | `/ethos-swarm <task>` |

Natural language works too: "autopilot a REST API", "ralplan this migration", "team fix the TypeScript errors", "swarm the audit across src and docs" (the swarm requires the DSH Ethos preset). The skill descriptions carry the triggers.

Remove the bundle with `dsh plugin --profile <name> remove dsh-ethos`.

<a id="commands" name="commands"></a>

## Commands

| Command | Purpose |
|---|---|
| `/ethos` | Show mode, goal, plan, team, and artifact paths |
| `/ethos-setup` | Create `.ethos/` and its local gitignore |
| `/ethos-doctor` | Check presets, skills, commands, state, git, and optional `gh` |
| `/ethos-plan` | Enter plan mode and run the planning workflow |
| `/ethos-execute` | Carry an approved task through to verified code |
| `/ethos-review` | Independent standards and intent review |
| `/ethos-verify` | Build an evidence matrix with commands and exit codes |
| `/ethos-autopilot` | Six-phase autonomous workflow with a durable goal |
| `/ethos-ralph` | PRD plus the native ralph loop |
| `/ethos-ralplan` | Planner → architect → critic consensus planning |
| `/ethos-interview` | Socratic interview with an ambiguity gate |
| `/ethos-team` | Enable Team mode and run the staged pipeline |
| `/ethos-swarm` | Enable Team mode and run parallel lanes with peer messaging and an independent verifier |
| `/ethos-remember` | Write durable memory, notepad notes, or a wiki page |
| `/ethos-cancel` | Clear goal, plan, team, and Ethos state |

<a id="skills" name="skills"></a>

## Skills

**Workflow** — [plan](skills/ethos-plan/SKILL.md), [execute](skills/ethos-execute/SKILL.md), [review](skills/ethos-review/SKILL.md), [verify](skills/ethos-verify/SKILL.md), [autopilot](skills/ethos-autopilot/SKILL.md), [ralph](skills/ethos-ralph/SKILL.md), [ralplan](skills/ethos-ralplan/SKILL.md), [deep interview](skills/ethos-deep-interview/SKILL.md), [team](skills/ethos-team/SKILL.md), [swarm](skills/ethos-swarm/SKILL.md), [cancel](skills/ethos-cancel/SKILL.md).

**Memory and context** — [remember](skills/ethos-remember/SKILL.md), [recall](skills/ethos-recall/SKILL.md), [wiki](skills/ethos-wiki/SKILL.md).

**Engineering discipline** — [debug](skills/ethos-debug/SKILL.md), [research](skills/ethos-research/SKILL.md), [tdd](skills/ethos-tdd/SKILL.md), [sdd](skills/ethos-sdd/SKILL.md), [init](skills/ethos-init/SKILL.md), [slop cleaner](skills/ethos-slop-cleaner/SKILL.md), [pr](skills/ethos-pr/SKILL.md), [skillify](skills/ethos-skillify/SKILL.md).

**Role library** — [roles](skills/ethos-roles/SKILL.md): 19 role briefs plus the preset map.

<a id="presets" name="presets"></a>

## Presets

| Preset | Use | Tool boundary |
|---|---|---|
| `ethos` | Main Session | Full tools plus goal, plan mode, Team, ralph, workflow |
| `ethos-explore` | Read-only discovery | No write, edit, or shell |
| `ethos-plan` | Read-only planning | No write or edit; web fetch and search |
| `ethos-exec` | Implementation | Shell, filesystem, jobs, todo |
| `ethos-review` | Read-only review | No write, edit, or shell |
| `ethos-verify` | Verification | Shell, read-only filesystem, jobs, todo |

The main preset exposes the five child presets through `allowedAgentPresets`, so the model chooses `agent_preset` per task instead of relying on a prompt-only boundary. `subagent` calls that omit `agent_preset` default to `ethos-exec`.

<a id="architecture" name="architecture"></a>

## Architecture

```mermaid
flowchart TD
  U[Human] --> C["/ethos-* commands (15)"]
  C --> S["ethos-* skills (23)"]
  S --> P["subagent presets (5)"]
  S --> G["DSH goal"]
  S --> PM["DSH plan mode"]
  S --> T["DSH Team"]
  S --> R["native ralph loop"]
  P --> W["shell / filesystem / web tools"]
  S --> E[".ethos/ artifacts"]
  W --> E
```

One host row registers the global skills, the command surface, per-session state, and the prompt contribution. A single `agent/created` listener attaches the protocol and state context to Sessions whose preset is `ethos`. Deeper detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

<details>
<summary>ASCII version</summary>

```text
human
  │  /ethos-* commands (15)
  ▼
ethos-* skills (23)
  ├─ subagent presets (explore / plan / exec / review / verify)
  ├─ DSH goal, plan mode, Team, ralph
  └─ .ethos/ artifacts
        ▲
        └── shell / filesystem / web tools
```

</details>

<a id="artifacts" name="artifacts"></a>

## Artifacts

```text
.ethos/
├─ state/<sessionId>.json   # per-session mode, phase, task (local)
├─ plans/*.md               # plans and consensus plans (local)
├─ handoffs/*.md            # stage handoffs (local)
├─ specs/*.md               # interview and SDD specs (shareable)
├─ verification/*.md        # evidence matrices and command logs (local)
├─ research/*.md            # research notes (local)
├─ memory.md                # durable project memory (shareable)
├─ notepad.md               # working notes (local)
├─ prd-baseline.json        # pre-existing failures recorded before ralph rounds (local)
└─ wiki/index.md            # reusable knowledge (shareable)
```

`.ethos/.gitignore` ignores `state/`, `plans/`, `handoffs/`, `verification/`, `research/`, `notepad.md`, `prd.json`, `prd-baseline.json`, and `config.json`. Commit `specs/`, `memory.md`, and `wiki/` when you want the team to share them.

Set `ETHOS_STATE_DIR` to move the artifact root outside the workspace.

<a id="oh-my-claudecode" name="oh-my-claudecode"></a>

## Relationship to oh-my-claudecode

DSH Ethos is inspired by [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) (MIT, Copyright (c) 2025 Yeachan Heo): its workflow protocol, role boundaries, and several skill structures. It is rewritten for DSH and does not copy the hook, MCP tool, tmux, or installer code. See [docs/PARITY.md](docs/PARITY.md) for the full keep/adapt/drop matrix.

<a id="comparison" name="comparison"></a>

## How it compares

DSH already has orchestration projects such as `oh-my-dsh`, `dsh-crew`, `dsh-ensemble`, and `dsh-orchestrator`. DSH Ethos does not compete on skill count or scheduler features. It is different in five ways:

- Tool-level enforcement for five read-only or capability-scoped roles.
- An evidence gate and `/ethos-doctor`, rather than a completion claim.
- Auditable `.ethos/` state and handoffs inside the project.
- 23 curated skills instead of a maximal catalog.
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

**Why only 23 skills?**
A smaller catalog keeps routing cheap and each skill sharp. The parity matrix explains what was dropped from oh-my-claudecode and why: [docs/PARITY.md](docs/PARITY.md).

**Does it work on Windows?**
Yes. The presets provide `pwsh` on Windows and `bash` elsewhere; the two are mutually exclusive by platform.

**Can I pin a version?**
Yes: `dsh plugin --profile <name> add github:debug-zhang/dsh-ethos#v0.2.0` (or a commit SHA). Remove and re-add to change the pin.

**Does it touch my global configuration?**
No. It registers skills, commands, presets, and a state service in the profile; project artifacts go under `.ethos/`.

**Is there an npm package?**
No. Install from GitHub; the repository is the source of truth.

<a id="troubleshooting" name="troubleshooting"></a>

## Troubleshooting

- **`/ethos` is unknown** — the bundle is not active in this profile. Run `/ethos-doctor`, and check the registration counts from `npm run check:pack` / `npm run verify:install` (`skills=23 commands=15`). A `--dump-config` row for `ethos-host` is not proof: 0.1.4 and 0.1.5 printed the row while registering nothing. Then restart the profile.
- **The DSH Ethos preset is missing** — the patch layer did not load. Confirm the profile lists the bundle, and restart rather than only reloading the page.
- **The follow-up turn did not start** — commands need an interactive Session; the command result says so explicitly instead of pretending success.
- **A child preset fails to start on 0.1.2 or earlier** — upgrade to 0.1.3. Earlier releases omitted the required `tool-todo` configuration, so `ethos-plan`, `ethos-exec`, and `ethos-verify` could not be instantiated.

More in [docs/INSTALL.md](docs/INSTALL.md#troubleshooting).

<a id="compatibility" name="compatibility"></a>

## Compatibility

- **DSH**: `>=0.2.2-rc.5 <0.3.0` (`engines.dsh`). An incompatible range refuses to install and start.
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

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Bug reports are most useful with the `/ethos-doctor` output and the exact DSH version.

<a id="security" name="security"></a>

## Security

Report vulnerabilities privately through GitHub Security Advisories; see [SECURITY.md](SECURITY.md). Do not open a public issue for a vulnerability.

<a id="license" name="license"></a>

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

<p align="center">If DSH Ethos saves you a review round, <a href="https://github.com/debug-zhang/dsh-ethos">star the repo</a> — it helps other DSH users find it.</p>
