#!/usr/bin/env node
/**
 * Local install verification, optional by design.
 *
 * A profile can list `ethos-host` while the row registers nothing; that is the
 * failure 0.1.4 and 0.1.5 shipped. This script runs the real `dsh plugin add`
 * path against a throwaway `DSH_HOME`, reads the mounted entry out of
 * `--dump-config`, then loads that installed file and counts what `apply()`
 * registers: 14 skills and 8 commands.
 *
 * Counting rows cannot see a preset whose composition never starts: the
 * declaration survives `--dump-config` and `apply()` still counts the skills.
 * The script therefore also boots the same throwaway profile with a probe
 * plugin mounted in its host layer, then asserts every preset composes (6 ethos
 * presets among 11 profile presets), the `ethos` composition keeps its 28 rows
 * and its document tool, no revision leaks a service, and the live skills
 * registry exposes the 14 packaged `ethos-*` skills — so a host row that only
 * applies in a fake context cannot pass either. A preset that never starts can
 * never be reported as a pass.
 *
 * It is not part of any CI gate because CI does not install the DSH CLI. Exit
 * codes: 0 verified, 1 failed, 2 skipped. A skip prints `SKIP: <reason>` and is
 * never reported as a pass, so this can never turn green silently. Every write
 * stays under `os.tmpdir()`; a `DSH_HOME` outside it is refused before use.
 */

import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PROFILE = 'ethos-verify'
const EXPECTED_SKILLS = 14
const EXPECTED_COMMANDS = 8
const EXPECTED_PRESETS = [
  'preset-ethos',
  'preset-ethos-explore',
  'preset-ethos-plan',
  'preset-ethos-exec',
  'preset-ethos-review',
  'preset-ethos-verify',
]
/** The web template ships five presets; the bundle adds the six ethos presets. */
const EXPECTED_PROFILE_PRESETS = 11
/** Flattened plugin rows the `ethos` composition declares (group children included). */
const EXPECTED_ETHOS_ROWS = 28
const PROBE_TIMEOUT_MS = 90_000
const PROBE_POLL_MS = 500
const PROBE_EXIT_GRACE_MS = 5_000
const STDERR_TAIL_LINES = 40

interface Launch {
  command: string
  prefix: string[]
  label: string
}

interface Counts {
  skills: number
  commands: number
}

/** One preset row of the probe report, narrowed to what this check reads. */
interface ProbePreset {
  id: string
  broken: unknown
  rowCount: number
}

/** One retained composition of the probe report, with modules reduced to names. */
interface ProbeInspection {
  id: string
  modules: string[]
  leakedServices: unknown[]
}

interface ProbeReport {
  presets: ProbePreset[]
  inspections: ProbeInspection[]
  skills: string[]
}

