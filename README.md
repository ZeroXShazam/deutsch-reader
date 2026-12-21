# DeutschLesen

A Readlang-style **German reading app** that runs entirely in the browser: paste or import texts, click words for **article + plural** noun lemmas and full **verb principal parts**, build a vocabulary list with sentence context, and review with simple spaced repetition. No backend, no accounts.

Data stays on your device (IndexedDB + localStorage). The dictionary is built from [Kaikki.org](https://kaikki.org/dictionary/German/) (Wiktionary). Phrase translation uses the free [MyMemory](https://mymemory.translated.net/) API.

## Features

- **Library** — paste text, import `.txt` / `.epub`, or fetch a URL (when CORS allows)
- **Reader** — click a word for a popup; **Shift+click** two words or **click-drag** across words for a phrase (with English translation)
- **German lemmas** — nouns as `das Haus, die Häuser`; verbs as `gehen, ging, ist gegangen`; separable verbs like `anrufen` when you click `rufe … an`
- **Vocabulary** — every lookup can be saved with sentence context; export **CSV** or **Anki TSV**
- **Flashcards** — lightweight SM-2-style scheduling
- **Highlighting** — known vs learning words in the reader
- **Dark mode** — system / light / dark (header toggle)

## Local development

```bash
npm ci
npm run dev
```

Open the URL shown by Vite (default `http://127.0.0.1:4318`).

### Full dictionary

The shipped `public/data/dict.json` is a tiny sample. Generate the full Kaikki-based dictionary (~1 GB download, a few minutes to process):

```bash
npm run build:dict
```

This writes `public/data/dict.json` and a gzip copy `public/data/dict.json.gz` (~7 MB). **Commit only the `.gz` file** (the raw JSON is gitignored and exceeds GitHub’s file size limit). CI rebuilds both on each deploy.

## Build for production

For **GitHub project pages** at `https://<user>.github.io/<repo>/`, set the base path when building:

```bash
VITE_BASE_PATH="/<repo-name>/" npm run build
```

Output is written to `docs/`.

For a **user/org site** (`<user>.github.io` root repo), use:

```bash
VITE_BASE_PATH="/" npm run build
```

## Deploy to GitHub Pages

This repository includes `.github/workflows/deploy.yml`.

1. Push to GitHub.
2. In the repository: **Settings → Pages → Build and deployment**
   - Source: **GitHub Actions**
3. On push to `main`, the workflow will:
   - Download/cache Kaikki German data and build `dict.json`
   - Run `npm run build` with `VITE_BASE_PATH=/<repo-name>/`
   - Deploy the `docs/` folder to Pages

Your site will be available at `https://<username>.github.io/<repo-name>/` once the workflow succeeds.

### Manual deploy (no Actions)

```bash
npm run build:dict   # optional but recommended
VITE_BASE_PATH="/<repo-name>/" npm run build
git add docs public/data/dict.json
git commit -m "Build for Pages"
git push
```

Then set Pages source to the `docs/` folder on `main`.

## Privacy & limits

- Texts and vocabulary never leave your browser except:
  - **MyMemory** requests when translating words/phrases
  - **URL import** when you explicitly fetch an article
- MyMemory has fair-use rate limits; heavy use may be throttled.

## License

MIT — dictionary data © Wiktionary contributors (CC BY-SA), via Kaikki.org.