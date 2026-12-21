export {
  loadSettings,
  saveSettings,
  newId,
  listBooksLocal,
  listVocabLocal,
  listKnownLemmasLocal,
  putBookLocal,
  putVocabLocal,
  addKnownLemmaLocal,
  deleteBookLocal,
  deleteVocabLocal,
} from "./db-local";
import {
  listBooksLocal,
  putBookLocal,
  getBookLocal,
  deleteBookLocal,
  listVocabLocal,
  putVocabLocal,
  deleteVocabLocal,
  vocabByLemmaLocal,
  dueVocabLocal,
  listKnownLemmasLocal,
  addKnownLemmaLocal,
} from "./db-local";
import type { Book, VocabCard } from "./types";
import { normalizeForm } from "./german";
import { syncBook, syncVocab, syncDeleteBook, syncDeleteVocab, syncKnownLemma } from "./sync";

export async function listBooks(): Promise<Book[]> {
  return listBooksLocal();
}

export async function getBook(id: string): Promise<Book | undefined> {
  return getBookLocal(id);
}

export async function saveBook(book: Book): Promise<void> {
  await putBookLocal(book);
  void syncBook(book);
}

export async function saveBookProgress(book: Book, progressChar: number): Promise<void> {
  const updated = { ...book, progressChar, updatedAt: Date.now() };
  await putBookLocal(updated);
  void syncBook(updated);
}

export async function deleteBook(id: string): Promise<void> {
  await deleteBookLocal(id);
  void syncDeleteBook(id);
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