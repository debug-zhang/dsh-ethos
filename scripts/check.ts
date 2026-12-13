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

import { EXPECTED_COMMANDS } from '../src/lib/doctor.ts'
import { loadSkillDefinitions } from '../src/lib/skills.ts'
import { SCAFFOLD_DIRECTORIES, SCAFFOLD_FILES } from '../src/lib/state.ts'
import type { Manifest } from './manifest.ts'
import { artifactTreeEntries } from './markdown.ts'
import { lintPresetPatches, patchFilesFromManifest } from './preset-lint.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKIPPED_ROOTS = new Set(['node_modules', '.git', 'dist', '.ethos'])
const failures: string[] = []
const passes: string[] = []
const skips: string[] = []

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
check(manifest.engines?.dsh === '^0.3.0-rc.1', 'engines.dsh', manifest.engines?.dsh ?? '')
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

const { definitions, invalid, error } = loadSkillDefinitions()
check(error === undefined, 'skills directory readable')
check(invalid.length === 0, 'no invalid skill directories', invalid.join('; '))
check(definitions.length === 14, 'skill count', String(definitions.length))

const EXPECTED_SKILL_NAMES = [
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
check(
  JSON.stringify(definitions.map(definition => definition.name).sort()) === JSON.stringify(EXPECTED_SKILL_NAMES),
  'exact skill names',
  definitions.map(definition => definition.name).join(', '),
)

const verifyDefinition = definitions.find(definition => definition.name === 'ethos-verify')
const verifyBodyLines = verifyDefinition === undefined
  ? 0
  : verifyDefinition.content.split('\n').filter(line => line.trim() !== '').length
check(verifyBodyLines > 0 && verifyBodyLines <= 20, 'ethos-verify body is at most 20 lines', String(verifyBodyLines))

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

/**
 * DSH 0.3.0-rc.1 dropped `@deepseek-ai/dsh-tool-office`. A bundle patch that
 * still names the package or declares its row is rejected at load time, taking
 * every preset in that file with it, so the retired names are checked across
 * every declared patch file rather than only the one that used to carry them.
 */
const retiredOfficeReferences: string[] = []
for (const relative of patchFilesFromManifest(manifest)) {
  let text = ''
  try {
    text = readFileSync(join(ROOT, relative), 'utf8')
  } catch {
    retiredOfficeReferences.push(`${relative}: unreadable`)
    continue
  }
  if (text.includes('dsh-tool-office')) retiredOfficeReferences.push(`${relative}: dsh-tool-office`)
  if (/- id: tool-office\b/.test(text)) retiredOfficeReferences.push(`${relative}: tool-office row`)
}
check(retiredOfficeReferences.length === 0, 'no retired tool-office in bundle patches', retiredOfficeReferences.join('; '))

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

/**
 * The scaffold contract is the allowlist for `.ethos/` names in shipped docs:
 * a name the docs promise and `/ethos-setup` never creates is a documentation
 * bug. Both the fenced artifact tree and inline `.ethos/<name>` references are
 * checked. `.gitignore` and `config.json` are infrastructure, not scaffold
 * entries.
 */
const SCAFFOLD_ALLOWLIST = new Set([
  ...SCAFFOLD_DIRECTORIES,
  ...SCAFFOLD_FILES,
  '.gitignore',
  'config.json',
])

const readmeSurfaces = ['README.md', 'README.zh.md']
const readmeTrees = new Map<string, string[]>()
const scaffoldSurfaces = [
  ...readdirSync(ROOT).filter(name => /^README.*\.md$/.test(name)).sort(),
  ...readdirSync(join(ROOT, 'docs')).filter(name => name.endsWith('.md')).map(name => `docs/${name}`).sort(),
]
for (const surface of scaffoldSurfaces) {
  const text = readFileSync(join(ROOT, surface), 'utf8')
  const trees = artifactTreeEntries(text)
  if (readmeSurfaces.includes(surface)) readmeTrees.set(surface, trees)
  const inline = [...text.matchAll(/\.ethos\/([A-Za-z0-9._-]+)/g)].map(match => match[1] ?? '')
  const unknown = [...new Set([...trees.map(entry => entry.split('/')[0] ?? ''), ...inline])]
    .filter(name => name !== '' && !SCAFFOLD_ALLOWLIST.has(name))
    .sort()
  check(unknown.length === 0, `only scaffolded .ethos entries documented in ${surface}`, unknown.join(', '))
}

/**
 * A tree entry as a `.ethos/`-relative path. Only tree decoration is removed
 * (a leading `./`, a `.ethos/` prefix, a trailing `/` or backtick), never a
 * path component: the reverse assertion must fail when `wiki/index.md` is
 * missing just because some unrelated tree line is also called `index.md`.
 */
function scaffoldRelativePath(entry: string): string {
  return entry.replace(/^\.\/+/, '').replace(/^\.ethos\//, '').replace(/[`/]+$/, '')
}

// The reverse direction: every starter file must be in the README tree, or a
// renamed/removed entry could drift out of the docs while the allowlist stays green.
for (const file of SCAFFOLD_FILES) {
  const target = scaffoldRelativePath(file)
  for (const surface of readmeSurfaces) {
    const entries = readmeTrees.get(surface) ?? []
    const documented = entries.some(entry => scaffoldRelativePath(entry) === target)
    check(documented, `scaffold file documented in ${surface}`, file)
  }
}

const forbidden = ['.omc/', 'CLAUDE.md', 'Task(subagent_type', 'mcp__', 'tmux', 'statusline', 'haiku', 'sonnet', 'opus']
for (const definition of definitions) {
  const hit = forbidden.find(token => definition.content.includes(token))
  check(hit === undefined, `no Claude-only token in ${definition.name}`, hit ?? '')
}

/**
 * Names the v0.2.1 collapse removed. A hit means a skill, a doc, or the host
 * source still points a reader at a workflow that no longer exists: the
 * surviving skill would load, then fail on the missing command.
 */
const REMOVED_CONCEPTS = [
  '/ethos-execute',
  'ethos-team',
  'ethos-ralph',
  'ethos-ralplan',
  'ethos-deep-interview',
  'ethos-sdd',
  'ethos-tdd',
  'ethos-slop-cleaner',
  'ethos-wiki',
  'ethos-recall',
  '/ethos-doctor',
]
const staleReferences: string[] = []
function scanForRemovedConcepts(relative: string): void {
  for (const entry of readdirSync(join(ROOT, relative), { withFileTypes: true })) {
    const child = `${relative}/${entry.name}`
    if (entry.isDirectory()) {
      // Release notes are historical records: an old note naming a removed
      // workflow is accurate for the release it describes.
      if (child === '.github/release-notes') continue
      scanForRemovedConcepts(child)
      continue
    }
    if (!entry.name.endsWith('.md') && !entry.name.endsWith('.ts')) continue
    const text = readFileSync(join(ROOT, child), 'utf8')
    const hit = REMOVED_CONCEPTS.find(token => token === '/ethos-execute'
      // A link to `skills/ethos-execute/SKILL.md` contains this substring; only
      // a slash-prefixed command mention followed by a non-path character counts.
      ? /\/ethos-execute(?![\w/-])/.test(text)
      : text.includes(token))
    if (hit !== undefined) staleReferences.push(`${child}: ${hit}`)
  }
}
for (const surface of ['skills', 'src', 'docs', '.github']) scanForRemovedConcepts(surface)
for (const file of ['README.md', 'README.zh.md', 'CONTRIBUTING.md']) {
  const text = readFileSync(join(ROOT, file), 'utf8')
  const hit = REMOVED_CONCEPTS.find(token => token === '/ethos-execute'
    ? /\/ethos-execute(?![\w/-])/.test(text)
    : text.includes(token))
  if (hit !== undefined) staleReferences.push(`${file}: ${hit}`)
}
check(staleReferences.length === 0, 'no removed workflow named in skills or src', staleReferences.join('; '))

/**
 * The command count appears in user-facing prose as `commands=8` and
 * `commands (8)`. Every occurrence must match the registered count, because a
 * stale "9" is exactly how the previous release shipped a gate that could no
 * longer pass.
 */
const commandCount = EXPECTED_COMMANDS.length
const countDrift: string[] = []
for (const surface of ['README.md', 'README.zh.md', 'CONTRIBUTING.md', ...readdirSync(join(ROOT, 'docs')).filter(name => name.endsWith('.md')).map(name => `docs/${name}`)]) {
  const text = readFileSync(join(ROOT, surface), 'utf8')
  for (const match of text.matchAll(/commands=(\d+)|commands \((\d+)\)/g)) {
    const value = Number(match[1] ?? match[2])
    if (value !== commandCount) countDrift.push(`${surface}: ${match[0]}`)
  }
}
check(countDrift.length === 0, 'documented command count matches the registry', countDrift.join('; '))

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

// --- upstream parity baseline ---------------------------------------------

/**
 * `docs/PARITY.md` pins the trees this repository was written against, and
 * nothing used to read the pin: OMX was surveyed, excluded, and named nowhere.
 * The table is parsed rather than mirrored into a second machine-readable file,
 * so there is one copy of each baseline and no sync assertion to write. No
 * network check here on purpose: `git ls-remote` would fail for reasons
 * unrelated to the change, and drift belongs to a scheduled job.
 */
function tableRows(text: string, heading: string): string[][] {
  const section = text.split(/^## /m).find(block => block.split('\n')[0]?.trim() === heading)
  if (section === undefined) return []
  return section
    .split('\n')
    .filter(line => line.startsWith('|'))
    .slice(2)
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()))
}

const bare = (cell: string): string => cell.replace(/`/g, '').trim()
const parityText = existsSync(join(ROOT, 'docs/PARITY.md'))
  ? readFileSync(join(ROOT, 'docs/PARITY.md'), 'utf8')
  : ''
const baselines = tableRows(parityText, 'Upstream baselines')
check(baselines.length === 2, 'PARITY baseline rows', `${baselines.length} (expected 2)`)
/**
 * Both trees are named, not just counted: swapping one row for any other
 * repository of the same shape would otherwise keep every check green.
 */
for (const required of ['oh-my-claudecode', 'oh-my-codex']) {
  check(
    baselines.some(row => (row[0] ?? '').includes(required)),
    'PARITY baseline names an upstream',
    required,
  )
}
for (const row of baselines) {
  const slug = /github\.com\/([^/)\s]+\/[^/)\s]+)/.exec(row[0] ?? '')?.[1] ?? ''
  const label = slug === '' ? '(no upstream)' : slug
  const ref = bare(row[1] ?? '')
  const commit = bare(row[2] ?? '')
  const date = bare(row[3] ?? '')
  const decision = bare(row[4] ?? '')
  const why = row[5] ?? ''
  check(/\]\(https:\/\/github\.com\/[^)\s]+\)/.test(row[0] ?? ''), 'PARITY baseline upstream is a repository link', label)
  check(/^v\d+\.\d+\.\d+$/.test(ref), 'PARITY baseline ref is a version tag', `${label}: ${ref} (expected vX.Y.Z)`)
  check(/^[0-9a-f]{40}$/.test(commit), 'PARITY baseline commit is a full sha', `${label}: ${commit}`)
  check(/^\d{4}-\d{2}-\d{2}$/.test(date), 'PARITY baseline date is ISO', `${label}: ${date}`)
  check(['keep', 'adapt', 'drop'].includes(decision), 'PARITY baseline decision', `${label}: ${decision}`)
  check(why.length > 0, 'PARITY baseline states a reason', `${label}: ${why.length} characters`)
  if (decision === 'drop') {
    check(why.length > 20, 'PARITY dropped baseline states a reason of 20+ characters', `${label}: ${why.length} characters`)
  }
}

/**
 * The 16 skills in the pinned OMC release that this matrix never accounted for.
 * The list is pinned twice — names and length — because a one-directional
 * membership check would let a row and its name disappear together. Growing the
 * list is a deliberate edit of both numbers.
 */
const UNACCOUNTED_UPSTREAM_SKILLS = [
  'agent-doc-discipline', 'architecture-survey', 'babysit', 'benchmark-checklist',
  'blast-radius', 'correct', 'fix-ci', 'fix-merge-conflicts', 'get-pr-comments',
  'interrogate', 'minimal-code-discipline', 'minimal-prose-discipline', 'principles',
  'release', 'technical-writing', 'typescript-best-practices',
]
const droppedNames = new Set(
  tableRows(parityText, 'Dropped').flatMap(row => [...row.join(' ').matchAll(/`([^`]+)`/g)].map(match => match[1] ?? '')),
)
const unaccounted = UNACCOUNTED_UPSTREAM_SKILLS.filter(name => !droppedNames.has(name))
check(UNACCOUNTED_UPSTREAM_SKILLS.length === 16, 'PARITY unaccounted list size', `${UNACCOUNTED_UPSTREAM_SKILLS.length} (expected 16)`)
check(unaccounted.length === 0, 'PARITY Dropped table names every unaccounted upstream skill', unaccounted.sort().join(', '))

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
 * The DSH floor is prose in the documentation, not only `engines.dsh`, and a
 * reader who follows the stale requirement installs a harness the bundle then
 * refuses. `CHANGELOG.md` and `.github/release-notes/**` are historical records
 * and are deliberately outside this surface list: keeping the old versions in
 * them is their job.
 */
