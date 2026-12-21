import type { DictEntry } from "./types";
import { clauseWordStrings } from "./verb-resolve";
import {
  polishApiEnglish,
  resolveEnglishGloss,
  translateQuery,
} from "./english-gloss";
import { translatePhrase } from "./translate";

export async function lookupEnglish(
  surface: string,
  entry: DictEntry | null,
  fullText: string,
  tokenIndex: number,
  targetLang: string,
  phraseEnglish?: string
): Promise<string> {
  if (phraseEnglish) return phraseEnglish;
  const { words } = clauseWordStrings(fullText, tokenIndex);
  const fromDict = resolveEnglishGloss(surface, entry, words);
  if (fromDict) return fromDict;
  const q = translateQuery(surface, entry, words);
  const api = await translatePhrase(q, targetLang);
  return polishApiEnglish(api, surface, entry, words);
}