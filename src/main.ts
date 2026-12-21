import "./app.css";
import {
  listVocab,
  saveVocab,
  vocabByLemma,
  dueVocab,
  loadSettings,
  saveSettings,
  newId,
  deleteVocab,
  listKnownLemmas,
  markLemmaKnown,
  getStoryProgress,
  saveStoryProgress,
} from "./lib/db";
import { listStories, getStory, progressPercent } from "./lib/stories";
import { initAuth, onAuthChange, signInWithEmail, signInWithGitHub, signOut } from "./lib/auth";
import { supabaseConfigured } from "./lib/supabase";
import { loadDictionary, lookupWord, dictionaryLoadError, getDictionary } from "./lib/dict";
import { tokenIsSeparableParticle } from "./lib/verb-resolve";
import { tokenizeText, sentenceAround, normalizeForm } from "./lib/german";
import { lookupEnglish } from "./lib/lookup-english";
import { translatePhrase } from "./lib/translate";
import { newVocabCard, scheduleAgain } from "./lib/srs";
import { vocabToCsv, vocabToAnki, downloadText } from "./lib/export";
import type { AppSettings, Story, VocabCard, LookupResult } from "./lib/types";

type Route =
  | { name: "library" }
  | { name: "read"; id: string }
  | { name: "vocab" }
  | { name: "review" };

const app = document.querySelector<HTMLDivElement>("#app")!;
let vocabCache: VocabCard[] = [];
let knownLemmas = new Set<string>();
let authEmail: string | null = null;

