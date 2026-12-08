/**
 * Per-session DSH Ethos state.
 *
 * `.ethos/` is a project artifact directory, not a second session log:
 * goals, plan mode, and Team mode stay owned by DSH; this service only records
 * the Ethos mode/phase/task that the human commands and the prompt context
 * need, plus the artifact paths that skills read and write.
 */

import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

import type { AgentRef, EthosConfig, GoalHandle, ServiceResolver } from '../types/dsh.ts'
import { resolveService } from './services.ts'

const STATE_VERSION = 1
const SAFE_SESSION = /[^A-Za-z0-9_-]/g

/**
 * Directories `/ethos-setup` guarantees under the artifact root.
 *
 * Exported so tests, `/ethos doctor`, and the repository check share one list
 * instead of re-declaring it in prose that drifts.
 */
export const SCAFFOLD_DIRECTORIES: readonly string[] = Object.freeze([
  'state',
  'plans',
  'handoffs',
  'specs',
  'verification',
  'research',
  'wiki',
])

/**
 * Skeleton files `/ethos-setup` guarantees under the artifact root.
 *
 * `memory.md` and `wiki/` are meant to be committed; `notepad.md` is local and
 * stays ignored by the scaffold `.gitignore`. Exported so `/ethos doctor` and
 * the tests read the same contract instead of hard-coding names.
 */
export const SCAFFOLD_FILES: readonly string[] = Object.freeze([
  'memory.md',
  'notepad.md',
  'wiki/index.md',
])

/** Initial contents for `SCAFFOLD_FILES`, written only while the file is absent. */
const SCAFFOLD_CONTENT: Readonly<Record<string, string>> = Object.freeze({
  'memory.md': [
    '# Project memory',
    '',
    'Durable decisions, conventions, and context a future session would otherwise',
    'have to rediscover. Keep working notes in `notepad.md` and reusable',
    'knowledge in `wiki/`.',
    '',
  ].join('\n'),
  'notepad.md': [
    '# Notepad',
    '',
    'Working notes and open threads for the current effort. This file is local',
    '(git-ignored); promote anything durable to `memory.md` or a page under',
    '`wiki/`.',
    '',
  ].join('\n'),
  'wiki/index.md': [
    '# Wiki',
    '',
    'Reusable project knowledge. One page per topic under `wiki/`; link it from',
    'this index so a later session can find it.',
    '',
  ].join('\n'),
})

/**
 * The loop this Session's command plane armed.
 *
 * `mode` is "what is this Session doing now", so any command may overwrite it.
 * This record is the durable fact behind the "one primary loop authority per
 * Session" invariant: only the loop commands write it, pass commands never
 * touch it, and `/ethos-cancel` clears the whole state file that holds it.
 */
export interface LoopAuthority {
  /** The command that armed the loop; only a known loop mode is recognised. */
  mode: string
  /** The task text that command carried. Diagnostic only; no reader renders it. */
  task: string | null
  /** Epoch milliseconds when the loop was armed. Diagnostic only. */
  since: number
}

/** Persisted session state. Unknown keys survive a round trip unchanged. */
export interface EthosState {
  version: number
  sessionId: string
  mode: string
  phase: string | null
  task: string | null
  goalId: string | null
  loopAuthority: LoopAuthority | null
  startedAt: number | null
  updatedAt: number | null
  notes: string[]
  [extra: string]: unknown
}

/** Partial state update accepted by `write`. */
export type StatePatch = Partial<EthosState>

/** Resolved artifact paths for one session. */
export interface Layout {
  workspace: string
  root: string
  stateDirectory: string
  statePath: string
  sessionId: string
}

/** Layout plus the paths `ensureScaffold` actually created. */
export interface ScaffoldLayout extends Layout {
  created: string[]
}

/** The goal summary rendered by `/ethos` and the prompt context. */
export interface GoalView {
  id: string
  phase: string
  roundsStarted: number
  maxGoalRounds: number
  objective: string
}

