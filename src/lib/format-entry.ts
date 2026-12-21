import type { DictEntry } from "./types";

export function formatDictEntry(entry: DictEntry): string {
  if (entry.t === "n") {
    const art = entry.a || "?";
    const pl = entry.pl ? `, ${entry.pl}` : "";
    return `${art} ${entry.l}${pl}`;
  }
  if (entry.t === "v" && entry.p) {
    return entry.p.join(", ");
  }
  if (entry.t === "a") return entry.l;
  return entry.l;
}