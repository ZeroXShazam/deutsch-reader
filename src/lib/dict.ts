import type { Dictionary, DictEntry, LookupResult } from "./types";
import { normalizeForm, SEP_PREFIXES } from "./german";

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

function formatEntry(entry: DictEntry): string {
  if (entry.t === "n") {
    const art = entry.a || "?";
    const pl = entry.pl ? `, ${entry.pl}` : "";
    return `${art} ${entry.l}${pl}`;
  }
  if (entry.t === "v" && entry.p) {
    return entry.p.join(", ");
  }
  if (entry.t === "a") {
    return entry.l;
  }
  return entry.l;
}

function lookupKey(word: string, d: Dictionary): DictEntry | null {
  const n = normalizeForm(word);
  if (!n) return null;
  return d.forms[n] ?? null;
}

/** Try separable-verb match: stem + particle in sentence tokens. */
export function lookupWord(
  word: string,
  tokens: string[],
  tokenIndex: number
): LookupResult {
  const surface = word.replace(/^[^\p{L}ÄÖÜäöüß-]+|[^\p{L}ÄÖÜäöüß-]+$/gu, "");
  const d = dict!;
  let entry = lookupKey(surface, d);

  if (!entry && tokens.length) {
    const stem = normalizeForm(surface);
    for (const p of SEP_PREFIXES) {
      const candidate = d.forms[stem];
      if (candidate?.sp === p) {
        const after = tokens.slice(tokenIndex + 1, tokenIndex + 6);
        const before = tokens.slice(Math.max(0, tokenIndex - 3), tokenIndex);
        const pool = [...before, ...after].map((t) => normalizeForm(t));
        if (pool.includes(p)) {
          entry = { ...candidate, sep: true };
          break;
        }
      }
    }
  }

  if (!entry) {
    const bare = surface.toLowerCase();
    for (const prefix of SEP_PREFIXES) {
      const particleNorm = prefix;
      const combined = bare + particleNorm;
      const rev = d.forms[particleNorm + bare];
      if (rev?.t === "v") entry = rev;
      else if (d.forms[combined]) entry = d.forms[combined];
    }
  }

  const display = entry ? formatEntry(entry) : surface;
  return { surface, entry, display };
}

export function lookupPhrase(words: string[]): LookupResult[] {
  return words.map((w, i) => lookupWord(w, words, i));
}

export function formatLemmaLine(result: LookupResult): string {
  if (!result.entry) return `${result.surface} — (not in dictionary)`;
  return `${result.surface} → ${result.display}`;
}