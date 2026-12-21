import type { Story, StoryIndex } from "./types";

let indexCache: StoryIndex | null = null;

export async function loadStoryIndex(): Promise<StoryIndex> {
  if (indexCache) return indexCache;
  const base = import.meta.env.BASE_URL;
  const res = await fetch(`${base}data/stories.json`);
  if (!res.ok) throw new Error(`Could not load stories (${res.status})`);
  indexCache = (await res.json()) as StoryIndex;
  return indexCache;
}

export async function listStories(): Promise<Story[]> {
  const idx = await loadStoryIndex();
  return idx.stories;
}

export async function getStory(slug: string): Promise<Story | undefined> {
  const stories = await listStories();
  return stories.find((s) => s.slug === slug);
}

export function progressPercent(story: Story, progressChar: number): number {
  if (!story.text.length) return 0;
  return Math.min(100, Math.round((progressChar / story.text.length) * 100));
}