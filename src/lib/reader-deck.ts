import type { SessionClick } from "./reader-session";
import { wordTypeLabel } from "./reader-session";
import { escapeHtml } from "./escape";

export function renderDeckHtml(
  clicks: SessionClick[],
  activeId: string | null,
  highlightWordInSentence: (sentence: string, surface: string) => string
): string {
  const active = clicks.find((c) => c.id === activeId) ?? clicks[0] ?? null;

  const detail = active
    ? `
    <div class="deck-detail" id="deck-detail">
      <p class="deck-surface">${escapeHtml(active.phrase || active.primary.surface)}</p>
      <p class="deck-lemma">${escapeHtml(active.primary.display)}</p>
      <p class="deck-type">${escapeHtml(wordTypeLabel(active.primary.entry))}</p>
      ${
        active.fullEn
          ? `<div class="deck-meanings"><strong>English</strong><p>${escapeHtml(active.fullEn)}</p></div>`
          : ""
      }
      <div class="deck-ctx">
        <strong>Context</strong>
        <p>${highlightWordInSentence(active.sentence, active.phrase || active.primary.surface)}</p>
      </div>
      <div class="deck-actions">
        <button type="button" class="btn" id="deck-save" disabled title="Words are saved when you click them in the text">Saved</button>
        <button type="button" class="btn secondary" id="deck-mark-known">Mark known</button>
        <button type="button" class="btn secondary danger" id="deck-remove">Remove</button>
      </div>
    </div>`
    : `<p class="hint deck-empty">Click a word in the text to see details here.</p>`;

  const history =
    clicks.length > 0
      ? `<ul class="deck-history" id="deck-history">
        ${clicks
          .map(
            (c) => `
          <li>
            <button type="button" class="deck-history-item ${c.id === active?.id ? "active" : ""}" data-deck-id="${escapeHtml(c.id)}">
              <span class="dh-word">${escapeHtml(c.phrase || c.primary.surface)}</span>
              <span class="dh-en">${escapeHtml(c.shortEn || c.primary.display)}</span>
            </button>
          </li>`
          )
          .join("")}
      </ul>`
      : "";

  return `
    <div class="deck-header">
      <h2>Word deck</h2>
      <button type="button" class="btn secondary deck-sheet-close" id="deck-sheet-close" aria-label="Close">▾</button>
    </div>
    ${detail}
    ${history}`;
}