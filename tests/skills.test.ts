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

test('ships exactly 22 valid skills', () => {
  assert.equal(DEFINITIONS.length, 22)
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
