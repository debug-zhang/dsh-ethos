/**
 * Minimal SKILL.md frontmatter parser.
 *
 * dsh-ethos ships no runtime dependencies, so this parser intentionally
 * supports only the scalar frontmatter keys the bundle uses: name,
 * description, whenToUse, and the two invocation switches. Everything after
 * the closing fence is the skill body.
 */

/** Scalar values the frontmatter reader recognises. */
export type FrontmatterValue = string | boolean

/** Parsed frontmatter keys; absent keys stay absent. */
export type SkillMeta = Partial<Record<string, FrontmatterValue>>

/** One parsed SKILL.md document: frontmatter plus body. */
export interface SkillDocument {
  meta: SkillMeta
  body: string
}

export function parseSkillDocument(text: string): SkillDocument {
  const source = String(text ?? '').replace(/^\uFEFF/, '')
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source)
  if (match === null) return { meta: {}, body: source.trim() }

  const meta: SkillMeta = {}
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || line.startsWith('#')) continue
    const separator = line.indexOf(':')
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim()
    let value: FrontmatterValue = line.slice(separator + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (value === 'true') value = true
    else if (value === 'false') value = false
    meta[key] = value
  }

  return { meta, body: source.slice(match[0].length).trim() }
}
