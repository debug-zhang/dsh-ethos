import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { EXPECTED_COMMANDS, EXPECTED_PRESETS } from '../src/lib/doctor.ts'
import { registerCommands } from '../src/lib/commands.ts'
import { loadSkillDefinitions } from '../src/lib/skills.ts'
import type { StateService } from '../src/lib/state.ts'
import { SCAFFOLD_FILES, createStateService } from '../src/lib/state.ts'
import type {
  AgentRef,
  CommandDefinition,
  CommandInput,
  CommandResult,
  Disposer,
  GoalHandle,
  HostContext,
  UserMessage,
} from '../src/types/dsh.ts'

interface Harness {
  ctx: HostContext
  state: StateService
  agent: AgentRef & { ctx?: { get(name: string): unknown } }
  commands: Map<string, CommandDefinition>
  messages: UserMessage[]
  dispose: Disposer
  services: Record<string, unknown>
  command(name: string): CommandDefinition
  call(name: string, input: CommandInput): CommandResult
  callAsync(name: string, input: CommandInput): Promise<CommandResult>
  reset(): void
  getGoal(): GoalHandle
  getPlan(): boolean
  getTeam(): boolean
}

function createHarness(directory: string): Harness {
  const commands = new Map<string, CommandDefinition>()
  const messages: UserMessage[] = []
  let goal: GoalHandle | null = null
  let planActive = false
  let teamActive = false

  const services: Record<string, unknown> = {
    workingDirectory: { get: () => directory },
    goals: {
      get: (): GoalHandle | null => goal,
      create: (_agent: AgentRef, request: { objective: string; maxGoalRounds: number }): GoalHandle => {
        goal = { id: 'goal-1', revision: 1, phase: 'active', roundsStarted: 0, maxGoalRounds: request.maxGoalRounds, objective: request.objective }
        return goal
      },
      resume: (): GoalHandle => {
        if (goal === null) throw new Error('no goal to resume')
        goal = { ...goal, phase: 'active', revision: goal.revision + 1 }
        return goal
      },
      clear: (_agent: AgentRef, ref: { id: string; revision: number }) => {
        if (goal !== null) goal = { ...goal, phase: 'complete', revision: ref.revision + 1 }
        return { id: ref.id, revision: ref.revision + 1 }
      },
      pause: (): GoalHandle => {
        if (goal === null) throw new Error('no goal to pause')
        goal = { ...goal, phase: 'paused' }
        return goal
      },
    },
    planMode: {
      get: () => ({ active: planActive }),
      set: (_agent: AgentRef, active: boolean): string => {
        planActive = active
        return 'committed'
      },
    },
    agentTeams: {
      isEnabled: () => teamActive,
      setEnabled: async (_agent: AgentRef, active: boolean): Promise<void> => {
        teamActive = active
      },
    },
    agentPresets: {
      list: async () => EXPECTED_PRESETS.map(id => ({ id })),
      presetForSession: () => 'ethos',
    },
  }

  const ctx = {
    logger: { info() {}, warn() {} },
    commands: {
      register(definition: CommandDefinition): Disposer {
        commands.set(definition.name, definition)
        return () => {
          commands.delete(definition.name)
        }
      },
      find(_agent: AgentRef, name: string): CommandDefinition | undefined {
        return commands.get(name)
      },
    },
    skills: {
      register: () => () => {},
      // Mirror a healthy install: the live registry exposes the packaged names,
      // so the doctor's name-set reconciliation has real names to compare.
      list: async () => loadSkillDefinitions().definitions.map(definition => ({ name: definition.name })),
    },
    get(name: string): unknown {
      return services[name]
    },
    effect(callback: () => Disposer): Disposer {
      return callback()
    },
    on() {
      return () => {}
    },
  } as unknown as HostContext

  const state = createStateService(ctx)
  const agent: AgentRef & { ctx?: { get(name: string): unknown } } = {
    session: { id: 'session-test', header: { cwd: directory } },
    followup(message: UserMessage) {
      messages.push(message)
    },
  }

  const command = (name: string): CommandDefinition => {
    const definition = commands.get(name)
    if (definition === undefined) throw new Error(`missing command ${name}`)
    return definition
  }

  const call = (name: string, input: CommandInput): CommandResult => {
    const result = command(name).handler(input)
    if (result instanceof Promise) throw new Error(`command ${name} returned a promise`)
    return result
  }

  const callAsync = async (name: string, input: CommandInput): Promise<CommandResult> => command(name).handler(input)

  const getGoal = (): GoalHandle => {
    if (goal === null) throw new Error('goal not armed')
    return goal
  }

  const reset = (): void => {
    goal = null
    planActive = false
    teamActive = false
    messages.length = 0
    state.clear(agent)
  }

  const dispose = registerCommands(ctx, state)
  return {
    ctx,
    state,
    agent,
    commands,
    messages,
    dispose,
    services,
    command,
    call,
    callAsync,
    reset,
    getGoal,
    getPlan: () => planActive,
    getTeam: () => teamActive,
  }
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
    const result = harness.call('ethos', { agent: harness.agent, rawInput: '' })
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
    const result = harness.call('ethos-plan', { agent: harness.agent, rawInput: 'add a cache' })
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
    harness.call('ethos-plan', { agent: harness.agent, rawInput: 'add a cache' })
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
    const result = harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'build a REST API' })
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
    const result = await harness.callAsync('ethos-team', { agent: harness.agent, rawInput: 'fix the build' })
    assert.equal(result.kind, 'success')
    assert.equal(harness.getTeam(), true)
    assert.equal(harness.messages.length, 1)
    assert.match(harness.messages[0].content[0].text, /ethos-team/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm enables Team mode, records the mode, and starts the skill turn', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'audit src and docs' })
    assert.equal(result.kind, 'success')
    assert.equal(harness.getTeam(), true)
    assert.equal(harness.messages.length, 1)
    assert.match(harness.messages[0].content[0].text, /ethos-swarm/)
    assert.match(harness.messages[0].content[0].text, /thin lead/)
    assert.match(harness.messages[0].content[0].text, /up to 4 workers, and 1 verifier/)
    const state = harness.state.read(harness.agent)
    assert.equal(state.mode, 'swarm')
    assert.equal(state.phase, 'fanout')
    assert.equal(state.task, 'audit src and docs')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm requires a task and leaves Team mode untouched', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: '   ' })
    assert.equal(result.kind, 'error')
    assert.equal(result.text, 'Usage: /ethos-swarm <task>')
    assert.equal(harness.getTeam(), false)
    assert.equal(harness.messages.length, 0)
    assert.equal(harness.state.read(harness.agent).mode, 'idle')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm requires the DSH Ethos preset', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)

    harness.services.agentPresets = { list: async () => [], presetForSession: () => 'standard' }
    const standard = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    assert.equal(standard.kind, 'error')
    assert.equal(standard.text, '/ethos-swarm requires the DSH Ethos preset (current: standard); switch the session preset and retry.')
    assert.equal(harness.getTeam(), false)
    assert.equal(harness.messages.length, 0)

    harness.services.agentPresets = undefined
    const missing = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    assert.equal(missing.kind, 'error')
    assert.equal(missing.text, 'Agent preset service is unavailable; /ethos-swarm requires the DSH Ethos preset.')
    assert.equal(harness.getTeam(), false)
    assert.equal(harness.messages.length, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm refuses an active goal and an active plan mode', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)

    harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'ship it' })
    harness.messages.length = 0
    const blocked = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    assert.equal(blocked.kind, 'error')
    assert.equal(blocked.text, 'The session already has a goal (active); run /ethos-cancel before starting a swarm.')
    assert.equal(harness.messages.length, 0)
    assert.equal(harness.getTeam(), false)

    await harness.callAsync('ethos-cancel', { agent: harness.agent, rawInput: '' })
    harness.call('ethos-plan', { agent: harness.agent, rawInput: 'x' })
    harness.messages.length = 0
    const planned = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    assert.equal(planned.kind, 'error')
    assert.equal(planned.text, 'Plan mode is on; leave plan mode before starting a swarm.')
    assert.equal(harness.messages.length, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-ralph refuses a live autopilot goal without writing state or starting a turn', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const started = harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'ship it' })
    assert.equal(started.kind, 'success')
    const armed = harness.state.read(harness.agent)
    harness.messages.length = 0

    const refused = harness.call('ethos-ralph', { agent: harness.agent, rawInput: 'ship it' })
    assert.equal(refused.kind, 'error')
    assert.equal(refused.text, 'The session already has a goal (active); run /ethos-cancel before starting ralph.')
    assert.equal(harness.messages.length, 0)
    // A write here would change `mode` and `task` as well as `updatedAt`, so an
    // unchanged record proves the refusal happened before `state.write`.
    assert.deepEqual(harness.state.read(harness.agent), armed)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-autopilot refuses a second autopilot even though it adopts a goal', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'first' })
    const armed = harness.state.read(harness.agent)
    harness.messages.length = 0

    const refused = harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'second' })
    assert.equal(refused.kind, 'error')
    assert.equal(refused.text, 'The session already runs autopilot; run /ethos-cancel before starting autopilot.')
    assert.equal(harness.messages.length, 0)
    assert.deepEqual(harness.state.read(harness.agent), armed)
    assert.equal(harness.getGoal().objective, 'first')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-ralph refuses a running team and names it', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const team = await harness.callAsync('ethos-team', { agent: harness.agent, rawInput: 'fix the build' })
    assert.equal(team.kind, 'success')
    const armed = harness.state.read(harness.agent)
    harness.messages.length = 0

    const refused = harness.call('ethos-ralph', { agent: harness.agent, rawInput: 'fix the build' })
    assert.equal(refused.kind, 'error')
    assert.equal(refused.text, 'The session already runs team; run /ethos-cancel before starting ralph.')
    assert.equal(harness.messages.length, 0)
    assert.deepEqual(harness.state.read(harness.agent), armed)
    assert.equal(harness.getTeam(), true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-team refuses a running ralph before it enables Team mode', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.call('ethos-ralph', { agent: harness.agent, rawInput: 'work the PRD' })
    harness.messages.length = 0

    const refused = await harness.callAsync('ethos-team', { agent: harness.agent, rawInput: 'work the PRD' })
    assert.equal(refused.kind, 'error')
    assert.equal(refused.text, 'The session already runs ralph; run /ethos-cancel before starting a team.')
    // The gate runs before `teams.setEnabled`, so the refusal leaves no side
    // effect on a service the user would otherwise have to switch off again.
    assert.equal(harness.getTeam(), false)
    assert.equal(harness.messages.length, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm refuses a second swarm that the old goal and plan checks let through', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const first = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'audit src' })
    assert.equal(first.kind, 'success')
    const armed = harness.state.read(harness.agent)
    harness.messages.length = 0

    const refused = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'audit docs' })
    assert.equal(refused.kind, 'error')
    assert.equal(refused.text, 'The session already runs swarm; run /ethos-cancel before starting a swarm.')
    assert.equal(harness.messages.length, 0)
    assert.deepEqual(harness.state.read(harness.agent), armed)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-execute still follows an approved plan', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const planned = harness.call('ethos-plan', { agent: harness.agent, rawInput: 'add a cache' })
    assert.equal(planned.kind, 'success')
    harness.messages.length = 0

    const executed = harness.call('ethos-execute', { agent: harness.agent, rawInput: 'add a cache' })
    assert.equal(executed.kind, 'success')
    assert.equal(harness.messages.length, 1)
    assert.equal(harness.state.read(harness.agent).mode, 'execute')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-autopilot refuses a running ralph without arming a goal', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.call('ethos-ralph', { agent: harness.agent, rawInput: 'work the PRD' })
    harness.messages.length = 0

    const refused = harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'ship it' })
    assert.equal(refused.kind, 'error')
    assert.equal(refused.text, 'The session already runs ralph; run /ethos-cancel before starting autopilot.')
    assert.equal(harness.messages.length, 0)
    // The gate has to run before `ensureGoal`: if it ran after, this refusal
    // would still leave a durable goal armed, so a rejected command would have
    // changed the session's loop authority anyway.
    assert.throws(() => harness.getGoal(), /goal not armed/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-ralph refuses a paused or blocked goal', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    for (const phase of ['paused', 'blocked']) {
      harness.services.goals = {
        get: () => ({ id: 'goal-x', revision: 2, phase, roundsStarted: 1, maxGoalRounds: 12, objective: 'ship it' }),
      }
      const refused = harness.call('ethos-ralph', { agent: harness.agent, rawInput: 'x' })
      assert.equal(refused.kind, 'error', `${phase} goal must refuse`)
      assert.equal(
        refused.text,
        `The session already has a goal (${phase}); run /ethos-cancel before starting ralph.`,
      )
      assert.equal(harness.messages.length, 0)
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm surfaces Team failures without starting a turn', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)

    harness.services.agentTeams = {
      setEnabled: async () => {
        throw new Error('denied')
      },
    }
    const denied = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    assert.equal(denied.kind, 'error')
    assert.equal(denied.text, 'cannot enable Team mode: denied')
    assert.equal(harness.messages.length, 0)

    harness.services.agentTeams = undefined
    const missing = await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    assert.equal(missing.kind, 'error')
    assert.equal(missing.text, 'Team service is unavailable in this profile.')
    assert.equal(harness.messages.length, 0)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-swarm reports a follow-up failure after arming', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const bareAgent = { session: { id: 'session-bare', header: { cwd: directory } } }
    const result = await harness.callAsync('ethos-swarm', { agent: bareAgent, rawInput: 'x' })
    assert.equal(result.kind, 'error')
    assert.match(result.text, /follow-up turn could not start/)
    assert.match(result.text, /does not expose followup\(\)/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-cancel reports that swarm children are not force-stopped', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    await harness.callAsync('ethos-swarm', { agent: harness.agent, rawInput: 'x' })
    const result = await harness.callAsync('ethos-cancel', { agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /not force-stopped/)
    assert.equal(harness.state.read(harness.agent).mode, 'idle')
    assert.equal(harness.getTeam(), false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-cancel clears goal, plan, team, and state', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    // A live goal and Team mode are competing loop authorities, so arm them in
    // two rounds, one /ethos-cancel each. Asserting the mode is on before its
    // cancel is what keeps this test honest: without it the Team round could be
    // refused by the loop gate and every assertion below would still pass.
    harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'ship it' })
    const goalRound = await harness.callAsync('ethos-cancel', { agent: harness.agent, rawInput: '' })
    assert.equal(goalRound.kind, 'success')
    assert.equal(harness.getGoal().phase, 'complete')

    harness.call('ethos-plan', { agent: harness.agent, rawInput: 'x' })
    const teamRound = await harness.callAsync('ethos-team', { agent: harness.agent, rawInput: 'ship it' })
    assert.equal(teamRound.kind, 'success')
    assert.equal(harness.getPlan(), true)
    assert.equal(harness.getTeam(), true)

    const result = await harness.callAsync('ethos-cancel', { agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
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
    const result = harness.call('ethos-setup', { agent: harness.agent, rawInput: '' })
    assert.equal(result.kind, 'success')
    assert.match(result.text, /workspace ready/i)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-setup lists created scaffold files on the first run only', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const root = join(directory, '.ethos')
    const first = harness.call('ethos-setup', { agent: harness.agent, rawInput: '' })
    assert.equal(first.kind, 'success')
    for (const file of SCAFFOLD_FILES) {
      assert.ok(
        first.text.includes(`- ${join(root, file)}`),
        `first /ethos-setup output must list the created ${file}:\n${first.text}`,
      )
    }

    const second = harness.call('ethos-setup', { agent: harness.agent, rawInput: '' })
    assert.equal(second.kind, 'success')
    assert.match(second.text, /Everything already existed\./)
    for (const file of SCAFFOLD_FILES) {
      assert.ok(
        !second.text.includes(join(root, file)),
        `second /ethos-setup must not list ${file} again:\n${second.text}`,
      )
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-doctor returns a readable report', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const result = await harness.callAsync('ethos-doctor', { agent: harness.agent, rawInput: '' })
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
      set(_agent: AgentRef, active: boolean): string {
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

    const result = harness.call('ethos-plan', { agent: harness.agent, rawInput: 'add a cache' })
    assert.equal(result.kind, 'success')
    assert.equal(scoped.active, true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})


const COMMAND_SURFACE = {
  ethos: { description: 'Show DSH Ethos mode, goal, plan, team, and artifact status', hint: null },
  'ethos-setup': { description: 'Create the project .ethos workspace and local gitignore', hint: null },
  'ethos-doctor': { description: 'Check presets, skills, commands, state, git, and optional gh', hint: null },
  'ethos-plan': { description: 'Enter plan mode and run the ethos-plan workflow', hint: '<task>' },
  'ethos-autopilot': { description: 'Start the phased autonomous workflow with a durable DSH goal', hint: '<idea or task>' },
  'ethos-ralph': { description: 'Run the ralph fresh-agent loop against a PRD-style objective', hint: '<task>' },
  'ethos-ralplan': { description: 'Run planner → architect → critic consensus planning', hint: '<task>' },
  'ethos-interview': { description: 'Run the Socratic deep interview with an ambiguity gate', hint: '<idea>' },
  'ethos-team': { description: 'Enable Team mode and run the staged team workflow', hint: '<task>' },
  'ethos-swarm': { description: 'Enable Team mode and run a parallel swarm with an independent verifier', hint: '<task>' },
  'ethos-execute': { description: 'Carry an approved task through to verified code', hint: '<task>' },
  'ethos-verify': { description: 'Prove the change works and record an evidence matrix', hint: '[target]' },
  'ethos-review': { description: 'Review a change on independent standards and intent axes', hint: '[target]' },
  'ethos-remember': { description: 'Review durable project knowledge and update .ethos memory', hint: '[note]' },
  'ethos-cancel': { description: 'Stop Ethos modes, clear the goal, plan, and Team selections', hint: null },
}

test('command surface keeps its exact names, descriptions, and input hints', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const surface: Record<string, { description: string; hint: string | null }> = {}
    for (const [name, definition] of harness.commands) {
      surface[name] = {
        description: definition.description,
        hint: definition.input?.hint ?? null,
      }
    }
    assert.deepEqual(surface, COMMAND_SURFACE)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('workflow commands inject the canonical skill invocation text', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.call('ethos-plan', { agent: harness.agent, rawInput: 'add a cache' })
    assert.equal(
      harness.messages[0].content[0].text,
      'DSH Ethos command /ethos-plan.\n\nLoad the `ethos-plan` skill with the `skill` tool now and follow it exactly.\n\nTask:\nadd a cache\n\nPlan mode is on. Do not edit files until the user approves the plan.',
    )

    harness.messages.length = 0
    harness.call('ethos-ralplan', { agent: harness.agent, rawInput: 'x' })
    assert.equal(
      harness.messages[0].content[0].text,
      'DSH Ethos command /ethos-ralplan.\n\nLoad the `ethos-ralplan` skill with the `skill` tool now and follow it exactly.\n\nTask:\nx',
    )

    harness.messages.length = 0
    harness.call('ethos-review', { agent: harness.agent, rawInput: '' })
    assert.equal(
      harness.messages[0].content[0].text,
      'DSH Ethos command /ethos-review.\n\nLoad the `ethos-review` skill with the `skill` tool now and follow it exactly.\n\nNo task text was provided. Ask the user for the target, then continue.',
    )
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('goal, plan-mode, and team failures surface the original error text', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)

    harness.services.goals = {
      get() {
        throw new Error('boom')
      },
    }
    harness.call('ethos-autopilot', { agent: harness.agent, rawInput: 'ship it' })
    assert.match(harness.messages[0].content[0].text, /goal not armed: boom/)
    assert.equal(harness.state.read(harness.agent).goalId, null)

    harness.messages.length = 0
    harness.services.planMode = {
      set() {
        throw new Error('nope')
      },
    }
    harness.call('ethos-plan', { agent: harness.agent, rawInput: 'x' })
    assert.match(harness.messages[0].content[0].text, /Plan mode could not be selected: nope/)

    // The one-loop-authority gate reads the goal before Team mode is enabled, so
    // the throwing stub above is now covered through the gate as well. A
    // readable goal service then comes back: the Team rows below must still
    // prove that a Team failure surfaces its own error, not a gate refusal.
    harness.messages.length = 0
    const gateRead = await harness.callAsync('ethos-ralph', { agent: harness.agent, rawInput: 'x' })
    assert.equal(gateRead.kind, 'error')
    assert.equal(gateRead.text, 'cannot read the session goal: boom')
    assert.equal(harness.messages.length, 0)
    harness.services.goals = { get: () => null }
    harness.services.agentTeams = {
      setEnabled: async () => {
        throw new Error('denied')
      },
    }
    const team = await harness.callAsync('ethos-team', { agent: harness.agent, rawInput: 'x' })
    assert.equal(team.kind, 'error')
    assert.equal(team.text, 'cannot enable Team mode: denied')

    harness.services.agentTeams = undefined
    const missing = await harness.callAsync('ethos-team', { agent: harness.agent, rawInput: 'x' })
    assert.equal(missing.text, 'Team service is unavailable in this profile.')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('a follow-up failure reports the error instead of claiming work started', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const bareAgent = { session: { id: 'session-bare', header: { cwd: directory } } }
    const result = harness.call('ethos-ralplan', { agent: bareAgent, rawInput: 'x' })
    assert.equal(result.kind, 'error')
    assert.match(result.text, /follow-up turn could not start/)
    assert.match(result.text, /does not expose followup\(\)/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('/ethos-plan reports a queued plan-mode selection', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    harness.services.planMode = {
      get: () => ({ active: false }),
      set: (): string => 'queued',
    }
    harness.call('ethos-plan', { agent: harness.agent, rawInput: 'later' })
    assert.match(harness.messages[0].content[0].text, /Plan mode is queued for the next accepted step/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

/**
 * The command plane starts a turn by injecting one follow-up message that names
 * the skill to load. `ethos-interview` is the only command whose skill differs
 * from its name, so membership in the skill catalog is not enough: a command
 * that loads another real skill still passes a set check. Pin the whole table.
 */
const COMMAND_SKILL_MAP: Record<string, string> = {
  'ethos-plan': 'ethos-plan',
  'ethos-autopilot': 'ethos-autopilot',
  'ethos-ralph': 'ethos-ralph',
  'ethos-ralplan': 'ethos-ralplan',
  'ethos-interview': 'ethos-deep-interview',
  'ethos-team': 'ethos-team',
  'ethos-swarm': 'ethos-swarm',
  'ethos-execute': 'ethos-execute',
  'ethos-verify': 'ethos-verify',
  'ethos-review': 'ethos-review',
  'ethos-remember': 'ethos-remember',
}

test('every workflow command injects exactly the mapped skill', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-commands-'))
  try {
    const harness = createHarness(directory)
    const drift: string[] = []
    for (const [command, expected] of Object.entries(COMMAND_SKILL_MAP)) {
      let injected = ''
      try {
        // A command may leave plan mode or a goal armed for the next iteration;
        // reset the entry state so a guard does not masquerade as skill drift.
        harness.reset()
        // Non-empty input keeps /ethos-autopilot, /ethos-ralph, and /ethos-ralplan
        // from returning their usage line before any skill is injected.
        await harness.callAsync(command, { agent: harness.agent, rawInput: 'x' })
        injected = harness.messages[0]?.content[0]?.text ?? ''
      } catch (error) {
        drift.push(`${command}: handler threw ${error instanceof Error ? error.message : String(error)}`)
        continue
      }
      const actual = /Load the `(\S+)` skill/.exec(injected)?.[1] ?? '(no skill invocation)'
      try {
        assert.equal(actual, expected, `${command} must load the ${expected} skill, got ${actual}`)
      } catch (error) {
        drift.push(error instanceof Error ? error.message : String(error))
      }
    }
    assert.deepEqual(drift, [], `command → skill mapping drifted:\n${drift.join('\n')}`)

    // The loop above compares the injected text with this table only. Renaming
    // the command's skill and the table entry together would stay green even
    // when no shipped skill has that name, so cross-check the table against the
    // packaged catalog.
    const shipped = new Set(loadSkillDefinitions().definitions.map(definition => definition.name))
    const unknown = [...new Set(Object.values(COMMAND_SKILL_MAP))]
      .filter(name => !shipped.has(name))
      .sort()
    assert.deepEqual(unknown, [], `COMMAND_SKILL_MAP names skills that are not shipped: ${unknown.join(', ')}`)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
