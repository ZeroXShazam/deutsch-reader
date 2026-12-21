import type { VocabCard } from "./types";

const MIN_EASE = 1.3;

export function scheduleAgain(card: VocabCard, quality: 0 | 1 | 2 | 3 | 4 | 5): VocabCard {
  const now = Date.now();
  let { ease, interval, reps } = card;

  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.round(interval * ease);
    reps += 1;
    ease = Math.max(MIN_EASE, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  }

  const dayMs = 24 * 60 * 60 * 1000;
  return {
    ...card,
    ease,
    interval,
    reps,
    due: now + interval * dayMs,
    known: quality >= 4 && reps >= 2,
  };
}

export function newVocabCard(
  partial: Pick<VocabCard, "word" | "lemma" | "display" | "sentence" | "storySlug" | "id">
): VocabCard {
  const now = Date.now();
  return {
    ...partial,
    createdAt: now,
    due: now,
    interval: 0,
    ease: 2.5,
    reps: 0,
    known: false,
  };
}