import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Book, VocabCard, AppSettings } from "./types";

interface DeutschLesenDB extends DBSchema {
  books: {
    key: string;
    value: Book;
    indexes: { "by-updated": number };
  };
  vocab: {
    key: string;
    value: VocabCard;
    indexes: { "by-due": number; "by-lemma": string };
  };
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  translateLang: "en",
};

let dbP: Promise<IDBPDatabase<DeutschLesenDB>> | null = null;

function getDb() {
  if (!dbP) {
    dbP = openDB<DeutschLesenDB>("deutsch-lesen", 1, {
      upgrade(db) {
        const books = db.createObjectStore("books", { keyPath: "id" });
        books.createIndex("by-updated", "updatedAt");
        const vocab = db.createObjectStore("vocab", { keyPath: "id" });
        vocab.createIndex("by-due", "due");
        vocab.createIndex("by-lemma", "lemma");
      },
    });
  }
  return dbP;
}

export async function listBooks(): Promise<Book[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("books", "by-updated");
  return all.reverse();
}

export async function getBook(id: string): Promise<Book | undefined> {
  const db = await getDb();
  return db.get("books", id);
}

export async function saveBook(book: Book): Promise<void> {
  const db = await getDb();
  await db.put("books", book);
}

export async function deleteBook(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("books", id);
}

export async function listVocab(): Promise<VocabCard[]> {
  const db = await getDb();
  return db.getAll("vocab");
}

export async function saveVocab(card: VocabCard): Promise<void> {
  const db = await getDb();
  await db.put("vocab", card);
}

export async function deleteVocab(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("vocab", id);
}

export async function vocabByLemma(lemma: string): Promise<VocabCard | undefined> {
  const db = await getDb();
  return db.getFromIndex("vocab", "by-lemma", lemma);
}

export async function dueVocab(now = Date.now()): Promise<VocabCard[]> {
  const db = await getDb();
  const all = await db.getAll("vocab");
  return all.filter((c) => !c.known && c.due <= now);
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem("dl-settings");
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: AppSettings): void {
  localStorage.setItem("dl-settings", JSON.stringify(s));
}

export function newId(): string {
  return crypto.randomUUID();
}