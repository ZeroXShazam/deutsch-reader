import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Book, VocabCard, AppSettings } from "./types";

export type LocalDb = IDBPDatabase<DeutschLesenDB>;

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
  knownWords: {
    key: string;
    value: { lemma: string; createdAt: number };
  };
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  translateLang: "en",
};

let dbP: Promise<LocalDb> | null = null;

export function getDb() {
  if (!dbP) {
    dbP = openDB<DeutschLesenDB>("deutsch-lesen", 2, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const books = db.createObjectStore("books", { keyPath: "id" });
          books.createIndex("by-updated", "updatedAt");
          const vocab = db.createObjectStore("vocab", { keyPath: "id" });
          vocab.createIndex("by-due", "due");
          vocab.createIndex("by-lemma", "lemma");
        }
        if (oldVersion < 2 && !db.objectStoreNames.contains("knownWords")) {
          db.createObjectStore("knownWords", { keyPath: "lemma" });
        }
      },
    });
  }
  return dbP;
}

export async function listBooksLocal(): Promise<Book[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("books", "by-updated");
  return all.reverse();
}

export async function putBookLocal(book: Book): Promise<void> {
  const db = await getDb();
  await db.put("books", book);
}

export async function getBookLocal(id: string): Promise<Book | undefined> {
  const db = await getDb();
  return db.get("books", id);
}

export async function deleteBookLocal(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("books", id);
}

export async function listVocabLocal(): Promise<VocabCard[]> {
  const db = await getDb();
  return db.getAll("vocab");
}

export async function putVocabLocal(card: VocabCard): Promise<void> {
  const db = await getDb();
  await db.put("vocab", card);
}

export async function deleteVocabLocal(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("vocab", id);
}

export async function vocabByLemmaLocal(lemma: string): Promise<VocabCard | undefined> {
  const db = await getDb();
  return db.getFromIndex("vocab", "by-lemma", lemma);
}

export async function dueVocabLocal(now = Date.now()): Promise<VocabCard[]> {
  const db = await getDb();
  const all = await db.getAll("vocab");
  return all.filter((c) => !c.known && c.due <= now);
}

export async function listKnownLemmasLocal(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAll("knownWords");
  return rows.map((r) => r.lemma);
}

export async function addKnownLemmaLocal(lemma: string): Promise<void> {
  const db = await getDb();
  await db.put("knownWords", { lemma, createdAt: Date.now() });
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