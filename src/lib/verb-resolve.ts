import type { DictEntry, Dictionary } from "./types";
import { normalizeForm, SEP_PREFIXES, type TextToken, tokenizeText } from "./german";

/** Longest first so "zurück" matches before "zu". */
export const PARTICLES_SORTED = [...SEP_PREFIXES].sort((a, b) => b.length - a.length);
const PARTICLES_NORM = new Set(PARTICLES_SORTED.map((p) => normalizeForm(p)));

export const REFLEXIVE_PRONOUNS = new Set([
  "sich",
  "mich",
  "dich",
  "uns",
  "euch",
]);

const CLOSING_QUOTE_RE = /["»”'\u201c\u201d\u00bb]/;
const OPENING_QUOTE_RE = /[„"«'\u201e\u00ab‚]/;

export function cleanClauseWord(word: string): string {
  return word
    .replace(/^[\s„"«'\u201c\u201e\u00ab‚]+/u, "")
    .replace(/[\s"»”'\u201d\u00bb›']+$/u, "");
}

export function isParticleWord(word: string): boolean {
  return PARTICLES_NORM.has(normalizeForm(cleanClauseWord(word)));
}

function spaceEndsClause(spaceText: string): boolean {
  if (/[.!?…\n]/.test(spaceText)) return true;
  if (CLOSING_QUOTE_RE.test(spaceText)) return true;
  return false;
}

function wordEndsClause(word: string): boolean {
  return CLOSING_QUOTE_RE.test(word);
}

function clauseBounds(tokens: ReturnType<typeof tokenizeText>, idxInFull: number): [number, number] {
  let clauseStart = 0;
  for (let i = idxInFull; i >= 0; i--) {
    const sp = tokens[i];
    if (sp.type === "space" && /[.!?…\n]/.test(sp.text)) {
      clauseStart = i + 1;
      break;
    }
    if (sp.type === "space" && OPENING_QUOTE_RE.test(sp.text)) {
      clauseStart = i + 1;
      break;
    }
    if (sp.type === "word" && OPENING_QUOTE_RE.test(sp.text.charAt(0))) {
      clauseStart = i;
      break;
    }
  }
  let clauseEnd = tokens.length;
  for (let i = idxInFull; i < tokens.length; i++) {
    const sp = tokens[i];
    if (sp.type === "space" && spaceEndsClause(sp.text)) {
      clauseEnd = i;
      break;
    }
    if (sp.type === "word" && wordEndsClause(sp.text)) {
      clauseEnd = i + 1;
      break;
    }
  }
  return [clauseStart, clauseEnd];
}

export function getClauseGlobalIndices(
  text: string,
  wordIndex: number
): { clauseWords: string[]; globalIndices: number[]; clickedClauseIdx: number } {
  const tokens = tokenizeText(text);
  const idxInFull = tokens.findIndex((t) => t.type === "word" && t.index === wordIndex);
  if (idxInFull < 0) return { clauseWords: [], globalIndices: [], clickedClauseIdx: 0 };
  const [clauseStart, clauseEnd] = clauseBounds(tokens, idxInFull);
  const clauseTokens = tokens.slice(clauseStart, clauseEnd);
  const clauseWords: string[] = [];
  const globalIndices: number[] = [];
  for (const t of clauseTokens) {
    if (t.type === "word") {
      clauseWords.push(t.text);
      globalIndices.push(t.index!);
    }
  }
  const clickedClauseIdx = globalIndices.indexOf(wordIndex);
  return { clauseWords, globalIndices, clickedClauseIdx };
}

export function highlightIndicesForWord(
  fullText: string,
  tokenIndex: number,
  d: Dictionary
): { indices: number[]; rubyIndex: number } {
  const { clauseWords, globalIndices, clickedClauseIdx } = getClauseGlobalIndices(
    fullText,
    tokenIndex
  );
  if (clickedClauseIdx < 0) return { indices: [tokenIndex], rubyIndex: tokenIndex };

  let verbClauseIdx = clickedClauseIdx;
  const surface = clauseWords[clickedClauseIdx];
  if (isParticleWord(surface)) {
    verbClauseIdx = findVerbIndexForParticle(clauseWords, clickedClauseIdx, d);
  }

  const particle = findParticleInClause(clauseWords, verbClauseIdx, d);
  if (!particle) {
    return { indices: [tokenIndex], rubyIndex: tokenIndex };
  }
  const pClauseIdx = clauseWords.findIndex(
    (w) => normalizeForm(cleanClauseWord(w)) === normalizeForm(cleanClauseWord(particle))
  );
  if (pClauseIdx < 0) return { indices: [tokenIndex], rubyIndex: tokenIndex };
  const indices = [globalIndices[verbClauseIdx], globalIndices[pClauseIdx]];
  return { indices, rubyIndex: globalIndices[verbClauseIdx] };
}

export function clauseWordStrings(
  text: string,
  wordIndex: number
): { words: string[]; verbIndex: number } {
  const tokens = tokenizeText(text);
  const wordTokens = tokens.filter((t) => t.type === "word");
  const positions = wordTokens.map((t) => ({
    text: t.text,
    norm: normalizeForm(t.text),
    index: t.index!,
  }));
  const vi = positions.findIndex((p) => p.index === wordIndex);
  if (vi < 0) return { words: positions.map((p) => p.text), verbIndex: 0 };

  const idxInFull = tokens.findIndex((t) => t.type === "word" && t.index === wordIndex);
  const [clauseStart, clauseEnd] = clauseBounds(tokens, idxInFull);
  const clauseTokens = tokens.slice(clauseStart, clauseEnd);
  const words = clauseTokens.filter((t) => t.type === "word").map((t) => t.text);
  const verbIndex = clauseTokens
    .filter((t) => t.type === "word")
    .findIndex((t) => t.index === wordIndex);
  return { words, verbIndex: Math.max(0, verbIndex) };
}

export function clauseHasReflexive(clauseWords: string[]): boolean {
  return clauseWords.some((w) => REFLEXIVE_PRONOUNS.has(normalizeForm(cleanClauseWord(w))));
}

function lookupForm(d: Dictionary, form: string): DictEntry | null {
  const c = cleanClauseWord(form);
  return d.forms[normalizeForm(c)] ?? d.forms[normalizeForm(form)] ?? null;
}

export function compoundLemmaCandidates(
  particle: string,
  baseLemma: string,
  reflexive: boolean
): string[] {
  const p = normalizeForm(cleanClauseWord(particle));
  const base = baseLemma.toLowerCase().replace(/^sich\s+/i, "");
  const out: string[] = [];
  if (p === "zurueck" || normalizeForm(particle) === "zurueck") {
    out.push(`zurück${base}`, `zurueck${base}`);
  } else {
    out.push(`${p}${base}`);
  }
  if (reflexive) {
    out.push(`sich ${p}${base}`);
    if (p === "an" || p === "auf" || p === "ab") {
      out.push(`${p}${base}`);
    }
  }
  return [...new Set(out)];
}

function pickBestVerbHit(hits: DictEntry[], reflexive: boolean): DictEntry | null {
  if (!hits.length) return null;
  if (reflexive) {
    return hits.find((h) => h.rfl) ?? hits[0];
  }
  return hits.find((h) => !h.rfl) ?? hits[0];
}

function compoundExists(
  d: Dictionary,
  particle: string,
  verbWord: string,
  reflexive: boolean
): DictEntry | null {
  const base = lookupForm(d, verbWord);
  const baseLemma = base?.l ?? cleanClauseWord(verbWord);
  const hits: DictEntry[] = [];
  for (const cand of compoundLemmaCandidates(particle, baseLemma, reflexive)) {
    const hit = lookupForm(d, cand);
    if (hit?.t === "v") hits.push(hit);
  }
  return pickBestVerbHit(hits, reflexive);
}

/**
 * Detached separable particle: clause-final (last lexical word), after the finite verb,
 * and particle+verb exists in the dictionary (not a governing preposition).
 */
export function findParticleInClause(
  clauseWords: string[],
  verbIndex: number,
  d: Dictionary
): string | null {
  if (!clauseWords.length) return null;
  const cleaned = clauseWords.map(cleanClauseWord);
  const lastIdx = cleaned.length - 1;
  const last = cleaned[lastIdx];
  if (!isParticleWord(last)) return null;
  if (lastIdx <= verbIndex) return null;

  const verb = cleaned[verbIndex];
  if (!verb) return null;
  const reflexive = clauseHasReflexive(cleaned);
  if (!compoundExists(d, last, verb, reflexive)) return null;
  return clauseWords[lastIdx];
}

export function findVerbIndexForParticle(
  clauseWords: string[],
  particleIndex: number,
  d: Dictionary
): number {
  const cleaned = clauseWords.map(cleanClauseWord);
  for (let i = particleIndex - 1; i >= 0; i--) {
    const n = normalizeForm(cleaned[i]);
    if (REFLEXIVE_PRONOUNS.has(n)) continue;
    const e = lookupForm(d, cleaned[i]);
    if (e?.t === "v") return i;
  }
  for (let i = 0; i < particleIndex; i++) {
    const e = lookupForm(d, cleaned[i]);
    if (e?.t === "v") return i;
  }
  return Math.max(0, particleIndex - 1);
}

export function resolveVerbEntry(
  surface: string,
  fullText: string,
  tokenIndex: number,
  d: Dictionary
): { entry: DictEntry | null; lemmaKey: string | null; particle: string | null } {
  let { words: clauseWords, verbIndex } = clauseWordStrings(fullText, tokenIndex);
  let particle: string | null = null;
  const cleanedSurface = cleanClauseWord(surface);

  if (isParticleWord(cleanedSurface)) {
    const pIdx = clauseWords.findIndex(
      (w) => normalizeForm(cleanClauseWord(w)) === normalizeForm(cleanedSurface)
    );
    if (pIdx >= 0) {
      particle = clauseWords[pIdx];
      verbIndex = findVerbIndexForParticle(clauseWords, pIdx, d);
      surface = clauseWords[verbIndex] ?? surface;
    }
  } else {
    particle = findParticleInClause(clauseWords, verbIndex, d);
  }

  const direct = lookupForm(d, surface);
  const reflexive = clauseHasReflexive(clauseWords);

  if (particle) {
    const hit = compoundExists(d, particle, surface, reflexive);
    if (hit) {
      return { entry: hit, lemmaKey: hit.l, particle };
    }
  }

  if (direct) return { entry: direct, lemmaKey: direct.l, particle };
  return { entry: null, lemmaKey: null, particle };
}

export function tokenIsSeparableParticle(
  fullText: string,
  token: TextToken,
  d: Dictionary
): boolean {
  if (token.type !== "word") return false;
  if (!isParticleWord(token.text)) return false;
  const { words, verbIndex } = clauseWordStrings(fullText, token.index!);
  const pIdx = words.findIndex(
    (w) => normalizeForm(cleanClauseWord(w)) === normalizeForm(cleanClauseWord(token.text))
  );
  if (pIdx < 0) return false;
  const particle = findParticleInClause(words, verbIndex, d);
  if (!particle) return false;
  return normalizeForm(cleanClauseWord(particle)) === normalizeForm(cleanClauseWord(token.text));
}