import assert from 'node:assert/strict'
import test from 'node:test'

import { parseSkillDocument } from '../src/lib/frontmatter.ts'

test('parses the scalar frontmatter used by skills', () => {
  const { meta, body } = parseSkillDocument([
    '---',
    'name: ethos-example',
    'description: "A short routing sentence"',
    "whenToUse: 'When the example runs'",
    'enabled: true',
    'disabled: false',
    '---',
    '',
    '# Example',
    '',
    'Body.',
  ].join('\n'))

  assert.equal(meta.name, 'ethos-example')
  assert.equal(meta.description, 'A short routing sentence')
  assert.equal(meta.whenToUse, 'When the example runs')
  assert.equal(meta.enabled, true)
  assert.equal(meta.disabled, false)
  assert.equal(body, '# Example\n\nBody.')
})

test('keeps a colon inside a description', () => {
  const { meta } = parseSkillDocument('---\nname: ethos-x\ndescription: Plan first: then build\n---\nbody')
  assert.equal(meta.description, 'Plan first: then build')
})

test('returns the whole document when no frontmatter is present', () => {
  const { meta, body } = parseSkillDocument('# No frontmatter\n\nText.')
  assert.deepEqual(meta, {})
  assert.equal(body, '# No frontmatter\n\nText.')
})

test('ignores comments and malformed lines', () => {
  const { meta } = parseSkillDocument('---\n# comment\nnot a pair\nname: ethos-y\n---\nbody')
  assert.equal(meta.name, 'ethos-y')
  assert.equal(meta['not a pair'], undefined)
})
