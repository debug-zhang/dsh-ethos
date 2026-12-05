---
name: ethos-wiki
description: Maintain a small, linked project knowledge base under .ethos/wiki.
whenToUse: A reusable explanation or procedure should be written once and found again later.
---

# Ethos Wiki

A durable, searchable knowledge base. One topic per page; no raw transcripts.

## Layout

```text
.ethos/wiki/
├─ index.md          # one line per page: title, summary, link
├─ architecture.md
├─ commands.md
└─ <topic>.md
```

## Ingest

1. Read `.ethos/wiki/index.md` and the pages that overlap the topic. Reuse an existing page instead of creating a near-duplicate.
2. Write or update the page with:
   - A title and a one-paragraph summary.
   - Key facts with file, command, or URL sources.
   - Examples that were actually run, with their exit codes.
   - Links to related pages.
3. Add or update the line in `index.md`.
4. Read the page back and check every relative link resolves.

## Query

1. Read `index.md` first; open only the pages the question needs.
2. Answer with citations to the page and the source file or command.
3. If the wiki conflicts with the code, prefer the code and mark the page for repair.

## Lint

Report, do not silently rewrite:

- Broken relative links.
- Pages missing from `index.md` (orphans).
- Duplicate or overlapping topics.
- Claims without a source.
- Pages longer than roughly 200 lines that should be split.

## Rules

- No secrets, tokens, personal data, or machine-specific absolute paths.
- Keep pages short; link instead of copying.
- A procedure is not documented until its commands were run.

## Output

- Pages and index entries changed.
- Lint findings and unresolved links.
