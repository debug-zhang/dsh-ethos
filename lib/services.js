/**
 * Resolve a service from the Agent's own scope first, then the host context.
 *
 * A preset may isolate a service inside its composition (DSH's standard and
 * Ethos presets both isolate `planMode`). A host-level command handler cannot
 * see that instance through its own context, so per-agent lookups must walk the
 * Agent context chain before falling back to the host.
 */

export function resolveService(ctx, agent, name) {
  try {
    const scoped = agent?.ctx?.get?.(name)
    if (scoped !== undefined && scoped !== null) return scoped
  } catch {
    // A disposed or partially formed Agent context is not fatal here.
  }
  try {
    return ctx.get(name)
  } catch {
    return undefined
  }
}
