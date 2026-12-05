#!/usr/bin/env node
/**
 * Repository health check for dsh-ethos.
 *
 * This is intentionally a plain Node script: it imports only `node:` builtins
 * and repository files, so the check runs on a clean checkout with no install
 * step. The TypeScript it imports is executed through Node's native type
 * stripping, which is why `engines.node` sets a floor of 22.18.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadSkillDefinitions } from '../src/lib/skills.ts'
import { SCAFFOLD_DIRECTORIES } from '../src/lib/state.ts'
import type { Manifest } from './manifest.ts'
import { lintPresetPatches } from './preset-lint.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const failures: string[] = []
const passes: string[] = []

function check(condition: boolean, label: string, detail = ''): void {
  if (condition) passes.push(detail === '' ? label : `${label}: ${detail}`)
  else failures.push(detail === '' ? label : `${label}: ${detail}`)
}

function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(join(ROOT, relative), 'utf8')) as T
}

const manifest = readJson<Manifest>('package.json')
check(manifest.name === 'dsh-ethos', 'package name', manifest.name ?? '')
check(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version ?? ''), 'package version is semver', manifest.version ?? '')
const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')
check(changelog.includes(`## [${manifest.version ?? ''}]`), 'CHANGELOG section for package version', manifest.version ?? '')
check(manifest.type === 'module', 'ESM package')
check(manifest.engines?.dsh === '>=0.2.2-rc.5 <0.3.0', 'engines.dsh', manifest.engines?.dsh ?? '')
check(manifest.dependencies === undefined, 'no runtime dependencies')
check(manifest.peerDependencies === undefined, 'no peer dependencies')
check(manifest.bin === undefined, 'no standalone CLI')
for (const hook of ['prepare', 'prepublish', 'prepack', 'preinstall', 'install', 'postinstall']) {
  check(manifest.scripts?.[hook] === undefined, 'no install-time lifecycle hook', hook)
}
check(typeof manifest.scripts?.build === 'string' && manifest.scripts.build.includes('tsc'), 'build script compiles TypeScript', manifest.scripts?.build ?? '')
check(Array.isArray(manifest.dsh?.bundle?.patch) && manifest.dsh.bundle.patch.length === 3, 'bundle patch array')

for (const path of [
  'dist/index.js',
  'cordis.patch.yml',
  'presets/ethos.patch.yml',
  'presets/agents.patch.yml',
  'locale/en.json',
  'locale/zh.json',
  'icon.svg',
  'LICENSE',
  'NOTICE',
  'README.md',
  'README.en.md',
  'docs/DETAIL.md',
  'docs/PARITY.md',
  'docs/ARCHITECTURE.md',
  'docs/INSTALL.md',
]) {
  check(existsSync(join(ROOT, path)), 'file exists', path)
}

interface LocaleFile {
  meta?: { title?: unknown; description?: unknown; detail?: unknown }
}

for (const language of ['en', 'zh']) {
  const locale = readJson<LocaleFile>(`locale/${language}.json`)
  check(typeof locale.meta?.title === 'string', `locale ${language} title`)
  check(typeof locale.meta?.description === 'string', `locale ${language} description`)
  const detail = locale.meta?.detail
  check(typeof detail === 'string' && detail.endsWith('.md'), `locale ${language} detail path`, typeof detail === 'string' ? detail : '')
  check(typeof detail === 'string' && existsSync(join(ROOT, detail)), `locale ${language} detail file`, typeof detail === 'string' ? detail : '')
}

const icon = join(ROOT, 'icon.svg')
check(statSync(icon).size <= 256 * 1024, 'icon size', `${statSync(icon).size} bytes`)
check(readFileSync(icon, 'utf8').startsWith('<svg'), 'icon is SVG')

const { definitions, error } = loadSkillDefinitions()
check(error === undefined, 'skills directory readable')
check(definitions.length === 22, 'skill count', String(definitions.length))

const names = new Set<string>()
for (const definition of definitions) {
  check(definition.name.startsWith('ethos-'), 'skill prefix', definition.name)
  check(!names.has(definition.name), 'unique skill name', definition.name)
  names.add(definition.name)
  check(definition.description.length > 10 && definition.description.length <= 160, 'skill description length', definition.name)
  check(definition.content.length >= 300, 'skill body length', definition.name)
}
const directories = readdirSync(join(ROOT, 'skills'), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort()
check(JSON.stringify(directories) === JSON.stringify([...names].sort()), 'skill directories match definitions')

const mainPatch = readFileSync(join(ROOT, 'presets', 'ethos.patch.yml'), 'utf8')
const childPatch = readFileSync(join(ROOT, 'presets', 'agents.patch.yml'), 'utf8')
check(mainPatch.includes('id: preset-ethos\n'), 'main preset row')
check(mainPatch.includes('allowedAgentPresets:'), 'child preset allowlist')
check(mainPatch.includes('agentPreset: ethos-exec'), 'default child preset')
for (const preset of ['explore', 'plan', 'exec', 'review', 'verify']) {
  check(childPatch.includes(`id: preset-ethos-${preset}\n`), 'child preset', preset)
}
check(!mainPatch.includes('\t') && !childPatch.includes('\t'), 'YAML uses spaces')

const { blocks: todoBlocks, issues: todoIssues } = lintPresetPatches(ROOT, manifest)
check(todoBlocks.length >= 4, 'tool-todo blocks declared', String(todoBlocks.length))
for (const issue of todoIssues) check(false, 'tool-todo config', issue)

const readmeFiles = (manifest.files ?? []).filter(entry => /^README.*\.md$/.test(entry)).sort()
check(readmeFiles.length >= 2, 'bilingual README files', readmeFiles.join(', '))
for (const surface of [...readmeFiles, 'docs/ARCHITECTURE.md', 'docs/INSTALL.md']) {
  let text = ''
  try {
    text = readFileSync(join(ROOT, surface), 'utf8')
  } catch {
    check(false, 'artifact docs readable', surface)
    continue
  }
  const missing = SCAFFOLD_DIRECTORIES.filter(name => !text.includes(`${name}/`))
  check(missing.length === 0, `scaffold dirs documented in ${surface}`, missing.join(', '))
}

const forbidden = ['.omc/', 'CLAUDE.md', 'Task(subagent_type', 'mcp__', 'tmux', 'statusline', 'haiku', 'sonnet', 'opus']
for (const definition of definitions) {
  const hit = forbidden.find(token => definition.content.includes(token))
  check(hit === undefined, `no Claude-only token in ${definition.name}`, hit ?? '')
}

for (const line of passes) console.log(`PASS ${line}`)
for (const line of failures) console.error(`FAIL ${line}`)
console.log(`\n${passes.length} checks passed, ${failures.length} failed.`)
process.exitCode = failures.length === 0 ? 0 : 1
