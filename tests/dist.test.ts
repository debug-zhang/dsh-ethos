/**
 * Behaviour tests for the compiled artifact in `dist/`.
 *
 * Every other suite imports `src/`, which proves the TypeScript source works
 * but says nothing about the files a consumer actually installs. These tests
 * import the built modules through file URLs so a broken emit path, a relative
 * import that survived compilation, or a mis-resolved skills root fails here.
 */

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import type { AgentRef, CommandDefinition, Disposer, HostContext, UserMessage } from '../src/types/dsh.ts'

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = (relative: string): string => pathToFileURL(join(REPO_ROOT, 'dist', relative)).href

test('compiled entry exposes the host plugin contract', async () => {
  const mod = await import(DIST('index.js')) as { name: string; inject: string[]; apply: unknown }
  assert.equal(mod.name, 'ethos-host')
  assert.deepEqual(mod.inject, ['commands', 'skills'])
  assert.equal(typeof mod.apply, 'function')
})

test('compiled skills module still finds all 14 packaged skills', async () => {
  const mod = await import(DIST('lib/skills.js')) as {
    loadSkillDefinitions(): { definitions: Array<{ name: string; resourceBase: { path: string } }>; error?: unknown }
  }
  const { definitions, error } = mod.loadSkillDefinitions()
  assert.equal(error, undefined)
  assert.equal(definitions.length, 14)
  for (const definition of definitions) {
    assert.equal(existsSync(join(definition.resourceBase.path, 'SKILL.md')), true, definition.name)
  }
})

test('compiled state service writes the documented JSON format', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-dist-'))
  try {
    const mod = await import(DIST('lib/state.js')) as {
      createStateService(ctx: unknown, config?: { root?: string }): {
        write(agent: AgentRef, patch?: Record<string, unknown>): { mode: string }
        paths(agent: AgentRef): { statePath: string }
      }
    }
    const ctx = {
      get(name: string): unknown {
        return name === 'workingDirectory' ? { get: () => directory } : undefined
      },
    }
    const state = mod.createStateService(ctx)
    const agent: AgentRef = { session: { id: 'dist-session', header: { cwd: directory } } }
    const written = state.write(agent, { mode: 'ralplan', task: 'port everything' })
    assert.equal(written.mode, 'ralplan')
    const raw = readFileSync(state.paths(agent).statePath, 'utf8')
    assert.equal(raw, `${JSON.stringify(JSON.parse(raw), null, 2)}\n`)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('compiled command surface registers all 9 commands', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ethos-dist-'))
  try {
    const commands = new Map<string, CommandDefinition>()
    const ctx = {
      logger: { info() {}, warn() {} },
      commands: {
        register(definition: CommandDefinition): Disposer {
          commands.set(definition.name, definition)
          return () => {
            commands.delete(definition.name)
          }
        },
        find: () => undefined,
      },
      skills: { register: () => () => {}, list: async () => [] },
      get(name: string): unknown {
        return name === 'workingDirectory' ? { get: () => directory } : undefined
      },
      effect(callback: () => Disposer): Disposer {
        return callback()
      },
      on() {
        return () => {}
      },
    } as unknown as HostContext
    const stateModule = await import(DIST('lib/state.js')) as {
      createStateService(ctx: unknown): unknown
    }
    const commandsModule = await import(DIST('lib/commands.js')) as {
      registerCommands(ctx: HostContext, state: unknown): Disposer
    }
    const state = stateModule.createStateService(ctx)
    commandsModule.registerCommands(ctx, state)
    assert.equal(commands.size, 9)

    const messages: UserMessage[] = []
    const agent: AgentRef = {
      session: { id: 'dist-session', header: { cwd: directory } },
      followup(message: UserMessage) {
        messages.push(message)
      },
    }
    const result = commands.get('ethos-plan')?.handler({ agent, rawInput: 'port it' })
    assert.ok(result !== undefined && !(result instanceof Promise))
    // This harness mounts no planMode service, so the command reports a degraded
    // start: the skill turn is still injected, the plan-mode promise is not made.
    assert.equal(result.kind, 'error')
    assert.match(result.text, /without plan mode/)
    assert.equal(messages.length, 1)
    assert.equal(messages[0].role, 'user')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
