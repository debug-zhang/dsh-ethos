# Architecture

DSH Ethos is one installable DSH bundle. It contributes two host-level surfaces (skills and commands), one session-scoped prompt contribution, and six agent presets. It adds no host tools and no runtime dependencies.

## Composition

```text
@deepseek-ai/dsh-base
→ @deepseek-ai/dsh-web-app (or Desktop's equivalent)
→ dsh-ethos
   ├─ cordis.patch.yml        insert ethos-host
   ├─ presets/ethos.patch.yml insert preset-ethos
   └─ presets/agents.patch.yml insert 5 child presets
→ profile/cordis.patch.yml
→ $DSH_HOME/cordis.patch.yml
```

Later layers win per row; a patch replaces a row's entire `config`. The profile's own patch remains the user's escape hatch.

## Package layout

```text
dsh-ethos/
├─ package.json          # dsh.bundle.patch array, engines.dsh, no dependencies
├─ cordis.patch.yml      # host row
├─ index.js              # Cordis apply()
├─ lib/
│  ├─ frontmatter.js     # scalar SKILL.md frontmatter parser
│  ├─ skills.js          # read skills/*/SKILL.md, register on ctx.skills
│  ├─ state.js           # .ethos paths, atomic JSON, goal/plan/team reads
│  ├─ commands.js        # 14 /ethos-* commands, follow-up injection
│  ├─ doctor.js          # live health check
│  ├─ messages.js        # user message + Agent#followup
│  ├─ services.js        # per-Agent service resolution
│  └─ prompt.js          # agent/created → ethos:protocol + ethos:state
├─ skills/               # 22 packaged skills
├─ presets/              # 6 preset declarations
├─ locale/               # en/zh display metadata
└─ docs/                 # parity, architecture, install, detail
```

## Host plugin

`index.js` exports `name`, `inject: ['commands', 'skills']`, and `apply(ctx, config)`.

Activation order:

1. Build the state service from `ctx` and optional config.
2. Register every packaged skill on `ctx.skills`.
3. Register the 14 commands on `ctx.commands`.
4. Subscribe to `agent/created` for the prompt contribution.

Each registration is wrapped in `ctx.effect` and returns a disposer, so unload removes everything the bundle added. The plugin does not register a tool, a guard, a turn-stopping listener, or a session projection.

### Why host-level skills and commands

The commands and skills are useful before a session selects the `ethos` preset: a user can run `/ethos-setup` or `/ethos-doctor` from any DSH preset that has `commands` and `skills`. Skills are registered globally with the `ethos-` prefix, so they cannot collide with first-party names, and `tool-skill` decides whether the catalog is rendered in a given preset.

The prompt protocol is different: it is attached only to Agents whose preset id is `ethos`, through `agentPresets.presetForSession(session)`. That keeps the operating instructions out of every other session while still letting the commands work globally.

### Skill registration

`skills.js` reads each `skills/<name>/SKILL.md`, parses the scalar frontmatter, strips it from the body, and calls:

```js
ctx.skills.register({
  name,
  description,
  whenToUse,
  content,
  source: 'runtime',
  resourceBase: { kind: 'directory', path: skillDirectory },
  invocation: { modelInvocable: true, userInvocable: false },
})
```

Runtime registration wins over filesystem roots inside one layer, so a project or user skill with the same name does not silently replace a packaged one. The `resourceBase` lets the model resolve relative references from the skill directory. Skills are model-invocable only; the human surface is the `/ethos-*` command set, so the same action does not appear twice.

### Commands and follow-up turns

A command handler runs in the human command plane. It does not create a model message. To make `/ethos-plan` actually start work, the handler:

1. writes the intended mode/phase/task to `.ethos/state/<sessionId>.json`;
2. optionally touches a native service (`planMode.set`, `goals.create`, `agentTeams.setEnabled`);
3. builds one ordinary user message and hands it to `agent.followup(...)`;
4. returns a short `{ kind: 'success', text }` result to the UI.

The injected message tells the model to load the named `ethos-*` skill with the `skill` tool and follow it exactly, then carries the user's task text. The command result is rendered outside model history; the follow-up message is the durable turn input.

### State service

`.ethos/` is a project artifact directory, not a second session log.

