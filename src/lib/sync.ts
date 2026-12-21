import { normalizeForm } from "./german";
import type { VocabCard, ReadingProgress } from "./types";
import { supabase, supabaseConfigured } from "./supabase";
import {
  listVocabLocal,
  listKnownLemmasLocal,
  putVocabLocal,
  addKnownLemmaLocal,
  listProgressLocal,
  putProgressLocal,
} from "./db-local";

function syncKey(userId: string): string {
  return `dl-merged-${userId}`;
}

export function hasMergedForUser(userId: string): boolean {
  return localStorage.getItem(syncKey(userId)) === "1";
}

function markMerged(userId: string): void {
  localStorage.setItem(syncKey(userId), "1");
}

export async function getUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function mergeLocalWithCloud(userId: string): Promise<void> {
  if (!supabase || !supabaseConfigured) return;
  if (hasMergedForUser(userId)) {
    await pullCloudToLocal(userId);
    return;
  }

  const [localProgress, localVocab, localKnown] = await Promise.all([
    listProgressLocal(),
    listVocabLocal(),
    listKnownLemmasLocal(),
  ]);

  const { data: remoteProgress } = await supabase
    .from("reading_progress")
    .select("*")
    .eq("user_id", userId);
  const { data: remoteVocab } = await supabase.from("vocab").select("*").eq("user_id", userId);
  const { data: remoteKnown } = await supabase.from("known_words").select("*").eq("user_id", userId);
  const { data: remoteReview } = await supabase.from("review_state").select("*").eq("user_id", userId);

  const progressBySlug = new Map((remoteProgress ?? []).map((r) => [r.story_slug as string, r]));
  for (const local of localProgress) {
    const remote = progressBySlug.get(local.slug);
    const remoteMs = remote ? new Date(remote.updated_at as string).getTime() : 0;
    if (!remote || local.updatedAt >= remoteMs) {
      await upsertProgress(userId, local);
    } else {
      await putProgressLocal({
        slug: remote.story_slug as string,
        progressChar: remote.progress_char as number,
        updatedAt: remoteMs,
      });
    }
  }
  for (const r of remoteProgress ?? []) {
    const slug = r.story_slug as string;
    if (!localProgress.some((p) => p.slug === slug)) {
      await putProgressLocal({
        slug,
        progressChar: r.progress_char as number,
        updatedAt: new Date(r.updated_at as string).getTime(),
      });
    }
  }

  const vocabByLemma = new Map<string, VocabCard>();
  for (const c of localVocab) vocabByLemma.set(normalizeForm(c.lemma), c);
  for (const r of remoteVocab ?? []) {
    const card = remoteToVocab(r, remoteReview ?? []);
    const local = vocabByLemma.get(normalizeForm(card.lemma));
    if (!local || card.createdAt >= local.createdAt) vocabByLemma.set(normalizeForm(card.lemma), card);
  }
  for (const c of vocabByLemma.values()) {
    await putVocabLocal(c);
    await upsertVocab(userId, c);
    await upsertReview(userId, c);
    if (c.known) await upsertKnown(userId, c.lemma);
  }

  const knownSet = new Set(localKnown.map(normalizeForm));
  for (const k of remoteKnown ?? []) knownSet.add(normalizeForm(k.lemma as string));
  for (const lemma of knownSet) {
    await addKnownLemmaLocal(lemma);
    await upsertKnown(userId, lemma);
  }

  markMerged(userId);
}

export async function pullCloudToLocal(userId: string): Promise<void> {
  if (!supabase) return;
  const { data: remoteProgress } = await supabase
    .from("reading_progress")
    .select("*")
    .eq("user_id", userId);
  const { data: remoteVocab } = await supabase.from("vocab").select("*").eq("user_id", userId);
  const { data: remoteKnown } = await supabase.from("known_words").select("*").eq("user_id", userId);
  const { data: remoteReview } = await supabase.from("review_state").select("*").eq("user_id", userId);

  for (const r of remoteProgress ?? []) {
    const slug = r.story_slug as string;
    const remoteMs = new Date(r.updated_at as string).getTime();
    const local = (await listProgressLocal()).find((p) => p.slug === slug);
    if (!local || remoteMs > local.updatedAt) {
      await putProgressLocal({
        slug,
        progressChar: r.progress_char as number,
        updatedAt: remoteMs,
      });
    }
  }

  const reviewByLemma = new Map(
    (remoteReview ?? []).map((r) => [normalizeForm(r.lemma as string), r])
  );
  for (const r of remoteVocab ?? []) {
    const card = remoteToVocab(r, remoteReview ?? []);
    const rev = reviewByLemma.get(normalizeForm(card.lemma));
    if (rev) applyReview(card, rev);
    const known = (remoteKnown ?? []).some(
      (k) => normalizeForm(k.lemma as string) === normalizeForm(card.lemma)
    );
    card.known = known;
    await putVocabLocal(card);
  }
  for (const k of remoteKnown ?? []) await addKnownLemmaLocal(k.lemma as string);
}

