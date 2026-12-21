export type DictEntry = {
  t: "n" | "v" | "a" | "o";
  l: string;
  a?: string | null;
  pl?: string;
  g?: string;
  p?: string[];
  sep?: boolean;
  sp?: string;
};

export type Dictionary = {
  v: number;
  forms: Record<string, DictEntry>;
};

export type Book = {
  id: string;
  title: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  source?: string;
  /** Character offset for reading progress (synced to Supabase). */
  progressChar?: number;
};

export type VocabCard = {
  id: string;
  word: string;
  lemma: string;
  display: string;
  sentence: string;
  bookId: string;
  createdAt: number;
  due: number;
  interval: number;
  ease: number;
  reps: number;
  known: boolean;
};

export type AppSettings = {
  theme: "light" | "dark" | "system";
  translateLang: string;
};

export type LookupResult = {
  surface: string;
  entry: DictEntry | null;
  display: string;
  english?: string;
};