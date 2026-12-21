import type { DictEntry, Dictionary } from "./types";
import { normalizeForm, SEP_PREFIXES, type TextToken, tokenizeText } from "./german";

/** Longest first so "zurück" matches before "zu". */
export const PARTICLES_SORTED = [...SEP_PREFIXES].sort((a, b) => b.length - a.length);
const PARTICLES_NORM = new Set(PARTICLES_SORTED.map((p) => normalizeForm(p)));

export function isParticleWord(word: string): boolean {
  return PARTICLES_NORM.has(normalizeForm(word));
}

export function clauseWordStrings(text: string, wordIndex: number): { words: string[]; verbIndex: number } {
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
  let clauseStart = 0;
  for (let i = idxInFull; i >= 0; i--) {
    const sp = tokens[i];
    if (sp.type === "space" && /[.!?…\n]/.test(sp.text)) {
      clauseStart = i + 1;
      break;
    }
  }
  let clauseEnd = tokens.length;
  for (let i = idxInFull; i < tokens.length; i++) {
    const sp = tokens[i];
    if (sp.type === "space" && /[.!?…\n]/.test(sp.text)) {
      clauseEnd = i;
      break;
    }
  }
  const clauseTokens = tokens.slice(clauseStart, clauseEnd);
  const words = clauseTokens.filter((t) => t.type === "word").map((t) => t.text);
  const verbIndex = clauseTokens
    .filter((t) => t.type === "word")
    .findIndex((t) => t.index === wordIndex);
  return { words, verbIndex: Math.max(0, verbIndex) };
}

export function findParticleInClause(clauseWords: string[], verbIndex: number): string | null {
  const norms = clauseWords.map(normalizeForm);
  const found: { p: string; idx: number }[] = [];
  for (let i = 0; i < clauseWords.length; i++) {
    const n = norms[i];
    if (PARTICLES_NORM.has(n)) found.push({ p: clauseWords[i], idx: i });
  }
  if (!found.length) return null;
  const after = found.filter((f) => f.idx > verbIndex);
  if (after.length) return after[after.length - 1].p;
  return found[found.length - 1].p;
}

export function clauseHasReflexive(clauseWords: string[]): boolean {
  return clauseWords.some((w) => normalizeForm(w) === "sich");
}

function lookupForm(d: Dictionary, form: string): DictEntry | null {
  return d.forms[normalizeForm(form)] ?? null;
}

export function compoundLemmaCandidates(
  particle: string,
  baseLemma: string,
  reflexive: boolean
): string[] {
  const p = normalizeForm(particle);
  const base = baseLemma.toLowerCase();
  const out: string[] = [];
  if (p === "zurueck" || p === "zurück") out.push(`zurück${base}`, `zurueck${base}`);
  else out.push(`${p}${base}`);
  if (reflexive) {
    out.push(`sich ${p}${base}`);
    if (p === "an" || p === "auf") out.push(`sich ${base}`); // anhören
  }
  return [...new Set(out)];
}

/** Find finite verb in clause when user clicks a particle. */
export function findVerbIndexForParticle(clauseWords: string[], particleIndex: number, d: Dictionary): number {
  for (let i = particleIndex - 1; i >= 0; i--) {
    const e = lookupForm(d, clauseWords[i]);
    if (e?.t === "v") return i;
    if (normalizeForm(clauseWords[i]) === "sich") continue;
  }
  for (let i = 0; i < particleIndex; i++) {
    const e = lookupForm(d, clauseWords[i]);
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
  let { words: clauseWords, verbIndex } = clauseWordStrings(fullText, tokenIndex); // verbIndex updated below
  let particle: string | null = null;

  if (isParticleWord(surface)) {
    const pIdx = clauseWords.findIndex((w) => normalizeForm(w) === normalizeForm(surface));
    if (pIdx >= 0) {
      particle = clauseWords[pIdx];
      verbIndex = findVerbIndexForParticle(clauseWords, pIdx, d);
      surface = clauseWords[verbIndex] ?? surface;
    }
  } else {
    particle = findParticleInClause(clauseWords, verbIndex);
  }

  const direct = lookupForm(d, surface);
  const reflexive = clauseHasReflexive(clauseWords);

  if (particle) {
    const baseLemma = direct?.l ?? surface;
    for (const cand of compoundLemmaCandidates(particle, baseLemma, reflexive)) {
      const hit = lookupForm(d, cand);
      if (hit?.t === "v") {
        return { entry: hit, lemmaKey: cand, particle };
      }
    }
    for (const cand of compoundLemmaCandidates(particle, normalizeForm(baseLemma), reflexive)) {
      const hit = lookupForm(d, cand);
      if (hit?.t === "v") {
        return { entry: hit, lemmaKey: cand, particle };
      }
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
  const { words } = clauseWordStrings(fullText, token.index!);
  const pIdx = words.findIndex((w) => normalizeForm(w) === normalizeForm(token.text));
  if (pIdx < 0) return false;
  const vi = findVerbIndexForParticle(words, pIdx, d);
  const particle = words[pIdx];
  const verb = words[vi];
  if (!verb) return false;
  const base = lookupForm(d, verb);
  const reflexive = clauseHasReflexive(words);
  for (const cand of compoundLemmaCandidates(particle, base?.l ?? verb, reflexive)) {
    if (lookupForm(d, cand)?.t === "v") return true;
  }
  return false;
}