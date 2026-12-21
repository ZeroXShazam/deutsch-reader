export type DictEntry = {
  t: "n" | "v" | "a" | "o";
  l: string;
  a?: string | null;
  pl?: string;
  g?: string;
  p?: string[];
  sep?: boolean;
  sp?: string;
  rfl?: boolean;
  /** English gloss (infinitive sense, without "to"). */
  en?: string;
  enPast?: string;
  enPres?: string;
};

export type Dictionary = {
  v: number;
  forms: Record<string, DictEntry>;
};

export type Story = {
  slug: string;
  title: string;
  level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  author: string | null;
  source: string | null;
  tags: string[];
  cover: string | null;
  order: number;
  text: string;
};

export type StoryIndex = {
  v: number;
  stories: Story[];
};

export type ReadingProgress = {
  slug: string;
  progressChar: number;
  updatedAt: number;
};

export type VocabCard = {
  id: string;
  word: string;
  lemma: string;
  display: string;
  sentence: string;
  storySlug: string;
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
  lemmaKey?: string;
  english?: string;
};