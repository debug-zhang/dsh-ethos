import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { loadSkillDefinitions } from '../src/lib/skills.ts'
import { withoutFencedBlocks } from '../scripts/markdown.ts'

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
 * An enumerated schema key is inert until the prose names it and its values:
 * `repoQualityClass` was declared in ethos-ralph and consumed by nothing, so a
 * `library` repository got the same acceptance bar as a prototype. This asserts
 * presence, not meaning — a prose sentence naming all three values passes, and
 * only review can judge whether the rules are right. The prose is the parsed
 * body (src/lib/skills.ts:72, trimmed at src/lib/frontmatter.ts:46) minus its
 * column-0 fenced blocks, because the schema lives inside one. The assertion
 * that the declaration is gone is the fail-closed half: if a fence is ever
 * indented, the strip stops matching that block and every value would then be
 * "found" in the schema line that declares it.
 */
const ENUM_SCHEMA = /"([A-Za-z][A-Za-z0-9]*)":\s*"([^"|]+(?:\|[^"|]+)+)"/g
const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

test('every enumerated schema key names its values in prose', () => {
  for (const definition of DEFINITIONS) {
    const prose = withoutFencedBlocks(definition.content)
    for (const declaration of definition.content.matchAll(ENUM_SCHEMA)) {
      const key = declaration[1] ?? ''
      assert.equal(
        prose.includes(declaration[0]),
        false,
        `${definition.name}: put the ${key} declaration in a column-0 fenced block; until it is, the assertions below pass on the schema line itself`,
      )
      assert.ok(
        new RegExp(`\\b${escapeRegExp(key)}\\b`).test(prose),
        `${definition.name}: ${key} is never named outside its fence, so its values describe a key nothing reads`,
      )
      for (const value of (declaration[2] ?? '').split('|').map(entry => entry.trim())) {
        assert.ok(
          new RegExp(`\\b${escapeRegExp(value)}\\b`).test(prose),
          `${definition.name}: ${key} never names ${value} outside its fence`,
        )
      }
    }
  }
})
