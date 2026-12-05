#!/usr/bin/env node
/**
 * Release gate for dsh-ethos.
 *
 * `scripts/check.ts` is an offline repository health check; it must not need
 * git history or a network. This script is the opposite: it is only meaningful
 * at the moment of a release, and it anchors every claim to git rather than to
 * the manifest it is checking.
 *
 * Run it after `git tag -a v<version>` and before `git push origin v<version>`.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Manifest } from './manifest.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Manifest
const version = String(manifest.version)
const expectedTag = `v${version}`

const passes: string[] = []
const failures: string[] = []

function check(condition: boolean, label: string, detail = ''): void {
  const line = detail === '' ? label : `${label}: ${detail}`
  if (condition) passes.push(line)
  else failures.push(line)
}

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
}

function attempt<T>(label: string, run: () => T): T | undefined {
  try {
    return run()
  } catch (error) {
    const record = error as { stderr?: unknown; message?: unknown } | null | undefined
    const message = String(record?.stderr ?? record?.message ?? error).trim().split('\n')[0]
    failures.push(`${label}: ${message}`)
    return undefined
  }
}

const status = attempt('worktree readable', () => git('status', '--porcelain'))
if (status !== undefined) check(status === '', 'worktree is clean', status === '' ? '' : 'commit or stash first')

const head = attempt('HEAD readable', () => git('rev-parse', 'HEAD'))
const remote = attempt('origin/main readable', () => {
  git('fetch', 'origin', 'main', '--quiet')
  return git('rev-parse', 'origin/main')
})
if (head !== undefined && remote !== undefined) {
  check(head === remote, 'HEAD matches origin/main', head === remote ? '' : `${head.slice(0, 7)} != ${remote.slice(0, 7)}`)
}

const tag = attempt('HEAD tag lookup', () => git('describe', '--tags', '--exact-match', 'HEAD'))
if (tag !== undefined) {
  check(tag === expectedTag, 'HEAD carries the release tag', tag)
  check(git('cat-file', '-t', tag) === 'tag', 'release tag is annotated', tag)
  check(git('rev-parse', `${tag}^{commit}`) === head, 'release tag points at HEAD', tag)
}

const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')
const first = changelog.match(/^## \[(\d+\.\d+\.\d+(?:-[^\]]*)?)\]/m)?.[1] ?? ''
check(first === version, 'CHANGELOG top version matches package.json', first === version ? version : `changelog=${first} package=${version}`)

for (const line of passes) console.log(`PASS ${line}`)
for (const line of failures) console.error(`FAIL ${line}`)
console.log(`\n${passes.length} checks passed, ${failures.length} failed.`)
console.log(failures.length === 0
  ? `Release gate open for ${expectedTag}. Next: git push origin ${expectedTag}`
  : 'Release gate closed. Do not tag or publish until these failures are fixed.')
process.exitCode = failures.length === 0 ? 0 : 1
