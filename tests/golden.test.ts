/**
 * Golden assertions for user-visible and byte-level behaviour.
 *
 * These strings are contracts: commands, prompt context, and the `.ethos`
 * scaffold are rendered to humans and stored on disk. A TypeScript rewrite is
 * only behaviour-preserving if these stay identical.
 */

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { apply } from '../src/index.ts'
import { registerCommands } from '../src/lib/commands.ts'
import { describeError } from '../src/lib/errors.ts'
import { EXPECTED_PRESETS, runDoctor } from '../src/lib/doctor.ts'
import { registerPrompt } from '../src/lib/prompt.ts'
import { loadSkillDefinitions, registerSkills } from '../src/lib/skills.ts'
import type { StateService } from '../src/lib/state.ts'
import { SCAFFOLD_FILES, createStateService } from '../src/lib/state.ts'
import type { AgentRef, Disposer, HostContext } from '../src/types/dsh.ts'

const PROTOCOL_GOLDEN = `You are running DSH Ethos, a role-and-evidence orchestration layer for DeepSeek Harness.

Operating rules:
- When a task matches an \`ethos-*\` skill, load that skill with the \`skill\` tool before acting.
- The user surface is three paths: \`/ethos-plan\` → \`/ethos-execute\`, \`/ethos-swarm\`, or \`/ethos-autopilot\`; \`/ethos-swarm\` and \`/ethos-autopilot\` also start directly. Do not invent another workflow.
- Delegate with \`subagent\`. Choose \`agent_preset\`: ethos-explore for read-only search, ethos-plan for planning, ethos-exec for implementation, ethos-review for review, ethos-verify for tests.
- Parallelism is normal. A Lead may start independent children in one batch when their write scopes are disjoint; a child never spawns another child; shared files stay Lead-owned; keep the tree at or below 10 active children.
- Autopilot and swarm never call each other: autopilot owns the goal, swarm owns the Team board, and one loop authority is enough.
- Keep authoring and approval separate: do not review your own change in the same context; use an ethos-review or ethos-verify child.
- Load \`ethos-roles\` when you need the role briefs or the preset mapping.
- Before claiming completion, write the evidence matrix at \`.ethos/verification/<slug>.md\`: every PASS row needs an exact command, exit code, and artifact path. A prose claim, or a row without an artifact, is not verification.
- Plan mode stays on until \`exit_plan_mode\`; do not edit files before approval. An approved plan ends with exactly one \`Next:\` line.
- Record durable work under \`.ethos/\`: plans, handoffs, verification, memory, and wiki. Only command handlers write \`.ethos/state\`.
- Do not leave TODO placeholders, skipped tests, or stub implementations in place of the requested work.
- One primary loop authority per Session: the autopilot goal, the swarm Team board, or plain execute. Do not run competing loops.`

function fakeContext(directory: string, services: Record<string, unknown> = {}): HostContext {
  return {
    logger: { info() {}, warn() {} },
    commands: {
      register: () => () => {},
      find: () => undefined,
    },
    skills: {
      register: () => () => {},
      list: async () => [],
    },
    get(name: string): unknown {
      if (name === 'workingDirectory') return { get: () => directory }
      return services[name]
    },
    effect(callback: () => Disposer): Disposer {
      return callback()
    },
    on() {
      return () => {}
    },
  } as unknown as HostContext
}

function fakeAgent(directory: string): AgentRef {
  return { session: { id: 'session-golden', header: { cwd: directory } } }
}

const SUBAGENT_MODULE = '@deepseek-ai/dsh-tool-subagent'
const SUBAGENT_CONTROL_MODULE = '@deepseek-ai/dsh-tool-subagent-control'

interface CompositionRow {
  moduleName: string
  enabled: boolean | 'conditional'
}

interface Composition {
  id: string
  broken?: string
  rows: CompositionRow[]
}

/** A readable composition for every preset the swarm composition audit reads. */
function fullComposition(): Composition[] {
  return EXPECTED_PRESETS.map(id => ({
    id,
    rows: [{
      moduleName: id === 'ethos' ? SUBAGENT_MODULE : SUBAGENT_CONTROL_MODULE,
      // `'conditional'` is present, not missing; pin that reading here.
      enabled: 'conditional',
    }],
  }))
}