/** Combined view used by `/ethos` and the prompt context. */
export interface StatusView extends EthosState {
  goal: GoalView | null
  planActive: boolean
  teamActive: boolean
  workspace: string
  root: string
  statePath: string
}

/** Public surface of the state service. */
export interface StateService {
  paths(agent: AgentRef): Layout
  read(agent: AgentRef): EthosState
  write(agent: AgentRef, patch?: StatePatch): EthosState
  clear(agent: AgentRef): EthosState
  ensureScaffold(agent: AgentRef): ScaffoldLayout
  describe(agent: AgentRef): string
  status(agent: AgentRef): StatusView
  goalOf(agent: AgentRef): GoalHandle | null | undefined
  planOf(agent: AgentRef): { active?: boolean } | null | undefined
  teamOf(agent: AgentRef): boolean | undefined
  defaults(agent: AgentRef): EthosState
}

function safeSessionId(agent: AgentRef | undefined): string {
  const raw = String(agent?.session?.id ?? 'unknown')
  return raw.replace(SAFE_SESSION, '_') || 'unknown'
}

function workspaceRoot(ctx: ServiceResolver, agent: AgentRef): string {
  try {
    const workingDirectory = ctx.get('workingDirectory')
    if (workingDirectory !== undefined) {
      const directory = workingDirectory.get(agent.session)
      if (typeof directory === 'string' && directory !== '') return directory
    }
  } catch {
    // Fall through to the session header; a missing service is not fatal.
  }
  const cwd = agent?.session?.header?.cwd
  return typeof cwd === 'string' && cwd !== '' ? cwd : process.cwd()
}

function truncate(text: unknown, limit = 120): string {
  const value = String(text ?? '')
  return value.length <= limit ? value : `${value.slice(0, limit - 1)}…`
}

