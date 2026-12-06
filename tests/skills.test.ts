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

/**
 * An enumerated schema key is inert until the prose says what each value does:
 * `repoQualityClass` was declared in ethos-ralph and consumed by nothing, so a
 * `library` repository got the same acceptance bar as a prototype. The prose is
 * the body minus its fenced blocks, because `definition.content` is the body
 * verbatim (src/lib/skills.ts:72) and the schema lives inside a fence. The first
 * assertion is the fail-closed half: if a fence is ever re-indented or re-tagged
 * the strip stops matching that block, and every value would then be "found" in
 * the schema line that declares it.
 */
const ENUM_SCHEMA = /"([A-Za-z][A-Za-z0-9]*)":\s*"([^"|]+(?:\|[^"|]+)+)"/g
const FENCED_BLOCK = /^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm

test('every enumerated schema key is explained in prose', () => {
  for (const definition of DEFINITIONS) {
    const prose = definition.content.replace(FENCED_BLOCK, '')
    for (const declaration of definition.content.matchAll(ENUM_SCHEMA)) {
      const key = declaration[1] ?? ''
      assert.equal(
        prose.includes(declaration[0]),
        false,
        `${definition.name}: the ${key} declaration was not stripped, so the assertions below would pass on the schema line itself`,
      )
      for (const value of (declaration[2] ?? '').split('|').map(entry => entry.trim())) {
        const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        assert.ok(
          new RegExp(`\\b${escaped}\\b`).test(prose),
          `${definition.name}: ${key} never explains ${value}`,
        )
      }
    }
  }
})
