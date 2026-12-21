import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { VocabCard, AppSettings, ReadingProgress } from "./types";

export type LocalDb = IDBPDatabase<DeutschLesenDB>;

interface DeutschLesenDB extends DBSchema {
  progress: {
    key: string;
    value: ReadingProgress;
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
    dbP = openDB<DeutschLesenDB>("deutsch-lesen", 3, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("vocab")) {
          const vocab = db.createObjectStore("vocab", { keyPath: "id" });
          vocab.createIndex("by-due", "due");
          vocab.createIndex("by-lemma", "lemma");
        }
        if (!db.objectStoreNames.contains("knownWords")) {
          db.createObjectStore("knownWords", { keyPath: "lemma" });
        }
        if (!db.objectStoreNames.contains("progress")) {
          const progress = db.createObjectStore("progress", { keyPath: "slug" });
          progress.createIndex("by-updated", "updatedAt");
        }
      },
    });
  }
  return dbP;
}

export async function getProgressLocal(slug: string): Promise<ReadingProgress | undefined> {
  const db = await getDb();
  return db.get("progress", slug);
}

export async function putProgressLocal(p: ReadingProgress): Promise<void> {
  const db = await getDb();
  await db.put("progress", p);
}

export async function listProgressLocal(): Promise<ReadingProgress[]> {
  const db = await getDb();
  return db.getAll("progress");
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