const documentedDshSurfaces = [
  'README.md',
  'README.zh.md',
  'CONTRIBUTING.md',
  ...readdirSync(join(ROOT, 'docs')).filter(name => name.endsWith('.md')).map(name => `docs/${name}`),
  ...readdirSync(join(ROOT, '.github', 'ISSUE_TEMPLATE'))
    .filter(name => name.endsWith('.yml'))
    .map(name => `.github/ISSUE_TEMPLATE/${name}`),
]
const RETIRED_DSH_TEXT = ['0.2.2-rc.5', '>=0.2.2-rc.5 <0.3.0']
const retiredDshDrift = documentedDshSurfaces
  .filter(surface => RETIRED_DSH_TEXT.some(token => readFileSync(join(ROOT, surface), 'utf8').includes(token)))
check(retiredDshDrift.length === 0, 'no retired DSH requirement documented', retiredDshDrift.join(', '))

const SUPPORTED_DSH_RELEASE = '0.3.0-rc.1'
const requiredDshSurfaces = ['README.md', 'README.zh.md', 'docs/INSTALL.md', 'docs/DETAIL.md', 'docs/DETAIL.zh.md']
const missingDshRelease = requiredDshSurfaces
  .filter(surface => !readFileSync(join(ROOT, surface), 'utf8').includes(SUPPORTED_DSH_RELEASE))
