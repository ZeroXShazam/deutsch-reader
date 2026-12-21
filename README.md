# DeutschLesen

A Readlang-style **German reading app** that runs entirely in the browser: paste or import texts, click words for **article + plural** noun lemmas and full **verb principal parts**, build a vocabulary list with sentence context, and review with simple spaced repetition.

**Offline-first:** everything works logged out with IndexedDB + localStorage. **Optional cloud sync** via Supabase (magic-link email or GitHub sign-in) merges your local library, reading progress, known words, and flashcard state on first login.

The dictionary is built from [Kaikki.org](https://kaikki.org/dictionary/German/) (Wiktionary). Phrase translation uses the free [MyMemory](https://mymemory.translated.net/) API.

## Features

- **Stories** — curated German texts in the repo (`content/stories/`); home shows title, level, and reading progress
- **Reader** — click a word for a popup; **Shift+click** two words or **click-drag** across words for a phrase (with English translation)
- **German lemmas** — nouns as `das Haus, die Häuser`; verbs as `gehen, ging, ist gegangen`; separable verbs like `anrufen` when you click `rufe … an`
- **Vocabulary** — every lookup can be saved with sentence context; export **CSV** or **Anki TSV**
- **Flashcards** — lightweight SM-2-style scheduling
- **Highlighting** — known vs learning words in the reader
- **Dark mode** — system / light / dark (header toggle)
- **Cloud sync (optional)** — Supabase auth + sync across devices (☁ in the header)

## Supabase setup (cloud sync)

1. Create a [Supabase](https://supabase.com/) project.
2. Run migrations in order in **`supabase/migrations/`**:
   - `20251221180000_initial_sync.sql` (vocab, known words, review state)
   - **`20251221203000_reading_progress.sql`** (per-story progress by slug; replaces use of `texts` for uploads)
   - **Dashboard:** SQL → New query → paste the file → Run.
   - **Or CLI:** `supabase link` then `supabase db push` from this repo.
3. **Authentication → URL configuration**
   - **Site URL:** `https://zeroxshazam.github.io/deutsch-reader/`
   - **Redirect URLs:** add `https://zeroxshazam.github.io/deutsch-reader/` (and `http://127.0.0.1:4318/` for local dev).
4. **Authentication → Providers**
   - Enable **Email** (magic link).
   - Optional: enable **GitHub** and enter your GitHub OAuth app credentials.
5. **Project Settings → API** — copy **Project URL** and the **`anon` public** key (never commit or expose the `service_role` key).

### GitHub Actions secrets

In **github.com/ZeroXShazam/deutsch-reader → Settings → Secrets and variables → Actions**, add:

| Secret name | Value |
|-------------|--------|
| `VITE_SUPABASE_URL` | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase `anon` public key |

The deploy workflow injects these at build time. Without them, the site still works locally only.

### Adding stories (developers)

See **[CONTENT.md](CONTENT.md)** — commit a new `content/stories/<slug>.md`; CI runs `npm run build:stories` before each deploy.

### Local development with Supabase

Copy `.env.example` to `.env.local` and set the same two variables, then:

```bash
npm ci
npm run dev
```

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

Live site: **https://zeroxshazam.github.io/deutsch-reader/** (once the workflow succeeds).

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

- Logged out: data stays in the browser except **MyMemory** translation requests.
- Logged in: reading progress, known words, vocabulary, and review data sync to **your Supabase project** (RLS: each user sees only their rows). Story text is static in the repo, not uploaded by users.
- MyMemory has fair-use rate limits; heavy use may be throttled.

## License

MIT — dictionary data © Wiktionary contributors (CC BY-SA), via Kaikki.org.