/**
 * Package-shipped skills.
 *
 * The bundle keeps its skills as ordinary SKILL.md files so they stay readable
 * and reviewable, then registers them on the runtime skill layer at activation.
 * Runtime registration wins over filesystem roots inside one layer, so the
 * `ethos-` namespace is stable no matter which profile root is scanned.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Disposer, HostContext, SkillRegistration } from '../types/dsh.ts'
import { parseSkillDocument } from './frontmatter.ts'
import { SKILLS_ROOT } from './paths.ts'

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Result of scanning the packaged skills directory. */
export interface LoadedSkills {
  definitions: SkillRegistration[]
  /**
   * Skill directories that were scanned and skipped, each as
   * `<directory>: <reason>`. Additive on purpose: a caller that treats
   * `definitions` as the expected set (doctor, check) must be able to see that
   * the set shrank, not mistake a skipped skill for a smaller contract.
   */
  invalid: string[]
  error?: unknown
}

/** Read and validate every skills/<name>/SKILL.md in this package. */
export function loadSkillDefinitions(root: string = SKILLS_ROOT): LoadedSkills {
  const definitions: SkillRegistration[] = []
  const invalid: string[] = []
  let entries
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch (error) {
    return { definitions, invalid, error }
  }

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue
    const directory = join(root, entry.name)
    let text: string
    try {
      text = readFileSync(join(directory, 'SKILL.md'), 'utf8')
    } catch {
      invalid.push(`${entry.name}: cannot read SKILL.md`)
      continue
    }
    const { meta, body } = parseSkillDocument(text)
    const name = String(meta.name ?? entry.name).trim()
    const description = String(meta.description ?? '').trim()
    if (!SKILL_NAME.test(name)) {
      invalid.push(`${entry.name}: invalid skill name ${JSON.stringify(name)}`)
      continue
    }
    if (description === '') {
      invalid.push(`${entry.name}: empty description`)
      continue
    }
    if (body === '') {
      invalid.push(`${entry.name}: empty body`)
      continue
    }

    const definition: SkillRegistration = {
      name,
      description,
      content: body,
      source: 'runtime',
      resourceBase: { kind: 'directory', path: directory },
    }
    if (typeof meta.whenToUse === 'string' && meta.whenToUse !== '') {
      definition.whenToUse = meta.whenToUse
    }
    definitions.push(definition)
  }

  return { definitions, invalid }
}

/** Register every packaged skill; return one disposer for the whole set. */
export function registerSkills(ctx: HostContext, root: string = SKILLS_ROOT): Disposer {
  const { definitions, error } = loadSkillDefinitions(root)
  if (error !== undefined) {
    ctx.logger?.warn?.('dsh-ethos: cannot read the skills directory: %o', error)
    return () => {}
  }

  const disposers: Disposer[] = []
  for (const definition of definitions) {
    try {
      disposers.push(ctx.skills.register({
        ...definition,
        invocation: { modelInvocable: true, userInvocable: false },
      }))
    } catch (registrationError) {
      ctx.logger?.warn?.('dsh-ethos: cannot register skill %s: %o', definition.name, registrationError)
    }
  }
  ctx.logger?.info?.('dsh-ethos: registered %d skills', disposers.length)

  return () => {
    for (const dispose of disposers.reverse()) {
      try {
        dispose()
      } catch {
        // Teardown is best effort; a disposed registry must not block unload.
      }
    }
  }
}