check(missingDshRelease.length === 0, 'supported DSH release documented', missingDshRelease.join(', '))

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
 * `docs/ARCHITECTURE.md` documents the host row's binding, not merely its bare
 * name. A bare-name target is vacuous: `dsh-ethos` is the package name and
 * appears all over the docs, so the dead 0.1.4/0.1.5 row `name: dsh-ethos`
 * would still pass while `check:pack` fails. The assertion target is the
 * binding value, accepted in any YAML-legal quoting style, which only a real
 * entry path produces.
 */
const HOST_ROW_NAME = /- id: ethos-host\s*\n\s+name: (?:'([^']+)'|"([^"]+)"|([^\s#]+))/
const hostRowMatch = HOST_ROW_NAME.exec(readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8'))
const hostRowName = hostRowMatch?.[1] ?? hostRowMatch?.[2] ?? hostRowMatch?.[3] ?? ''
const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const documentedBinding = hostRowName === ''
  ? null
  : new RegExp(`name:\\s*(?:'${escapeRegExp(hostRowName)}'|"${escapeRegExp(hostRowName)}"|${escapeRegExp(hostRowName)})(?![A-Za-z0-9_./-])`)
check(
  hostRowName.startsWith('./')
    && documentedBinding !== null
    && documentedBinding.test(readFileSync(join(ROOT, 'docs/ARCHITECTURE.md'), 'utf8')),
  'ARCHITECTURE documents the host row binding',
  hostRowName === '' ? 'cordis.patch.yml: no ethos-host name' : `cordis.patch.yml declares name: ${hostRowName}`,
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

/**
 * Both repository-hygiene checks below need an observable git answer. A missing
 * `git` binary and a checkout without `.git` (a tarball, a copied tree) are
 * "cannot observe", which is a skip; only an observed answer may become a pass.
 * Treating a non-zero `git check-ignore` exit as proof is what made a non-git
 * run look green.
 */
const workTree = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: ROOT, encoding: 'utf8' })
const gitGap: string | undefined = workTree.error !== undefined
  ? `git unavailable (${workTree.error.message})`
  : workTree.status !== 0 || workTree.stdout.trim() !== 'true' ? 'not a git work tree' : undefined

