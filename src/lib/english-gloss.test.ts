import { describe, expect, it } from "vitest";
import type { DictEntry } from "./types";
import {
  isInfinitiveSurface,
  polishApiEnglish,
  resolveEnglishGloss,
  translateQuery,
} from "./english-gloss";
import { tokenizeText } from "./german";
import { clauseWordStrings, resolveVerbEntry } from "./verb-resolve";
import type { Dictionary } from "./types";
import { formatDictEntry } from "./format-entry";

const testDict: Dictionary = {
  v: 1,
  forms: {
    standen: { t: "v", l: "stehen", p: ["stehen", "stand", "hat gestanden"] },
    aufstehen: {
      t: "v",
      l: "aufstehen",
      p: ["aufstehen", "stand auf", "ist aufgestanden"],
      en: "get up",
      enPast: "got up",
    },
    hoert: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"] },
    hört: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"] },
    anhoeren: {
      t: "v",
      l: "anhören",
      p: ["sich anhören", "hörte sich an", "hat sich angehört"],
      rfl: true,
      en: "sound",
      enPres: "sounds",
    },
    helfen: { t: "v", l: "helfen", p: ["helfen", "half", "hat geholfen"], en: "help" },
  },
};

function clauseWords(sentence: string, word: string): string[] {
  const tokens = tokenizeText(sentence).filter((t) => t.type === "word");
  const i = tokens.findIndex((t) => t.text === word);
  const idx = tokens[i].index!;
  return clauseWordStrings(sentence, idx).words;
}

function entryFor(sentence: string, word: string): DictEntry | null {
  const tokens = tokenizeText(sentence).filter((t) => t.type === "word");
  const i = tokens.findIndex((t) => t.text === word);
  const idx = tokens[i].index!;
  return resolveVerbEntry(word, sentence, idx, testDict).entry;
}

describe("translateQuery uses resolved compound infinitive", () => {
  it("uses aufstehen not stehen for standen … auf", () => {
    const s = "Am nächsten Morgen standen beide sehr früh auf.";
    const e = entryFor(s, "standen")!;
    const words = clauseWords(s, "standen");
    expect(translateQuery("standen", e, words)).toBe("aufstehen");
  });
});

describe("resolveEnglishGloss", () => {
  it("gives got up for aufstehen preterite context", () => {
    const s = "Am nächsten Morgen standen beide sehr früh auf.";
    const e = entryFor(s, "standen")!;
    const words = clauseWords(s, "standen");
    expect(resolveEnglishGloss("standen", e, words)).toBe("got up");
  });

  it("resolves reflexive anhören gloss with quote in sentence", () => {
    const s = "„Das hört sich hart an“, sagte Gretel leise.";
    const e = entryFor(s, "hört")!;
    const words = clauseWords(s, "hört");
    expect(resolveEnglishGloss("hört", e, words)).toBe("sounds");
    expect(formatDictEntry(e)).toContain("sich");
  });

  it("uses to help for infinitive helfen after werden", () => {
    const s = 'Gott wird schon helfen.';
    const e = entryFor(s, "helfen")!;
    const words = clauseWords(s, "helfen");
    expect(isInfinitiveSurface("helfen", e, words)).toBe(true);
    expect(resolveEnglishGloss("helfen", e, words)).toBe("to help");
  });

  it("polishes API -ing to to infinitive for modal+infinitive", () => {
    const s = "Gott wird schon helfen.";
    const e = entryFor(s, "helfen")!;
    const words = clauseWords(s, "helfen");
    expect(polishApiEnglish("helping", "helfen", e, words)).toBe("to help");
  });
});