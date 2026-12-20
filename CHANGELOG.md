# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The repository is now licensed under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE), replacing the MIT License. `package.json` declares `SEE LICENSE IN LICENSE`, and the README badges and license sections are updated in both languages. The upstream attribution in [NOTICE](NOTICE) remains in effect. MITNC-1.0 is a source-available custom license, not an OSI-approved open-source license.

## [0.2.9] - 2026-12-13

### Changed

- **DSH 0.3.0-rc.1 support; 0.2.x is dropped.** `engines.dsh` is now `^0.3.0-rc.1`, so installation and profile startup refuse an older harness. The bilingual READMEs, `docs/INSTALL.md`, and both detail pages name `0.3.0-rc.1` or a later 0.3.x as the requirement, and the DSH badge no longer advertises the 0.2.x range.
- The main preset's office row moves to `tool-document` (`@deepseek-ai/dsh-tool-document`), the package DSH 0.3.0-rc.1 renamed it to. The retired `@deepseek-ai/dsh-tool-office` package no longer exists, and a single row naming it fails the whole preset composition, so the `ethos` preset could not mount at all on 0.3.0-rc.1; the renamed row restores the preset and its `document_*` tools.
- `/ethos-plan` now maps all four `planMode.set()` outcomes instead of calling every non-`committed` outcome "queued". Only `queued` waits for the next accepted step; `cancelled` reports that a pending exit was cleared while the logged state matches, `noop` reports that no change was needed (the state may still be pending, so the note stays neutral), and an unknown value is described generically rather than mislabelled.
- The `cordis.patch.yml` plan-mode fallback comment now records the measured 0.3.0-rc.1 behaviour — a preset-level `dsh-plan-mode` row does activate there — instead of the 0.2.x assumption that it could not.
- The plugin icon is redrawn to the DSH artwork reference that ships with the `dsh-doc` skill (`references/artwork.md`): a 36-unit, tile-free hexagon seal with a white check, so Plugin Manager draws the surrounding frame itself and the mark stays legible at row size. The previous 128-unit artwork baked in its own rounded tile and carried the check as a 3.5-unit stroke, which lands under one pixel at the 30 px row render and reads as a dark tile inside the manager's lighter frame. Rendered in a headless browser at 30/36/64/96/128 px in both themes, and beside the old icon and three installed plugin icons at 30/36/64 px; the live Plugin Manager row was not exercised.
- Both READMEs gain a usage-flow diagram (entry choice, verifier, evidence gate, rework loop) and a rebuilt architecture diagram (host plane registration, session plane protocol, child presets as tool boundaries, DSH-native state, project artifacts), each with an ASCII fallback and the identical markdown block in both languages.
- `/ethos-swarm` gains protocol v2: a whole-run acceptance suite written before spawning, per-task `START FROM`/border/`PUBLISH`/`RE-READ` briefs, verifier verdict artifacts, Lead-owned completion after a PASS artifact, a Lead run ledger, a liveness sweep with takeover, and a union diff audit. The command refuses only a readable `ethos` preset with a disabled `tool-subagent` row; `/ethos doctor` adds a `swarm lanes` row that FAILs that case and WARNs on a missing row (unknown naming), missing child `tool-subagent-control`, or an unreadable inventory. No new command, skill, preset, host tool, or dependency; a live swarm and token cost remain **not measured** (#16).

### Fixed

- `docs/DETAIL.md` and `docs/DETAIL.zh.md` now list the same nine command lines. The Chinese page carried `/ethos-remember` and the English page did not, so the two in-product detail pages disagreed about the command surface.
- The architecture diagram no longer claims a writer it cannot draw. The ambiguous `their tools write` edge left a subgraph that also holds the read-only roles, and naming the Lead on that edge did not fix the source. The graph now carries only the artifact write that has one author — the command writing `state` — and the writer mapping for plans, handoffs, and verdicts moved to a table below it. The graph is smaller than before: 741.8 × 932 units against 852 × 1110. Every fan-in split that sourced the artifact edges from two graph depths measured 1095–1624 units wide; the measurements are recorded in `.ethos/verification/diagram-layout-measurements.txt`.

### Tests

- A preset regression test asserts that every declared bundle patch omits `@deepseek-ai/dsh-tool-office` and the `tool-office` row and that the main preset mounts the `tool-document` row, so a retired package name cannot take the whole preset composition down again. The live `npm run verify:install` preset-composition probe boots a throwaway profile and fails if any preset reports a broken composition. 90 unit tests; CI pins `expected=90`.
- The existing icon test now pins the 36×36 pixel size, the 36-unit viewBox, and the absence of a `<rect>` tile as well as `<image>`, `<style>`, script, and `foreignObject`.

## [0.2.8] - 2026-12-10

### Fixed

- A single-lane swarm could finish without a closeout. The `/ethos-swarm` note told the Lead to "end your turn" right after spawning the lanes, and the verifier runs in the background: in the live acceptance run the Lead ended its turn at 04:45:23 while the verdict landed at 04:46:49, so `swarm-final.md` and the final ledger update never happened. The note now says to keep the turn open — `wait_agent` for the verifier in single-lane mode — and forbids a final answer before the verdict artifact and the handoff exist. The skill states the same rule and makes `.ethos/handoffs/swarm-final.md` mandatory in every mode, including runs with no task ids.
- Acceptance evidence from that run: `verdict-single-lane-round-1.md` was PASS, the README change was correct and scoped, and only the closeout was missing.

### Tests

- 89 unit tests: a regression test asserts the wait rule, the single-lane verdict filename, and the mandatory handoff.

## [0.2.7] - 2026-12-10

### Fixed

- 0.2.6 shipped with stale counts in user-facing text: `commands=9` and "three paths" survived in README, CONTRIBUTING, INSTALL, ARCHITECTURE, DETAIL and PARITY while the registry had 8 commands. Every occurrence now says 8 and every path paragraph says two. `scripts/check.ts` gained two guards so this cannot drift again: a documented `commands=N` or `commands (N)` that disagrees with `EXPECTED_COMMANDS`, and a `/ethos-execute` command mention in README, CONTRIBUTING, or docs.
- Single-lane swarm produced no verdict artifact: the verifier was told to write `verdict-task-<N>-round-<R>.md`, but a single-lane run creates no task, so the closeout checked an empty set and could pass without an independent verdict. The single-lane run now writes `.ethos/verification/verdict-single-lane-round-<R>.md`, and the closeout and final verifier require it.
- `ethos-execute`, loaded as the swarm's single-lane playbook, still said independent verification was conditional (public contract, security, manual row, fixed FAIL, >3 files). Under the swarm it is unconditional for every single-lane change, and the skill now states the override.
- `ethos-plan` rule 3 hard-coded `(3 slices)` while the contract requires the real count; the README summarized the legal `Next:` forms as a literal that the evidence rule rejects. Both now use the `<S>` placeholder and list the two real forms.
- `npm run check:pack` printed "expected 9" in its failure message while comparing against 8.
- The child-preset English counterparts in the `agents.patch.yml` comment block lacked the delegation prefix, so switching the bundle to English would drop the warning.

### Tests

- 88 unit tests. The `Next:` test now asserts the exact legal forms and the `<S>` placeholder; the preset test anchors the full delegation prefix at the start of each description.

## [0.2.6] - 2026-12-10

### Changed

- **The execute command is gone; the swarm is the only way to build.** `/ethos-execute` is removed and `ethos-swarm` absorbs its single-slice case: one slice runs as a sequential lane with an independent `ethos-verify` child, while two or more slices keep the parallel path, the write-scope discipline, and the verifier-in-the-room rule. The `ethos-execute` skill survives as the swarm's single-slice script, with no command of its own.
- `/ethos-plan` now ends with one of two lines: `Next: swarm | autopilot`. The three-way `execute` option is gone, so the planning turn can no longer point at a command that does not exist.
- The protocol states two user paths instead of three: `/ethos-plan` → `/ethos-swarm` or `/ethos-autopilot`.
- Every child agent preset description now starts with 由 DSH Ethos 自动委派，通常无需手动选择. The preset picker is part of the DSH UI and cannot hide presets, so the description carries the warning instead. Preset names and ids are unchanged.
- The swarm skill adds two rules learned from a 1462-event session: the working directory is already the repository root (do not prefix bash with `cd`), and single lookups belong to the `grep`/`read`/`glob` tools rather than shell `grep`/`sed`/`cat`.

### Removed

- The `/ethos-execute` command (9 → 8 commands). Use `/ethos-swarm`; a single-slice task is the sequential-lane case.

### Tests

- 88 unit tests; the execute command tests are gone and the preset copy is asserted, including that preset names did not change.

## [0.2.5] - 2026-12-09

### Fixed

- Plan mode now comes from the **host plane**. Every preset that mounts `@deepseek-ai/dsh-plan-mode` leaves it pending: the plugin injects `tools`, `systemPrompt`, `sessionProjections`, and `agents`, and at preset mount at least one of them is not visible, so it registers neither `exit_plan_mode` nor the `planMode` service. `dsh-web-app` disables the host row on the assumption that presets own plan mode; `cordis.patch.yml` now re-enables it, so `/ethos-plan` resolves a real service (#17). The preset row stays in place and is still preferred through `agent.ctx.get` when it is live.
- Live confirmation that the preset path could not work: a Session created on v0.2.4 with the Ethos preset reported "started without plan mode" (the honest error added in 0.2.3) and its 36-tool catalog had no `exit_plan_mode`. v0.2.5 changes where the service comes from, not the command.

### Tests

- 88 unit tests, unchanged by this release; `--dump-config` on a web-template profile shows the host `plan-mode` row patched by `dsh-base`, `dsh-web-app`, and `dsh-ethos`, with no `disabled: true`.

## [0.2.4] - 2026-12-09

### Fixed

- 0.2.3 moved `plan-mode` out of its group but dropped the isolation realm with it. The preset registry rejects a service a preset publishes into the root realm (`Preset services require isolate realms`), so the row now declares `isolate: planMode` itself while staying at preset level (#17).

## [0.2.3] - 2026-12-09

### Fixed

- `/ethos-plan` no longer claims that plan mode started when the `planMode` service cannot be resolved. It returns an error naming the missing service, while still injecting the skill turn so the read-only planning work can continue (#17).
- The main preset mounts `@deepseek-ai/dsh-plan-mode` directly in its plugin list instead of inside a `planning` group realm, so the `planMode` service and the `exit_plan_mode` tool are reachable from the live agent (#17).

### Tests

- 81 unit tests: the degraded `/ethos-plan` path returns an error and never prints "Plan mode is active"; the main preset must keep `plan-mode` at preset level with no `planning` group.

## [0.2.2] - 2026-12-08

### Fixed

- `docs/INSTALL.md` no longer recommends the removed `/ethos-verify` command; it names `/ethos-execute` and `/ethos doctor`.
- The bug-report issue template asks for `/ethos doctor` output instead of the removed `/ethos-doctor`, which no longer exists.
- `node scripts/check.ts` now scans `docs/` and `.github/` for removed workflow names, excluding historical release notes, so a removed command cannot survive in user-facing docs while the gate stays green.

## [0.2.1] - 2026-12-08

**This release deliberately ships breaking changes in a patch version.** `CONTRIBUTING.md` lists command and skill names as public contracts, and this collapse removes nine skills and six commands. Pin `#v0.2.0` to stay on the previous surface.

### Changed

- The workflow surface collapses from 23 skills and 15 commands to 14 skills and 9 commands. Three user paths remain: `/ethos-plan` → `/ethos-execute`, `/ethos-swarm`, or `/ethos-autopilot`; `/ethos-swarm` and `/ethos-autopilot` also start directly.
- `ethos-plan` absorbs the interview, consensus-planning, and spec modes, and every plan ends with exactly one `Next: execute | swarm | autopilot` line. The planning command records its task in the session state; `/ethos-autopilot` adopts that task when run without an argument, within a 24-hour window, instead of trusting a file the model can edit.
- `ethos-execute` absorbs the verification workflow: the evidence matrix (command, exit code, expected, observed, verdict, artifact) is now the exit condition, and an independent `ethos-verify` child is required for public-contract, security, manual, or previously-failing checks.
- `ethos-remember` absorbs recall and wiki into one skill with three actions: recall, write, and lint.
- `ethos-review` gains the simplification axis; delete-first cleanup lands in `ethos-execute`.
- The three write commands (`/ethos-execute`, `/ethos-swarm`, `/ethos-autopilot`) turn plan mode off themselves and report it, instead of asking the user to leave it; a failed release is a refusal, because a command that cannot clear the guard must not start writing.
- A command invoked without a task keeps the task recorded by the previous command instead of erasing it.
- `/ethos-autopilot` refuses to adopt a plan while an active goal exists, closing the second-autopilot path that a pass command could open by overwriting the recorded mode.
- The protocol now states the three paths, the parallelism rule (disjoint write scopes, Lead-owned shared files, no nested spawning, at most ten active children), and that autopilot and swarm never call each other.
- The `ethos-verify` child preset mounts `tool-skill`, so a verifier child can load the verification contract; every other child keeps a self-contained brief.
- The one-loop-authority invariant stays enforced at the command boundary: `/ethos-autopilot` and `/ethos-swarm` refuse a second loop, naming the recorded mode or the goal phase. The loop-mode list is now `autopilot` and `swarm`.

### Removed

- Commands: `/ethos-doctor` (use `/ethos doctor`), `/ethos-verify`, `/ethos-team`, `/ethos-ralph`, `/ethos-ralplan`, `/ethos-interview`.
- Skills: `ethos-team`, `ethos-ralph`, `ethos-ralplan`, `ethos-deep-interview`, `ethos-sdd`, `ethos-tdd`, `ethos-slop-cleaner`, `ethos-wiki`, `ethos-recall`.
- The native `ralph` tool from the main preset.
- `prd.json` and `prd-baseline.json` from the `.ethos/` scaffold and its generated gitignore.

### Fixed

- `node scripts/check.ts` now fails when a skill, the host source, or the packaged docs still name a removed workflow, and when the packaged skill set drifts from the 14 expected names.

### Tests

- CI pins 79 unit tests. The repository check gains the exact-skill-name, the `ethos-verify` line-budget, and the removed-workflow checks.

## [0.2.0] - 2026-12-07

### Added

- `/ethos-swarm <task>` starts a flat parallel swarm on the Team board: one worker per slice, up to four workers by default (write lanes use `ethos-exec`; read-only audit lanes use `ethos-explore` or `ethos-review`) plus one `ethos-verify` verifier, with a protocol cap of 10 active children, all inheriting the Session model, with peer `send_message`, disjoint write scopes, and a baseline captured before the lanes start. The author keeps the task `in_progress` until the verifier returns `VERDICT: PASS`. The command requires the DSH Ethos preset, because lane roles depend on `agent_preset`; standard sessions have no such field. The skill's preflight checks the same thing, so loading the skill directly cannot bypass the command's refusal. There is no board file, no second orchestrator model, and no new host tool or preset; `skills/ethos-swarm/SKILL.md` carries the protocol. The child messaging path is covered by the preset composition and by the Lead's existing `send_message`; a live swarm run is the manual acceptance test and was **not measured** in this change.

### Changed

- All five child presets now mount `tool-subagent-control` (`interrupt: false`), so a delegated child can use `send_message`, `list_agents`, and `wait_agent`. `ethos-exec` states `write: true`/`edit: true` explicitly, and the read-only audit lanes use `ethos-explore`/`ethos-review` (or `ethos-verify` when they must run commands). The Web app disables the host-level copy (`dsh-web-app/cordis.patch.yml`), and without a preset-level mount a child could only report to its parent.
- `/ethos-cancel` reports running swarm children instead of implying it stopped them. It never calls `drainDescendants`: that API closes admission for the rest of the Session, so a cancel would leave the session unable to spawn again.
- The Ethos protocol's one-loop line now names the swarm alongside the team.
- `cordis.patch.yml` overrides the host `subagent` row with `maxActiveSubagents: 11`: 10 protocol slots plus one spare for a replacement. It is a profile-wide setting; each top-level session tree gets its own 11-slot pool, and a later profile patch that sets the value wins.
- The command/skill/preset pins move to 15 commands, 23 skills, and the same 6 presets; CI's unit-test pin moves to 74.

- `/ethos-doctor` no longer reports `WARN stale sessions: unreadable` for a workspace that has never run a mode. A missing `.ethos/state/` directory is zero sessions; only a directory that exists but cannot be listed stays `unreadable`. Every first `/ethos-doctor` run used to carry that warning.
- `ethos-pr` gained a **Respond** half for the part of delivery that starts once the PR exists: classify red CI as real, flaky, or environmental before changing code and hand an unexplained real failure to `ethos-debug`; triage review threads into fix, dismiss-with-reason, or ask after deduping by path + line + body; resolve conflicts from both sides' intent; and report evidence as command, exit code, and artifact. `description` and `whenToUse` now route an opened PR with failing checks, an unanswered thread, or a conflict to this skill, which previously covered drafting only. The respond half keeps the ask rule and says what the request already covers (a verdict on the thread being answered, the one no-code CI re-run), so pushing and merging still need their own instruction; the workflow's publish-only-on-request rule and its separate-instruction path to merge are unchanged.
- `ethos-ralph`'s `repoQualityClass` now says what each value changes for a story instead of naming an enumeration no rule read: `prototype` lets one command prove several criteria it actually exercises, `production` is the default with nothing relaxed, and `library` adds a backward-compatibility criterion to every story that touches a public surface, or requires an explicit breaking-change note in the handoff instead. A new `repoQualityClassBasis` key records the fact the class was inferred from, so a headless run can be contested. No class relaxes the verdict rule. A new test rejects any documented `"key": "a | b | c"` enumeration that does not name the key and each of its values outside the code fence, and fails closed when the fence strip stops matching, so the schema line cannot satisfy its own assertion. CI pins the new total.
- `docs/PARITY.md` pins both upstreams in an **Upstream baselines** table — repository, ref, full 40-character commit, ISO date, decision, and reason — and names the 16 skills in the pinned OMC release that the matrix previously left unaccounted for. `oh-my-codex` had been surveyed, excluded, and named nowhere; it now has a `drop` row that states why. `node scripts/check.ts` parses that table offline: two rows, both upstreams named, every row shape-checked and required to state a reason, plus a pinned 16-name coverage list read from the backticked names in the `## Dropped` table and a length pin on the list. The gate proves the record is present and well-formed, not that it is true, and not that the upstream has not moved; drift belongs to a scheduled job that does not exist yet. The adaptation table's stale "routing section in the `ethos` preset" claim now describes the frontmatter route that actually exists.
- The fence rule that the documentation gate and the skill corpus tests both rely on now lives in `scripts/markdown.ts`, so a change to what counts as a fenced block cannot leave the two disagreeing. Indented fences are still outside that rule, which the documentation allowlist tolerates and the skill corpus test closes for itself.

## [0.1.7] - 2026-12-06

### Added

- `/ethos-doctor` reports `stale sessions: N`: session files under `.ethos/state/` whose `mode` is not `idle` and whose `updatedAt` is more than seven days old. The row is a `WARN` when the count is non-zero, and the files are only reported, never deleted.
- `/ethos-doctor` reports `artifact contract`, sampled before `ensureScaffold` repairs the workspace, so a missing `memory.md`, `notepad.md`, or `wiki/index.md` is visible as a `WARN` instead of being repaired out of sight.
- `.ethos` scaffolding writes starter `memory.md`, `notepad.md`, and `wiki/index.md` files when they are absent, and `SCAFFOLD_FILES` exports that list. `/ethos-setup` lists each created file.

### Changed

- The `/ethos-doctor` skills row compares the packaged definition names with the live `ethos-` registry by set difference and reports `missing …; unexpected …`. A count comparison let one broken frontmatter and one project skill cancel out; an unreadable `skills/` directory is a `FAIL` carrying the read error instead of passing at zero. `stale sessions` reports `unreadable` rather than `0` when the directory cannot be listed. A missing `.ethos/state/` directory counts as zero: only an existing-but-unreadable directory is unmeasurable.
- `node scripts/check.ts` fails when `dist/` has uncommitted changes in a git work tree, and prints `SKIP` instead of a pass outside one. That check cannot catch "`src/` changed but `dist/` was not rebuilt", because no `dist/` file changes in that case; CI's `npm run build` followed by `git status --porcelain -- dist` is the gate for it.
- `node scripts/check.ts` rejects any `.ethos/` top-level entry named by the READMEs or `docs/*.md` that the scaffold never creates, and asserts that every `SCAFFOLD_FILES` starter appears in both README artifact trees.
- `tests/commands.test.ts` pins the exact command → skill map for all ten workflow commands, including the `ethos-interview → ethos-deep-interview` exception, so a command cannot silently load a different real skill. CI pins the new total (`63`).
- The autopilot and plan skills no longer tell the model to write `.ethos/state` by hand: only the command entry point writes it, and phase progress belongs in `todo_write`.
- `docs/INSTALL.md` documents the `shipped N / registered M` skills row, the `stale sessions` and `artifact contract` diagnostics, and the starter files `/ethos-setup` now creates.
- Both READMEs list `prd-baseline.json` and the `wiki/index.md` skeleton in the artifact tree, add `notepad.md` and `prd-baseline.json` to the ignore list, and point `/ethos` troubleshooting at registration counts instead of a `--dump-config` `ethos-host` row.
- The `.ethos/.gitignore` template also ignores `notepad.md` and `prd-baseline.json`; `memory.md` and `wiki/` remain committable. The repository root `.gitignore` ignores both new local paths too.

## [0.1.6] - 2026-12-05

### Fixed

- **The host row never mounted on a profile install.** DSH resolves a bundle row named `dsh-ethos` as `<package>/index.js`, and that file has not existed since the TypeScript layout moved the entry to `dist/`. Every profile install of 0.1.4 and 0.1.5 therefore failed with `ENOENT ... /dsh-ethos/index.js`: the 22 skills and 14 `/ethos-*` commands never registered, while the six preset rows loaded normally, so the breakage was invisible unless you looked for the skills. The row now names `./dist/index.js` beside the patch file, and `tests/package.test.ts` fails if that path stops resolving.

## [0.1.5] - 2026-12-05

### Changed

- Mode-picker copy for all six presets is Chinese, and each row states when to choose that preset instead of which tools it mounts. A preset `name` and `description` are single plain strings — `@deepseek-ai/dsh-agent-preset` declares both as `z.string()` — and DSH resolves no locale for a third-party bundle, so the shipped strings are Chinese and the English originals stay as comment blocks in `presets/ethos.patch.yml` and `presets/agents.patch.yml`.

## [0.1.4] - 2026-12-05

### Changed

- **The bundle is now TypeScript.** Every hand-written executable file lives in `src/`, `tests/`, or `scripts/` as `.ts`; `tsc` compiles `src/` into a committed `dist/`, and `package.json` points its entry at `dist/index.js`. Installation still runs no build: `dist/` ships in the tarball and there is no `prepare` or `prepack` hook.
- Packaging layout: `files` ships `dist/` instead of `index.js` + `lib/`. This changes what the npm tarball contains and how a source checkout is built, not the `/ethos-*` command, skill, or preset surface.
- The packaged skills root is no longer derived from a fixed directory depth: it is found by walking up to `package.json`. A missing package manifest now throws instead of resolving a wrong directory; a missing `skills/` directory is still a logged warning that `/ethos-doctor` reports as `0/22`.

### Added

- `npm run typecheck` (strict, `erasableSyntaxOnly`) and `npm run build`. CI runs both, verifies that `dist/` matches `src/`, packs the tarball, and imports the packed entry from a throwaway `node_modules`.
- `scripts/check-pack.ts`, `scripts/check.ts` TypeScript invariants (no hand-written JavaScript outside `dist/`, `dist/` ↔ `src/` one-to-one, pinned `typescript`, bounded type escapes, docs gate for stale paths and build claims), `tests/golden.test.ts`, and `tests/dist.test.ts`.

### Notes

- Development needs Node `>=22.18` (native TypeScript type stripping) and `npm ci`. Consumers are unaffected.

## [0.1.3] - 2026-12-05

### Fixed

- Configure `tool-todo.allowParallelInProgress` in `ethos-plan`, `ethos-exec`, and `ethos-verify`. DSH requires the value with no default, so 0.1.2's child presets failed to instantiate, and because `subagent` defaults to `ethos-exec`, delegated workflows failed too.
- `scripts/check.mjs` no longer pins the package version to `0.1.2`; it validates the manifest semver and the matching CHANGELOG section.
- Artifact docs and `/ethos-setup` list all seven scaffold directories and the real ignore policy (`research/` is local, `specs/` is shareable).
- `/ethos-doctor` documentation states that the DSH version is a `WARN` when `DSH_INSTALL_DIR` is unset.
- Install and README commands use `--profile <name>` instead of `--profile web`.

### Added

- `scripts/release-check.mjs` and `npm run check:release`: a tag-anchored release gate (clean worktree, `HEAD == origin/main`, annotated tag, matching top CHANGELOG section).
- `scripts/preset-lint.mjs`: block-level preset lint over `package.json#dsh.bundle.patch`, wired into the test suite and `scripts/check.mjs`.
- `README.zh.md` and `docs/DETAIL.zh.md`, with per-language locale `meta.detail`.
- `CONTRIBUTING.md`, `SECURITY.md`, issue forms, a PR template, and release notes.
- `package.json` metadata: `repository`, `homepage`, `bugs`, `author`.

### Changed

- `README.md` is now the English canonical README, with a language switcher, badges, TOC, Mermaid architecture diagram (ASCII fallback), command/skill/preset tables, artifact layout, FAQ, and troubleshooting. `README.en.md` is a redirect stub.
- `lib/state.js` exports `SCAFFOLD_DIRECTORIES` and uses it in `ensureScaffold`.
- `CHANGELOG.md` follows Keep a Changelog with dates and compare links.

## [0.1.2] - 2026-12-05

### Fixed

- Command follow-ups now carry an explicit `role: "user"`. Without it the DeepSeek Messages adapter crashed inside its request serializer before any HTTP call, so every workflow command (`/ethos-plan`, `/ethos-execute`, `/ethos-review`, `/ethos-verify`, `/ethos-team`, `/ethos-autopilot`, `/ethos-ralph`, `/ethos-ralplan`, `/ethos-interview`, `/ethos-remember`) failed with a misleading `TRANSPORT` error that retries could never recover.

### Tests

- Assert the delivered follow-up message matches the DSH user-message contract.

## [0.1.1] - 2026-12-05

### Fixed

- Resolve preset-isolated services through the Agent context, so `/ethos-plan`, `/ethos-cancel`, and the `ethos:state` context see the Session's `planMode` instance instead of the host-level absence.

### Docs

- Document Standard-preset compatibility and the exact gaps versus the DSH Ethos preset.

## [0.1.0] - 2026-12-05

### Added

- Initial release.
- 22 `ethos-*` skills covering plan, execute, review, verify, autopilot, ralph, ralplan, deep-interview, team, memory, and engineering discipline.
- 14 `/ethos-*` commands.
- 6 agent presets: `ethos`, `ethos-explore`, `ethos-plan`, `ethos-exec`, `ethos-review`, `ethos-verify`.
- Host plugin with runtime skill registration, command surface, per-session state, doctor, and prompt context.
- `.ethos/` artifact workspace for plans, handoffs, specs, verification, research, memory, and wiki.
- Build-free, dependency-free GitHub installation for DSH `0.2.2-rc.5`.

[Unreleased]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.9...HEAD
[0.2.9]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/debug-zhang/dsh-ethos/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.7...v0.2.0
[0.1.7]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.6...v0.1.7
[0.1.6]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/debug-zhang/dsh-ethos/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/debug-zhang/dsh-ethos/releases/tag/v0.1.0