- State is keyed by session id: `.ethos/state/<sessionId>.json`.
- Writes are atomic (`write temp` + `rename`).
- The root resolves from `ctx.workingDirectory.get(session)`; if that service is absent, it falls back to the session header `cwd`, then `process.cwd()`.
- `ETHOS_STATE_DIR` can move the root outside the workspace; a relative value resolves against the workspace.
- Durable goal, plan, and Team state stay in their owning DSH services. `state.js` only reads them for status and prompt context.

`ensureScaffold` creates `state/`, `plans/`, `handoffs/`, `specs/`, `verification/`, `research/`, `wiki/`, a local `.gitignore`, and `config.json`. It is idempotent and never overwrites an existing file.

### Prompt contribution

`prompt.js` subscribes to `agent/created`. For an `ethos` session it registers on that Agent's own context:

- `ethos:protocol` — a static section with the operating rules (load the skill first, use the child presets, separate authoring from review, evidence before completion, one loop authority).
- `ethos:state` — a dynamic context provider that renders mode, phase, task, goal progress, plan/team selection, and the state path.

Both registrations are scoped to the Agent and disappear with it. Other presets see nothing.

## Presets

### Main preset: `ethos`

Copies the standard DSH tool surface (shell, filesystem, search, jobs, schedule, web, todo, ask-user, office, present, skill, plan, goal, compaction) and adds:

- a persona and agent instructions;
- the `ethos` child-preset allowlist on `subagent`;
- the native `ralph` tool inside the delegation group;
- `maxDepth: 1` to keep orchestration single-level.

Team services are not duplicated: the host base already mounts `agentTeams` and `tool-agent-team`; `/ethos-team` enables the mode.

### Child presets

| Preset | Tool composition | Purpose |
|---|---|---|
| `ethos-explore` | read-only fs + fs-search | discovery |
| `ethos-plan` | read-only fs + fs-search + web + todo | planning |
| `ethos-exec` | shell + fs + fs-search + jobs + web + todo | implementation |
| `ethos-review` | read-only fs + fs-search | review |
| `ethos-verify` | shell + read-only fs + fs-search + jobs + todo | verification |

The boundary is the tool list, not a sentence. `ethos-explore`, `ethos-plan`, and `ethos-review` cannot write or edit; only `ethos-verify` and `ethos-exec` get a shell, and only `ethos-exec` gets write/edit.

All child presets include compaction and a `time-context`. None includes goal, plan mode, Team, or a nested subagent tool.

## Data flow

```text
user text or /ethos-* command
  → command writes mode + optionally creates goal / enters plan / enables team
  → command injects one user message naming the skill
  → model loads ethos-* skill
  → skill uses native tools:
      subagent(agent_preset=ethos-*) | workflow | ralph | team_task_* | todo | goal
  → artifacts written to .ethos/
  → evidence collected in .ethos/verification/
  → goal complete / team tasks complete / final report
```

## Public contracts

- Preset ids: `ethos`, `ethos-explore`, `ethos-plan`, `ethos-exec`, `ethos-review`, `ethos-verify`.
- Commands: `/ethos`, `/ethos-setup`, `/ethos-doctor`, `/ethos-plan`, `/ethos-autopilot`, `/ethos-ralph`, `/ethos-ralplan`, `/ethos-interview`, `/ethos-team`, `/ethos-execute`, `/ethos-verify`, `/ethos-review`, `/ethos-cancel`, `/ethos-remember`.
- Skills: the 22 `ethos-*` names under `skills/`.
- State schema: `version: 1`, keyed by session id, fields add-only.
- Environment: `ETHOS_STATE_DIR`.
- No public JS API. The package exports the Cordis plugin entry and package metadata only.

## Failure and teardown

- A missing `commands` or `skills` service keeps the host plugin inactive; the bundle is not half-loaded.
- A skill that fails validation or registration is logged and skipped; the rest still load.
- A malformed state file is treated as idle and repaired on the next write.
- A failed follow-up leaves the command result as an error and does not claim that work started.
- Plugin unload disposes skills, commands, and the prompt listener in reverse registration order.
- Installing or removing the bundle affects every session in the profile; a new session is required to observe preset changes.
