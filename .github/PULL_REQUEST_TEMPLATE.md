## What changed

<!-- One paragraph. Link the issue if there is one. -->

## Why

<!-- The workflow or defect this addresses. -->

## Verification

<!-- Paste the real command output, not a summary. -->

```sh
npm run typecheck
npm run build          # dist/ committed
node --test tests/*.test.ts
node scripts/check.ts
npm pack --dry-run
```

- [ ] The full test suite passes and new behavior has a regression test.
- [ ] `node scripts/check.ts` passes.
- [ ] `README.md` and `README.zh.md` are updated when user-visible behavior changes.
- [ ] `CHANGELOG.md` has an entry under `[Unreleased]`.
- [ ] No runtime dependency was added; TypeScript stays a dev-only dependency.

## Notes and risks

<!-- Migration steps, follow-ups, or anything a reviewer should know. -->
