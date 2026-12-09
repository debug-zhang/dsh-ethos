/**
 * `/ethos doctor`: a small, honest health check.
 *
 * It reports what it can observe from the live services and the filesystem.
 * A missing optional capability is a WARN, not a failure; a missing preset or
 * skill registration is a FAIL because the bundle would be half-installed.
 */

import { accessSync, constants, existsSync, readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

import type { AgentPresetsService, AgentRef, HostContext, ServiceResolver } from '../types/dsh.ts'
import { describeError } from './errors.ts'
import { loadSkillDefinitions } from './skills.ts'
import { SCAFFOLD_FILES } from './state.ts'
import type { StateService } from './state.ts'

/** A session state file untouched for longer than this is reported as stale. */
const STALE_SESSION_MS = 7 * 24 * 60 * 60 * 1000

interface PersistedSession {
  mode?: unknown
  updatedAt?: unknown
}

function isPersistedSession(value: unknown): value is PersistedSession {
  return value !== null && typeof value === 'object'
}

/**
 * Count non-idle session files older than a week.
 *
 * A missing `state/` directory is `0`, not an error: a workspace that never ran
 * a mode has no sessions, and reporting that as unmeasurable made every first
 * run look suspicious. A directory that exists but cannot be listed is `null`,
 * because an unmeasurable count must never render as zero.
 * Reporting only; never deletes.
 */
function countStaleSessions(stateDirectory: string, now: number): number | null {
  if (!existsSync(stateDirectory)) return 0
  let names: string[]
  try {
    names = readdirSync(stateDirectory)
  } catch {
    return null
  }

  let stale = 0
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      const parsed: unknown = JSON.parse(readFileSync(join(stateDirectory, name), 'utf8'))
      if (!isPersistedSession(parsed)) continue
      if (typeof parsed.mode !== 'string' || parsed.mode === 'idle') continue
      if (typeof parsed.updatedAt !== 'number') continue
      if (now - parsed.updatedAt > STALE_SESSION_MS) stale += 1
    } catch {
      // A malformed session file is not evidence of abandoned work.
    }
  }
  return stale
}

export const EXPECTED_PRESETS: readonly string[] = Object.freeze([
  'ethos',
  'ethos-explore',
  'ethos-plan',
  'ethos-exec',
  'ethos-review',
  'ethos-verify',
])

export const EXPECTED_COMMANDS: readonly string[] = Object.freeze([
  'ethos',
  'ethos-setup',
  'ethos-plan',
  'ethos-execute',
  'ethos-swarm',
  'ethos-autopilot',
  'ethos-remember',
  'ethos-review',
  'ethos-cancel',
])

/** Module rows the swarm lanes depend on: the worker tool and its messaging. */
const SUBAGENT_MODULE = '@deepseek-ai/dsh-tool-subagent'
const SUBAGENT_CONTROL_MODULE = '@deepseek-ai/dsh-tool-subagent-control'

/** Child presets a swarm lane runs under; the main `ethos` preset is checked apart. */
const SWARM_LANE_PRESETS: readonly string[] = Object.freeze(
  EXPECTED_PRESETS.filter(id => id !== 'ethos'),
)

/** Composition inventory element, derived from the optional host method. */
type CompositionInventory = Awaited<
  ReturnType<NonNullable<AgentPresetsService['compositionInventory']>>
>
type PresetComposition = CompositionInventory[number]

/** Verdict of the composition audit; only `FAIL` blocks a command. */
export interface SwarmCompositionAudit {
  status: 'PASS' | 'WARN' | 'FAIL'
  detail: string
}

/**
 * A composition is readable only when the inventory returned actual rows.
 *
 * `broken` and an empty row list both mean "not readable", not "missing rows":
 * an unreadable inventory must never be reported as a missing module.
 */
function readableComposition(
  composition: PresetComposition | undefined,
): composition is PresetComposition {
  return composition !== undefined
    && composition.broken === undefined
    && Array.isArray(composition.rows)
    && composition.rows.length > 0
}

/** One enabled row is enough; a duplicate disabled row must not mask it. */
function hasEnabledModule(composition: PresetComposition, moduleName: string): boolean {
  return composition.rows.some(row => row.moduleName === moduleName && row.enabled !== false)
}

