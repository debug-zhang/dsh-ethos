#!/usr/bin/env node
/**
 * Repository health check for dsh-ethos.
 *
 * This is intentionally a plain Node script: it imports only `node:` builtins
 * and repository files, so the check runs on a clean checkout with no install
 * step. The TypeScript it imports is executed through Node's native type
 * stripping, which is why `engines.node` sets a floor of 22.18.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadSkillDefinitions } from '../src/lib/skills.ts'
import { SCAFFOLD_DIRECTORIES } from '../src/lib/state.ts'
import type { Manifest } from './manifest.ts'
import { lintPresetPatches } from './preset-lint.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKIPPED_ROOTS = new Set(['node_modules', '.git', 'dist', '.ethos'])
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

// --- documentation gate ----------------------------------------------------

/** Stale paths or build claims that would mislead a reader after the rewrite. */
const DOCUMENTATION_TOKENS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /(?<!dist\/)index\.js/, label: 'bare index.js reference' },
  { pattern: /(?<!\$DSH_INSTALL_DIR\/)lib\/[a-z-]+\.js/, label: 'lib/*.js reference' },
  { pattern: /scripts\/[a-z-]+\.mjs/, label: '.mjs script reference' },
  { pattern: /tests\/[a-z-]+\.test\.mjs/, label: '.mjs test reference' },
  { pattern: /zero build step|Plain JS|(?<!安装期)零构建|build-free/i, label: 'stale zero-build claim' },
]

const documentationSurfaces = [
  'README.md',
  'README.zh.md',
  'CONTRIBUTING.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  ...readdirSync(join(ROOT, 'docs')).filter(name => name.endsWith('.md')).map(name => `docs/${name}`),
]
for (const surface of documentationSurfaces) {
  const text = readFileSync(join(ROOT, surface), 'utf8')
  for (const token of DOCUMENTATION_TOKENS) {
    check(!token.pattern.test(text), `docs clean: ${token.label}`, surface)
  }
}

// --- version and documentation consistency --------------------------------

/**
 * Every `#vX.Y.Z` install pin in a shipped README must name the version this
 * checkout declares. `CHANGELOG.md` and `.github/release-notes/**` are exempt on
 * purpose: keeping older version numbers alive is their whole job.
 */
const pkgVersion = manifest.version ?? ''
for (const surface of ['README.md', 'README.zh.md']) {
  const pins = [...readFileSync(join(ROOT, surface), 'utf8').matchAll(/#v(\d+\.\d+\.\d+)/g)].map(match => match[1])
  check(
    pins.length > 0 && pins.every(pin => pin === pkgVersion),
    'README version pin matches package.json',
    pins.length === 0 ? `${surface}: no #vX.Y.Z pin found` : `${surface}: ${pins.join(', ')} (package.json: ${pkgVersion})`,
  )
}

/**
 * Every `## [x.y.z]` section needs a link definition, and `[Unreleased]` must
 * diff from the newest section: a stale base silently hides releases.
 */
const changelogSections = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map(match => match[1])
const changelogDefinitions = new Set([...changelog.matchAll(/^\[(\d+\.\d+\.\d+)\]:/gm)].map(match => match[1]))
for (const section of changelogSections) {
  check(changelogDefinitions.has(section), 'CHANGELOG link definition', `CHANGELOG.md: [${section}]:`)
}
const newestSection = changelogSections[0] ?? ''
const unreleasedTarget = /^\[Unreleased\]:\s*(\S+)/m.exec(changelog)?.[1] ?? ''
check(
  newestSection !== '' && unreleasedTarget.endsWith(`v${newestSection}...HEAD`),
  'CHANGELOG Unreleased compares from the newest release',
  `CHANGELOG.md: ${unreleasedTarget === '' ? 'no [Unreleased] link' : `[Unreleased] -> ${unreleasedTarget}`} (newest section: ${newestSection})`,
)

/**
 * `docs/ARCHITECTURE.md` documents the host row's `name`; reading it out of the
 * patch file keeps the comment from describing a row that no longer exists.
 */
const hostName = /- id: ethos-host\s*\n\s+name: '([^']+)'/.exec(readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8'))?.[1] ?? ''
check(
  hostName !== '' && readFileSync(join(ROOT, 'docs/ARCHITECTURE.md'), 'utf8').includes(hostName),
  'ARCHITECTURE documents the host row name',
  hostName === '' ? 'cordis.patch.yml: no ethos-host name' : `cordis.patch.yml names ${hostName}`,
)

// --- TypeScript 100% invariants -------------------------------------------

/** Walk the working tree; generated, vendored, and artifact roots are skipped. */
function walk(directory: string, relative = ''): string[] {
  const files: string[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const child = relative === '' ? entry.name : `${relative}/${entry.name}`
    if (SKIPPED_ROOTS.has(entry.name)) continue
    if (entry.isDirectory()) files.push(...walk(join(directory, entry.name), child))
    else files.push(child)
  }
  return files
}

const tree = walk(ROOT)
const handWritten = tree.filter(path => /\.(?:js|mjs|cjs|jsx)$/.test(path))
check(handWritten.length === 0, 'no hand-written JavaScript outside dist', handWritten.join(', '))