/**
 * A doctor context whose other rows are healthy, so a composition FAIL is the
 * only reason `report.ok` can be false.
 */
function healthyDoctorContext(directory: string, inventory?: Composition[]): HostContext {
  const agentPresets: Record<string, unknown> = {
    list: async () => EXPECTED_PRESETS.map(id => ({ id })),
    presetForSession: () => 'ethos',
  }
  if (inventory !== undefined) {
    agentPresets.compositionInventory = async () => inventory
  }
  return {
    ...fakeContext(directory, { agentPresets }),
    skills: {
      register: () => () => {},
      list: async () => loadSkillDefinitions().definitions.map(definition => ({ name: definition.name })),
    },
    commands: {
      register: () => () => {},
      find: () => ({ handler: () => ({ kind: 'success', text: '' }) }),
    },
  } as unknown as HostContext
}

test('describeError renders every error shape the same way as before', () => {
  assert.equal(describeError('boom'), 'boom')
  assert.equal(describeError(new Error('boom')), 'boom')
  assert.equal(describeError({ message: 'boom' }), 'boom')
  assert.equal(describeError({}), '[object Object]')
  assert.equal(describeError(null), 'null')
  assert.equal(describeError(undefined), 'undefined')
  assert.equal(describeError(7), '7')
})

test('prompt protocol text is byte-identical', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    let captured = ''
    let listener: ((payload: { agent: AgentRef }) => void) | undefined
    const ctx = {
      logger: { info() {}, warn() {} },
      get(name: string): unknown {
        if (name === 'agentPresets') return { presetForSession: () => 'ethos' }
        if (name === 'workingDirectory') return { get: () => directory }
        return undefined
      },
      on(_event: string, callback: (payload: { agent: AgentRef }) => void): Disposer {
        listener = callback
        return () => {}
      },
    } as unknown as HostContext
    const state = createStateService(ctx)
    registerPrompt(ctx, state)
    assert.ok(listener !== undefined)

    listener({
      agent: {
        session: { id: 'session-golden', header: { cwd: directory } },
        ctx: {
          systemPrompt: {
            section(definition: { text: string }) {
              captured = definition.text
              return {}
            },
            context() {
              return {}
            },
          },
        },
      },
    })

    assert.equal(captured, PROTOCOL_GOLDEN)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('describe() keeps its exact three-line rendering', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    state.write(agent, { mode: 'plan', phase: 'planning', task: 'ship it' })
    const layout = state.paths(agent)
    assert.equal(
      state.describe(agent),
      [
        'DSH Ethos | mode=plan phase=planning task="ship it"',
        'goal=none plan=off team=off',
        `artifacts=${layout.root}/ state=${layout.statePath}`,
      ].join('\n'),
    )
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos status report keeps its exact layout', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const ctx = fakeContext(directory)
    const state = createStateService(ctx)
    const agent = fakeAgent(directory)
    const definitions = new Map<string, { handler(input: unknown): unknown }>()
    const registerCtx = {
      ...ctx,
      commands: {
        register(definition: { name: string; handler(input: unknown): unknown }) {
          definitions.set(definition.name, definition)
          return () => {}
        },
        find: () => undefined,
      },
    } as unknown as HostContext
    registerCommands(registerCtx, state)
    const ethos = definitions.get('ethos')
    assert.ok(ethos !== undefined)

    const result = ethos.handler({ agent, rawInput: '' }) as { kind: string; text: string }
    const layout = state.paths(agent)
    assert.equal(result.kind, 'success')
    assert.equal(result.text, [
      'DSH Ethos — roles, gates, evidence.',
      'Mode: idle',
      'Goal: none | Plan: off | Team: off',
      `Artifacts: ${layout.root}`,
      `State: ${layout.statePath}`,
      'Paths: /ethos-plan → /ethos-execute | /ethos-swarm | /ethos-autopilot; /ethos-swarm and /ethos-autopilot also start directly.',
      'Utilities: /ethos-setup, /ethos-remember, /ethos-review, /ethos-cancel. Health: /ethos doctor.',
    ].join('\n'))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('.ethos scaffold writes the documented gitignore and config templates', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    const layout = state.ensureScaffold(agent)

    assert.equal(
      readFileSync(join(layout.root, '.gitignore'), 'utf8'),
      'state/\nplans/\nhandoffs/\nverification/\nresearch/\nnotepad.md\nconfig.json\n',
    )
    assert.match(
      readFileSync(join(layout.root, 'config.json'), 'utf8'),
      /^\{\n {2}"version": 1,\n {2}"createdAt": "[^"]+",\n {2}"note": "dsh-ethos project artifacts\. Commit memory\.md, wiki\/, and specs\/; keep runtime state, plans, handoffs, verification, research, and config local\."\n\}\n$/,
    )
    for (const file of SCAFFOLD_FILES) {
      const filePath = join(layout.root, file)
      assert.equal(existsSync(filePath), true, `missing scaffold file ${file}`)
      assert.equal(layout.created.includes(filePath), true, `created[] misses ${file}`)
      assert.match(readFileSync(filePath, 'utf8'), /^# \S/, `empty scaffold file ${file}`)
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('doctor rows keep the four-character status column', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const ctx = {
      ...fakeContext(directory, {
        agentPresets: { list: async () => [{ id: 'ethos' }] },
      }),
      skills: { register: () => () => {}, list: async () => [] },
      commands: { register: () => () => {}, find: () => undefined },
    } as unknown as HostContext
    const state: StateService = createStateService(ctx)
    const agent = fakeAgent(directory)
    const { stateDirectory } = state.paths(agent)
    mkdirSync(stateDirectory, { recursive: true })
    const stalePath = join(stateDirectory, 'session-stale.json')
    writeFileSync(stalePath, `${JSON.stringify({
      version: 1,
      sessionId: 'session-stale',
      mode: 'execute',
      phase: 'build',
      updatedAt: Date.now() - 30 * 24 * 60 * 60 * 1000,
    }, null, 2)}\n`, 'utf8')

    const report = await runDoctor(ctx, state, agent)
    // One line per diagnostic row. Pinned exactly so a silently dropped or
    // duplicated row is visible; update this number when a row is added.
    assert.equal(report.lines.length, 10)
    for (const line of report.lines) {
      assert.match(line, /^(PASS|WARN|FAIL) \S/)
    }
    const text = report.lines.join('\n')
    // No composition inventory in this fake host: the audit must say so
    // instead of claiming the lane rows are present or missing.
    assert.match(text, /^WARN swarm lanes: composition inventory unavailable$/m)
    // `skills.list` returns nothing, so every packaged name must be reported
    // missing: the row reconciles by name set, not by count.
    const shippedNames = loadSkillDefinitions().definitions.map(definition => definition.name)
    assert.match(text, new RegExp(`^FAIL ethos skills: missing ${shippedNames.join(', ')}$`, 'm'))
    assert.match(text, /^WARN stale sessions: 1 older than 7d$/m)
    assert.match(text, /^WARN artifact contract: missing memory\.md, notepad\.md, wiki\/index\.md$/m)
    assert.equal(existsSync(stalePath), true, 'doctor must not delete stale state')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('doctor reports the swarm composition as PASS or WARN without failing', async () => {
  const cases: Array<{ name: string; inventory?: Composition[]; expected: RegExp }> = [
    {
      name: 'complete composition',
      inventory: fullComposition(),
      expected: /^PASS swarm lanes: 5 child presets have messaging$/m,
    },
    {
      name: 'no composition inventory',
      expected: /^WARN swarm lanes: composition inventory unavailable$/m,
    },
    {
      name: 'main preset without a worker-tool row',
      inventory: fullComposition().map(composition => composition.id === 'ethos'
        ? { ...composition, rows: [{ moduleName: SUBAGENT_CONTROL_MODULE, enabled: true }] }
        : composition),
      expected: /^WARN swarm lanes: ethos composition has no tool-subagent row; cannot verify \(unknown naming\)$/m,
    },
    {
      name: 'main preset composition broken',
      inventory: fullComposition().map(composition => composition.id === 'ethos'
        ? { ...composition, broken: 'composition read failed' }
        : composition),
      expected: /^WARN swarm lanes: ethos composition unreadable$/m,
    },
    {
      name: 'child preset composition broken',
      inventory: fullComposition().map(composition => composition.id === 'ethos-verify'
        ? { ...composition, broken: 'composition read failed' }
        : composition),
      expected: /^WARN swarm lanes: ethos-verify composition unreadable; the lane handshake is the final check$/m,
    },
    {
      name: 'child preset without rows',
      inventory: fullComposition().map(composition => composition.id === 'ethos-plan'
        ? { ...composition, rows: [] }
        : composition),
      expected: /^WARN swarm lanes: ethos-plan composition unreadable; the lane handshake is the final check$/m,
    },
    {
      name: 'child preset without messaging',
      inventory: fullComposition().map(composition => composition.id === 'ethos-exec'
        ? { ...composition, rows: [{ moduleName: SUBAGENT_MODULE, enabled: true }] }
        : composition),
      expected: /^WARN swarm lanes: ethos-exec missing tool-subagent-control; the lane handshake is the final check$/m,
    },
  ]

  for (const scenario of cases) {
    const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
    try {
      const ctx = healthyDoctorContext(directory, scenario.inventory)
      const state = createStateService(ctx)
      const report = await runDoctor(ctx, state, fakeAgent(directory))
      const text = report.lines.join('\n')
      assert.equal(report.lines.length, 10, scenario.name)
      assert.match(text, scenario.expected, scenario.name)
      // A WARN is honest observation, never a failed install.
      assert.doesNotMatch(text, /^FAIL /m, scenario.name)
      assert.equal(report.ok, true, scenario.name)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  }
})

test('doctor fails the swarm lanes row when the main preset has a disabled worker tool', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const inventory = fullComposition().map(composition => composition.id === 'ethos'
      // Messaging present, worker tool only disabled: that is a hard failure,
      // because no lane worker can be spawned at all.
      ? { ...composition, rows: [
        { moduleName: SUBAGENT_MODULE, enabled: false },
        { moduleName: SUBAGENT_CONTROL_MODULE, enabled: true },
      ] }
      : composition)
    const ctx = healthyDoctorContext(directory, inventory)
    const state = createStateService(ctx)
    const report = await runDoctor(ctx, state, fakeAgent(directory))
    const text = report.lines.join('\n')
    assert.match(text, /^FAIL swarm lanes: ethos preset has a disabled tool-subagent row$/m)
    // Every other row is healthy, so `ok: false` is attributable to this FAIL.
    assert.doesNotMatch(text, /^FAIL (?!swarm lanes)/m, text)
    assert.equal(report.ok, false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('doctor fails the skills row and names a skill directory with broken frontmatter', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  // A temporary skills root: loading it must not depend on, or pollute, the
  // packaged skills/ directory. The loader already accepts an explicit root.
  const skillsRoot = join(directory, 'skills')
  try {
    const validDirectory = join(skillsRoot, 'ethos-valid')
    mkdirSync(validDirectory, { recursive: true })
    writeFileSync(
      join(validDirectory, 'SKILL.md'),
      '---\nname: ethos-valid\ndescription: A valid skill kept beside the broken one.\n---\n\n# Valid\n\nThis body is non-empty, so the loader keeps this definition.\n',
      'utf8',
    )
    const brokenDirectory = join(skillsRoot, 'ethos-broken')
    mkdirSync(brokenDirectory, { recursive: true })
    // No description: the loader skips this skill, and must say so instead of
    // shrinking the expected skill set that the registry is reconciled against.
    writeFileSync(
      join(brokenDirectory, 'SKILL.md'),
      '---\nname: ethos-broken\n---\n\n# Broken\n\nNo description, so this skill is invalid.\n',
      'utf8',
    )

    const loaded = loadSkillDefinitions(skillsRoot)
    assert.deepEqual(loaded.definitions.map(definition => definition.name), ['ethos-valid'])
    assert.equal(loaded.invalid.length, 1)
    assert.match(loaded.invalid[0], /^ethos-broken: /)

    const ctx = {
      ...fakeContext(directory, {
        agentPresets: { list: async () => [{ id: 'ethos' }] },
      }),
      skills: {
        register: () => () => {},
        // Mirror a healthy install of the surviving definition: the registry
        // matches it exactly, so name-set reconciliation alone would print
        // `PASS ethos skills: shipped 1, all registered`.
        list: async () => loaded.definitions.map(definition => ({ name: definition.name })),
      },
      commands: { register: () => () => {}, find: () => undefined },
    } as unknown as HostContext
    const state = createStateService(ctx)
    const report = await runDoctor(ctx, state, fakeAgent(directory), skillsRoot)
    const text = report.lines.join('\n')
    assert.match(text, /^FAIL ethos skills: invalid ethos-broken: empty description$/m)
    assert.equal(report.ok, false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('a workspace with no state directory reports zero stale sessions, not unreadable', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const ctx = fakeContext(directory)
    const state = createStateService(ctx)
    const agent = fakeAgent(directory)

    const first = await runDoctor(ctx, state, agent)
    const firstText = first.lines.join('\n')
    // No `.ethos/state` yet: that is "no sessions", not "cannot measure".
    assert.match(firstText, /^PASS stale sessions: 0 older than 7d$/m)
    assert.match(firstText, /^WARN artifact contract: missing memory\.md, notepad\.md, wiki\/index\.md$/m)

    // The first run repairs the scaffold, so the same rows stay measurable.
    const second = await runDoctor(ctx, state, agent)
    const secondText = second.lines.join('\n')
    assert.match(secondText, /^PASS stale sessions: 0 older than 7d$/m)
    assert.match(secondText, /^PASS artifact contract: 3 files present$/m)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('a state path that exists but cannot be listed reports unreadable', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const ctx = fakeContext(directory)
    const state = createStateService(ctx)
    const agent = fakeAgent(directory)

    // A regular file where the directory belongs: `readdirSync` fails with
    // ENOTDIR on every platform, so this fixture does not depend on chmod.
    mkdirSync(join(directory, '.ethos'), { recursive: true })
    writeFileSync(join(directory, '.ethos', 'state'), 'not a directory', 'utf8')

    const report = await runDoctor(ctx, state, agent)
    assert.match(report.lines.join('\n'), /^WARN stale sessions: unreadable$/m)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('state JSON bytes are pinned under a frozen clock', (t) => {
  t.mock.timers.enable({ apis: ['Date'] })
  t.mock.timers.setTime(1_800_000_000_000)
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    state.write(agent, { mode: 'plan', phase: 'planning', task: 'oracle' })
    const raw = readFileSync(state.paths(agent).statePath, 'utf8')
    assert.equal(raw, `${JSON.stringify({
      version: 1,
      sessionId: 'session-golden',
      mode: 'plan',
      phase: 'planning',
      task: 'oracle',
      goalId: null,
      startedAt: 1_800_000_000_000,
      updatedAt: 1_800_000_000_000,
      notes: [],
    }, null, 2)}\n`)
  } finally {
    t.mock.timers.reset()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('registerSkills logs the read failure and still returns a disposer', () => {
  const warnings: unknown[][] = []
  const ctx = {
    logger: { warn: (...args: unknown[]) => warnings.push(args) },
    skills: { register: () => () => {}, list: async () => [] },
  } as unknown as HostContext
  const dispose = registerSkills(ctx, join(tmpdir(), 'ethos-missing-skills-directory'))
  assert.equal(typeof dispose, 'function')
  dispose()
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0][0], 'dsh-ethos: cannot read the skills directory: %o')
  assert.ok(warnings[0][1] instanceof Error)
})

test('apply wires skills, commands, and the prompt listener through ctx.effect', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-golden-'))
  try {
    const registeredSkills: string[] = []
    const registeredCommands: string[] = []
    let effects = 0
    let listeners = 0
    const ctx = {
      logger: { info() {}, warn() {} },
      effect(callback: () => () => void): () => void {
        effects += 1
        return callback()
      },
      on(): () => void {
        listeners += 1
        return () => {}
      },
      get(name: string): unknown {
        if (name === 'workingDirectory') return { get: () => directory }
        return undefined
      },
      commands: {
        register(definition: { name: string }): () => void {
          registeredCommands.push(definition.name)
          return () => {}
        },
        find: () => undefined,
      },
      skills: {
        register(definition: { name: string }): () => void {
          registeredSkills.push(definition.name)
          return () => {}
        },
        list: async () => [],
      },
    } as unknown as HostContext

    apply(ctx, { root: join(directory, '.ethos-test') })
    assert.equal(effects, 3)
    assert.equal(listeners, 1)
    assert.equal(registeredSkills.length, 14)
    assert.equal(registeredCommands.length, 9)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
