import type { Dictionary, LookupResult } from "./types";
import { formatDictEntry } from "./format-entry";
import { resolveVerbEntry } from "./verb-resolve";

let dict: Dictionary | null = null;
let loadError: string | null = null;

async function decompressGzip(res: Response): Promise<Dictionary> {
  if (typeof DecompressionStream !== "undefined") {
    const stream = res.body!.pipeThrough(new DecompressionStream("gzip"));
    const text = await new Response(stream).text();
    return JSON.parse(text) as Dictionary;
  }
  throw new Error("Gzip dictionary requires a modern browser");
}

export async function loadDictionary(): Promise<Dictionary> {
  if (dict) return dict;
  const base = import.meta.env.BASE_URL;
  try {
    const gz = await fetch(`${base}data/dict.json.gz`);
    if (gz.ok) {
      dict = await decompressGzip(gz);
      return dict!;
    }
    const res = await fetch(`${base}data/dict.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    dict = (await res.json()) as Dictionary;
    return dict;
  } catch (e) {
    loadError = e instanceof Error ? e.message : "Failed to load dictionary";
    dict = { v: 1, forms: {} };
    return dict;
  }
}

export function dictionaryLoadError(): string | null {
  return loadError;
}

export function getDictionary(): Dictionary | null {
  return dict;
}

/** Clause-aware lookup with separable/reflexive verb resolution. */
export function lookupWord(
  word: string,
  _tokens: string[],
  tokenIndex: number,
  fullText: string
): LookupResult {
  const surface = word.replace(/^[^\p{L}ÄÖÜäöüß-]+|[^\p{L}ÄÖÜäöüß-]+$/gu, "");
  const d = dict!;
  const { entry, lemmaKey } = resolveVerbEntry(surface, fullText, tokenIndex, d);
  const display = entry ? formatDictEntry(entry) : surface;
  return { surface, entry, display, lemmaKey: lemmaKey ?? undefined };
}

export function lookupPhrase(words: string[], fullText: string, startIndex: number): LookupResult[] {
  return words.map((w, i) => lookupWord(w, words, startIndex + i, fullText));
}

export function formatLemmaLine(result: LookupResult): string {
  if (!result.entry) return `${result.surface} — (not in dictionary)`;
  return `${result.surface} → ${result.display}`;
}