function remoteToVocab(r: Record<string, unknown>, reviews: Record<string, unknown>[]): VocabCard {
  const lemma = r.lemma as string;
  const rev = reviews.find((x) => normalizeForm(x.lemma as string) === normalizeForm(lemma));
  const card: VocabCard = {
    id: r.client_id as string,
    word: r.word as string,
    lemma,
    display: r.display as string,
    sentence: r.sentence as string,
    storySlug: (r.text_client_id as string) || (r.story_slug as string) || "",
    createdAt: new Date(r.created_at as string).getTime(),
    due: Date.now(),
    interval: 0,
    ease: 2.5,
    reps: 0,
    known: false,
  };
  if (rev) applyReview(card, rev);
  return card;
}

function applyReview(card: VocabCard, rev: Record<string, unknown>): void {
  card.due = new Date(rev.due as string).getTime();
  card.interval = rev.interval_days as number;
  card.ease = rev.ease as number;
  card.reps = rev.reps as number;
}

export async function syncProgress(progress: ReadingProgress): Promise<void> {
  const userId = await getUserId();
  if (!userId) return;
  await upsertProgress(userId, progress);
}

export async function syncVocab(card: VocabCard): Promise<void> {
  const userId = await getUserId();
  if (!userId) return;
  await upsertVocab(userId, card);
  await upsertReview(userId, card);
  if (card.known) await upsertKnown(userId, card.lemma);
}

export async function syncDeleteVocab(id: string, lemma: string): Promise<void> {
  const userId = await getUserId();
  if (!supabase || !userId) return;
  await supabase.from("vocab").delete().eq("user_id", userId).eq("client_id", id);
  const { data: remaining } = await supabase
    .from("vocab")
    .select("client_id")
    .eq("user_id", userId)
    .eq("lemma", lemma);
  if (!remaining?.length) {
    await supabase.from("review_state").delete().eq("user_id", userId).eq("lemma", lemma);
  }
}

export async function syncKnownLemma(lemma: string): Promise<void> {
  const userId = await getUserId();
  if (!userId) return;
  await upsertKnown(userId, lemma);
}

async function upsertProgress(userId: string, progress: ReadingProgress): Promise<void> {
  if (!supabase) return;
  await supabase.from("reading_progress").upsert(
    {
      user_id: userId,
      story_slug: progress.slug,
      progress_char: progress.progressChar,
      updated_at: new Date(progress.updatedAt).toISOString(),
    },
    { onConflict: "user_id,story_slug" }
  );
}

async function upsertVocab(userId: string, card: VocabCard): Promise<void> {
  if (!supabase) return;
  await supabase.from("vocab").upsert(
    {
      user_id: userId,
      client_id: card.id,
      text_client_id: card.storySlug || null,
      word: card.word,
      lemma: card.lemma,
      display: card.display,
      sentence: card.sentence,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,client_id" }
  );
}

async function upsertReview(userId: string, card: VocabCard): Promise<void> {
  if (!supabase) return;
  await supabase.from("review_state").upsert(
    {
      user_id: userId,
      lemma: card.lemma,
      due: new Date(card.due).toISOString(),
      interval_days: card.interval,
      ease: card.ease,
      reps: card.reps,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,lemma" }
  );
}

async function upsertKnown(userId: string, lemma: string): Promise<void> {
  if (!supabase) return;
  await supabase.from("known_words").upsert(
    { user_id: userId, lemma },
    { onConflict: "user_id,lemma" }
  );
}