function parseRoute(): Route {
  const hash = location.hash.replace(/^#/, "") || "/";
  const parts = hash.split("/").filter(Boolean);
  if (parts[0] === "read" && parts[1]) return { name: "read", id: parts[1] };
  if (parts[0] === "vocab") return { name: "vocab" };
  if (parts[0] === "review") return { name: "review" };
  return { name: "library" };
}

function navigate(route: Route) {
  if (route.name === "library") location.hash = "/";
  else if (route.name === "read") location.hash = `/read/${route.id}`;
  else if (route.name === "vocab") location.hash = "/vocab";
  else location.hash = "/review";
}

async function refreshVocab() {
  vocabCache = await listVocab();
  const known = await listKnownLemmas();
  knownLemmas = new Set(known);
}

function applyTheme() {
  const s = loadSettings();
  const root = document.documentElement;
  if (s.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", s.theme);
}

function header(active: Route["name"], title: string) {
  const tabs = ["library", "vocab", "review"] as const;
  const labels = { library: "Stories", vocab: "Vocabulary", review: "Review" };
  return `
    <header class="shell-header">
      <h1>${title}</h1>
      <nav class="nav-tabs" aria-label="Main">
        ${tabs
          .map(
            (t) =>
              `<button type="button" class="${active === t ? "active" : ""}" data-nav="${t}">${labels[t]}</button>`
          )
          .join("")}
      </nav>
      <button type="button" class="btn secondary" id="account-btn" title="Account / sync">${authEmail ? "☁" : "○"}</button>
      <button type="button" class="btn secondary" id="theme-toggle" title="Toggle theme">◐</button>
    </header>`;
}

function shell(active: Route["name"], title: string, body: string) {
  return `${header(active, title)}<main class="shell-main">${body}</main>`;
}

async function renderLibrary() {
  let stories: Story[] = [];
  let loadErr = "";
  try {
    stories = await listStories();
  } catch (e) {
    loadErr = e instanceof Error ? e.message : "Could not load stories";
  }
  if (dictionaryLoadError() && !loadErr) loadErr = dictionaryLoadError()!;

  const cards = await Promise.all(
    stories.map(async (s) => {
      const prog = await getStoryProgress(s.slug);
      const pct = progressPercent(s, prog);
      return { s, pct };
    })
  );

  app.innerHTML = shell(
    "library",
    "DeutschLesen",
    `
    ${
      loadErr
        ? `<p class="hint">${escapeHtml(loadErr)}</p>`
        : `<p class="hint">Pick a story. Click any word for a translation; drag or Shift+click for phrases.</p>`
    }
    <div class="story-grid">
      ${
        cards.length === 0
          ? `<p class="empty">No stories yet.</p>`
          : cards
              .map(
                ({ s, pct }) => `
        <button type="button" class="story-card" data-open="${escapeHtml(s.slug)}">
          <span class="level-badge level-${s.level.toLowerCase()}">${s.level}</span>
          <strong class="story-title">${escapeHtml(s.title)}</strong>
          ${s.author ? `<span class="story-sub">${escapeHtml(s.author)}</span>` : ""}
          <span class="story-progress">
            <span class="story-progress-bar" style="width:${pct}%"></span>
          </span>
          <span class="story-pct">${pct > 0 ? `${pct}% read` : "Not started"}</span>
        </button>`
              )
              .join("")
      }
    </div>`
  );
  bindHeader("library");
  bindAuthModal();
  app.querySelectorAll("[data-open]").forEach((el) => {
    el.addEventListener("click", () =>
      navigate({ name: "read", id: (el as HTMLElement).dataset.open! })
    );
  });
}

let phraseAnchor: number | null = null;

async function renderReader(slug: string) {
  const story = await getStory(slug);
  if (!story) {
    navigate({ name: "library" });
    return;
  }
  await refreshVocab();
  const tokens = tokenizeText(story.text);
  const words = tokens.filter((t) => t.type === "word").map((t) => t.text);

  app.innerHTML =
    shell(
      "library",
      story.title,
      `
    <div class="reader-toolbar">
      <button type="button" class="btn secondary" id="back-lib">← Stories</button>
      <span class="badge">Shift+click or drag to select a phrase</span>
      <label style="display:flex;align-items:center;gap:0.35rem;margin:0">
        <input type="checkbox" id="highlight-known" checked />
        Highlight known / learning
      </label>
    </div>
    <article class="card reader-body" id="reader">${renderReaderHtml(story.text, tokens, story.text)}</article>
    `
    ) + `<div id="popup-root"></div>`;

  bindHeader("library");
  bindAuthModal();
  document.getElementById("back-lib")!.onclick = () => navigate({ name: "library" });

  const reader = document.getElementById("reader")!;
  const savedProgress = await getStoryProgress(slug);
  if (savedProgress > 0) reader.scrollTop = savedProgress;
  let progressTimer: ReturnType<typeof setTimeout> | null = null;
  reader.addEventListener("scroll", () => {
    if (progressTimer) clearTimeout(progressTimer);
    progressTimer = setTimeout(() => {
      void saveStoryProgress(slug, reader.scrollTop);
    }, 400);
  });
  let dragStart: number | null = null;

  reader.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (!t.classList.contains("w")) return;
    const idx = Number(t.dataset.i);
    if (e.shiftKey && phraseAnchor !== null) {
      const a = Math.min(phraseAnchor, idx);
      const b = Math.max(phraseAnchor, idx);
      const slice = words.slice(a, b + 1);
      void showPhrasePopup(slice, a, story, e);
      phraseAnchor = null;
      return;
    }
    if (e.shiftKey) {
      phraseAnchor = idx;
      t.classList.add("selected");
      return;
    }
    phraseAnchor = idx;
    void showWordPopup(words[idx], idx, story, e);
  });

  reader.addEventListener("mousedown", (e) => {
    const t = e.target as HTMLElement;
    if (t.classList?.contains("w")) dragStart = Number(t.dataset.i);
  });
  reader.addEventListener("mouseup", (e) => {
    if (dragStart === null) return;
    const t = e.target as HTMLElement;
    if (!t.classList?.contains("w")) {
      dragStart = null;
      return;
    }
    const end = Number(t.dataset.i);
    if (end !== dragStart) {
      const a = Math.min(dragStart, end);
      const b = Math.max(dragStart, end);
      void showPhrasePopup(words.slice(a, b + 1), a, story, e);
    }
    dragStart = null;
  });
}

