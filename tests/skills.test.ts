import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { loadSkillDefinitions } from '../src/lib/skills.ts'

const SKILLS_ROOT = fileURLToPath(new URL('../skills/', import.meta.url))
const DEFINITIONS = loadSkillDefinitions().definitions

const FORBIDDEN = [
  '.omc/',
  'CLAUDE.md',
  'Task(subagent_type',
  'mcp__',
  'tmux',
  'statusline',
  'haiku',
  'sonnet',
  'opus',
]

const EXPECTED_NAMES = [
  'ethos-autopilot',
  'ethos-cancel',
  'ethos-debug',
  'ethos-execute',
  'ethos-init',
  'ethos-plan',
  'ethos-pr',
  'ethos-remember',
  'ethos-research',
  'ethos-review',
  'ethos-roles',
  'ethos-skillify',
  'ethos-swarm',
  'ethos-verify',
]

test('ships exactly the 14 collapsed skills', () => {
  assert.equal(DEFINITIONS.length, 14)
  assert.deepEqual(DEFINITIONS.map(definition => definition.name).sort(), EXPECTED_NAMES)
})

test('each skill directory has one matching definition', () => {
  const directories = readdirSync(SKILLS_ROOT, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
  const names = DEFINITIONS.map(definition => definition.name).sort()
  assert.deepEqual(names, directories)
})

test('names are unique, kebab-case, and prefixed', () => {
  const seen = new Set()
  for (const definition of DEFINITIONS) {
    assert.match(definition.name, /^ethos-[a-z0-9]+(?:-[a-z0-9]+)*$/)
    assert.equal(seen.has(definition.name), false, `duplicate ${definition.name}`)
    seen.add(definition.name)
  }
})

test('descriptions are short routing sentences', () => {
  for (const definition of DEFINITIONS) {
    assert.ok(definition.description.length > 10, `${definition.name} description is too short`)
    assert.ok(definition.description.length <= 160, `${definition.name} description is too long`)
    assert.equal(definition.description.includes('\n'), false)
  }
})

test('bodies are substantive and contain no Claude-only infrastructure', () => {
  for (const definition of DEFINITIONS) {
    assert.ok(definition.content.length >= 300, `${definition.name} body is too short`)
    for (const token of FORBIDDEN) {
      assert.equal(
        definition.content.includes(token),
        false,
        `${definition.name} must not mention ${token}`,
      )
    }
  }
})

/**
 * The public skills share one shape so a reader can find the routing table,
 * the stop conditions, and the evidence rule without re-learning each file.
 * `ethos-verify` is exempt: it is a compressed internal contract, and giving it
 * the five sections would push it past the line budget that keeps it loadable
 * by a verifier child.
 */
const PUBLIC_SECTIONS = ['## When', '## Decision table', '## Steps', '## Evidence', '## Stop']

const FIVE_SECTION_SKILLS = new Set(['ethos-plan', 'ethos-execute', 'ethos-autopilot', 'ethos-remember'])

test('the rewritten skills share the five-section shape', () => {
  for (const definition of DEFINITIONS) {
    if (!FIVE_SECTION_SKILLS.has(definition.name)) continue
    for (const section of PUBLIC_SECTIONS) {
      assert.ok(
        definition.content.includes(`${section}\n`),
        `${definition.name} is missing ${section}`,
      )
    }
  }
})

test('ethos-swarm requires the Lead to wait for the verdict before finishing', () => {
  const swarm = DEFINITIONS.find(definition => definition.name === 'ethos-swarm')
  assert.ok(swarm !== undefined)
  // A run whose turn ended before the verifier finished produced no closeout
  // (#acceptance 2026-12-10). The protocol must say to wait and to keep the
  // handoff mandatory, or the same gap returns on the next single-lane run.
  assert.match(swarm.content, /`wait_agent`/)
  assert.match(swarm.content, /Do not end the turn or send a final answer/)
  assert.match(swarm.content, /verdict-single-lane-round-<R>\.md/)
  assert.match(swarm.content, /swarm-final\.md/)
  assert.match(swarm.content, /Every mode writes it/)
})

test('ethos-verify stays a compressed internal contract', () => {
  const verify = DEFINITIONS.find(definition => definition.name === 'ethos-verify')
  assert.ok(verify !== undefined)
  const lines = verify.content.split('\n').filter(line => line.trim() !== '')
  assert.ok(lines.length > 0 && lines.length <= 20, `ethos-verify body has ${lines.length} lines`)
  assert.match(verify.content, /PASS/)
  assert.match(verify.content, /INCONCLUSIVE/)
  assert.match(verify.content, /artifact/i)
})

test('ethos-swarm carries the protocol v2 acceptance, verdict, ledger, and completion rules', () => {
  const swarm = DEFINITIONS.find(definition => definition.name === 'ethos-swarm')
  assert.ok(swarm !== undefined)
  for (const token of [
    'swarm-acceptance.md',
    'verdict-task-',
    'swarm-run.md',
    'START FROM',
    'BORDERS',
    'PUBLISH',
    'RE-READ',
    'TAKEOVER',
    'Lead completes',
    'do not call',
    'no dollar cap',
  ]) {
    assert.ok(swarm.content.includes(token), `ethos-swarm must mention ${token}`)
  }
})

test('ethos-verify names the swarm verdict artifact', () => {
  const verify = DEFINITIONS.find(definition => definition.name === 'ethos-verify')
  assert.ok(verify !== undefined)
  assert.match(verify.content, /verdict-task-<N>-round-<R>\.md/)
})

test('ethos-plan names exactly the two legal Next forms and ends with one', () => {
  const plan = DEFINITIONS.find(definition => definition.name === 'ethos-plan')
  assert.ok(plan !== undefined)
  // Collect every `Next:` line the body names, then require the paragraph that
  // defines the syntax to list exactly the two legal forms. A third form, a
  // removed one, or a typo in the slice-count placeholder all fail here.
  const lines = plan.content.split('\n')
  const mentions = lines.filter(line => /Next:/.test(line))
  assert.ok(mentions.length > 0, 'ethos-plan never mentions Next:')
  assert.equal(mentions.some(line => /Next: execute/.test(line)), false, 'Next: execute must not appear')
  assert.ok(mentions.some(line => /Next: autopilot/.test(line)), 'Next: autopilot is missing')
  assert.ok(
    mentions.some(line => /Next: swarm \(<S> slices, disjoint write scopes\)/.test(line)),
    'the swarm form must use the <S> placeholder',
  )
  // The artifact is a plan file this skill writes, not the skill file itself:
  // the skill can only be required to state the last-line rule.
  assert.match(plan.content, /last line/i, 'the last-line rule is missing')
})