/** Whether any row names this module, enabled or not: the positive signal for a renamed-row check. */
function hasModule(composition: PresetComposition, moduleName: string): boolean {
  return composition.rows.some(row => row.moduleName === moduleName)
}

/**
 * Audit the swarm lane composition through the host preset inventory.
 *
 * The probe is deliberately fail-open. Only one finding is a hard failure: the
 * main `ethos` preset is readable and has a `tool-subagent` row that is
 * disabled, because then a lane worker cannot be spawned. A missing row is a
 * warning, not a failure: a renamed or differently flattened row cannot be
 * distinguished from an absent one, and refusing a valid session is worse than
 * deferring to the lane handshake. Everything the host cannot observe (no
 * inventory, a `broken` composition, an empty row list) and every child-preset
 * messaging gap is also a warning.
 */
export async function auditSwarmComposition(ctx: ServiceResolver): Promise<SwarmCompositionAudit> {
  let inventory: CompositionInventory = []
  try {
    const presets = ctx.get('agentPresets')
    if (presets === undefined || presets.compositionInventory === undefined) {
      return { status: 'WARN', detail: 'composition inventory unavailable' }
    }
    inventory = await presets.compositionInventory()
  } catch {
    // A host that throws is a host that cannot be observed, not a broken bundle.
    return { status: 'WARN', detail: 'composition inventory unavailable' }
  }
  if (!Array.isArray(inventory)) {
    return { status: 'WARN', detail: 'composition inventory unavailable' }
  }

  const ethos = inventory.find(composition => composition.id === 'ethos')
  if (!readableComposition(ethos)) {
    return { status: 'WARN', detail: 'ethos composition unreadable' }
  }
  if (!hasModule(ethos, SUBAGENT_MODULE)) {
    return { status: 'WARN', detail: 'ethos composition has no tool-subagent row; cannot verify (unknown naming)' }
  }
  if (!hasEnabledModule(ethos, SUBAGENT_MODULE)) {
    return { status: 'FAIL', detail: 'ethos preset has a disabled tool-subagent row' }
  }

  const missing: string[] = []
  for (const preset of SWARM_LANE_PRESETS) {
    const composition = inventory.find(entry => entry.id === preset)
    if (!readableComposition(composition)) {
      return {
        status: 'WARN',
        detail: `${preset} composition unreadable; the lane handshake is the final check`,
      }
    }
    if (!hasEnabledModule(composition, SUBAGENT_CONTROL_MODULE)) missing.push(preset)
  }
  if (missing.length > 0) {
    return {
      status: 'WARN',
      detail: `${missing.join(', ')} missing tool-subagent-control; the lane handshake is the final check`,
    }
  }
  return { status: 'PASS', detail: `${SWARM_LANE_PRESETS.length} child presets have messaging` }
}

/** Lines plus the overall verdict rendered by `/ethos doctor`. */
export interface DoctorReport {
  lines: string[]
  ok: boolean
}

