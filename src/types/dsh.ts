/**
 * Minimal host contract for the DSH plugin surface this bundle uses.
 *
 * DSH ships no published type declarations for the dynamic Cordis context, so
 * this file declares only the members dsh-ethos actually touches. It is a
 * deliberate, narrow model: every optional member is optional because the host
 * may legitimately omit it, and service lookups stay untyped at the boundary.
 *
 * This module is type-only: it emits no runtime export.
 */

/** Teardown handle returned by every registration and effect. */
export type Disposer = () => void

/** The slice of a DSH session this bundle reads. */
export interface SessionRef {
  readonly id?: string
  readonly header?: { readonly cwd?: string }
}

/** One text content block inside a user message. */
export interface UserMessageText {
  readonly type: 'text'
  readonly text: string
}

/** Immutable user-role message accepted by `Agent#followup`. */
export interface UserMessage {
  readonly id: string
  readonly role: 'user'
  readonly content: readonly UserMessageText[]
  readonly source: { readonly kind: 'user' }
}

/** Durable goal handle as exposed by the `goals` service. */
export interface GoalHandle {
  readonly id: string
  readonly revision: number
  readonly phase: string
  readonly roundsStarted: number
  readonly maxGoalRounds: number
  readonly objective: string
}

/** `goals` service: create, resume, clear, and read the session goal. */
export interface GoalService {
  get(agent: AgentRef): GoalHandle | null | undefined
  create(agent: AgentRef, request: { objective: string; maxGoalRounds: number }): GoalHandle
  resume(agent: AgentRef, request: { id: string; revision: number }): GoalHandle
  clear(agent: AgentRef, request: { id: string; revision: number }): unknown
}

/** `planMode` service: a per-session plan-mode switch. */
export interface PlanModeService {
  get(agent: AgentRef): { active?: boolean } | null | undefined
  set(agent: AgentRef, active: boolean): string
}

/** `agentTeams` service: Team mode switch. */
export interface AgentTeamsService {
  isEnabled(agent: AgentRef): boolean
  setEnabled(agent: AgentRef, active: boolean): Promise<void>
}

/** `agentPresets` service: preset catalogue, per-session selection, composition. */
export interface AgentPresetsService {
  list(): Promise<Array<{ id: string }>>
  presetForSession(session: SessionRef): string | undefined
  /**
   * Composition inventory for every preset, when the host can report it.
   *
   * Optional on purpose: an older host has no inventory, and a missing method
   * must degrade to a warning rather than a failed lookup. `broken` marks a
   * preset whose composition could not be read; `rows` lists the flattened
   * module rows, where `enabled` is forced to a boolean by group flattening but
   * may still be `'conditional'` for a preset-level row.
   */
  compositionInventory?(): Promise<ReadonlyArray<{
    id: string
    broken?: string
    rows: ReadonlyArray<{ moduleName: string; enabled: boolean | 'conditional' }>
  }>>
}

/** `workingDirectory` service: the workspace root chosen by the session. */
export interface WorkingDirectoryService {
  get(session: SessionRef): string | undefined
}

/** Service name to service type; the single source of truth for lookups. */
export interface ServiceMap {
  goals: GoalService
  planMode: PlanModeService
  agentTeams: AgentTeamsService
  agentPresets: AgentPresetsService
  workingDirectory: WorkingDirectoryService
}

export type ServiceName = keyof ServiceMap

/** Host logger. Levels are optional because a host may omit them. */
export interface Logger {
  info?(format: unknown, ...args: unknown[]): void
  warn?(format: unknown, ...args: unknown[]): void
}

/** Agent-scoped prompt surface used by the ethos protocol contribution. */
export interface SystemPromptService {
  section(definition: { name: string; order: number; text: string }): unknown
  context(definition: { name: string; order: number; text: () => string }): unknown
}

/** The Agent-scoped service graph is dynamic; narrow inside `resolveService`. */
export interface AgentContextSlice {
  get?(name: string): unknown
  systemPrompt?: SystemPromptService
}

/** The Agent surface commands and the prompt listener touch. */
export interface AgentRef {
  readonly session: SessionRef
  readonly ctx?: AgentContextSlice
  followup?(message: UserMessage): unknown
}

/** A skill registration accepted by `ctx.skills.register`. */
export interface SkillRegistration {
  name: string
  description: string
  content: string
  source: 'runtime'
  resourceBase: { kind: 'directory'; path: string }
  whenToUse?: string
  invocation?: { modelInvocable: boolean; userInvocable: boolean }
}

/** One skill entry returned by `ctx.skills.list`. */
export interface SkillCatalogEntry {
  name: string
}

/** Input passed to a human command handler. */
export interface CommandInput {
  agent: AgentRef
  rawInput?: string
}

/** Result returned to the command plane. */
export interface CommandResult {
  kind: 'success' | 'error'
  text: string
}

/** A command definition accepted by `ctx.commands.register`. */
export interface CommandDefinition {
  name: string
  description: string
  input?: { hint: string }
  handler(input: CommandInput): CommandResult | Promise<CommandResult>
}

/** The host context slice this bundle's apply() receives. */
export interface HostContext {
  get<K extends ServiceName>(name: K): ServiceMap[K] | undefined
  get(name: string): unknown
  effect(callback: () => Disposer, label?: string): Disposer
  on(event: 'agent/created', callback: (payload: { agent: AgentRef }) => void): Disposer
  logger?: Logger
  commands: {
    register(definition: CommandDefinition): Disposer
    find(agent: AgentRef, name: string): CommandDefinition | undefined
  }
  skills: {
    register(definition: SkillRegistration): Disposer
    list(options: { cwd: string }): Promise<SkillCatalogEntry[]>
  }
}

/** The narrow contract every helper and test fake needs: a service lookup. */
export type ServiceResolver = Pick<HostContext, 'get'>

/** Optional plugin config accepted by `apply`. */
export interface EthosConfig {
  root?: string
}