if (gitGap !== undefined) {
  skips.push(`dist is not gitignored: ${gitGap}`)
} else {
  const distCheck = spawnSync('git', ['check-ignore', '-v', 'dist/index.js'], { cwd: ROOT, encoding: 'utf8' })
  // `git check-ignore` has exactly two observable answers: exit 0 (ignored) and
  // exit 1 (not ignored). Anything else, including 128 for a fatal git error,
  // means the question could not be answered, so it is a skip, never a pass.
  if (distCheck.error !== undefined) {
    skips.push(`dist is not gitignored: git unavailable (${distCheck.error.message})`)
  } else if (distCheck.status === 0) {
    check(false, 'dist is not gitignored', distCheck.stdout.trim() || 'ignored')
  } else if (distCheck.status === 1) {
    check(true, 'dist is not gitignored', 'not ignored')
  } else {
    const outcome = distCheck.status === null ? `signal ${String(distCheck.signal)}` : `exit ${String(distCheck.status)}`
    skips.push(`dist is not gitignored: git check-ignore gave no answer (${outcome})`)
  }
}

/**
 * Committed `dist/` must have no uncommitted changes. This only catches an
 * edited or extra file under `dist/`; it cannot catch "src/ changed but dist
 * was not rebuilt", because in that case no dist file changed at all. CI's
 * `npm run build` followed by `git status --porcelain -- dist` is the gate for
 * that case. Outside a git work tree the check is skipped, never passed.
 */
if (gitGap !== undefined) {
  skips.push(`dist has no uncommitted changes: ${gitGap}`)
} else {
  const distStatus = spawnSync('git', ['status', '--porcelain', '--', 'dist'], { cwd: ROOT, encoding: 'utf8' })
  if (distStatus.error !== undefined || distStatus.status !== 0) {
    skips.push(`dist has no uncommitted changes: git status failed (${distStatus.error?.message ?? 'non-zero exit'})`)
  } else {
    check(distStatus.stdout.trim() === '', 'dist has no uncommitted changes', distStatus.stdout.trim())
  }
}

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
for (const line of skips) console.log(`SKIP ${line}`)
for (const line of failures) console.error(`FAIL ${line}`)
console.log(`\n${passes.length} checks passed, ${failures.length} failed, ${skips.length} skipped.`)
process.exitCode = failures.length === 0 ? 0 : 1
