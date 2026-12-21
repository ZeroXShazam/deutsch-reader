import { describe, expect, it } from "vitest";
import type { Dictionary } from "./types";
import { formatDictEntry } from "./format-entry";
import { tokenizeText } from "./german";
import { resolveVerbEntry } from "./verb-resolve";

const testDict: Dictionary = {
  v: 1,
  forms: {
    gehen: { t: "v", l: "gehen", p: ["gehen", "ging", "ist gegangen"] },
    ging: { t: "v", l: "gehen", p: ["gehen", "ging", "ist gegangen"] },
    geht: { t: "v", l: "gehen", p: ["gehen", "ging", "ist gegangen"] },
    stehen: { t: "v", l: "stehen", p: ["stehen", "stand", "hat gestanden"] },
    standen: { t: "v", l: "stehen", p: ["stehen", "stand", "hat gestanden"] },
    aufstehen: {
      t: "v",
      l: "aufstehen",
      p: ["aufstehen", "stand auf", "ist aufgestanden"],
      sep: true,
    },
    hoeren: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"] },
    hoert: { t: "v", l: "hören", p: ["hören", "hörte", "hat gehört"] },
    anhoeren: {
      t: "v",
      l: "anhören",
      p: ["sich anhören", "hörte sich an", "hat sich angehört"],
      sep: true,
      rfl: true,
    },
    rufen: { t: "v", l: "rufen", p: ["rufen", "rief", "hat gerufen"] },
    rufe: { t: "v", l: "rufen", p: ["rufen", "rief", "hat gerufen"] },
    anrufen: {
      t: "v",
      l: "anrufen",
      p: ["anrufen", "rief an", "hat angerufen"],
      sep: true,
    },
    kommen: { t: "v", l: "kommen", p: ["kommen", "kam", "ist gekommen"] },
    kam: { t: "v", l: "kommen", p: ["kommen", "kam", "ist gekommen"] },
    zurueckkommen: {
      t: "v",
      l: "zurückkommen",
      p: ["zurückkommen", "kam zurück", "ist zurückgekommen"],
      sep: true,
    },
    zuruckkommen: {
      t: "v",
      l: "zurückkommen",
      p: ["zurückkommen", "kam zurück", "ist zurückgekommen"],
      sep: true,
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
  it("resolves aufstehen from standen + auf", () => {
    const s = "Am nächsten Morgen standen beide sehr früh auf.";
    expect(resolveLemma(s, "standen")).toBe("aufstehen");
    expect(resolveDisplay(s, "standen")).toBe(
      "aufstehen, stand auf, ist aufgestanden"
    );
    expect(resolveLemma(s, "auf")).toBe("aufstehen");
  });

  it("resolves sich anhören", () => {
    const s = "Das hört sich hart an.";
    expect(resolveLemma(s, "hört")).toMatch(/anhören/i);
    expect(resolveDisplay(s, "hört")).toContain("sich");
    expect(resolveLemma(s, "an")).toMatch(/anhören/i);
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
});