/**
 * The one definition of a column-0 fenced block, shared by the repository gate
 * and the skill corpus tests.
 *
 * Line-anchored on purpose. A bare `/```[a-z]*\n/` misses an info string with a
 * trailing space or a capital letter (```` ```text ````, ```` ```Text ````), and
 * a missed fence drops the whole block out of whatever check was walking it
 * silently — a fail-open. Indented fences (a block nested in a list) are
 * deliberately not matched, which leaves the documentation allowlist fail-open
 * for them; the skill corpus test closes that for itself by asserting that the
 * declaration it cares about did not survive the strip.
 */
const FENCE = /^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm

/** The contents of every column-0 fenced block, opener and closer excluded. */
export function fencedBlocks(text: string): string[] {
  return [...text.matchAll(FENCE)].map(match => match[1] ?? '')
}

/** The text with every column-0 fenced block removed. */
export function withoutFencedBlocks(text: string): string {
  return text.replace(FENCE, '')
}

/**
 * Entry paths of every fenced tree whose marker line is `.ethos/`.
 *
 * A missed fence here would leave a documented path out of the allowlist check,
 * which the line-anchored matcher above is designed to prevent.
 */
export function artifactTreeEntries(text: string): string[] {
  const entries: string[] = []
  for (const block of fencedBlocks(text)) {
    const lines = block.split('\n')
    if (!lines.some(line => line.trim() === '.ethos/')) continue
    for (const line of lines) {
      if (line.trim() === '.ethos/') continue
      const cleaned = line.replace(/^[\s│├└─|`-]+/, '').trim()
      if (cleaned === '' || cleaned.startsWith('#')) continue
      const entry = cleaned.split(/\s+/)[0] ?? ''
      if (entry !== '') entries.push(entry)
    }
  }
  return entries
}
