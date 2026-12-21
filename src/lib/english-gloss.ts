import type { DictEntry } from "./types";
import { normalizeForm } from "./german";

const MODALS = new Set([
  "werden",
  "wird",
  "werde",
  "wurde",
  "wurden",
  "wuerde",
  "würde",
  "wollen",
  "will",
  "wollte",
  "koennen",
  "kann",
  "konnte",
  "muessen",
  "muss",
  "musste",
  "sollen",
  "soll",
  "sollte",
  "moegen",
  "mag",
  "mochte",
  "duerfen",
  "darf",
  "durfte",
]);

function stripReflexive(inf: string): string {
  return inf.replace(/^sich\s+/i, "").trim();
}

function tokensFromPart(part: string): string[] {
  return part
    .toLowerCase()
    .split(/\s+/)
    .map((t) => normalizeForm(t))
    .filter(Boolean);
}

export function isInfinitiveSurface(
  surface: string,
  entry: DictEntry,
  clauseWords: string[]
): boolean {
  if (entry.t !== "v" || !entry.p?.[0]) return false;
  const ns = normalizeForm(surface);
  const inf = normalizeForm(stripReflexive(entry.p[0]));
  if (ns === inf || ns === normalizeForm(entry.l)) return true;

  const norms = clauseWords.map(normalizeForm);
  for (let i = 0; i < norms.length; i++) {
    if (!MODALS.has(norms[i])) continue;
    for (let j = i + 1; j < norms.length; j++) {
      if (norms[j] === ns) return true;
    }
  }
  return false;
}

export function isPreteriteSurface(surface: string, entry: DictEntry): boolean {
  if (entry.t !== "v" || !entry.p?.[1]) return false;
  const ns = normalizeForm(surface);
  const pretTokens = tokensFromPart(entry.p[1]);
  return pretTokens.includes(ns);
}

/** German string to send to MyMemory — always the resolved verb infinitive when possible. */
export function translateQuery(
  _surface: string,
  entry: DictEntry | null,
  _clauseWords: string[]
): string {
  if (!entry) return _surface;
  if (entry.t === "v" && entry.p?.[0]) return entry.p[0];
  return entry.l || _surface;
}

/**
 * English gloss from dictionary fields (en / enPast / enPres) with tense heuristics.
 * Returns empty string when the entry has no gloss; caller may use translateQuery + API.
 */
function isPresentFinite(surface: string, entry: DictEntry): boolean {
  if (entry.t !== "v" || !entry.p?.[0]) return false;
  const ns = normalizeForm(surface);
  const inf = normalizeForm(stripReflexive(entry.p[0]));
  if (ns === inf) return false;
  if (isPreteriteSurface(surface, entry)) return false;
  const lower = cleanSurface(surface);
  if (lower.endsWith("en") && lower.length > 3) return false;
  return /[tßds]$/i.test(lower);
}

function cleanSurface(surface: string): string {
  return surface.replace(/^[^\p{L}ÄÖÜäöüß-]+|[^\p{L}ÄÖÜäöüß-]+$/gu, "").toLowerCase();
}

export function resolveEnglishGloss(
  surface: string,
  entry: DictEntry | null,
  clauseWords: string[]
): string {
  if (!entry?.en) return "";
  const base = entry.en;

  if (entry.t === "v") {
    if (isInfinitiveSurface(surface, entry, clauseWords)) {
      return base.startsWith("to ") ? base : `to ${base}`;
    }
    if (isPreteriteSurface(surface, entry) || (!isPresentFinite(surface, entry) && entry.enPast)) {
      return entry.enPast || base;
    }
    if (entry.enPres && isPresentFinite(surface, entry)) return entry.enPres;
    return base;
  }

  return base;
}

/** Normalize API translation to infinitive "to …" when the surface is an infinitive. */
export function polishApiEnglish(
  api: string,
  surface: string,
  entry: DictEntry | null,
  clauseWords: string[]
): string {
  if (!api || !entry) return api;
  if (entry.t === "v" && isInfinitiveSurface(surface, entry, clauseWords)) {
    const t = api.trim();
    if (/^to\s+/i.test(t)) return t;
    if (/ing$/i.test(t)) {
      const stem = t.replace(/ing$/i, "").trim();
      if (stem) return `to ${stem}`;
    }
    return `to ${t}`;
  }
  return api;
}