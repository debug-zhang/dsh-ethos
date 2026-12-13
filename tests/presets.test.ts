import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { lintPresetPatches, patchFilesFromManifest } from '../scripts/preset-lint.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const main = readFileSync(join(ROOT, 'presets', 'ethos.patch.yml'), 'utf8')
const children = readFileSync(join(ROOT, 'presets', 'agents.patch.yml'), 'utf8')

test('main preset declares the ethos composition', () => {
  assert.match(main, /id: preset-ethos\n/)
  assert.match(main, /^ {8}id: ethos$/m)
  assert.match(main, /agentPreset: ethos-exec/)
  assert.match(main, /allowedAgentPresets:/)
  for (const preset of ['ethos-explore', 'ethos-plan', 'ethos-exec', 'ethos-review', 'ethos-verify']) {
    assert.match(main, new RegExp(`^ {20}- ${preset}$`, 'm'))
  }
  assert.equal(/tool-ralph/.test(main), false, 'the main preset must not ship the removed ralph tool')
  assert.match(main, /maxDepth: 1/)
})

test('main preset mounts plan-mode at preset level with a row-level isolate', () => {
  // The plugin must sit beside the other preset plugins: a nested group realm
  // left `planMode` and `exit_plan_mode` unreachable from the live agent (#17).
  // The row still declares its own isolate realm, because the preset registry
  // rejects a service that a preset publishes into the root realm.
  assert.match(main, /^ {10}- id: plan-mode\n {12}name: '@deepseek-ai\/dsh-plan-mode'\n {12}isolate:\n {14}planMode: true\n/m)
  assert.equal(/- id: planning\n/.test(main), false, 'plan-mode must not sit inside a planning group')
})

test('child patch declares five capability-scoped presets', () => {
  for (const preset of ['explore', 'plan', 'exec', 'review', 'verify']) {
    assert.match(children, new RegExp(`id: preset-ethos-${preset}\\n`))
    assert.match(children, new RegExp(`^ {8}id: ethos-${preset}$`, 'm'))
  }
})

test('child preset descriptions say Ethos delegates them, and keep their names', () => {
  // DSH's preset registry exposes only id/name/description/order, so a preset
  // cannot be hidden from the picker. The description is the only place left to
  // tell users the Lead delegates these presets rather than users picking them.
  const expected: Record<string, string> = {
    explore: 'Ethos Explore',
    plan: 'Ethos Plan',
    exec: 'Ethos Exec',
    review: 'Ethos Review',
    verify: 'Ethos Verify',
  }
  for (const [preset, name] of Object.entries(expected)) {
    const start = children.indexOf(`- id: preset-ethos-${preset}\n`)
    assert.notEqual(start, -1, `preset-ethos-${preset} is missing`)
    const next = children.indexOf('- id: preset-ethos-', start + 1)
    const section = children.slice(start, next === -1 ? undefined : next)

    const nameLine = /^ {8}name: (.+)$/m.exec(section)
    assert.ok(nameLine !== null, `preset-ethos-${preset} declares no name`)
    assert.equal(nameLine[1].trim(), name, `preset-ethos-${preset} must keep its picker name`)

    const descriptionLine = /^ {8}description: (.+)$/m.exec(section)
    assert.ok(descriptionLine !== null, `preset-ethos-${preset} declares no description`)
    assert.match(descriptionLine[1], /^由 DSH Ethos 自动委派，通常无需手动选择[：:]/)
  }
})

test('read-only presets do not receive write or edit', () => {
  for (const section of children.split('- id: preset-ethos-').slice(1)) {
    if (/id: ethos-(explore|plan|review|verify)\b/.test(section)) {
      assert.match(section, /write: false/)
      assert.match(section, /edit: false/)
    }
  }
})

test('every child preset carries peer messaging without a nested spawn tool', () => {
  const sections = children.split('- id: preset-ethos-').slice(1)
  assert.equal(sections.length, 5)
  for (const section of sections) {
    assert.match(
      section,
      /- id: tool-subagent-control\n\s+name: '@deepseek-ai\/dsh-tool-subagent-control'\n\s+config:\n\s+interrupt: false/,
    )
    assert.equal(/name: '@deepseek-ai\/dsh-tool-subagent'\n/.test(section), false, 'child presets must not spawn grandchildren')
  }

  const exec = sections.find(section => section.includes('id: ethos-exec'))
  assert.ok(exec !== undefined, 'ethos-exec preset is missing')
  const fsStart = exec.indexOf('- id: tool-fs')
  assert.notEqual(fsStart, -1, 'ethos-exec must ship a tool-fs block')
  const fsEnd = exec.indexOf('- id:', fsStart + 1)
  const fsBlock = exec.slice(fsStart, fsEnd === -1 ? undefined : fsEnd)
  assert.match(fsBlock, /name: '@deepseek-ai\/dsh-tool-fs'/)
  assert.match(fsBlock, /write: true/)
  assert.match(fsBlock, /edit: true/)

  for (const section of sections) {
    assert.equal(/- id: tool-workflow\n/.test(section), false, 'child presets must not run a workflow loop')
    assert.equal(/- id: tool-ralph\n/.test(section), false, 'child presets must not run ralph')
  }

  const verify = sections.find(section => section.includes('id: ethos-verify'))
  assert.ok(verify !== undefined, 'ethos-verify preset is missing')
  assert.match(verify, /- id: tool-bash\n/)
  assert.match(verify, /- id: tool-pwsh\n/)

  for (const section of sections) {
    if (/\bid: ethos-(explore|plan|review)\b/.test(section)) {
      assert.equal(/- id: tool-bash\n/.test(section), false, 'read-only presets must not get a shell')
      assert.equal(/- id: tool-pwsh\n/.test(section), false, 'read-only presets must not get PowerShell')
    }
  }
})

test('preset files use spaces, not tabs', () => {
  assert.equal(main.includes('\t'), false)
  assert.equal(children.includes('\t'), false)
})

test('every tool-todo block configures allowParallelInProgress', () => {
  // DSH has no default for this value and refuses to load a composition that
  // omits it (v0.1.2 shipped three child presets with exactly that defect).
  const { blocks, issues } = lintPresetPatches(ROOT, manifest)
  assert.deepEqual(issues, [])
  assert.ok(blocks.length >= 4, `expected at least 4 tool-todo blocks, found ${blocks.length}`)
  for (const block of blocks) {
    assert.equal(block.hasConfig, true, `${block.file}:${block.line} has no config block`)
    assert.match(block.value ?? '', /^(true|false)$/)
  }
})

test('the rejected oh-my-dsh name does not appear in the composition', () => {
  assert.equal(main.includes('oh-my-dsh'), false)
  assert.equal(children.includes('oh-my-dsh'), false)
})

test('the retired office package is replaced by the document row', () => {
  // DSH 0.3.0-rc.1 no longer ships `@deepseek-ai/dsh-tool-office`; a single
  // stale row fails the whole composition at load. The replacement is the
  // `tool-document` row declared by the 0.3.0-rc.1 standard preset.
  const patchFiles = patchFilesFromManifest(manifest)
  assert.ok(patchFiles.length > 0, 'the manifest must declare bundle patch files')
  for (const relative of patchFiles) {
    const text = readFileSync(join(ROOT, relative), 'utf8')
    assert.equal(text.includes('dsh-tool-office'), false, `${relative} names the retired dsh-tool-office package`)
    assert.equal(/- id: tool-office\b/.test(text), false, `${relative} declares a retired tool-office row`)
  }
  assert.match(main, /- id: tool-document\n\s+name: '@deepseek-ai\/dsh-tool-document'/)
})