const sourceFiles = tree.filter(path => path.startsWith('src/') && path.endsWith('.ts')).sort()
const expectedDist = sourceFiles.map(path => path.replace(/^src\//, 'dist/').replace(/\.ts$/, '.js'))
const actualDist = existsSync(join(ROOT, 'dist')) ? walk(join(ROOT, 'dist')).map(path => `dist/${path}`).sort() : []
check(
  JSON.stringify(expectedDist) === JSON.stringify(actualDist),
  'dist matches src one-to-one',
  `${expectedDist.length} expected / ${actualDist.length} emitted`,
)

const entry = manifest.exports?.['.']
check(
  typeof entry === 'string' && entry.endsWith('.js') && existsSync(join(ROOT, entry)),
  'package entry is compiled JavaScript',
  typeof entry === 'string' ? entry : '',
)
const shipped = manifest.files ?? []
check(shipped.includes('dist') && !shipped.includes('src'), 'files ships dist and not src', shipped.join(', '))

const tsconfig = readJson<{ compilerOptions?: Record<string, unknown> }>('tsconfig.json')
const compilerOptions = tsconfig.compilerOptions ?? {}
for (const flag of ['strict', 'erasableSyntaxOnly', 'allowImportingTsExtensions']) {
  check(compilerOptions[flag] === true, `tsconfig ${flag}`, String(compilerOptions[flag]))
}

const devDependencies = manifest.devDependencies ?? {}
check(
  JSON.stringify(Object.keys(devDependencies).sort()) === JSON.stringify(['@types/node', 'typescript']),
  'devDependencies are bounded',
  Object.keys(devDependencies).join(', '),
)
check(devDependencies.typescript === '5.9.3', 'typescript is pinned exactly', devDependencies.typescript ?? '')

const productionSources = tree.filter(path => /^(?:src|scripts)\//.test(path) && path.endsWith('.ts'))
const testSources = tree.filter(path => path.startsWith('tests/') && path.endsWith('.ts'))

const distCheck = spawnSync('git', ['check-ignore', '-v', 'dist/index.js'], { cwd: ROOT, encoding: 'utf8' })
check(
  distCheck.error !== undefined || distCheck.status !== 0,
  'dist is not gitignored',
  distCheck.error === undefined ? (distCheck.stdout.trim() || 'not ignored') : 'git unavailable',
)

/** Every remaining `as` cast in shipped code, with the budget each file may use. */
const CAST_BUDGET: Record<string, number> = {
  'src/lib/doctor.ts': 1,
  'src/lib/errors.ts': 1,
  'src/lib/services.ts': 1,
  'src/lib/state.ts': 2,
  'scripts/check-pack.ts': 1,
  'scripts/check.ts': 1,
  'scripts/release-check.ts': 2,
}
for (const file of productionSources) {
  const text = readFileSync(join(ROOT, file), 'utf8')
  const casts = (text.match(/\bas\s+(?:[A-Z]|\{|readonly\b)/g) ?? []).length
  const budget = CAST_BUDGET[file] ?? 0
  check(casts <= budget, 'cast budget', `${file}: ${casts}/${budget}`)
}

const lockfile = readJson<{
  version?: string
  packages?: Record<string, { version?: string; devDependencies?: Record<string, string>; engines?: Record<string, string> }>
}>('package-lock.json')
const lockRoot = lockfile.packages?.[''] ?? {}
check(lockfile.version === manifest.version && lockRoot.version === manifest.version, 'lockfile version matches package.json', `${lockfile.version ?? ''} / ${lockRoot.version ?? ''}`)
check(
  JSON.stringify(lockRoot.devDependencies ?? {}) === JSON.stringify(devDependencies),
  'lockfile devDependencies match package.json',
  JSON.stringify(lockRoot.devDependencies ?? {}),
)
check(
  JSON.stringify(lockRoot.engines ?? {}) === JSON.stringify(manifest.engines ?? {}),
  'lockfile engines match package.json',
  JSON.stringify(lockRoot.engines ?? {}),
)

const escapes = { ignore: [] as string[], any: [] as string[], productionUnknown: [] as string[], testUnknown: [] as string[] }
for (const file of [...productionSources, ...testSources]) {
  const text = readFileSync(join(ROOT, file), 'utf8')
  if (/@ts-(?:ignore|nocheck)\b/.test(text)) escapes.ignore.push(file)
  if (/\bas\s+any\b/.test(text)) escapes.any.push(file)
  if (/as\s+unknown\s+as/.test(text)) {
    if (file.startsWith('tests/')) escapes.testUnknown.push(file)
    else escapes.productionUnknown.push(file)
  }
}
check(escapes.ignore.length === 0, 'no type-suppression directives', escapes.ignore.join(', '))
check(escapes.any.length === 0, 'no explicit any casts', escapes.any.join(', '))
check(escapes.productionUnknown.length === 0, 'no unchecked double cast in shipped code', escapes.productionUnknown.join(', '))
check(escapes.testUnknown.length <= 8, 'test double casts stay bounded', `${escapes.testUnknown.length} files`)

for (const line of passes) console.log(`PASS ${line}`)
for (const line of failures) console.error(`FAIL ${line}`)
console.log(`\n${passes.length} checks passed, ${failures.length} failed.`)
process.exitCode = failures.length === 0 ? 0 : 1
