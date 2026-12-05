/**
 * Preset patch lint.
 *
 * DSH validates each plugin's config at load time and rejects a composition
 * that omits a required value. A preset can therefore look "present" to a
 * substring assertion while failing to instantiate: every child preset must
 * configure `tool-todo.allowParallelInProgress` explicitly, because DSH ships
 * no default for it.
 *
 * The scanner is deliberately tiny and dependency-free: it walks the patch
 * files declared in `package.json#dsh.bundle.patch`, finds each `- id: tool-todo`
 * block, and reads that block's body. New patch files are picked up
 * automatically, so a future preset cannot silently skip the requirement.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Manifest } from './manifest.ts'

const BLOCK_ITEM = /^(\s*)- id:\s*(\S+)\s*$/
const TOOL_TODO_ID = 'tool-todo'

/** One `- id: tool-todo` block and the config state it declares. */
export interface ToolTodoBlock {
  line: number
  hasConfig: boolean
  value: string | null
}

/** A block tagged with the patch file it came from. */
export interface LintBlock extends ToolTodoBlock {
  file: string
}

/** Patch files declared by the bundle manifest, in load order. */
export function patchFilesFromManifest(manifest: Manifest | undefined): string[] {
  const entries = manifest?.dsh?.bundle?.patch
  if (!Array.isArray(entries)) return []
  return entries.filter((entry): entry is string => typeof entry === 'string' && entry.endsWith('.yml'))
}

/** Return one entry per `- id: tool-todo` block with its config state. */
export function scanToolTodoBlocks(text: string): ToolTodoBlock[] {
  const lines = String(text).split(/\r?\n/)
  const blocks: ToolTodoBlock[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const item = lines[index].match(BLOCK_ITEM)
    if (item === null || item[2] !== TOOL_TODO_ID) continue
    const indent = item[1].length
    let end = lines.length
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const sibling = lines[cursor].match(BLOCK_ITEM)
      if (sibling !== null && sibling[1].length <= indent) {
        end = cursor
        break
      }
    }
    const body = lines.slice(index + 1, end)
    const valueLine = body
      .map(line => line.match(/^\s*allowParallelInProgress:\s*(\S+)\s*$/))
      .find((match): match is RegExpMatchArray => match !== null)
    blocks.push({
      line: index + 1,
      hasConfig: body.some(line => /^\s*config:\s*$/.test(line)),
      value: valueLine?.[1] ?? null,
    })
  }
  return blocks
}

/** Lint every declared patch file; returns blocks plus human-readable issues. */
export function lintPresetPatches(root: string, manifest: Manifest | undefined): { blocks: LintBlock[]; issues: string[] } {
  const blocks: LintBlock[] = []
  const issues: string[] = []
  for (const relative of patchFilesFromManifest(manifest)) {
    let text: string
    try {
      text = readFileSync(join(root, relative), 'utf8')
    } catch {
      issues.push(`${relative}: patch file is unreadable`)
      continue
    }
    for (const block of scanToolTodoBlocks(text)) {
      blocks.push({ file: relative, ...block })
      if (!block.hasConfig || block.value === null) {
        issues.push(`${relative}:${block.line}: tool-todo needs config.allowParallelInProgress`)
      } else if (block.value !== 'true' && block.value !== 'false') {
        issues.push(`${relative}:${block.line}: allowParallelInProgress must be true or false, got ${block.value}`)
      }
    }
  }
  return { blocks, issues }
}
