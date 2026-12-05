#!/usr/bin/env node
/**
 * Packaging smoke test.
 *
 * `npm pack` the checkout, install the tarball into a throwaway node_modules,
 * and import it exactly as a DSH host would. This is the regression test for
 * the failure mode where the tarball looks fine but the entry is missing,
 * points at a stale path, or ships sources that Node refuses to load from
 * inside node_modules.
 */

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PROBE = `
const mod = await import('dsh-ethos')
process.stdout.write(JSON.stringify({ name: mod.name, inject: mod.inject, apply: typeof mod.apply }))
`

interface PackEntry {
  filename: string
  files: Array<{ path: string }>
}

function fail(message: string): void {
  console.error(`FAIL ${message}`)
  process.exitCode = 1
}

const work = mkdtempSync(join(tmpdir(), 'ethos-pack-'))
try {
  const packed = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', work], {
    cwd: ROOT,
    encoding: 'utf8',
  })) as PackEntry[]
  const [tarball] = packed
  const files = tarball.files.map(entry => entry.path)

  if (!files.includes('dist/index.js')) fail('tarball is missing dist/index.js')
  const shippedSources = files.filter(path => path.endsWith('.ts'))
  if (shippedSources.length > 0) fail(`tarball ships TypeScript sources: ${shippedSources.join(', ')}`)
  const shippedDev = files.filter(path => path.startsWith('src/') || path.startsWith('tests/') || path.startsWith('scripts/'))
  if (shippedDev.length > 0) fail(`tarball ships development files: ${shippedDev.join(', ')}`)
  for (const required of ['dist/lib/commands.js', 'dist/lib/state.js', 'skills', 'cordis.patch.yml']) {
    if (!files.some(path => path === required || path.startsWith(`${required}/`))) fail(`tarball is missing ${required}`)
  }

  const archive = join(work, tarball.filename)
  execFileSync('tar', ['-xzf', archive, '-C', work])
  const target = join(work, 'node_modules', 'dsh-ethos')
  mkdirSync(join(work, 'node_modules'), { recursive: true })
  renameSync(join(work, 'package'), target)

  const output = execFileSync(process.execPath, ['--input-type=module', '-e', PROBE], {
    cwd: work,
    encoding: 'utf8',
  })
  const result = JSON.parse(output)
  if (result.name !== 'ethos-host') fail(`entry name is ${JSON.stringify(result.name)}`)
  if (result.inject?.join(',') !== 'commands,skills') fail(`entry inject is ${JSON.stringify(result.inject)}`)
  if (result.apply !== 'function') fail(`entry apply is ${JSON.stringify(result.apply)}`)
  if (process.exitCode === undefined || process.exitCode === 0) {
    console.log(`OK dsh-ethos from node_modules: name=${result.name} inject=${result.inject?.join(',')} apply=${result.apply}`)
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
} finally {
  rmSync(work, { recursive: true, force: true })
}