export function createStateService(ctx: ServiceResolver, config: EthosConfig = {}): StateService {
  const configuredRoot = typeof config.root === 'string' && config.root !== '' ? config.root : undefined

  function paths(agent: AgentRef): Layout {
    const workspace = workspaceRoot(ctx, agent)
    const override = process.env.ETHOS_STATE_DIR ?? configuredRoot
    const root = override === undefined
      ? join(workspace, '.ethos')
      : isAbsolute(override)
        ? override
        : resolve(workspace, override)
    const sessionId = safeSessionId(agent)
    return {
      workspace,
      root,
      stateDirectory: join(root, 'state'),
      statePath: join(root, 'state', `${sessionId}.json`),
      sessionId,
    }
  }

  function defaults(agent: AgentRef): EthosState {
    return {
      version: STATE_VERSION,
      sessionId: safeSessionId(agent),
      mode: 'idle',
      phase: null,
      task: null,
      goalId: null,
      loopAuthority: null,
      startedAt: null,
      updatedAt: null,
      notes: [],
    }
  }

  function read(agent: AgentRef): EthosState {
    const { statePath } = paths(agent)
    try {
      const parsed: unknown = JSON.parse(readFileSync(statePath, 'utf8'))
      if (parsed !== null && typeof parsed === 'object' && (parsed as { version?: unknown }).version === STATE_VERSION) {
        return { ...defaults(agent), ...(parsed as StatePatch) }
      }
    } catch {
      // Missing or malformed state is treated as idle; the next write repairs it.
    }
    return defaults(agent)
  }

  function write(agent: AgentRef, patch: StatePatch = {}): EthosState {
    const current = read(agent)
    const now = Date.now()
    const next: EthosState = {
      ...current,
      ...patch,
      version: STATE_VERSION,
      sessionId: safeSessionId(agent),
      updatedAt: now,
    }
    if (next.startedAt === null && next.mode !== 'idle') next.startedAt = now
    if (next.mode === 'idle') {
      next.phase = null
      next.task = null
      next.goalId = null
      next.startedAt = null
    }

    const { statePath } = paths(agent)
    mkdirSync(dirname(statePath), { recursive: true })
    const temporary = `${statePath}.${process.pid}.tmp`
    writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    renameSync(temporary, statePath)
    return next
  }

  function clear(agent: AgentRef): EthosState {
    const { statePath } = paths(agent)
    try {
      unlinkSync(statePath)
    } catch {
      // Already clear.
    }
    return defaults(agent)
  }

  function ensureScaffold(agent: AgentRef): ScaffoldLayout {
    const layout = paths(agent)
    const created: string[] = []
    for (const directory of [
      layout.root,
      ...SCAFFOLD_DIRECTORIES.map(name => join(layout.root, name)),
    ]) {
      if (!existsSync(directory)) {
        mkdirSync(directory, { recursive: true })
        created.push(directory)
      }
    }

    for (const file of SCAFFOLD_FILES) {
      const filePath = join(layout.root, file)
      if (!existsSync(filePath)) {
        writeFileSync(filePath, SCAFFOLD_CONTENT[file], 'utf8')
        created.push(filePath)
      }
    }

    const ignorePath = join(layout.root, '.gitignore')
    if (!existsSync(ignorePath)) {
      writeFileSync(ignorePath, [
        'state/',
        'plans/',
        'handoffs/',
        'verification/',
        'research/',
        'notepad.md',
        'config.json',
        '',
      ].join('\n'), 'utf8')
      created.push(ignorePath)
    }

    const configPath = join(layout.root, 'config.json')
    if (!existsSync(configPath)) {
      writeFileSync(configPath, `${JSON.stringify({
        version: STATE_VERSION,
        createdAt: new Date().toISOString(),
        note: 'dsh-ethos project artifacts. Commit memory.md, wiki/, and specs/; keep runtime state, plans, handoffs, verification, research, and config local.',
      }, null, 2)}\n`, 'utf8')
      created.push(configPath)
    }

    accessSync(layout.root, constants.W_OK)
    return { ...layout, created }
  }

  function goalOf(agent: AgentRef): GoalHandle | null | undefined {
    try {
      return resolveService(ctx, agent, 'goals')?.get(agent)
    } catch {
      return undefined
    }
  }

  function planOf(agent: AgentRef): { active?: boolean } | null | undefined {
    try {
      return resolveService(ctx, agent, 'planMode')?.get(agent)
    } catch {
      return undefined
    }
  }

  function teamOf(agent: AgentRef): boolean | undefined {
    try {
      return resolveService(ctx, agent, 'agentTeams')?.isEnabled(agent)
    } catch {
      return undefined
    }
  }

  function status(agent: AgentRef): StatusView {
    const state = read(agent)
    const goal = goalOf(agent)
    const plan = planOf(agent)
    const team = teamOf(agent)
    const layout = paths(agent)
    return {
      ...state,
      goal: goal === undefined || goal === null ? null : {
        id: goal.id,
        phase: goal.phase,
        roundsStarted: goal.roundsStarted,
        maxGoalRounds: goal.maxGoalRounds,
        objective: truncate(goal.objective, 160),
      },
      planActive: plan?.active === true,
      teamActive: team === true,
      workspace: layout.workspace,
      root: layout.root,
      statePath: layout.statePath,
    }
  }

  function describe(agent: AgentRef): string {
    const current = status(agent)
    const goal = current.goal === null
      ? 'none'
      : `${current.goal.phase} ${current.goal.roundsStarted}/${current.goal.maxGoalRounds}`
    const task = current.task === null ? '' : ` task="${truncate(current.task, 100)}"`
    return [
      `DSH Ethos | mode=${current.mode}${current.phase === null ? '' : ` phase=${current.phase}`}${task}`,
      `goal=${goal} plan=${current.planActive ? 'on' : 'off'} team=${current.teamActive ? 'on' : 'off'}`,
      `artifacts=${current.root}/ state=${current.statePath}`,
    ].join('\n')
  }

  return {
    paths,
    read,
    write,
    clear,
    ensureScaffold,
    describe,
    status,
    goalOf,
    planOf,
    teamOf,
    defaults,
  }
}
