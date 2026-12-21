export const SEP_PREFIXES = [
  "ab", "an", "auf", "aus", "bei", "da", "dabei", "dar", "durch", "ein", "fest", "fort", "her",
  "hin", "los", "mit", "nach", "statt", "teil", "um", "über", "unter", "ver", "vor", "weg",
  "weiter", "wieder", "zu", "zurück", "zusammen",
];

export function normalizeForm(w: string): string {
  return w
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/^[^\p{L}-]+|[^\p{L}-]+$/gu, "");
}

const WORD_RE = /[\p{L}ÄÖÜäöüß]+(?:['’][\p{L}ÄÖÜäöüß]+)*/gu;

export type TextToken = {
  type: "word" | "space";
  text: string;
  index?: number;
};

export function tokenizeText(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  let last = 0;
  let wordIndex = 0;
  const re = new RegExp(WORD_RE.source, "gu");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      tokens.push({ type: "space", text: text.slice(last, m.index) });
    }
    tokens.push({ type: "word", text: m[0], index: wordIndex++ });
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push({ type: "space", text: text.slice(last) });
  return tokens;
}

export function sentenceAround(text: string, offset: number): string {
  const before = text.slice(0, offset);
  const after = text.slice(offset);
  const start = Math.max(
    0,
    before.lastIndexOf(".") + 1,
    before.lastIndexOf("!") + 1,
    before.lastIndexOf("?") + 1,
    before.lastIndexOf("\n") + 1
  );
  let end = text.length;
  for (const sep of [".", "!", "?", "\n"]) {
    const i = after.indexOf(sep);
    if (i >= 0) end = Math.min(end, offset + i + 1);
  }
  return text.slice(start, end).trim();
}