function renderReaderHtml(text: string, tokens: ReturnType<typeof tokenizeText>, fullText: string) {
  let offset = 0;
  const highlight = true;
  const d = getDictionary();
  return tokens
    .map((tok) => {
      if (tok.type === "space") return escapeHtml(tok.text);
      const entry = lookupWord(
        tok.text,
        tokens.filter((t) => t.type === "word").map((t) => t.text),
        tok.index!,
        fullText
      );
      const lemma = entry.entry?.l ?? tok.text;
      const sepPart = d && tokenIsSeparableParticle(fullText, tok, d) ? " sep-particle" : "";
      const cls =
        highlight && knownLemmas.has(normalizeForm(lemma))
          ? `w known${sepPart}`
          : highlight && vocabCache.some((c) => normalizeForm(c.lemma) === normalizeForm(lemma))
            ? `w unknown${sepPart}`
            : `w${sepPart}`;
      const start = text.indexOf(tok.text, offset);
      offset = start >= 0 ? start + tok.text.length : offset;
      return `<span class="${cls}" data-i="${tok.index}" data-o="${start >= 0 ? start : 0}">${escapeHtml(tok.text)}</span>`;
    })
    .join("");
}

async function showWordPopup(word: string, wordIndex: number, story: Story, ev: MouseEvent) {
  const allWords = tokenizeText(story.text).filter((t) => t.type === "word").map((t) => t.text);
  const result = lookupWord(word, allWords, wordIndex, story.text);
  const offset = (ev.target as HTMLElement).dataset.o
    ? Number((ev.target as HTMLElement).dataset.o)
  : story.text.indexOf(word);
  const sentence = sentenceAround(story.text, offset);
  await openPopup([result], sentence, story, ev.clientX, ev.clientY, undefined, wordIndex);
}

async function showPhrasePopup(slice: string[], startIdx: number, story: Story, ev: MouseEvent) {
  const allWords = tokenizeText(story.text).filter((t) => t.type === "word").map((t) => t.text);
  const results = slice.map((w, i) => lookupWord(w, allWords, startIdx + i, story.text));
  const phrase = slice.join(" ");
  const offset = story.text.indexOf(phrase);
  const sentence = sentenceAround(story.text, offset >= 0 ? offset : 0);
  const en = await translatePhrase(phrase, loadSettings().translateLang);
  if (en) results.forEach((r) => (r.english = en));
  await openPopup(results, sentence, story, ev.clientX, ev.clientY, phrase, startIdx);
}

async function openPopup(
  results: LookupResult[],
  sentence: string,
  story: Story,
  x: number,
  y: number,
  phrase?: string,
  tokenIndex = 0
) {
  const root = document.getElementById("popup-root")!;
  const primary = results[0];
  const en =
    primary.english ||
    (results.length === 1
      ? await lookupEnglish(
          primary.surface,
          primary.entry,
          story.text,
          tokenIndex,
          loadSettings().translateLang
        )
      : "");
  const lines = results.map(
    (r) =>
      `<div><strong>${escapeHtml(r.surface)}</strong> → <span class="lemma">${escapeHtml(r.display)}</span></div>`
  );
  root.innerHTML = `
    <div class="popup" role="dialog" style="left:${Math.min(x, window.innerWidth - 240)}px;top:${Math.min(y + 12, window.innerHeight - 200)}px">
      <h3>${phrase ? escapeHtml(phrase) : escapeHtml(primary.surface)}</h3>
      ${lines.join("")}
      ${en ? `<p class="en">${escapeHtml(en)}</p>` : ""}
      <p class="ctx">${escapeHtml(sentence)}</p>
      <div class="popup-actions">
        <button type="button" class="btn" id="save-vocab">Save word</button>
        <button type="button" class="btn secondary" id="mark-known">Mark known</button>
        <button type="button" class="btn secondary" id="close-popup">Close</button>
      </div>
    </div>`;
  const close = () => {
    root.innerHTML = "";
  };
  document.getElementById("close-popup")!.onclick = close;
  document.getElementById("save-vocab")!.onclick = async () => {
    await persistVocab(primary, sentence, story.slug, false);
    await refreshVocab();
    close();
    alert("Saved to vocabulary.");
  };
  document.getElementById("mark-known")!.onclick = async () => {
    await persistVocab(primary, sentence, story.slug, true);
    await refreshVocab();
    close();
    render();
  };
  setTimeout(() => {
    document.addEventListener(
      "click",
      (e) => {
        if (!(e.target as Element).closest(".popup")) close();
      },
      { once: true }
    );
  }, 0);
}

