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

### Artwork and diagrams

- `icon.svg` follows the DSH artwork reference that ships with the installed `dsh-doc` skill (`references/artwork.md`): a 36×36 `viewBox`, no self-drawn tile or background because Plugin Manager draws the frame, one dominant subject, restrained colour, and self-contained geometry with no `<style>`, script, `<image>`, or `foreignObject`. The icon test pins the canvas and rejects a baked `<rect>` tile; keep the mark legible at the 30 px row render when you change it.
- The two README diagrams ship as the identical markdown block in both languages: edit the English source and copy the block verbatim, ASCII fallback included. Use only the GitHub-safe mermaid subset — quoted labels, `-->|"label"|`, `-.->`, `-.->|"label"|`, subgraphs, no `classDef`, no `%%{init}%%`, no `<br/>`, no raw HTML — and keep the `commands (8)` token in step with the registry, because `scripts/check.ts` reads that token; the `skills (14)` token is not gated, so it is prose you must keep true yourself.
- Render both diagrams before opening a pull request. A scratch mermaid bundle outside the repository is enough; do not add a renderer dependency, because `scripts/check.ts` bounds `devDependencies` to TypeScript and `@types/node`.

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

## Merging

The repository accepts **squash merges only**. Merge commits and rebase merges are turned off in the repository settings, so the web UI and `gh` both offer one option:

```sh
gh pr merge <number> --squash
```

- One commit per pull request lands on `main`, with the pull-request title as its subject. The pull-request body becomes the squash body, so put the `Closes #<n>` line there and write the body as the commit you want to keep.
- The branch's commits are the review trail, not the history: they are replaced by that single commit. A fixup commit per review round is fine, but do not rely on those messages surviving.
- Delete the head branch when merging. Automatic branch deletion is on, so a merged pull request removes its own head branch; `--delete-branch` is unnecessary, and passing it is harmless.
- Because nothing else from the branch reaches `main`, the title and body must still describe the whole change after the last fixup.

`main` is protected: a pull request is required, so a direct `git push origin main` is rejected with `GH006: Protected branch update failed … Changes must be made through a pull request.` The protection applies to administrators too, force-pushes and deletions are off, and review threads have to be resolved before merging. No approving review is required, because this repository has a single maintainer and GitHub does not let an author approve their own pull request — requiring one would make every pull request unmergeable. Turn status checks into a merge requirement only after the job names in `.github/workflows/ci.yml` are frozen, since a rename would otherwise block every merge until the protection rule is updated.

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

   This is a required manual gate: CI does not install the DSH CLI. The log must show `skills=14 commands=8`. A `--dump-config` row alone was green on the broken 0.1.4 and 0.1.5 releases, so row presence is not accepted as verification.
4. Open a pull request from the release branch and squash-merge it once CI is green (see [Merging](#merging)); `main` is protected, so the release cannot be pushed directly.
5. `git tag -a vx.y.z -m "dsh-ethos vx.y.z"` on the squashed release commit on `main`.
6. `node scripts/release-check.ts` must exit `0`; it is the release gate.
7. Push the tag and create the GitHub Release from `.github/release-notes/vx.y.z.md`.

Never force-push a released tag. If a release is wrong, ship the next patch version.
