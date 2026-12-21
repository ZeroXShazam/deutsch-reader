# Developer guide: adding stories

Stories are **not** created in the app. You add them in this repository; GitHub Pages deploy builds the catalog automatically.

## Where files go

```
content/stories/<slug>.md
```

- **`<slug>`** — URL-safe id (lowercase, hyphens). The reader opens `#/read/<slug>`.
- One story per file.

## Front matter format

Every file must start with YAML between `---` lines:

```markdown
---
title: Am Bahnhof
level: A2
author: DeutschLesen
source: Original
tags: [alltag, reisen]
cover: null
order: 2
---

Hier steht der deutsche Text. Absätze durch Leerzeilen.

Der zweite Absatz …
```

| Field | Required | Description |
|--------|----------|-------------|
| `title` | yes | Shown on the home grid |
| `level` | yes | `A1` \| `A2` \| `B1` \| `B2` \| `C1` \| `C2` |
| `author` | no | Display / attribution |
| `source` | no | e.g. public-domain, original |
| `tags` | no | YAML array, for your own sorting/filtering later |
| `cover` | no | Path under `public/` (e.g. `covers/bahnhof.jpg`) or `null` |
| `order` | no | Number; lower appears first on home (default `999`) |

After the closing `---`, the rest of the file is **plain German** for the reader (Markdown body is treated as plain text; no formatting rendered yet).

## Build

```bash
npm run build:stories
```

Writes **`public/data/stories.json`**. CI runs this before `vite build`.

## Checklist for a new story

1. Create `content/stories/my-story.md` with valid front matter + German body.
2. Run `npm run build:stories` locally (optional).
3. Commit and push to `main` — Pages deploy includes it.

## Copyright

Only commit text you have rights to (original, public domain, or licensed). Note `source` in front matter.