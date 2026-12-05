/**
 * Error formatting shared by commands, doctor, and the release gate.
 *
 * The original `String(error?.message ?? error)` pattern is a behaviour, not a
 * style: strings, objects without a message, numbers, null, and undefined each
 * render differently. One helper keeps every call site byte-identical.
 */

/** Render any thrown value the way the command surface always has. */
export function describeError(error: unknown): string {
  return String((error as { message?: unknown } | null | undefined)?.message ?? error)
}
