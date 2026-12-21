import type { LookupResult, DictEntry } from "./types";

export type SessionClick = {
  id: string;
  /** All word token indices highlighted together. */
  indices: number[];
  /** Where the ruby translation is shown. */
  rubyIndex: number;
  shortEn: string;
  fullEn: string;
  results: LookupResult[];
  phrase?: string;
  sentence: string;
  primary: LookupResult;
  vocabId?: string;
  lemma: string;
};

export function wordTypeLabel(entry: DictEntry | null): string {
  if (!entry) return "—";
  if (entry.t === "n") return "noun";
  if (entry.t === "v") {
    const tags = [entry.sep && "separable", entry.rfl && "reflexive"].filter(Boolean);
    return tags.length ? `verb (${tags.join(", ")})` : "verb";
  }
  if (entry.t === "a") return "adjective";
  return "other";
}

export function clickOverlapsIndices(click: SessionClick, index: number): boolean {
  return click.indices.includes(index);
}

export function findClickByIndex(clicks: SessionClick[], index: number): SessionClick | undefined {
  return clicks.find((c) => clickOverlapsIndices(c, index));
}

export function indicesKey(indices: number[]): string {
  return [...indices].sort((a, b) => a - b).join("-");
}