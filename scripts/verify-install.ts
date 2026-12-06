#!/usr/bin/env node
/**
 * Local install verification, optional by design.
 *
 * A profile can list `ethos-host` while the row registers nothing; that is the
 * failure 0.1.4 and 0.1.5 shipped. This script runs the real `dsh plugin add`
 * path against a throwaway `DSH_HOME`, reads the mounted entry out of
 * `--dump-config`, then loads that installed file and counts what `apply()`
 * registers: 23 skills and 15 commands.
 *
 * It is not part of any CI gate because CI does not install the DSH CLI. Exit
 * codes: 0 verified, 1 failed, 2 skipped. A skip prints `SKIP: <reason>` and is
 * never reported as a pass, so this can never turn green silently. Every write
 * stays under `os.tmpdir()`; a `DSH_HOME` outside it is refused before use.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PROFILE = 'ethos-verify'
const EXPECTED_SKILLS = 23
const EXPECTED_COMMANDS = 15
const EXPECTED_PRESETS = [
  'preset-ethos',
  'preset-ethos-explore',
  'preset-ethos-plan',
  'preset-ethos-exec',
  'preset-ethos-review',
  'preset-ethos-verify',
]

interface Launch {
  command: string
  prefix: string[]
  label: string
}

interface Counts {
  skills: number
  commands: number
}

/** `DSH_HOME` may only point under the OS temporary directory. */
function underTemporaryRoot(candidate: string): boolean {
  const roots = [resolve(tmpdir()), realpathSync(tmpdir())]
  let path = resolve(candidate)
  try {
    path = realpathSync(path)
  } catch {
    // A path that does not exist yet is compared textually.
  }
  return roots.some(root => path === root || path.startsWith(`${root}${sep}`))
}

/**
 * Launcher paths derived from `DSH_INSTALL_DIR`.
 *
 * docs/INSTALL.md documents the `$DSH_INSTALL_DIR/lib/bin.js` launcher, and the
 * macOS app keeps `<Resources>/runtime/cli/bin/dsh`. `DSH_INSTALL_DIR` points at
 * the package inside `app.asar`, not at the resources root, so the number of
 * `..` steps differs between installs. Walk the ancestors and let `existsSync`
 * pick the real one instead of baking in a depth. Candidates checked against
 * docs/INSTALL.md and this machine's app bundle.
 */
function installLaunchPaths(installDirectory: string): string[] {
  const paths: string[] = []
  let current = resolve(installDirectory)
  for (let depth = 0; depth < 8; depth += 1) {
    paths.push(join(current, 'runtime/cli/bin/dsh'))
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return paths
}

/** CLI candidates, most specific first. `prefix` holds Node args for a .js CLI. */
function launchCandidates(): Launch[] {
  const candidates: Launch[] = []
  const add = (command: string | undefined, prefix: string[]): void => {
    if (command === undefined || command === '') return
    if (!existsSync(command)) return
    for (const part of prefix) if (!existsSync(part)) return
    candidates.push({ command, prefix, label: [command, ...prefix].join(' ') })
  }

  add(process.env.DSH_CLI, [])
  add('/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh', [])

  const installDirectory = process.env.DSH_INSTALL_DIR
  if (installDirectory !== undefined && installDirectory !== '') {
    for (const candidate of installLaunchPaths(installDirectory)) add(candidate, [])
    const node = process.env.DSH_NODE_EXECUTABLE
    if (node !== undefined && node !== '') add(node, [join(installDirectory, 'lib/bin.js')])
  }

  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    if (directory !== '') add(join(directory, 'dsh'), [])
  }
  return candidates
}

function run(launch: Launch, args: string[], home: string): string {
  return execFileSync(launch.command, [...launch.prefix, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: home, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300_000,
    maxBuffer: 32 * 1024 * 1024,
  })
}

function resolveLaunch(home: string): { launch: Launch | undefined; tried: string[] } {
  const tried: string[] = []
  for (const candidate of launchCandidates()) {
    tried.push(candidate.label)
    try {
      const version = run(candidate, ['--version'], home).trim()
      if (version !== '') return { launch: candidate, tried }
    } catch {
      // A candidate that cannot run is not proof the CLI is missing; try next.
    }
  }
  return { launch: undefined, tried }
}

function firstFilename(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined
  const first: unknown = value[0]
  if (typeof first !== 'object' || first === null || !('filename' in first)) return undefined
  const filename: unknown = first.filename
  return typeof filename === 'string' && filename !== '' ? filename : undefined
}

/**
 * Minimal host context for `apply()`, mirroring `tests/golden.test.ts`: every
 * service `apply` touches is stubbed, and registration calls are counted.
 */
