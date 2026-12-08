import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'

import { SCAFFOLD_FILES, createStateService } from '../src/lib/state.ts'
import type { AgentRef, ServiceResolver } from '../src/types/dsh.ts'

function fakeContext(directory: string, services: Record<string, unknown> = {}): ServiceResolver {
  return {
    get(name: string): unknown {
      if (name === 'workingDirectory') return { get: () => directory }
      return services[name]
    },
  } as unknown as ServiceResolver
}

function fakeAgent(directory: string, id = 'session-1'): AgentRef {
  return { session: { id, header: { cwd: directory } } }
}

test('writes, reads, and clears per-session state', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)

    const written = state.write(agent, { mode: 'autopilot', phase: 'expansion', task: 'build a thing' })
    assert.equal(written.mode, 'autopilot')
    assert.equal(written.phase, 'expansion')
    assert.equal(written.version, 1)
    assert.equal(written.sessionId, 'session-1')

    const read = state.read(agent)
    assert.equal(read.task, 'build a thing')
    assert.ok(typeof read.updatedAt === 'number' && read.updatedAt > 0)
    assert.ok(typeof read.startedAt === 'number' && read.startedAt > 0)

    state.clear(agent)
    assert.equal(state.read(agent).mode, 'idle')
    assert.equal(existsSync(state.paths(agent).statePath), false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('idle writes drop transient fields', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    state.write(agent, { mode: 'swarm', phase: 'fanout', task: 'x' })
    const idle = state.write(agent, { mode: 'idle' })
    assert.equal(idle.phase, null)
    assert.equal(idle.task, null)
    assert.equal(idle.startedAt, null)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('scaffold creates directories and a local gitignore idempotently', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    const first = state.ensureScaffold(agent)
    assert.equal(existsSync(first.root), true)
    assert.equal(existsSync(join(first.root, 'plans')), true)
    assert.equal(existsSync(join(first.root, 'handoffs')), true)
    assert.equal(existsSync(join(first.root, 'specs')), true)
    assert.equal(existsSync(join(first.root, 'verification')), true)
    assert.equal(existsSync(join(first.root, 'research')), true)
    assert.equal(existsSync(join(first.root, 'wiki')), true)
    assert.match(readFileSync(join(first.root, '.gitignore'), 'utf8'), /state\//)
    assert.match(readFileSync(join(first.root, '.gitignore'), 'utf8'), /research\//)
    assert.match(readFileSync(join(first.root, '.gitignore'), 'utf8'), /notepad\.md/)
    assert.doesNotMatch(readFileSync(join(first.root, '.gitignore'), 'utf8'), /prd/)
    assert.match(readFileSync(join(first.root, 'config.json'), 'utf8'), /"version": 1/)

    for (const file of SCAFFOLD_FILES) {
      const filePath = join(first.root, file)
      assert.equal(existsSync(filePath), true, `missing scaffold file ${file}`)
      assert.equal(first.created.includes(filePath), true, `created[] misses ${file}`)
      assert.match(readFileSync(filePath, 'utf8'), /^# \S/, `empty scaffold file ${file}`)
    }

    writeFileSync(join(first.root, 'memory.md'), '# Owned by the human\n', 'utf8')
    const second = state.ensureScaffold(agent)
    assert.deepEqual(second.created, [])
    assert.equal(readFileSync(join(first.root, 'memory.md'), 'utf8'), '# Owned by the human\n')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('ETHOS_STATE_DIR overrides the workspace root', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  const previous = process.env.ETHOS_STATE_DIR
  try {
    process.env.ETHOS_STATE_DIR = 'custom-state'
    const state = createStateService(fakeContext(directory))
    const paths = state.paths(fakeAgent(directory))
    assert.equal(paths.root, join(directory, 'custom-state'))
  } finally {
    if (previous === undefined) delete process.env.ETHOS_STATE_DIR
    else process.env.ETHOS_STATE_DIR = previous
    rmSync(directory, { recursive: true, force: true })
  }
})

test('describe includes mode, goal, plan, team, and state path', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const services = {
      goals: { get: () => ({ id: 'g1', revision: 2, phase: 'active', roundsStarted: 1, maxGoalRounds: 12, objective: 'ship it' }) },
      planMode: { get: () => ({ active: true }) },
      agentTeams: { isEnabled: () => false },
    }
    const state = createStateService(fakeContext(directory, services))
    const agent = fakeAgent(directory)
    state.write(agent, { mode: 'plan', phase: 'planning', task: 'ship it' })
    const text = state.describe(agent)
    assert.match(text, /mode=plan/)
    assert.match(text, /goal=active 1\/12/)
    assert.match(text, /plan=on/)
    assert.match(text, /team=off/)
    assert.match(text, /state=/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('unknown state keys and modes survive a read/write round trip', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    const layout = state.paths(agent)
    mkdirSync(dirname(layout.statePath), { recursive: true })
    writeFileSync(layout.statePath, `${JSON.stringify({
      version: 1,
      sessionId: 'session-1',
      mode: 'custom-mode',
      notes: ['keep'],
      legacy: { nested: true },
    }, null, 2)}\n`, 'utf8')

    const read = state.read(agent)
    assert.equal(read.mode, 'custom-mode')
    assert.deepEqual(read.legacy, { nested: true })

    state.write(agent, { task: 'keep it' })
    const persisted = JSON.parse(readFileSync(layout.statePath, 'utf8'))
    assert.equal(persisted.mode, 'custom-mode')
    assert.deepEqual(persisted.notes, ['keep'])
    assert.deepEqual(persisted.legacy, { nested: true })
    assert.equal(persisted.task, 'keep it')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('a state file with no loopAuthority key loads as null until a loop writes one', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    const layout = state.paths(agent)
    mkdirSync(dirname(layout.statePath), { recursive: true })
    writeFileSync(layout.statePath, `${JSON.stringify({
      version: 1,
      sessionId: 'session-1',
      mode: 'autopilot',
      notes: [],
    }, null, 2)}\n`, 'utf8')

    // Today's format has no such key; absence is the "no loop recorded" value.
    assert.equal(state.read(agent).loopAuthority, null)

    // A pass-command write keeps it null instead of inventing a record.
    state.write(agent, { mode: 'review', phase: 'review' })
    assert.equal(state.read(agent).loopAuthority, null)
    const persisted = JSON.parse(readFileSync(layout.statePath, 'utf8'))
    assert.equal(persisted.loopAuthority, null)

    // Only a loop command writes the record, and it round-trips with its task.
    state.write(agent, { mode: 'swarm', loopAuthority: { mode: 'swarm', task: 'audit src', since: 7 } })
    assert.deepEqual(state.read(agent).loopAuthority, { mode: 'swarm', task: 'audit src', since: 7 })

    // Clearing the state file is what drops the record.
    state.clear(agent)
    assert.equal(state.read(agent).loopAuthority, null)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('state files keep the two-space JSON format with a trailing newline', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-state-'))
  try {
    const state = createStateService(fakeContext(directory))
    const agent = fakeAgent(directory)
    state.write(agent, { mode: 'plan', phase: 'planning', task: 'shape' })
    const raw = readFileSync(state.paths(agent).statePath, 'utf8')
    assert.equal(raw, `${JSON.stringify(JSON.parse(raw), null, 2)}\n`)
    assert.equal(raw.endsWith('\n'), true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
