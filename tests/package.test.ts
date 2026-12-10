import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

test('manifest describes a prebuilt DSH bundle', () => {
  assert.equal(manifest.name, 'dsh-ethos')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.private, false)
  assert.equal(manifest.engines?.dsh, '>=0.2.2-rc.5 <0.3.0')
  assert.equal(manifest.dependencies, undefined)
  assert.equal(manifest.peerDependencies, undefined)
  assert.equal(manifest.bin, undefined)
  for (const hook of ['prepare', 'prepublish', 'prepack', 'preinstall', 'install', 'postinstall']) {
    assert.equal(manifest.scripts?.[hook], undefined, `unexpected ${hook} hook`)
  }
  assert.equal(typeof manifest.scripts?.build, 'string')
  assert.match(manifest.scripts.build, /tsc/)
  assert.equal(manifest.exports?.['.'], './dist/index.js')
  assert.equal(Array.isArray(manifest.files) && manifest.files.includes('dist'), true)
  assert.equal(Array.isArray(manifest.files) && manifest.files.includes('src'), false)
  assert.equal(Array.isArray(manifest.files) && manifest.files.includes('index.js'), false)
  assert.deepEqual(manifest.dsh?.bundle?.patch, [
    './cordis.patch.yml',
    './presets/ethos.patch.yml',
    './presets/agents.patch.yml',
  ])
})

test('manifest files exist', () => {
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
    'README.zh.md',
    'docs/DETAIL.md',
    'docs/DETAIL.zh.md',
  ]) {
    assert.equal(existsSync(join(ROOT, path)), true, `missing ${path}`)
  }
})

test('icon is a small SVG', () => {
  const icon = join(ROOT, 'icon.svg')
  assert.ok(statSync(icon).size < 256 * 1024)
  const svg = readFileSync(icon, 'utf8')
  assert.match(svg, /^<svg\b/)
  // Plugin Manager draws the surrounding tile, so the artwork is authored on the
  // documented 36-unit canvas; a 128-unit, tile-bearing background regresses to a
  // dark blob in light theme and renders the check sub-pixel at row size.
  assert.match(svg, /width="36" height="36"/)
  assert.match(svg, /viewBox="0 0 36 36"/)
  // The export contract is self-contained geometry: no baked tile, no raster, no
  // stylesheet, no script, and no foreignObject.
  assert.doesNotMatch(svg, /<(?:rect|image|style|script|foreignObject)\b/)
})

test('locale files carry the bundle display metadata', () => {
  const details: Record<string, string> = { en: 'docs/DETAIL.md', zh: 'docs/DETAIL.zh.md' }
  for (const language of ['en', 'zh']) {
    const locale = JSON.parse(readFileSync(join(ROOT, 'locale', `${language}.json`), 'utf8'))
    assert.equal(typeof locale.meta?.title, 'string')
    assert.equal(typeof locale.meta?.description, 'string')
    assert.equal(locale.meta?.detail, details[language])
    assert.equal(existsSync(join(ROOT, details[language])), true)
  }
})

test('cordis patch raises the subagent pool to the swarm cap plus one reserve', () => {
  const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  assert.match(
    patch,
    /- id: subagent\s*\n\s+name: '@deepseek-ai\/dsh-subagent'\s*\n\s+config:\s*\n\s+maxActiveSubagents: 11/,
  )
})

test('cordis patch inserts the host plugin at a path the loader can open', () => {
  const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: ethos-host/)
  // A bare package name is resolved as `<package>/index.js`, which this package
  // has not shipped since the TypeScript layout moved the entry into `dist/`.
  // The row must name a file beside the patch instead; assert both the exact
  // specifier and that the file it points at exists, so a future layout change
  // fails here rather than as a dead row in someone's profile. Single quotes,
  // double quotes, and an unquoted scalar are all legal YAML: the binding is
  // the contract, not the quoting style.
  const hostRow = /- id: ethos-host\s*\n\s+name: (?:'([^']+)'|"([^"]+)"|([^\s#]+))/.exec(patch)
  const row = hostRow?.[1] ?? hostRow?.[2] ?? hostRow?.[3] ?? ''
  assert.equal(row, './dist/index.js')
  assert.equal(existsSync(join(ROOT, row)), true)
})
