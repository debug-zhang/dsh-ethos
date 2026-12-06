# Contributing to DSH Ethos

Thanks for taking the time to contribute. This repository is small and dependency-free at runtime on purpose; the rules below keep it that way.

## Ground rules

- No runtime dependencies and no install-time build. The bundle is TypeScript compiled into a committed `dist/`; GitHub installs must stay installable without an `allowBuilds` approval. TypeScript and `@types/node` are dev-only dependencies.
- Keep the public surface stable: command names, preset ids, skill names, and the `.ethos/` layout are contracts.
- Document in both languages. `README.md` is the English source of truth; `README.zh.md` mirrors it section by section.

## Local setup

```sh
git clone https://github.com/debug-zhang/dsh-ethos.git
cd dsh-ethos
npm ci                  # dev-only toolchain: typescript + @types/node
npm run typecheck
npm run build           # refresh the committed dist/ after touching src/
node --test tests/*.test.ts
node scripts/check.ts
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
| A command | `src/lib/commands.ts` and `src/lib/doctor.ts` (`EXPECTED_COMMANDS`) |
| Project artifacts | `src/lib/state.ts` (`SCAFFOLD_DIRECTORIES`, paths, gitignore) |
| Host wiring | `src/index.ts` → committed `dist/` |
| Docs | `README.md` + `README.zh.md`, `docs/*` |

### Adding or editing a skill

`SKILL.md` needs YAML frontmatter with `name`, `description`, and `whenToUse`. The body must be at least 300 characters and must not contain Claude-only infrastructure (`mcp__`, `tmux`, `statusline`, model names, and similar). `node scripts/check.ts` enforces all of this.

### Adding or editing a preset

Every `tool-todo` block must set `allowParallelInProgress` explicitly; DSH has no default and refuses to load a composition that omits it. `scripts/preset-lint.ts` scans every patch file declared in `package.json#dsh.bundle.patch`, and both the unit tests and `scripts/check.ts` run it.

## Before opening a pull request

```sh
npm run typecheck       # must stay clean under strict mode
npm run build           # and commit dist/ if it changed
node --test tests/*.test.ts
node scripts/check.ts
npm pack --dry-run
```

- Add a test when behavior changes; bug fixes need a regression test.
- Update `CHANGELOG.md` under `[Unreleased]`.
- Update both READMEs when user-visible behavior changes.
- Keep the diff focused. Unrelated refactors belong in a separate pull request.

## Release process

Releases are tagged commits, not a branch.

1. Move the `[Unreleased]` entries into a new `## [x.y.z] - YYYY-MM-DD` section and bump `package.json`.
2. Run `npm ci`, `npm run typecheck`, `npm run build`, the full test suite, and `node scripts/check.ts` until all are green. Commit the rebuilt `dist/`.
3. On a machine with the DSH CLI, run `npm run verify:install` and save the full output under `.ethos/verification/`:

   ```sh
   mkdir -p .ethos/verification
   DSH_HOME=$(mktemp -d) npm run verify:install > .ethos/verification/verify-install.log 2>&1
   echo "verify:install exit=$?"    # must be 0
   ```

   This is a required manual gate: CI does not install the DSH CLI. The log must show `skills=23 commands=15`. A `--dump-config` row alone was green on the broken 0.1.4 and 0.1.5 releases, so row presence is not accepted as verification.
4. Commit, push `main`, and wait for CI.
5. `git tag -a vx.y.z -m "dsh-ethos vx.y.z"` on the release commit.
6. `node scripts/release-check.ts` must exit `0`; it is the release gate.
7. Push the tag and create the GitHub Release from `.github/release-notes/vx.y.z.md`.

Never force-push a released tag. If a release is wrong, ship the next patch version.