async function persistVocab(
  result: LookupResult,
  sentence: string,
  storySlug: string,
  known: boolean
) {
  const lemma = result.entry?.l ?? result.surface;
  const existing = await vocabByLemma(lemma);
  const card =
    existing ??
    newVocabCard({
      id: newId(),
      word: result.surface,
      lemma,
      display: result.display,
      sentence,
      storySlug,
    });
  card.storySlug = storySlug;
  card.display = result.display;
  card.sentence = sentence;
  card.known = known;
  if (known) {
    card.due = Date.now() + 365 * 86400000;
    await markLemmaKnown(lemma);
  }
  await saveVocab(card);
}

async function renderVocab() {
  await refreshVocab();
  app.innerHTML = shell(
    "vocab",
    "Vocabulary",
    `
    <section class="card">
      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1rem">
        <button type="button" class="btn secondary" id="export-csv">Export CSV</button>
        <button type="button" class="btn secondary" id="export-anki">Export Anki TSV</button>
      </div>
      ${
        vocabCache.length === 0
          ? `<p class="empty">Look up words in the reader to build your list.</p>`
          : `<table class="vocab-table"><thead><tr><th>Word</th><th>Lemma</th><th>Status</th><th></th></tr></thead>
        <tbody>
        ${vocabCache
          .sort((a, b) => b.createdAt - a.createdAt)
          .map(
            (c) => `
          <tr>
            <td>${escapeHtml(c.word)}</td>
            <td>${escapeHtml(c.display)}</td>
            <td>${c.known ? "Known" : `Due ${new Date(c.due).toLocaleDateString()}`}</td>
            <td><button type="button" class="btn secondary danger" data-rm="${c.id}" data-lemma="${escapeHtml(c.lemma)}">×</button></td>
          </tr>`
          )
          .join("")}
        </tbody></table>`
      }
    </section>`
  );
  bindHeader("vocab");
  bindAuthModal();
  document.getElementById("export-csv")!.onclick = () =>
    downloadText("deutsch-lesen-vocab.csv", vocabToCsv(vocabCache), "text/csv");
  document.getElementById("export-anki")!.onclick = () =>
    downloadText("deutsch-lesen-anki.txt", vocabToAnki(vocabCache), "text/tab-separated-values");
  app.querySelectorAll("[data-rm]").forEach((el) => {
    el.addEventListener("click", async () => {
      const btn = el as HTMLElement;
      await deleteVocab(btn.dataset.rm!, btn.dataset.lemma);
      render();
    });
  });
}

let reviewCard: VocabCard | null = null;
let reviewShown = false;

async function renderReview() {
  const due = await dueVocab();
  if (!reviewCard || !due.find((d) => d.id === reviewCard!.id)) {
    reviewCard = due.sort((a, b) => a.due - b.due)[0] ?? null;
    reviewShown = false;
  }
  app.innerHTML = shell(
    "review",
    "Flashcards",
    `
    <section class="card flash-card">
      ${
        !reviewCard
          ? `<p class="empty">Nothing due. Read and save words to start reviewing.</p>`
          : `
        <p class="badge">${due.length} due</p>
        <p class="prompt">${escapeHtml(reviewCard.word)}</p>
        ${
          reviewShown
            ? `<p class="lemma">${escapeHtml(reviewCard.display)}</p><p class="ctx">${escapeHtml(reviewCard.sentence)}</p>`
            : `<p class="hint">Think of the meaning & lemma, then reveal.</p>`
        }
        <div class="flash-actions">
          ${
            !reviewShown
              ? `<button type="button" class="btn" id="reveal">Reveal</button>`
              : `
            <button type="button" class="btn secondary" data-q="2">Hard</button>
            <button type="button" class="btn" data-q="4">Good</button>
            <button type="button" class="btn secondary" data-q="5">Easy</button>`
          }
        </div>`
      }
    </section>`
  );
  bindHeader("review");
  bindAuthModal();
  document.getElementById("reveal")?.addEventListener("click", () => {
    reviewShown = true;
    renderReview();
  });
  app.querySelectorAll("[data-q]").forEach((el) => {
    el.addEventListener("click", async () => {
      const q = Number((el as HTMLElement).dataset.q) as 2 | 4 | 5;
      const next = scheduleAgain(reviewCard!, q);
      await saveVocab(next);
      reviewCard = null;
      render();
    });
  });
}

