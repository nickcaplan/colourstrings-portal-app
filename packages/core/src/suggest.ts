import { esc } from "./format";

export interface SuggestItem { id: string; label: string; hint?: string }

export function matchingSuggestions(items: SuggestItem[], query: string, fallbackMatch?: (query: string, label: string) => boolean): SuggestItem[] {
  const exact = items.filter(x => `${x.label} ${x.hint ?? ""}`.toLowerCase().includes(query)).slice(0, 6);
  if (!fallbackMatch || exact.length >= 6) return exact;
  const seen = new Set(exact);
  for (const item of items) {
    if (!seen.has(item) && fallbackMatch(query, item.label)) exact.push(item);
    if (exact.length === 6) break;
  }
  return exact;
}

/**
 * As-you-type suggestions for a search input. The box lives next to the input and is
 * managed in place (no app re-render), so typing never loses focus. Keyboard: Up/Down
 * moves, Enter picks, Escape closes. onPick runs for mouse, touch and keyboard picks.
 */
export function installSuggest(
  input: HTMLInputElement,
  box: HTMLElement,
  items: () => SuggestItem[],
  onPick: (item: SuggestItem, option: HTMLElement) => void,
  options?: { onEscape?: () => void; onMatch?: (count: number) => void; boundedOverlay?: boolean; emptyItems?: () => SuggestItem[]; scrollActive?: boolean; keepVisibleOnBlur?: boolean; keepOpenOnPick?: (item: SuggestItem) => boolean; fallbackMatch?: (query: string, label: string) => boolean },
): () => void {
  let matches: SuggestItem[] = [];
  let active = -1;
  box.setAttribute("role", "listbox");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-autocomplete", "list");
  if (!box.id) box.id = `${input.id || "sg"}-box`;
  input.setAttribute("aria-controls", box.id);

  let frame: AbortController | null = null;
  const place = () => {
    if (!box.isConnected) { frame?.abort(); frame = null; return; }
    const r = input.getBoundingClientRect(), vp = window.visualViewport;
    const top = vp?.offsetTop ?? 0, bottom = top + (vp?.height ?? window.innerHeight);
    const below = bottom - r.bottom - 10, above = r.top - top - 10;
    const opensDown = below >= 190 || below >= above;
    const maxHeight = Math.max(0, Math.min(320, opensDown ? below : above));
    box.style.left = `${r.left}px`;
    box.style.width = `${r.width}px`;
    box.style.maxHeight = `${maxHeight}px`;
    box.style.top = opensDown ? `${r.bottom + 4}px` : 'auto';
    box.style.bottom = opensDown ? 'auto' : `${window.innerHeight - r.top + 4}px`;
    box.style.visibility = r.bottom > top && r.top < bottom ? 'visible' : 'hidden';
  };
  const close = (): void => { frame?.abort(); frame = null; box.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const pick = (i: number): void => {
    const item = matches[i], option = box.querySelector<HTMLElement>(`[data-sg="${i}"]`);
    if (!item || !option) return;
    if (!options?.keepOpenOnPick?.(item)) close();
    onPick(item, option);
  };
  const paint = (): void => {
    const q = input.value.trim().toLowerCase();
    matches = q ? matchingSuggestions(items(), q, options?.fallbackMatch) : (options?.emptyItems?.() ?? []).slice(0, 6);
    options?.onMatch?.(matches.length);
    if (!matches.length) { close(); return; }
    active = -1;
    input.removeAttribute("aria-activedescendant");
    box.innerHTML = matches.map((m, i) => `<button type="button" class="sg-opt" role="option" tabindex="-1" id="${box.id}-${i}" data-sg="${i}" data-sg-id="${esc(m.id)}" aria-selected="false"><span class="sg-label">${esc(m.label)}</span>${m.hint ? `<span class="sg-hint">${esc(m.hint)}</span>` : ""}</button>`).join("");
    box.hidden = false;
    if (options?.boundedOverlay) {
      box.scrollTop = 0;
      if (!frame) {
        frame = new AbortController();
        const signal = frame.signal;
        document.addEventListener('scroll', place, {capture: true, passive: true, signal});
        window.addEventListener('resize', place, {passive: true, signal});
        window.visualViewport?.addEventListener('resize', place, {passive: true, signal});
        window.visualViewport?.addEventListener('scroll', place, {passive: true, signal});
      }
      place();
    }
    input.setAttribute("aria-expanded", "true");
  };
  const move = (dir: number): void => {
    if (box.hidden) { paint(); if (box.hidden) return; }
    active = active < 0 ? (dir > 0 ? 0 : matches.length - 1) : (active + dir + matches.length) % matches.length;
    box.querySelectorAll<HTMLElement>(".sg-opt").forEach((el, i) => el.setAttribute("aria-selected", String(i === active)));
    input.setAttribute("aria-activedescendant", `${box.id}-${active}`);
    if (options?.boundedOverlay || options?.scrollActive) {
      const row = box.querySelector<HTMLElement>(`[data-sg="${active}"]`)?.getBoundingClientRect();
      if (row) {
        const top = box.getBoundingClientRect().top + box.clientTop;
        if (row.top < top || row.height > box.clientHeight) box.scrollTop += row.top - top;
        else if (row.bottom > top + box.clientHeight) box.scrollTop += row.bottom - top - box.clientHeight;
      }
    }
  };

  input.addEventListener("input", paint);
  input.addEventListener("focus", paint);
  box.addEventListener("mousedown", (e) => e.preventDefault());
  input.addEventListener("blur", (e) => { if (!options?.keepVisibleOnBlur && !(e.relatedTarget instanceof Node && box.contains(e.relatedTarget))) close(); });
  box.addEventListener("focusout", (e) => { if (!options?.keepVisibleOnBlur && e.relatedTarget !== input && !(e.relatedTarget instanceof Node && box.contains(e.relatedTarget))) close(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter" && !box.hidden && (active >= 0 || !options?.emptyItems || input.value.trim())) { e.preventDefault(); pick(active >= 0 ? active : 0); }
    else if (e.key === "Escape" && (options?.onEscape || !box.hidden)) { e.preventDefault(); e.stopPropagation(); close(); options?.onEscape?.(); }
  });
  box.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-sg]");
    if (btn) pick(Number(btn.dataset.sg));
  });
  return paint;
}
