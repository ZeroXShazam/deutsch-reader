export {
  loadSettings,
  saveSettings,
  newId,
  listVocabLocal,
  listKnownLemmasLocal,
  putVocabLocal,
  addKnownLemmaLocal,
  deleteVocabLocal,
  listProgressLocal,
} from "./db-local";
import {
  getProgressLocal,
  putProgressLocal,
  listVocabLocal,
  putVocabLocal,
  deleteVocabLocal,
  vocabByLemmaLocal,
  dueVocabLocal,
  listKnownLemmasLocal,
  addKnownLemmaLocal,
  listProgressLocal,
} from "./db-local";
import type { VocabCard, ReadingProgress } from "./types";
import { normalizeForm } from "./german";
import { syncProgress, syncVocab, syncDeleteVocab, syncKnownLemma } from "./sync";

export async function getStoryProgress(slug: string): Promise<number> {
  const p = await getProgressLocal(slug);
  return p?.progressChar ?? 0;
}

export async function saveStoryProgress(slug: string, progressChar: number): Promise<void> {
  const row: ReadingProgress = { slug, progressChar, updatedAt: Date.now() };
  await putProgressLocal(row);
  void syncProgress(row);
}

export async function listAllProgress(): Promise<ReadingProgress[]> {
  return listProgressLocal();
}

export async function listVocab(): Promise<VocabCard[]> {
  return listVocabLocal();
}

export async function saveVocab(card: VocabCard): Promise<void> {
  await putVocabLocal(card);
  void syncVocab(card);
  if (card.known) await addKnownLemmaLocal(normalizeForm(card.lemma));
}

export async function deleteVocab(id: string, lemma?: string): Promise<void> {
  await deleteVocabLocal(id);
  if (lemma) void syncDeleteVocab(id, lemma);
}

export async function vocabByLemma(lemma: string): Promise<VocabCard | undefined> {
  return vocabByLemmaLocal(lemma);
}

export async function dueVocab(now = Date.now()): Promise<VocabCard[]> {
  return dueVocabLocal(now);
}

export async function listKnownLemmas(): Promise<string[]> {
  const fromStore = await listKnownLemmasLocal();
  const vocab = await listVocabLocal();
  const fromVocab = vocab.filter((c) => c.known).map((c) => normalizeForm(c.lemma));
  return [...new Set([...fromStore.map(normalizeForm), ...fromVocab])];
}

export async function markLemmaKnown(lemma: string): Promise<void> {
  const norm = normalizeForm(lemma);
  await addKnownLemmaLocal(norm);
  void syncKnownLemma(lemma);
}