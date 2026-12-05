import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { findPackageRoot, PACKAGE_ROOT, SKILLS_ROOT } from '../src/lib/paths.ts'

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

test('package root resolves from a nested source module', () => {
  assert.equal(PACKAGE_ROOT, REPO_ROOT)
  assert.equal(SKILLS_ROOT, join(REPO_ROOT, 'skills'))
})

test('findPackageRoot walks up from a nested directory', () => {
  assert.equal(findPackageRoot(join(REPO_ROOT, 'src', 'lib')), REPO_ROOT)
  assert.equal(findPackageRoot(REPO_ROOT), REPO_ROOT)
})

test('findPackageRoot throws when no manifest is reachable', () => {
  assert.throws(() => findPackageRoot('/'), /package root not found/)
})

test('findPackageRoot resolves an installed node_modules layout', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-paths-'))
  try {
    const packageRoot = join(directory, 'node_modules', 'dsh-ethos')
    const distLib = join(packageRoot, 'dist', 'lib')
    mkdirSync(distLib, { recursive: true })
    writeFileSync(join(packageRoot, 'package.json'), '{"name":"dsh-ethos"}\n', 'utf8')
    assert.equal(findPackageRoot(distLib), packageRoot)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
