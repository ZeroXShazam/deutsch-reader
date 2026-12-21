import type { VocabCard } from "./types";

function escapeCsv(s: string): string {
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function vocabToCsv(cards: VocabCard[]): string {
  const header = "word,lemma,display,sentence,known,reps,interval";
  const rows = cards.map((c) =>
    [
      escapeCsv(c.word),
      escapeCsv(c.lemma),
      escapeCsv(c.display),
      escapeCsv(c.sentence),
      c.known ? "1" : "0",
      String(c.reps),
      String(c.interval),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

/** Minimal Anki-compatible UTF-8 TSV with header row. */
export function vocabToAnki(cards: VocabCard[]): string {
  const header = ["German", "Lemma", "English hint", "Sentence"].join("\t");
  const rows = cards.map((c) =>
    [c.word, c.display, "", c.sentence].map(escapeCsv).join("\t")
  );
  return [header, ...rows].join("\n");
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}