function bindAuthModal() {
  document.getElementById("account-btn")?.addEventListener("click", showAuthModal);
}

function showAuthModal() {
  const existing = document.getElementById("auth-modal");
  if (existing) existing.remove();
  const root = document.createElement("div");
  root.id = "auth-modal";
  root.innerHTML = `
    <div class="popup auth-popup" role="dialog">
      <h3>Cloud sync</h3>
      ${
        authEmail
          ? `<p class="hint">Signed in as <strong>${escapeHtml(authEmail)}</strong></p>
             <button type="button" class="btn secondary" id="auth-signout">Sign out</button>`
          : supabaseConfigured
            ? `<p class="hint">Sign in to sync reading progress, known words, and flashcards across devices. Local data merges into your account on first login.</p>
               <div class="form-row">
                 <label for="auth-email">Email (magic link)</label>
                 <input type="text" id="auth-email" placeholder="you@example.com" autocomplete="email" />
               </div>
               <button type="button" class="btn" id="auth-email-btn">Send magic link</button>
               <button type="button" class="btn secondary" id="auth-github-btn">Continue with GitHub</button>`
            : `<p class="hint">Supabase is not configured in this build.</p>`
      }
      <p class="auth-msg hint" id="auth-msg"></p>
      <button type="button" class="btn secondary" id="auth-close">Close</button>
    </div>`;
  document.body.appendChild(root);
  document.getElementById("auth-close")!.onclick = () => root.remove();
  document.getElementById("auth-signout")?.addEventListener("click", async () => {
    await signOut();
    root.remove();
  });
  document.getElementById("auth-email-btn")?.addEventListener("click", async () => {
    const email = (document.getElementById("auth-email") as HTMLInputElement).value;
    const res = await signInWithEmail(email);
    const msg = document.getElementById("auth-msg")!;
    msg.textContent = res.message;
  });
  document.getElementById("auth-github-btn")?.addEventListener("click", async () => {
    const res = await signInWithGitHub();
    if (!res.ok) document.getElementById("auth-msg")!.textContent = res.message;
  });
}

function bindHeader(_active: Route["name"]) {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => {
      const t = (el as HTMLElement).dataset.nav!;
      if (t === "library") navigate({ name: "library" });
      if (t === "vocab") navigate({ name: "vocab" });
      if (t === "review") navigate({ name: "review" });
    });
  });
  document.getElementById("theme-toggle")!.onclick = () => {
    const s = loadSettings();
    const order: Array<AppSettings["theme"]> = ["system", "light", "dark"];
    s.theme = order[(order.indexOf(s.theme) + 1) % order.length];
    saveSettings(s);
    applyTheme();
  };
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function render() {
  const route = parseRoute();
  if (route.name === "library") await renderLibrary();
  else if (route.name === "read") await renderReader(route.id);
  else if (route.name === "vocab") await renderVocab();
  else await renderReview();
}

window.addEventListener("hashchange", () => render());
window.addEventListener("dl-auth-changed", () => {
  void refreshVocab().then(() => render());
});

onAuthChange((state) => {
  authEmail = state.email;
});

(async () => {
  applyTheme();
  const url = new URL(window.location.href);
  if (url.searchParams.has("code")) {
    history.replaceState(null, "", url.pathname + url.hash);
  }
  const authState = await initAuth();
  authEmail = authState.email;
  await loadDictionary();
  await refreshVocab();
  await render();
})();