# Contributing to DSH Ethos

Thanks for taking the time to contribute. This repository is small and dependency-free on purpose; the rules below keep it that way.

## Ground rules

- No runtime or build dependencies. The bundle is plain ESM and must install from GitHub without an `allowBuilds` approval.
- Keep the public surface stable: command names, preset ids, skill names, and the `.ethos/` layout are contracts.
- Document in both languages. `README.md` is the English source of truth; `README.zh.md` mirrors it section by section.

## Local setup

```sh
git clone https://github.com/debug-zhang/dsh-ethos.git
cd dsh-ethos
node --test tests/*.test.mjs
node scripts/check.mjs
npm pack --dry-run
```

Install the checkout into a throwaway profile while you work:

```sh
dsh plugin --profile ethos-test add /absolute/path/to/dsh-ethos
```

## What to change where

| Change | Files |
|---|---|
| A workflow or protocol | `skills/<name>/SKILL.md` |
| A preset's tools | `presets/ethos.patch.yml`, `presets/agents.patch.yml` |
| A command | `lib/commands.js` and `lib/doctor.js` (`EXPECTED_COMMANDS`) |
| Project artifacts | `lib/state.js` (`SCAFFOLD_DIRECTORIES`, paths, gitignore) |
| Host wiring | `index.js` |
| Docs | `README.md` + `README.zh.md`, `docs/*` |

### Adding or editing a skill

`SKILL.md` needs YAML frontmatter with `name`, `description`, and `whenToUse`. The body must be at least 300 characters and must not contain Claude-only infrastructure (`mcp__`, `tmux`, `statusline`, model names, and similar). `node scripts/check.mjs` enforces all of this.

### Adding or editing a preset

Every `tool-todo` block must set `allowParallelInProgress` explicitly; DSH has no default and refuses to load a composition that omits it. `scripts/preset-lint.mjs` scans every patch file declared in `package.json#dsh.bundle.patch`, and both the unit tests and `scripts/check.mjs` run it.

## Before opening a pull request

```sh
node --test tests/*.test.mjs
node scripts/check.mjs
npm pack --dry-run
```

- Add a test when behavior changes; bug fixes need a regression test.
- Update `CHANGELOG.md` under `[Unreleased]`.
- Update both READMEs when user-visible behavior changes.
- Keep the diff focused. Unrelated refactors belong in a separate pull request.

## Release process

Releases are tagged commits, not a branch.

1. Move the `[Unreleased]` entries into a new `## [x.y.z] - YYYY-MM-DD` section and bump `package.json`.
2. Run the full test suite and `node scripts/check.mjs` until both are green.
3. Commit, push `main`, and wait for CI.
4. `git tag -a vx.y.z -m "dsh-ethos vx.y.z"` on the release commit.
5. `node scripts/release-check.mjs` must exit `0`; it is the release gate.
6. Push the tag and create the GitHub Release from `.github/release-notes/vx.y.z.md`.

Never force-push a released tag. If a release is wrong, ship the next patch version.
