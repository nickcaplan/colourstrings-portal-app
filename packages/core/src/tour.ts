import { beginTourReadOnly } from "./tourState";
import { esc } from "./format";

export interface TourStep {
  /** CSS selector to highlight; when it matches nothing the card shows centred. */
  target?: string;
  title: string;
  body: string;
  /** Optional invitation to press the highlighted control itself. */
  tryIt?: string;
}

/** Viewing and moving around stay live during the tour; anything that edits, saves, sends or switches identity is paused. */
const SAFE_ACTS = new Set([
  "menu", "menuclose", "menuback", "home", "tour",
  "ttab", "otab", "tab", "search", "searchclose", "ttopen", "regfold", "bell",
  "invoiceopen", "invoicelist", "pupilopen", "teacheropen", "personback", "noticeopen",
  "profile", "profileback", "pftab",
  "tcto", "tcpick", "tcopen",
  "open", "close", "closeedit",
  "kid", "notekid", "notemore", "allnotes", "notesback", "kidrm",
  "noteadd",
]);
/**
 * Guided tour overlay mounted on document.body so the app's re-renders never remove it.
 * The dimming ring passes clicks through, so "try it" steps let the person press the real control.
 * Returns a close function.
 */
export function startTour(steps: TourStep[], onClose?: () => void): () => void {
  const release = beginTourReadOnly();
  if (!release) return () => {};
  let index = 0, closed = false;
  const root = document.createElement("div");
  root.className = "tour-root";
  document.body.appendChild(root);

  const note = (): void => {
    const el = root.querySelector<HTMLElement>(".tour-note");
    if (!el) return;
    el.hidden = false;
    setTimeout(() => { el.hidden = true; }, 2600);
  };
  /** Read-only guard: viewing acts in SAFE_ACTS, links, plain text and transient form input pass; buttons and form submits that would edit, save or send are paused with a note. Sign out ends the tour first. */
  const guard = (e: Event): void => {
    if (closed) return;
    const t = e.target as HTMLElement;
    if (t.closest?.(".tour-root")) return;
    if (e.type === "beforeinput" && !t.closest?.('input[type="search"]')) { e.preventDefault(); e.stopPropagation(); note(); return; }
    if (e.type === "submit") { e.preventDefault(); e.stopPropagation(); note(); return; }
    if (e.type !== "click") return;
    if (t.closest?.('input[type="checkbox"], input[type="radio"], input[type="file"]')) { e.preventDefault(); e.stopPropagation(); note(); return; }
    const actEl = t.closest?.("[data-act]") as HTMLElement | null;
    if (actEl) {
      const act = actEl.dataset.act ?? "";
      if (SAFE_ACTS.has(act)) return;
      if (act === "signout") { close(); return; }
    } else if (t.closest?.(".hd-seg a[href], .hd-segbtns a[href]")) { e.preventDefault(); e.stopPropagation(); note(); return; }
    else if (t.closest?.("[data-shared-menu], [data-shared-close], a[href]")) return; // plain links and downloads change nothing
    else if (t.closest?.("[data-finance-view], [data-finance-section-picker], [data-dep-filter], #portal-options [data-sg]")) return; // finance view switching and filters are viewing
    else if (!t.closest?.('button, [role="button"], summary')) return; // text, cards, search fields and filters are viewing
    e.preventDefault(); e.stopPropagation(); if ("stopImmediatePropagation" in e) e.stopImmediatePropagation();
    note();
  };
  document.addEventListener("click", guard, true);
  document.addEventListener("submit", guard, true);
  document.addEventListener("beforeinput", guard, true);

  const onDocKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && !(e.target instanceof Element && e.target.closest("#portal-search, #portal-menu, .hd-menu"))) { e.preventDefault(); e.stopPropagation(); close(); }
  };
  const close = (): void => {
    if (closed) return;
    closed = true;
    release();
    window.removeEventListener("resize", place);
    window.removeEventListener("scroll", place, true);
    document.removeEventListener("keydown", onDocKey, true);
    document.removeEventListener("click", guard, true);
    document.removeEventListener("submit", guard, true);
    document.removeEventListener("beforeinput", guard, true);
    observer.disconnect();
    root.remove();
    onClose?.();
  };

  const step = (): TourStep => steps[index];
  const targetEl = (): HTMLElement | null => {
    const sel = step().target;
    if (!sel) return null;
    const el = document.querySelector<HTMLElement>(sel);
    return el && el.offsetParent !== null ? el : null;
  };

  function place(): void {
    const ring = root.querySelector<HTMLElement>(".tour-ring");
    const card = root.querySelector<HTMLElement>(".tour-card");
    if (!ring || !card) return;
    const el = targetEl();
    if (el) {
      const r = el.getBoundingClientRect();
      const inView = r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
      if (!inView) el.scrollIntoView({ block: "center", behavior: "auto" });
      const b = el.getBoundingClientRect();
      ring.hidden = false;
      ring.style.left = `${Math.max(4, b.left - 5)}px`;
      ring.style.top = `${Math.max(4, b.top - 5)}px`;
      ring.style.width = `${Math.min(innerWidth - 8, b.width + 10)}px`;
      ring.style.height = `${Math.min(innerHeight - 8, b.height + 10)}px`;
      const below = b.bottom + 12 + card.offsetHeight <= innerHeight - 8;
      card.style.top = below ? `${b.bottom + 12}px` : `${Math.max(8, b.top - 12 - card.offsetHeight)}px`;
      card.style.left = `${Math.max(8, Math.min(innerWidth - card.offsetWidth - 8, b.left))}px`;
    } else {
      ring.hidden = true;
      card.style.top = `${Math.max(8, (innerHeight - card.offsetHeight) / 2)}px`;
      card.style.left = `${Math.max(8, (innerWidth - card.offsetWidth) / 2)}px`;
    }
  }

  function paint(): void {
    const s = step(), last = index === steps.length - 1;
    root.innerHTML = `<div class="tour-ring" aria-hidden="true"></div>
      <div class="tour-card" role="dialog" aria-modal="false" aria-label="Take a tour, step ${index + 1} of ${steps.length}">
        <p class="tour-step">${index + 1} of ${steps.length}</p>
        <h2 class="tour-title">${esc(s.title)}</h2>
        <p class="tour-body">${esc(s.body)}</p>
        ${s.tryIt ? `<p class="tour-try">${esc(s.tryIt)}</p>` : ""}
        <p class="tour-note" role="alert" hidden>Read-only while the tour is open. Skip or finish the tour to make changes.</p>
        <div class="tour-btns">
          <button type="button" class="notebtn sec" data-tour="skip">Skip tour</button>
          ${index ? '<button type="button" class="notebtn sec" data-tour="back">Back</button>' : ""}
          <button type="button" class="bigbtn" data-tour="next">${last ? "Done" : "Next"}</button>
        </div>
      </div>`;
    requestAnimationFrame(() => requestAnimationFrame(place));
    root.querySelector<HTMLButtonElement>('[data-tour="skip"]')!.onclick = close;
    root.querySelector<HTMLButtonElement>('[data-tour="back"]')?.addEventListener("click", () => { index -= 1; paint(); place(); });
    root.querySelector<HTMLButtonElement>('[data-tour="next"]')!.onclick = () => {
      if (last) { close(); return; }
      index += 1; paint(); place();
      root.querySelector<HTMLButtonElement>('[data-tour="next"]')?.focus();
    };
  }

  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !(e.target instanceof Element && e.target.closest("#portal-search, #portal-menu, .hd-menu"))) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "ArrowLeft" && index > 0) { e.preventDefault(); index -= 1; paint(); place(); }
    else if (e.key === "ArrowRight" && index < steps.length - 1) { e.preventDefault(); index += 1; paint(); place(); root.querySelector<HTMLButtonElement>('[data-tour="next"]')?.focus(); }
  }, true);

  const observer = new MutationObserver(() => requestAnimationFrame(place));
  observer.observe(document.body, { childList: true, subtree: true, attributes: true });
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, true);
  document.addEventListener("keydown", onDocKey, true);

  paint();
  place();
  requestAnimationFrame(place);
  root.querySelector<HTMLButtonElement>('[data-tour="next"]')?.focus();
  return close;
}