interface ProbeOutcome {
  presets: number
  ethosRows: number
  skills: number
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

/**
 * Patch entry that mounts the probe in the throwaway profile's host layer.
 *
 * `insert` appends a row to the Loader tree the profile already builds; the
 * relative name resolves against the profile directory, beside `probe/`.
 */
const PROBE_PATCH_BLOCK = "- insert:\n    - id: preset-probe\n      name: './probe/index.mjs'"

/**
 * ESM probe mounted into the throwaway profile.
 *
 * The CLI cannot tell a preset that starts from one whose rows never activate:
 * both leave the same declaration rows in `--dump-config`. The probe asks the
 * live `agentPresets` registry what every preset actually composed, writes one
 * JSON report, and exits the web process so the script can read the report.
 */
const PROBE_MODULE = `import fs from 'node:fs'
export const name = 'ethos-preset-probe'
export const inject = ['agentPresets', 'skills']
export function apply(ctx) {
  setTimeout(() => {
    Promise.resolve()
      .then(() => ctx.agentPresets.compositionInventory())
      .then((presets) => Promise.resolve(ctx.agentPresets.inspectCompositions()).then((inspections) => ({ presets, inspections })))
      .then((report) => Promise.resolve(ctx.skills.list({})).then((skills) => ({
        presets: report.presets,
        inspections: report.inspections,
        skills: skills.map((skill) => skill.name),
      })))
      .then((report) => {
        fs.writeFileSync(process.env.PROBE_OUT, JSON.stringify(report))
        setTimeout(() => process.exit(0), 300)
      })
      .catch((error) => {
        fs.writeFileSync(process.env.PROBE_OUT, JSON.stringify({ error: String(error && error.message ? error.message : error) }))
        setTimeout(() => process.exit(1), 300)
      })
  }, 8000)
}
`

/**
 * Mount the probe in the profile's own patch layer.
 *
 * The fresh template is comments and one `[]` line, so replacing that line
 * keeps the file valid YAML; a profile that already carries rows gets the
 * insert appended instead, because only the pristine template has `[]`.
 */
function installProbe(profileRoot: string): void {
  const probeDirectory = join(profileRoot, 'probe')
  mkdirSync(probeDirectory, { recursive: true })
  writeFileSync(join(probeDirectory, 'index.mjs'), PROBE_MODULE)
  const patchPath = join(profileRoot, 'cordis.patch.yml')
  const patch = readFileSync(patchPath, 'utf8')
  const lines = patch.split('\n')
  const emptyIndex = lines.indexOf('[]')
  if (emptyIndex !== -1) {
    lines[emptyIndex] = PROBE_PATCH_BLOCK
    writeFileSync(patchPath, lines.join('\n'))
    return
  }
  const separator = patch === '' || patch.endsWith('\n') ? '' : '\n'
  writeFileSync(patchPath, `${patch}${separator}${PROBE_PATCH_BLOCK}\n`)
}

/** Narrow a decoded JSON value to an object with string keys. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} is not an array`)
  return value
}

function parseProbePreset(value: unknown, index: number): ProbePreset {
  if (!isRecord(value)) throw new Error(`preset probe preset ${index} is not an object`)
  const id = value.id
  if (typeof id !== 'string' || id === '') throw new Error(`preset probe preset ${index} has no id`)
  const rows = readArray(value.rows, `preset ${id} rows`)
  return { id, broken: value.broken, rowCount: rows.length }
}

function parseProbeInspection(value: unknown, index: number): ProbeInspection {
  if (!isRecord(value)) throw new Error(`preset probe inspection ${index} is not an object`)
  const id = value.id
  if (typeof id !== 'string' || id === '') throw new Error(`preset probe inspection ${index} has no id`)
  const modules = readArray(value.modules, `inspection ${id} modules`).map((module, moduleIndex) => {
    if (!isRecord(module)) throw new Error(`inspection ${id} module ${moduleIndex} is not an object`)
    const moduleName = module.moduleName
    if (typeof moduleName !== 'string' || moduleName === '') {
      throw new Error(`inspection ${id} module ${moduleIndex} has no moduleName`)
    }
    return moduleName
  })
  const leakedServices = readArray(value.leakedServices, `inspection ${id} leakedServices`)
  return { id, modules, leakedServices }
}

function parseProbeReport(text: string): ProbeReport {
  const parsed: unknown = JSON.parse(text)
  if (!isRecord(parsed)) throw new Error('preset probe report is not a JSON object')
  if ('error' in parsed) throw new Error(`preset probe failed: ${String(parsed.error)}`)
  const skills = readArray(parsed.skills, 'preset probe report skills').map((name, index) => {
    if (typeof name !== 'string' || name === '') throw new Error(`preset probe skill ${index} is not a name`)
    return name
  })
  return {
    presets: readArray(parsed.presets, 'preset probe report presets').map(parseProbePreset),
    inspections: readArray(parsed.inspections, 'preset probe report inspections').map(parseProbeInspection),
    skills,
  }
}

/**
 * Assert the probe report proves every preset composed.
 *
 * `broken` is the regression gate: a composition whose row never starts stays
 * on the roster with a diagnostic, and that diagnostic is the only local
 * evidence that the install is dead. The row count and the document-tool
 * assertion catch the silently lost row that leaves `broken` empty.
 */
function verifyProbeReport(text: string): ProbeOutcome {
  const report = parseProbeReport(text)
  for (const preset of report.presets) {
    if (preset.broken) throw new Error(`preset ${preset.id} did not start: ${String(preset.broken)}`)
  }
  const ids = report.presets.map(preset => preset.id)
  const expectedIds = EXPECTED_PRESETS.map(id => id.replace(/^preset-/, ''))
  const missing = expectedIds.filter(id => !ids.includes(id))
  if (missing.length > 0) throw new Error(`preset probe is missing presets: ${missing.join(', ')} (saw ${ids.join(', ')})`)
  if (report.presets.length !== EXPECTED_PROFILE_PRESETS) {
    throw new Error(`preset probe saw ${report.presets.length} presets, expected ${EXPECTED_PROFILE_PRESETS}`)
  }
  const ethos = report.presets.find(preset => preset.id === 'ethos')
  if (ethos === undefined) throw new Error('preset probe saw no ethos preset')
  if (ethos.rowCount !== EXPECTED_ETHOS_ROWS) {
    throw new Error(`ethos composition has ${ethos.rowCount} rows, expected ${EXPECTED_ETHOS_ROWS}`)
  }
  const inspection = report.inspections.find(entry => entry.id === 'ethos')
  if (inspection === undefined) throw new Error('preset probe inspected no ethos composition')
  if (!inspection.modules.includes('@deepseek-ai/dsh-tool-document')) {
    throw new Error(`ethos composition modules do not include @deepseek-ai/dsh-tool-document: ${inspection.modules.join(', ')}`)
  }
  for (const entry of report.inspections) {
    if (entry.leakedServices.length !== 0) {
      throw new Error(`preset ${entry.id} leaked services: ${entry.leakedServices.map(String).join(', ')}`)
    }
  }
  const liveSkills = report.skills.filter(name => name.startsWith('ethos-'))
  if (liveSkills.length !== EXPECTED_SKILLS) {
    throw new Error(`live skills registry exposes ${liveSkills.length} ethos-* skills, expected ${EXPECTED_SKILLS}`)
  }
  return { presets: report.presets.length, ethosRows: ethos.rowCount, skills: liveSkills.length }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, milliseconds)
  })
}

