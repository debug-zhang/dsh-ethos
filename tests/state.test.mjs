import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createStateService } from '../lib/state.js'

function fakeContext(directory, services = {}) {
  return {
    get(name) {
      if (name === 'workingDirectory') return { get: () => directory }
      return services[name]
    },
  }
}

function fakeAgent(directory, id = 'session-1') {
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
    assert.ok(read.updatedAt > 0)
    assert.ok(read.startedAt > 0)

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
    state.write(agent, { mode: 'team', phase: 'exec', task: 'x' })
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
    assert.match(readFileSync(join(first.root, 'config.json'), 'utf8'), /"version": 1/)

    const second = state.ensureScaffold(agent)
    assert.deepEqual(second.created, [])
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