export async function runDoctor(
  ctx: HostContext,
  state: StateService,
  agent: AgentRef,
  skillsRoot?: string,
): Promise<DoctorReport> {
  const lines: string[] = []
  const add = (status: string, label: string, detail = ''): void => {
    lines.push(`${status.padEnd(4)} ${label}${detail === '' ? '' : `: ${detail}`}`)
  }

  let version = 'unknown'
  try {
    const installDirectory = process.env.DSH_INSTALL_DIR
    if (installDirectory !== undefined) {
      const manifest = JSON.parse(readFileSync(join(installDirectory, 'package.json'), 'utf8')) as { version?: string }
      version = manifest.version ?? 'unknown'
    }
  } catch {
    // Keep the unknown marker.
  }
  add(version === 'unknown' ? 'WARN' : 'PASS', 'DSH version', version)

  try {
    const presets = await ctx.get('agentPresets')?.list()
    const ids = new Set((presets ?? []).map(preset => preset.id))
    const missing = EXPECTED_PRESETS.filter(id => !ids.has(id))
    add(
      missing.length === 0 ? 'PASS' : 'FAIL',
      `presets (${EXPECTED_PRESETS.length})`,
      missing.length === 0 ? `${ids.size} available` : `missing ${missing.join(', ')}`,
    )
  } catch (error) {
    add('WARN', 'presets', describeError(error))
  }

  // A composition WARN is honesty about what the host can observe; only a
  // readable main preset without the worker tool is a hard failure.
  const swarmLanes = await auditSwarmComposition(ctx)
  add(swarmLanes.status, 'swarm lanes', swarmLanes.detail)

  try {
    const layout = state.paths(agent)
    const skills = await ctx.skills.list({ cwd: layout.workspace })
    const registered = new Set(
      skills.filter(skill => skill.name.startsWith('ethos-')).map(skill => skill.name),
    )
    const shipped = loadSkillDefinitions(skillsRoot)
    if (shipped.error !== undefined) {
      add('FAIL', 'ethos skills', describeError(shipped.error))
    } else {
      // Reconcile by name, not by count: one skipped malformed skill plus one
      // extra project skill would keep a count check green while a workflow is
      // actually missing from the registry. A skipped skill must also fail the
      // row outright: otherwise the skipped definition shrinks the expected set
      // and the remaining registry compares equal to it.
      const shippedNames = shipped.definitions.map(definition => definition.name)
      const missing = shippedNames.filter(name => !registered.has(name))
      const extra = [...registered].filter(name => !shippedNames.includes(name)).sort()
      if (shipped.invalid.length > 0) {
        const details = [`invalid ${shipped.invalid.join('; ')}`]
        if (missing.length > 0) details.push(`missing ${missing.join(', ')}`)
        if (extra.length > 0) details.push(`unexpected ${extra.join(', ')}`)
        add('FAIL', 'ethos skills', details.join('; '))
      } else if (shippedNames.length === 0) {
        add('FAIL', 'ethos skills', 'no skill definitions found')
      } else if (missing.length === 0 && extra.length === 0) {
        add('PASS', 'ethos skills', `shipped ${shippedNames.length}, all registered`)
      } else {
        const details: string[] = []
        if (missing.length > 0) details.push(`missing ${missing.join(', ')}`)
        if (extra.length > 0) details.push(`unexpected ${extra.join(', ')}`)
        add('FAIL', 'ethos skills', details.join('; '))
      }
    }
  } catch (error) {
    add('WARN', 'ethos skills', describeError(error))
  }

  try {
    const missing = EXPECTED_COMMANDS.filter(name => ctx.commands.find(agent, name) === undefined)
    add(
      missing.length === 0 ? 'PASS' : 'FAIL',
      `ethos commands (${EXPECTED_COMMANDS.length})`,
      missing.length === 0 ? 'all registered' : `missing ${missing.join(', ')}`,
    )
  } catch (error) {
    add('WARN', 'ethos commands', describeError(error))
  }

  // Sample the scaffold contract before ensureScaffold can repair it, or this row is always green.
  const scaffoldPaths = state.paths(agent)
  const missingArtifacts = SCAFFOLD_FILES.filter(file => !existsSync(join(scaffoldPaths.root, file)))
  const staleSessions = countStaleSessions(scaffoldPaths.stateDirectory, Date.now())

  let layout: ReturnType<StateService['ensureScaffold']> | null = null
  try {
    layout = state.ensureScaffold(agent)
    accessSync(layout.root, constants.W_OK)
    add('PASS', '.ethos writable', layout.root)
  } catch (error) {
    add('FAIL', '.ethos writable', describeError(error))
  }

  add(
    staleSessions === 0 ? 'PASS' : 'WARN',
    'stale sessions',
    staleSessions === null ? 'unreadable' : `${staleSessions} older than 7d`,
  )
  add(
    missingArtifacts.length === 0 ? 'PASS' : 'WARN',
    'artifact contract',
    missingArtifacts.length === 0
      ? `${SCAFFOLD_FILES.length} files present`
      : `missing ${missingArtifacts.join(', ')}`,
  )

  const workspace = layout?.workspace ?? state.paths(agent).workspace
  add(
    existsSync(join(workspace, '.git')) ? 'PASS' : 'WARN',
    'git repository',
    existsSync(join(workspace, '.git')) ? workspace : 'not found (optional)',
  )

  try {
    execFileSync('gh', ['--version'], { stdio: 'ignore' })
    add('PASS', 'gh CLI', 'available')
  } catch {
    add('WARN', 'gh CLI', 'not found (optional, needed for ethos-pr)')
  }

  const failed = lines.some(line => line.startsWith('FAIL'))
  return { lines, ok: !failed }
}
