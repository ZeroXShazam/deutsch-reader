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
import { highlightIndicesForWord } from "./lib/verb-resolve";
import { tokenizeText, sentenceAround, normalizeForm } from "./lib/german";
import { type SessionClick, findClickByIndex, indicesKey } from "./lib/reader-session";
import { renderDeckHtml } from "./lib/reader-deck";
import { escapeHtml } from "./lib/escape";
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
let readerSession: SessionClick[] = [];
let readerActiveId: string | null = null;
let readerSlug: string | null = null;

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

function highlightInSentence(sentence: string, target: string): string {
  const idx = sentence.indexOf(target);
  if (idx < 0) return escapeHtml(sentence);
  const before = escapeHtml(sentence.slice(0, idx));
  const mid = escapeHtml(sentence.slice(idx, idx + target.length));
  const after = escapeHtml(sentence.slice(idx + target.length));
  return `${before}<mark class="ctx-hl">${mid}</mark>${after}`;
}

function renderReaderHtml(text: string, tokens: ReturnType<typeof tokenizeText>, fullText: string) {
  let offset = 0;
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
      const ln = normalizeForm(lemma);
      let cls = "w";
      if (knownLemmas.has(ln)) cls += " known";
      else if (vocabCache.some((c) => normalizeForm(c.lemma) === ln && !c.known)) cls += " learning";
      const start = text.indexOf(tok.text, offset);
      offset = start >= 0 ? start + tok.text.length : offset;
      return `<span class="word-unit" data-i="${tok.index}">
        <span class="ruby-slot"></span>
        <span class="${cls}" data-i="${tok.index}" data-o="${start >= 0 ? start : 0}">${escapeHtml(tok.text)}</span>
      </span>`;
    })
    .join("");
}

function repaintReaderBody(story: Story) {
  const tokens = tokenizeText(story.text);
  const reader = document.getElementById("reader")!;
  const scroll = reader.scrollTop;
  reader.innerHTML = renderReaderHtml(story.text, tokens, story.text);
  reader.scrollTop = scroll;
  paintReaderAnnotations(reader);
}

function paintReaderAnnotations(reader: HTMLElement) {
  reader.querySelectorAll(".word-unit").forEach((unit) => {
    const el = unit as HTMLElement;
    const i = Number(el.dataset.i);
    const slot = el.querySelector(".ruby-slot") as HTMLElement;
    const w = el.querySelector(".w") as HTMLElement;
    slot.textContent = "";
    el.classList.remove("has-ruby");
    w.classList.remove("clicked", "deck-focus");

    const click = findClickByIndex(readerSession, i);
    if (click) {
      w.classList.add("clicked");
      if (click.id === readerActiveId) w.classList.add("deck-focus");
      if (click.rubyIndex === i && click.shortEn) {
        slot.textContent = click.shortEn;
        el.classList.add("has-ruby");
      }
    }
  });
}

function mountDeckPanel(story: Story) {
  const deck = document.getElementById("reader-deck")!;
  deck.innerHTML = renderDeckHtml(readerSession, readerActiveId, highlightInSentence);
  deck.querySelectorAll("[data-deck-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      readerActiveId = (btn as HTMLElement).dataset.deckId!;
      const click = readerSession.find((c) => c.id === readerActiveId);
      if (click) {
        scrollToWordIndex(click.rubyIndex);
      }
      paintReaderAnnotations(document.getElementById("reader")!);
      mountDeckPanel(story);
    });
  });
  document.getElementById("deck-mark-known")?.addEventListener("click", async () => {
    const click = readerSession.find((c) => c.id === readerActiveId);
    if (!click) return;
    await persistVocab(click.primary, click.sentence, story.slug, true);
    await refreshVocab();
    repaintReaderBody(story);
    mountDeckPanel(story);
  });
  document.getElementById("deck-remove")?.addEventListener("click", async () => {
    const click = readerSession.find((c) => c.id === readerActiveId);
    if (!click) return;
    await removeSessionClick(click);
    readerSession = readerSession.filter((c) => c.id !== click.id);
    if (readerActiveId === click.id) readerActiveId = readerSession[0]?.id ?? null;
    paintReaderAnnotations(document.getElementById("reader")!);
    mountDeckPanel(story);
  });
  document.getElementById("deck-sheet-close")?.addEventListener("click", () => {
    deck.classList.toggle("open");
  });
}

