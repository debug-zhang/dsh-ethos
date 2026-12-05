import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { EXPECTED_COMMANDS, EXPECTED_PRESETS } from '../src/lib/doctor.ts'
import { registerCommands } from '../lib/commands.js'
import { createStateService } from '../src/lib/state.ts'

function createHarness(directory) {
  const commands = new Map()
  const messages = []
  let goal = null
  let planActive = false
  let teamActive = false

  const services = {
    workingDirectory: { get: () => directory },
    goals: {
      get: () => goal,
      create: (_agent, request) => {
        goal = { id: 'goal-1', revision: 1, phase: 'active', roundsStarted: 0, maxGoalRounds: request.maxGoalRounds, objective: request.objective }
        return goal
      },
      resume: () => {
        goal = { ...goal, phase: 'active', revision: goal.revision + 1 }
        return goal
      },
      clear: (_agent, ref) => {
        goal = { ...goal, phase: 'complete', revision: ref.revision + 1 }
        return { id: ref.id, revision: ref.revision + 1 }
      },
      pause: () => {
        goal = { ...goal, phase: 'paused' }
        return goal
      },
    },
    planMode: {
      get: () => ({ active: planActive }),
      set: (_agent, active) => {
        planActive = active
        return 'committed'
      },
    },
    agentTeams: {
      isEnabled: () => teamActive,
      setEnabled: async (_agent, active) => {
        teamActive = active
      },
    },
    agentPresets: {
      list: async () => EXPECTED_PRESETS.map(id => ({ id })),
    },
  }

  const ctx = {
    logger: { info() {}, warn() {} },
    commands: {
      register(definition) {
        commands.set(definition.name, definition)
        return () => commands.delete(definition.name)
      },
      find(_agent, name) {
        return commands.get(name)
      },
    },
    skills: {
      register: () => () => {},
      list: async () => Array.from({ length: 22 }, (_, index) => ({ name: `ethos-skill-${index}` })),
    },
    get(name) {
      return services[name]
    },
    effect(callback) {
      return callback()
    },
    on() {
      return () => {}
    },
  }

  const state = createStateService(ctx)
  const agent = {
    session: { id: 'session-test', header: { cwd: directory } },
    followup(message) {
      messages.push(message)
    },
  }

  const dispose = registerCommands(ctx, state)
  return { ctx, state, agent, commands, messages, dispose, services, getGoal: () => goal, getPlan: () => planActive, getTeam: () => teamActive }
}

test('registers exactly the public command surface', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    assert.equal(harness.commands.size, EXPECTED_COMMANDS.length)
    for (const name of EXPECTED_COMMANDS) {
      assert.equal(harness.commands.has(name), true, `missing ${name}`)
    }
    harness.dispose()
    assert.equal(harness.commands.size, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos reports status without starting a turn', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = harness.commands.get('ethos').handler({ agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /DSH Ethos/)
    assert.equal(harness.messages.length, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-plan selects plan mode and starts the skill turn', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = harness.commands.get('ethos-plan').handler({ agent: harness.agent, rawInput: 'add a cache' })
    assert.equal(result.kind, 'success')
    assert.equal(harness.getPlan(), true)
    assert.equal(harness.messages.length, 1)
    assert.match(harness.messages[0].content[0].text, /ethos-plan/)
    assert.equal(harness.state.read(harness.agent).mode, 'plan')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-plan follow-up message satisfies the DSH user-message contract', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.commands.get('ethos-plan').handler({ agent: harness.agent, rawInput: 'add a cache' })
    const [message] = harness.messages
    // Agent#followup and the DeepSeek adapter require an explicit user role;
    // a role-less message crashes the request serializer before any HTTP call.
    assert.equal(message.role, 'user')
    assert.equal(message.source.kind, 'user')
    assert.equal(message.content[0].type, 'text')
    assert.match(message.content[0].text, /ethos-plan/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-autopilot creates a goal and records the mode', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = harness.commands.get('ethos-autopilot').handler({ agent: harness.agent, rawInput: 'build a REST API' })
    assert.equal(result.kind, 'success')
    assert.equal(harness.getGoal().phase, 'active')
    assert.equal(harness.getGoal().objective, 'build a REST API')
    assert.equal(harness.messages.length, 1)
    assert.match(harness.messages[0].content[0].text, /ethos-autopilot/)
    const state = harness.state.read(harness.agent)
    assert.equal(state.mode, 'autopilot')
    assert.equal(state.goalId, 'goal-1')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-team enables Team mode', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = await harness.commands.get('ethos-team').handler({ agent: harness.agent, rawInput: 'fix the build' })
    assert.equal(result.kind, 'success')
    assert.equal(harness.getTeam(), true)
    assert.equal(harness.messages.length, 1)
    assert.match(harness.messages[0].content[0].text, /ethos-team/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-cancel clears goal, plan, team, and state', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.commands.get('ethos-autopilot').handler({ agent: harness.agent, rawInput: 'ship it' })
    await harness.commands.get('ethos-team').handler({ agent: harness.agent, rawInput: 'ship it' })
    const result = await harness.commands.get('ethos-cancel').handler({ agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.equal(harness.getGoal().phase, 'complete')
    assert.equal(harness.getPlan(), false)
    assert.equal(harness.getTeam(), false)
    assert.equal(harness.state.read(harness.agent).mode, 'idle')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-setup creates the artifact scaffold', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = harness.commands.get('ethos-setup').handler({ agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /workspace ready/i)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-doctor returns a readable report', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = await harness.commands.get('ethos-doctor').handler({ agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /DSH version/)
    assert.match(result.text, /ethos skills/)
    assert.match(result.text, /PASS/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('resolves isolated preset services through the Agent context', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const scoped = {
      active: false,
      get() {
        return { active: this.active }
      },
      set(_agent, active) {
        this.active = active
        return 'committed'
      },
    }
    harness.services.planMode = undefined
    harness.agent.ctx = {
      get(name) {
        return name === 'planMode' ? scoped : undefined
      },
    }

    const result = harness.commands.get('ethos-plan').handler({ agent: harness.agent, rawInput: 'add a cache' })
    assert.equal(result.kind, 'success')
    assert.equal(scoped.active, true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

