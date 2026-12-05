## What changed

<!-- One paragraph. Link the issue if there is one. -->

## Why

<!-- The workflow or defect this addresses. -->

## Verification

<!-- Paste the real command output, not a summary. -->

```sh
node --test tests/*.test.mjs
node scripts/check.mjs
npm pack --dry-run
```

- [ ] The full test suite passes and new behavior has a regression test.
- [ ] `scripts/check.mjs` passes.
- [ ] `README.md` and `README.zh.md` are updated when user-visible behavior changes.
- [ ] `CHANGELOG.md` has an entry under `[Unreleased]`.
- [ ] No runtime or build dependency was added.

## Notes and risks

<!-- Migration steps, follow-ups, or anything a reviewer should know. -->