function createContext(counts: Counts): unknown {
  return {
    logger: { info(): void {}, warn(): void {} },
    effect(callback: () => () => void): () => void {
      return callback()
    },
    on(): () => void {
      return () => {}
    },
    get(name: string): unknown {
      if (name === 'workingDirectory') return { get: () => process.cwd() }
      return undefined
    },
    commands: {
      register(): () => void {
        counts.commands += 1
        return () => {}
      },
      find(): undefined {
        return undefined
      },
    },
    skills: {
      register(): () => void {
        counts.skills += 1
        return () => {}
      },
      list(): Promise<unknown[]> {
        return Promise.resolve([])
      },
    },
  }
}

function requireCondition(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

async function main(): Promise<number> {
  const provided = process.env.DSH_HOME ?? ''
  if (provided !== '' && !underTemporaryRoot(provided)) {
    // A real profile home is a configuration error, not a skip: exit 1 keeps
    // `2` meaning "no usable CLI" only.
    console.error(`FAIL DSH_HOME=${provided} is not under ${tmpdir()}; refusing to touch a real profile home (run with DSH_HOME=$(mktemp -d))`)
    return 1
  }

  let home = ''
  let work = ''
  const createdHome = provided === ''
  try {
    if (createdHome) home = mkdtempSync(join(tmpdir(), 'ethos-verify-install-'))
    else home = resolve(provided)
    mkdirSync(home, { recursive: true })
    work = mkdtempSync(join(tmpdir(), 'ethos-verify-pack-'))

    const { launch, tried } = resolveLaunch(home)
    if (launch === undefined) {
      console.error(`SKIP: no working dsh CLI found (tried: ${tried.length === 0 ? '(none)' : tried.join(', ')})`)
      console.error('SKIP: set DSH_CLI, or install the DSH app/DSH_INSTALL_DIR so the CLI and this check exist')
      return 2
    }

    const packedText = execFileSync('npm', ['pack', '--json', '--pack-destination', work], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    const filename = firstFilename(JSON.parse(packedText))
    if (filename === undefined) throw new Error('npm pack produced no tarball filename')
    const tarball = join(work, filename)

    const before = run(launch, ['--profile', PROFILE, '--from-default-profile', 'web', '--dump-config'], home)
    if (/- id: ethos-host/g.test(before)) throw new Error('a fresh web profile already mounts ethos-host')

    run(launch, ['plugin', '--profile', PROFILE, 'add', tarball], home)
    const after = run(launch, ['--profile', PROFILE, '--dump-config'], home)

    const hostRows = [...after.matchAll(/^- id: ethos-host$/gm)].length
    requireCondition(hostRows === 1, `dump-config declares ${hostRows} ethos-host rows, expected 1`)

    const presetIds = [...after.matchAll(/^- id: (preset-ethos(?:-[a-z]+)?)$/gm)].map(match => match[1])
    requireCondition(
      JSON.stringify([...presetIds].sort()) === JSON.stringify([...EXPECTED_PRESETS].sort()),
      `dump-config preset rows are ${presetIds.length === 0 ? '(none)' : presetIds.join(', ')}, expected ${EXPECTED_PRESETS.join(', ')}`,
    )

    const entryMatch = /^- id: ethos-host\n {2}name:\s*(?:>-\s*)?\n?\s*(\S+)$/m.exec(after)
    if (entryMatch === null) throw new Error('dump-config does not bind ethos-host to an entry path')
    const entryUrl = entryMatch[1]
    requireCondition(entryUrl.startsWith('file://'), `ethos-host entry ${entryUrl} is not a file URL`)
    const entryPath = fileURLToPath(entryUrl)
    const profileRoot = join(home, 'profiles', PROFILE)
    requireCondition(entryPath.startsWith(`${profileRoot}${sep}`), `ethos-host entry ${entryPath} is outside ${profileRoot}`)
    requireCondition(existsSync(entryPath), `ethos-host entry ${entryPath} does not exist after plugin add`)

    const counts: Counts = { skills: 0, commands: 0 }
    const ctx = createContext(counts)
    const installed = await import(entryUrl)
    requireCondition(typeof installed.apply === 'function', `installed entry apply is ${typeof installed.apply}`)
    requireCondition(
      JSON.stringify(installed.inject) === '["commands","skills"]',
      `installed entry inject is ${JSON.stringify(installed.inject)}`,
    )
    installed.apply(ctx)

    requireCondition(counts.skills === EXPECTED_SKILLS, `apply registered ${counts.skills} skills, expected ${EXPECTED_SKILLS}`)
    requireCondition(counts.commands === EXPECTED_COMMANDS, `apply registered ${counts.commands} commands, expected ${EXPECTED_COMMANDS}`)

    console.log(
      `OK verify:install: profile=${PROFILE} skills=${counts.skills} commands=${counts.commands} `
      + `presets=${presetIds.length} host=${entryPath}`,
    )
    return 0
  } finally {
    if (work !== '') rmSync(work, { recursive: true, force: true })
    if (createdHome && home !== '') rmSync(home, { recursive: true, force: true })
  }
}

main()
  .then(code => {
    process.exitCode = code
  })
  .catch(error => {
    console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