function childExited(child: ReturnType<typeof spawn>): boolean {
  return child.exitCode !== null || child.signalCode !== null
}

/** Resolve true when the child closes within the deadline, false on timeout. */
function waitForClose(closed: Promise<void>, timeoutMs: number): Promise<boolean> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), timeoutMs)
    void closed.then(() => {
      clearTimeout(timer)
      resolve(true)
    })
  })
}

/**
 * Stop the child and never return while it is still running.
 *
 * The graceful path sends `SIGTERM` and escalates after the grace period; the
 * forced path sends `SIGKILL` at once. Both await the close event so the script
 * cannot leave a profile server behind.
 */
async function stopChild(child: ReturnType<typeof spawn>, closed: Promise<void>, force: boolean): Promise<void> {
  if (childExited(child)) {
    await closed
    return
  }
  if (!force) {
    child.kill('SIGTERM')
    if (await waitForClose(closed, PROBE_EXIT_GRACE_MS)) return
  }
  child.kill('SIGKILL')
  await closed
}

function stderrTail(lines: string[], remainder: string): string {
  const tail = [...lines]
  if (remainder !== '') tail.push(remainder)
  return tail.length === 0 ? '(no stderr output)' : tail.join('\n')
}

/**
 * Boot the throwaway profile long enough for the probe to report.
 *
 * The web app stays up by design, so success means "the report exists": send
 * `SIGTERM`, escalate to `SIGKILL` after the grace period, and always await the
 * close event. A missing report is a failure, never a pass; the captured stderr
 * tail explains a boot that died or hung.
 */
async function bootProbe(launch: Launch, home: string, reportPath: string): Promise<void> {
  const child = spawn(launch.command, [...launch.prefix, '--profile', PROFILE, '--port', '0', '--no-open'], {
    env: { ...process.env, DSH_HOME: home, PROBE_OUT: reportPath, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const stderrLines: string[] = []
  let stderrRemainder = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk: string) => {
    stderrRemainder += chunk
    const lines = stderrRemainder.split('\n')
    stderrRemainder = lines.pop() ?? ''
    for (const line of lines) {
      stderrLines.push(line)
      if (stderrLines.length > STDERR_TAIL_LINES) stderrLines.shift()
    }
  })
  child.stdout.resume()
  const closed = new Promise<void>(resolve => {
    child.once('error', () => resolve())
    child.once('close', () => resolve())
  })

  const deadline = Date.now() + PROBE_TIMEOUT_MS
  let reported = false
  while (Date.now() < deadline) {
    if (existsSync(reportPath)) {
      reported = true
      break
    }
    if (childExited(child)) break
    await delay(PROBE_POLL_MS)
  }
  if (!reported && existsSync(reportPath)) reported = true

  try {
    if (!reported) {
      const outcome = childExited(child)
        ? 'the dsh process exited before writing it'
        : `timed out after ${PROBE_TIMEOUT_MS / 1000}s`
      throw new Error(`preset probe wrote no report (${outcome}); stderr tail:\n${stderrTail(stderrLines, stderrRemainder)}`)
    }
  } finally {
    await stopChild(child, closed, !reported)
  }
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

    // Composition probe. Row counts cannot tell a preset that starts from one
    // whose rows never activate: the declaration survives `--dump-config` and
    // `apply()` still registers the skills. Boot the same throwaway profile
    // with a probe plugin mounted in its host layer and read what the live
    // agentPresets registry composed, so a dead preset can never pass.
    installProbe(profileRoot)
    const probeReport = join(work, 'preset-probe-report.json')
    await bootProbe(launch, home, probeReport)
    requireCondition(existsSync(probeReport), `preset probe report ${probeReport} does not exist`)
    const probe = verifyProbeReport(readFileSync(probeReport, 'utf8'))

    console.log(
      `OK verify:install: profile=${PROFILE} skills=${counts.skills} commands=${counts.commands} `
      + `presets=${presetIds.length} probe=ok probePresets=${probe.presets} ethosRows=${probe.ethosRows} `
      + `probeSkills=${probe.skills} host=${entryPath}`,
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
