#!/usr/bin/env node
/**
 * Packaging smoke test.
 *
 * `npm pack` the checkout, install the tarball into a throwaway node_modules,
 * and import it exactly as a DSH host would. This is the regression test for
 * the failure mode where the tarball looks fine but the entry is missing,
 * points at a stale path, or ships sources that Node refuses to load from
 * inside node_modules.
 *
 * Importing the entry is not enough: v0.1.4 and v0.1.5 shipped a row the loader
 * could not open, and a row can also import while `apply()` registers nothing.
 * So the probe below loads the file the bundle row names, calls `apply()` with
 * a minimal host context, and counts what it registers.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const EXPECTED_PRESETS = [
  'preset-ethos',
  'preset-ethos-explore',
  'preset-ethos-plan',
  'preset-ethos-exec',
  'preset-ethos-review',
  'preset-ethos-verify',
]

/**
 * Inline host probe. The bundle row in `cordis.patch.yml` is the file DSH
 * mounts, so that file is what gets imported here. The fake context mirrors
 * `tests/golden.test.ts` so the counts answer the same question the unit test
 * answers, but from inside the packed tarball.
 */
function probe(entry: string): string {
  return `
const entry = ${JSON.stringify(entry)}
const counts = { skills: 0, commands: 0 }
const result = {}
try {
  const mod = await import(entry)
  result.name = mod.name
  result.inject = mod.inject
  result.apply = typeof mod.apply
  if (typeof mod.apply === 'function') {
    const ctx = {
      logger: { info() {}, warn() {} },
      effect(callback) {
        return callback()
      },
      on() {
        return () => {}
      },
      get(name) {
        if (name === 'workingDirectory') return { get: () => process.cwd() }
        return undefined
      },
      commands: {
        register() {
          counts.commands += 1
          return () => {}
        },
        find: () => undefined,
      },
      skills: {
        register() {
          counts.skills += 1
          return () => {}
        },
        list: async () => [],
      },
    }
    mod.apply(ctx)
    result.skills = counts.skills
    result.commands = counts.commands
  }
} catch (error) {
  result.error = error instanceof Error ? error.message : String(error)
}
process.stdout.write(JSON.stringify(result))
`
}

interface PackEntry {
  filename: string
  files: Array<{ path: string }>
}

function fail(message: string): void {
  console.error(`FAIL ${message}`)
  process.exitCode = 1
}

/** Every top-level mount row declared by the three bundle patch files. */
function countRows(target: string): string[] {
  const patchFiles = [
    join(target, 'cordis.patch.yml'),
    ...readdirSync(join(target, 'presets'))
      .filter(name => name.endsWith('.yml'))
      .sort()
      .map(name => join(target, 'presets', name)),
  ]
  return patchFiles.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/^ {4}- id: (\S+)$/gm)].map(match => match[1]))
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

  // 1. The host row must name a file beside cordis.patch.yml. A bare package
  //    name makes DSH look for `<package>/index.js`, which this package never
  //    ships, so the row would die silently on a real profile install. Single
  //    quotes, double quotes, and a plain scalar are all the same YAML binding.
  const hostRow = /- id: ethos-host\s*\n\s+name: (?:'([^']+)'|"([^"]+)"|([^\s#]+))/
    .exec(readFileSync(join(target, 'cordis.patch.yml'), 'utf8'))
  const hostName = hostRow?.[1] ?? hostRow?.[2] ?? hostRow?.[3] ?? ''
  if (hostName === '') fail('cordis.patch.yml has no ethos-host row with a name')
  else if (!hostName.startsWith('./')) fail(`ethos-host name ${JSON.stringify(hostName)} is not a relative path: DSH resolves a bare name as <package>/index.js, and this package does not ship that file`)
  else if (!existsSync(join(target, hostName))) fail(`ethos-host name ${hostName} does not exist in the tarball`)

  // 2. Loading the row is still not proof of registration: call apply() on the
  //    unpacked copy and count skills and commands. Presets are counted by row
  //    only; their names come from @deepseek-ai packages that are not shipped.
  const hostPath = join(target, hostName)
  if (hostName.startsWith('./') && existsSync(hostPath)) {
    const result = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', probe(pathToFileURL(hostPath).href)], {
      cwd: work,
      encoding: 'utf8',
    }))
    if (result.error !== undefined) {
      fail(`apply probe failed for ${hostName}: ${result.error}`)
    } else {
      if (result.name !== 'ethos-host') fail(`entry name is ${JSON.stringify(result.name)}`)
      if (result.inject?.join(',') !== 'commands,skills') fail(`entry inject is ${JSON.stringify(result.inject)}`)
      if (result.apply !== 'function') fail(`entry apply is ${JSON.stringify(result.apply)}`)
      if (result.skills !== 22) fail(`apply registered ${result.skills} skills, expected 22`)
      if (result.commands !== 14) fail(`apply registered ${result.commands} commands, expected 14`)
    }
  }

  // 3. Row count and ids only. Seven top-level rows are one host row plus six
  //    preset rows; the two numbers are reported and asserted separately so a
  //    failure says whether the row count or the id set is wrong. The preset
  //    rows load @deepseek-ai presets, which are not in the tarball, and
  //    cordis:group is not an importable module.
  const rowIds = countRows(target)
  const presetIds = rowIds.filter(id => id.startsWith('preset-'))
  if (rowIds.length !== 7) fail(`top-level insert rows: found ${rowIds.length}, expected 7 (1 host + 6 presets)`)
  if (JSON.stringify([...presetIds].sort()) !== JSON.stringify([...EXPECTED_PRESETS].sort())) {
    fail(`preset ids: found ${presetIds.length === 0 ? '(none)' : presetIds.join(', ')}, expected 6 (${EXPECTED_PRESETS.join(', ')})`)
  }

  if (process.exitCode === undefined || process.exitCode === 0) {
    console.log(
      `OK dsh-ethos from node_modules: name=ethos-host inject=commands,skills apply=function `
      + `skills=22 commands=14 rows=${rowIds.length} presets=${presetIds.length} host=${hostName}`,
    )
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
} finally {
  rmSync(work, { recursive: true, force: true })
}