function scrollToWordIndex(index: number) {
  const reader = document.getElementById("reader");
  const w = reader?.querySelector(`[data-i="${index}"].w`);
  w?.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function removeSessionClick(click: SessionClick) {
  const card = click.vocabId
    ? vocabCache.find((c) => c.id === click.vocabId)
    : await vocabByLemma(click.lemma);
  if (card) await deleteVocab(card.id, card.lemma);
  await refreshVocab();
}

async function addSessionClick(click: SessionClick, story: Story) {
  const card = await persistVocab(click.primary, click.sentence, story.slug, false);
  click.vocabId = card.id;
  readerSession = [click, ...readerSession.filter((c) => indicesKey(c.indices) !== indicesKey(click.indices))];
  readerActiveId = click.id;
  paintReaderAnnotations(document.getElementById("reader")!);
  mountDeckPanel(story);
  if (window.matchMedia("(max-width: 768px)").matches) {
    document.getElementById("reader-deck")?.classList.add("open");
  }
}

async function handleWordLookup(wordIndex: number, story: Story) {
  const existing = findClickByIndex(readerSession, wordIndex);
  if (existing) {
    readerSession = readerSession.filter((c) => c.id !== existing.id);
    await removeSessionClick(existing);
    readerActiveId = readerSession[0]?.id ?? null;
    paintReaderAnnotations(document.getElementById("reader")!);
    mountDeckPanel(story);
    return;
  }

  const allWords = tokenizeText(story.text).filter((t) => t.type === "word").map((t) => t.text);
  const word = allWords[wordIndex];
  const d = getDictionary();
  const { indices, rubyIndex } = d
    ? highlightIndicesForWord(story.text, wordIndex, d)
    : { indices: [wordIndex], rubyIndex: wordIndex };
  const result = lookupWord(word, allWords, wordIndex, story.text);
  const offsetEl = document.querySelector(`#reader .w[data-i="${wordIndex}"]`) as HTMLElement | null;
  const offset = offsetEl?.dataset.o ? Number(offsetEl.dataset.o) : story.text.indexOf(word);
  const sentence = sentenceAround(story.text, offset);
  const fullEn = await lookupEnglish(
    result.surface,
    result.entry,
    story.text,
    wordIndex,
    loadSettings().translateLang
  );
  const shortEn = fullEn.split(/[,;]/)[0]?.trim() || fullEn;

  const click: SessionClick = {
    id: crypto.randomUUID(),
    indices,
    rubyIndex,
    shortEn,
    fullEn,
    results: [result],
    sentence,
    primary: { ...result, english: fullEn },
    lemma: result.entry?.l ?? result.surface,
  };
  await addSessionClick(click, story);
}

async function handlePhraseLookup(startIdx: number, endIdx: number, story: Story) {
  const indices: number[] = [];
  for (let i = startIdx; i <= endIdx; i++) indices.push(i);
  const key = indicesKey(indices);
  const existing = readerSession.find((c) => indicesKey(c.indices) === key);
  if (existing) {
    readerSession = readerSession.filter((c) => c.id !== existing.id);
    await removeSessionClick(existing);
    readerActiveId = readerSession[0]?.id ?? null;
    paintReaderAnnotations(document.getElementById("reader")!);
    mountDeckPanel(story);
    return;
  }

  const allWords = tokenizeText(story.text).filter((t) => t.type === "word").map((t) => t.text);
  const slice = allWords.slice(startIdx, endIdx + 1);
  const results = slice.map((w, i) => lookupWord(w, allWords, startIdx + i, story.text));
  const phrase = slice.join(" ");
  const offset = story.text.indexOf(phrase);
  const sentence = sentenceAround(story.text, offset >= 0 ? offset : 0);
  const fullEn = await translatePhrase(phrase, loadSettings().translateLang);
  const shortEn = fullEn.split(/[,;]/)[0]?.trim() || fullEn;
  const primary = { ...results[0], english: fullEn };

  const click: SessionClick = {
    id: crypto.randomUUID(),
    indices,
    rubyIndex: startIdx,
    shortEn,
    fullEn,
    results,
    phrase,
    sentence,
    primary,
    lemma: primary.entry?.l ?? primary.surface,
  };
  await addSessionClick(click, story);
}

async function renderReader(slug: string) {
  const story = await getStory(slug);
  if (!story) {
    navigate({ name: "library" });
    return;
  }
  if (readerSlug !== slug) {
    readerSession = [];
    readerActiveId = null;
    readerSlug = slug;
  }
  await refreshVocab();
  const tokens = tokenizeText(story.text);

  app.innerHTML =
    header("library", story.title) +
    `
    <main class="shell-main reader-page">
      <div class="reader-layout">
        <div class="reader-column">
          <div class="reader-toolbar">
            <button type="button" class="btn secondary" id="back-lib">← Stories</button>
            <span class="badge">Shift+click or drag for phrases</span>
            <button type="button" class="btn secondary" id="deck-sheet-open">Word deck</button>
          </div>
          <article class="card reader-body reader-annotated" id="reader">${renderReaderHtml(story.text, tokens, story.text)}</article>
        </div>
        <aside class="reader-deck card" id="reader-deck"></aside>
      </div>
    </main>`;

  bindHeader("library");
  bindAuthModal();
  document.getElementById("back-lib")!.onclick = () => navigate({ name: "library" });
  document.getElementById("deck-sheet-open")?.addEventListener("click", () => {
    document.getElementById("reader-deck")?.classList.add("open");
  });

  mountDeckPanel(story);
  paintReaderAnnotations(document.getElementById("reader")!);

  const reader = document.getElementById("reader")!;
  const savedProgress = await getStoryProgress(slug);
  if (savedProgress > 0) reader.scrollTop = savedProgress;
  let progressTimer: ReturnType<typeof setTimeout> | null = null;
  reader.addEventListener("scroll", () => {
    if (progressTimer) clearTimeout(progressTimer);
    progressTimer = setTimeout(() => void saveStoryProgress(slug, reader.scrollTop), 400);
  });

  let dragStart: number | null = null;
  reader.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest(".w") as HTMLElement | null;
    if (!t) return;
    const idx = Number(t.dataset.i);
    if (e.shiftKey && phraseAnchor !== null) {
      const a = Math.min(phraseAnchor, idx);
      const b = Math.max(phraseAnchor, idx);
      void handlePhraseLookup(a, b, story);
      phraseAnchor = null;
      return;
    }
    if (e.shiftKey) {
      phraseAnchor = idx;
      return;
    }
    phraseAnchor = idx;
    void handleWordLookup(idx, story);
  });

  reader.addEventListener("mousedown", (e) => {
    const t = (e.target as HTMLElement).closest(".w");
    if (t) dragStart = Number((t as HTMLElement).dataset.i);
  });
  reader.addEventListener("mouseup", (e) => {
    if (dragStart === null) return;
    const t = (e.target as HTMLElement).closest(".w") as HTMLElement | null;
    if (!t) {
      dragStart = null;
      return;
    }
    const end = Number(t.dataset.i);
    if (end !== dragStart) {
      const a = Math.min(dragStart, end);
      const b = Math.max(dragStart, end);
      void handlePhraseLookup(a, b, story);
    }
    dragStart = null;
  });
}

async function persistVocab(
  result: LookupResult,
  sentence: string,
  storySlug: string,
  known: boolean
): Promise<VocabCard> {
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
  return card;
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