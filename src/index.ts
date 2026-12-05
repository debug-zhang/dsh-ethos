/**
 * dsh-ethos Host plugin.
 *
 * Global contributions: the `ethos-*` skill set and the `/ethos-*` command
 * surface. Per-Session contribution: the prompt protocol, attached only to
 * Agents whose preset id is `ethos`.
 */

import { registerCommands } from './lib/commands.ts'
import { registerPrompt } from './lib/prompt.ts'
import { registerSkills } from './lib/skills.ts'
import { createStateService } from './lib/state.ts'
import type { EthosConfig, HostContext } from './types/dsh.ts'

export const name = 'ethos-host'
export const inject = ['commands', 'skills']

export function apply(ctx: HostContext, config: EthosConfig = {}): void {
  const state = createStateService(ctx, config)

  ctx.effect(() => registerSkills(ctx), 'dsh-ethos: register skills')
  ctx.effect(() => registerCommands(ctx, state), 'dsh-ethos: register commands')
  ctx.effect(() => registerPrompt(ctx, state), 'dsh-ethos: register prompt context')

  ctx.logger?.info?.('dsh-ethos: host plugin active')
}
