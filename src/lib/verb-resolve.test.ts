import { describe, expect, it } from "vitest";
import type { Dictionary } from "./types";
import { formatDictEntry } from "./format-entry";
import { tokenizeText } from "./german";
import {
  resolveVerbEntry,
  tokenIsSeparableParticle,
  clauseWordStrings,
} from "./verb-resolve";

const testDict: Dictionary = {
  v: 1,
  forms: {
    gehen: { t: "v", l: "gehen", p: ["gehen", "ging", "ist gegangen"], en: "go", enPast: "went" },
    ging: { t: "v", l: "gehen", p: ["gehen", "ging", "ist gegangen"], en: "go", enPast: "went" },
    geht: { t: "v", l: "gehen", p: ["gehen", "ging", "ist gegangen"], en: "go", enPres: "goes" },
    stehen: { t: "v", l: "stehen", p: ["stehen", "stand", "hat gestanden"], en: "stand" },
    standen: { t: "v", l: "stehen", p: ["stehen", "stand", "hat gestanden"], en: "stand", enPast: "stood" },
    aufstehen: {
      t: "v",
      l: "aufstehen",
      p: ["aufstehen", "stand auf", "ist aufgestanden"],
      sep: true,
      en: "get up",
      enPast: "got up",
    },
    hoeren: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"], en: "hear", enPres: "hears" },
    hoert: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"], en: "hear", enPres: "hears" },
    hört: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"], en: "hear", enPres: "hears" },
    anhoeren: {
      t: "v",
      l: "anhören",
      p: ["sich anhören", "hörte sich an", "hat sich angehört"],
      sep: true,
      rfl: true,
      en: "sound",
      enPres: "sounds",
    },
    rufen: { t: "v", l: "rufen", p: ["rufen", "rief", "hat gerufen"], en: "call" },
    rufe: { t: "v", l: "rufen", p: ["rufen", "rief", "hat gerufen"], en: "call", enPres: "call" },
    anrufen: {
      t: "v",
      l: "anrufen",
      p: ["anrufen", "rief an", "hat angerufen"],
      sep: true,
      en: "call",
    },
    kommen: { t: "v", l: "kommen", p: ["kommen", "kam", "ist gekommen"], en: "come", enPast: "came" },
    kam: { t: "v", l: "kommen", p: ["kommen", "kam", "ist gekommen"], en: "come", enPast: "came" },
    zurueckkommen: {
      t: "v",
      l: "zurückkommen",
      p: ["zurückkommen", "kam zurück", "ist zurückgekommen"],
      sep: true,
      en: "come back",
      enPast: "came back",
    },
    helfen: {
      t: "v",
      l: "helfen",
      p: ["helfen", "half", "hat geholfen"],
      en: "help",
    },
  },
};

function wordIndex(sentence: string, word: string): number {
  const tokens = tokenizeText(sentence).filter((t) => t.type === "word");
  const i = tokens.findIndex((t) => t.text.toLowerCase() === word.toLowerCase());
  if (i < 0) throw new Error(`word not found: ${word}`);
  return tokens[i].index!;
}

function resolveLemma(sentence: string, word: string): string {
  const idx = wordIndex(sentence, word);
  const { entry } = resolveVerbEntry(word, sentence, idx, testDict);
  return entry?.l ?? "";
}

function resolveDisplay(sentence: string, word: string): string {
  const idx = wordIndex(sentence, word);
  const { entry } = resolveVerbEntry(word, sentence, idx, testDict);
  return entry ? formatDictEntry(entry) : "";
}

describe("separable and reflexive verb resolution", () => {
  it("resolves aufstehen from standen + auf (Hänsel excerpt)", () => {
    const s = "Am nächsten Morgen standen beide sehr früh auf.";
    expect(resolveLemma(s, "standen")).toBe("aufstehen");
    expect(resolveDisplay(s, "standen")).toBe(
      "aufstehen, stand auf, ist aufgestanden"
    );
    expect(resolveLemma(s, "auf")).toBe("aufstehen");
  });

  it("resolves sich anhören with closing quote before comma", () => {
    const s = "„Das hört sich hart an“, sagte Gretel leise.";
    expect(resolveLemma(s, "hört")).toBe("anhören");
    expect(resolveDisplay(s, "hört")).toContain("sich");
    expect(resolveLemma(s, "an")).toBe("anhören");
    const { words } = clauseWordStrings(s, wordIndex(s, "hört"));
    expect(words.join(" ")).toBe("Das hört sich hart an");
  });

  it("resolves anrufen", () => {
    const s = "Ich rufe dich morgen an.";
    expect(resolveLemma(s, "rufe")).toBe("anrufen");
    expect(resolveLemma(s, "an")).toBe("anrufen");
  });

  it("resolves zurückkommen", () => {
    const s = "Er kam gestern zurück.";
    expect(resolveLemma(s, "kam")).toBe("zurückkommen");
    expect(resolveLemma(s, "zurück")).toBe("zurückkommen");
  });

  it("resolves plain gehen with sein perfect", () => {
    const s = "Sie geht.";
    expect(resolveLemma(s, "geht")).toBe("gehen");
    expect(resolveDisplay(s, "geht")).toBe("gehen, ging, ist gegangen");
  });

  it("does not treat governing prepositions as separable particles", () => {
    const s1 = "Er sagte Nachts im Bette zu seiner Frau.";
    const s2 = "Was soll aus uns werden?";
    const s3 = "Sie ging mit dem Vater in den Wald.";
    const idxZu = wordIndex(s1, "zu");
    const tokens = tokenizeText(s1);
    const zuTok = tokens.find((t) => t.type === "word" && t.text === "zu")!;
    expect(tokenIsSeparableParticle(s1, zuTok, testDict)).toBe(false);
    const idxAus = wordIndex(s2, "aus");
    const ausTok = tokenizeText(s2).find((t) => t.type === "word" && t.text === "aus")!;
    expect(tokenIsSeparableParticle(s2, ausTok, testDict)).toBe(false);
    const mitTok = tokenizeText(s3).find((t) => t.type === "word" && t.text === "mit")!;
    expect(tokenIsSeparableParticle(s3, mitTok, testDict)).toBe(false);
    void idxZu;
    void idxAus;
  });
});