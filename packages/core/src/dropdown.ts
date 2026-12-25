import { icon } from "./icons";
import { presentMenu } from "./shared-navigation.js";
// Styled replacement for the browser's own <select> picker.
// The <select> stays in the page (so forms and change handlers keep working); we stop the
// native picker opening and show our own list instead, then set the value and fire "change".
import logoDark from "./logo-dark.svg";

let open: { sel: HTMLSelectElement; scrim: HTMLElement; panel: HTMLElement; detachBreakpoint?: () => void; releaseMenu?: () => void } | null = null;

const labelOf = (sel: HTMLSelectElement): string => {
  const aria = sel.getAttribute("aria-label");
  if (aria) return aria;
  const ids = sel.getAttribute("aria-labelledby")?.trim().split(/\s+/) ?? [];
  const labelled = ids.map(id => document.getElementById(id)?.textContent ?? "").join(" ").trim();
  if (labelled) return labelled;
  const described = new Set(sel.getAttribute("aria-describedby")?.trim().split(/\s+/) ?? []);
  for (const label of Array.from(sel.labels ?? [])) {
    const copy = label.cloneNode(true) as HTMLLabelElement;
    copy.querySelectorAll("select, .dd-trigger, [id]").forEach(field => { if (field.matches("select, .dd-trigger") || described.has(field.id)) field.remove(); });
    const text = (copy.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text) return text;
  }
  return "Choose";
};

// Wrapping trigger for Finance and opt-in selects: the native closed box ellipsises long options, so a
// button with the same look shows the full value and opens the same styled list. The select stays
// in the page (visually hidden) as the value holder; forms and change handlers are untouched.
const triggerOf = new WeakMap<HTMLSelectElement, HTMLButtonElement>();
const triggerLabel = new WeakMap<HTMLSelectElement, string>();

function addTrigger(sel: HTMLSelectElement): void {
  if (triggerOf.has(sel) || sel.multiple || (!sel.closest(".pr-shell") && !sel.hasAttribute("data-wrapping-select"))) return;
  const b = document.createElement("button");
  b.type = "button";
  const sectionPicker = sel.matches(".pr-section-picker select");
  b.className = sectionPicker ? "hd-icon finance-section-trigger" : "dd-trigger";
  if (sel.id) b.id = `${sel.id}-trigger`;
  const description = sel.getAttribute("aria-describedby");
  if (description) b.setAttribute("aria-describedby", description);
  b.setAttribute("aria-haspopup", "dialog");
  b.setAttribute("aria-expanded", "false");
  b.disabled = sel.disabled;
  const t = document.createElement("span");
  t.className = "dd-trigger-text";
  t.setAttribute("aria-hidden", "true");
  if (sectionPicker) {
    b.dataset.financeSectionPicker = "";
    b.title = "Finance navigation";
  } else b.append(t);
  const name = labelOf(sel);
  triggerLabel.set(sel, name);
  const sync = () => {
    const value = sel.selectedOptions[0]?.textContent?.trim() ?? "";
    if (!sectionPicker) t.textContent = value;
    b.setAttribute("aria-label", sectionPicker ? (value ? `Menu: Finance navigation, ${value}` : "Menu: Finance navigation") : value ? `${name}: ${value}` : name);
    b.disabled = sel.disabled;
  };
  sync();
  sel.addEventListener("change", sync);
  b.addEventListener("click", (e) => {
    e.preventDefault();
    if (sel.disabled || !sel.isConnected || open?.sel === sel) return;
    show(sel);
  });
  b.addEventListener("keydown", (e) => {
    if (open || sel.disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(sel); }
  });
  sel.classList.add("dd-proxy");
  sel.tabIndex = -1;
  sel.setAttribute("aria-hidden", "true");
  triggerOf.set(sel, b);
  if (sectionPicker) placeFinanceTrigger(sel);
  else sel.before(b);
}

const FINANCE_MENU_ICON = '<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg>';
const FINANCE_SECTIONS_ICON = '<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="12" y="3" width="5" height="5" rx="1"/><rect x="3" y="12" width="5" height="5" rx="1"/><rect x="12" y="12" width="5" height="5" rx="1"/></svg>';

function placeFinanceTrigger(sel: HTMLSelectElement): void {
  const right = sel.closest("#app")?.querySelector<HTMLElement>(".hd-right");
  const trigger = triggerOf.get(sel);
  const header = right?.parentElement;
  if (!right || !trigger || !header) return;
  header.querySelectorAll(".finance-section-trigger").forEach(previous => {
    if (previous !== trigger) previous.remove();
  });
  // A Finance workspace section picker is local, not part of app navigation.
  const workspace = header.classList.contains("portal-shared-head") ? sel.closest(".pr-section-picker") : null;
  const secondary = !!(workspace || header.querySelector(":scope > .section-trigger") || sel.closest("#office-finance"));
  const slot = workspace ?? (secondary ? right : header);
  const icon = secondary ? "sections" : "menu";
  if (trigger.dataset.icon !== icon) {
    trigger.dataset.icon = icon;
    trigger.innerHTML = secondary ? FINANCE_SECTIONS_ICON : FINANCE_MENU_ICON;
  }
  if (trigger.parentElement !== slot) slot.prepend(trigger);
}

function close(refocus = true): void {
  if (!open) return;
  const { sel, scrim, panel, detachBreakpoint, releaseMenu } = open;
  open = null;
  detachBreakpoint?.();
  scrim.remove(); panel.remove(); releaseMenu?.();
  sel.setAttribute("aria-expanded", "false");
  const trigger = triggerOf.get(sel);
  trigger?.setAttribute("aria-expanded", "false");
  if (!refocus) return;
  if (trigger?.getClientRects().length) { trigger.focus(); return; }
  if (sel.matches(".pr-section-picker select")) {
    sel.closest(".pr-shell")?.querySelector<HTMLElement>('.pr-finance-tabs [aria-pressed="true"]')?.focus();
  } else if (sel.getClientRects().length) sel.focus();
}

function show(sel: HTMLSelectElement): void {
  if (open) close(false);
  const scrim = document.createElement("div");
  scrim.className = "dd-scrim";
  const panel = document.createElement("div");
  panel.className = "dd-panel";
  const sectionPicker = sel.matches(".pr-section-picker select");
  if (sectionPicker) panel.dataset.financeSectionPicker = "";
  if (sel.closest(".pr-shell")) panel.classList.add("dd-finance");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  const title = sectionPicker ? (sel.selectedOptions[0]?.textContent?.trim() || "Finance") : (triggerLabel.get(sel) ?? labelOf(sel));
  panel.setAttribute("aria-label", title);
  const opts = Array.from(sel.options);
  panel.innerHTML = `<div class="dd-head">${sectionPicker ? '<h2 class="dd-title"></h2>' : '<span class="dd-title"></span>'}<button type="button" class="dd-close overlay-close" aria-label="Close">${icon("close")}</button></div><div class="dd-list" role="listbox" aria-label=""></div>${sectionPicker ? `<div class="dd-brand"><img src="${logoDark}" alt="Colourstrings Music School"></div>` : ''}`;
  (panel.querySelector(".dd-title") as HTMLElement).textContent = title;
  const list = panel.querySelector(".dd-list") as HTMLElement;
  list.setAttribute("aria-label", title);
  opts.forEach((o, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dd-opt" + (o.selected ? " on" : "");
    b.setAttribute("role", "option");
    b.setAttribute("aria-selected", String(o.selected));
    b.dataset.i = String(i);
    b.tabIndex = o.selected || (!opts.some((x) => x.selected) && i === 0) ? 0 : -1;
    b.disabled = o.disabled;
    const t = document.createElement("span"); t.className = "dd-text"; t.textContent = o.textContent ?? "";
    b.append(t);
    if (!sectionPicker) {
      const c = document.createElement("span"); c.className = "dd-check"; c.setAttribute("aria-hidden", "true"); c.textContent = o.selected ? "\u2713" : "";
      b.append(c);
    }
    list.append(b);
  });
  document.body.append(scrim, panel);
  open = { sel, scrim, panel };
  if (sectionPicker) {
    open.releaseMenu = presentMenu(panel);
    const mobile = matchMedia("(max-width: 680px)");
    const onBreakpoint = () => { if (!mobile.matches && open?.sel === sel) close(); };
    mobile.addEventListener("change", onBreakpoint);
    open.detachBreakpoint = () => mobile.removeEventListener("change", onBreakpoint);
  }
  sel.setAttribute("aria-expanded", "true");
  triggerOf.get(sel)?.setAttribute("aria-expanded", "true");
  const items = Array.from(list.querySelectorAll<HTMLButtonElement>(".dd-opt"));
  const enabled = items.filter(x => !x.disabled);
  const cur = enabled.find(x => x.classList.contains("on")) ?? enabled[0];
  if (cur) { items.forEach(x => x.tabIndex = x === cur ? 0 : -1); cur.focus(); }
  else panel.querySelector<HTMLElement>(".dd-close")?.focus();
  cur?.scrollIntoView({ block: "center" });
  const pick = (b: HTMLElement) => {
    if ((b as HTMLButtonElement).disabled || !sel.isConnected) { close(); return; }
    const i = Number(b.dataset.i);
    const changed = sel.selectedIndex !== i;
    sel.selectedIndex = i;
    close();
    if (changed) sel.dispatchEvent(new Event("change", { bubbles: true }));
  };
  scrim.addEventListener("click", () => close());
  (panel.querySelector(".dd-close") as HTMLElement).addEventListener("click", () => close());
  list.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>(".dd-opt"); if (b) pick(b); });
  panel.addEventListener("keydown", (e) => {
    const f = enabled.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => { const t = enabled[Math.max(0, Math.min(enabled.length - 1, n))]; if (!t) return; t.focus(); items.forEach((x) => (x.tabIndex = x === t ? 0 : -1)); };
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); go(f + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); go(f < 0 ? enabled.length - 1 : f - 1); }
    else if (e.key === "Home") { e.preventDefault(); go(0); }
    else if (e.key === "End") { e.preventDefault(); go(enabled.length - 1); }
    else if (e.key === "Tab") {   // keep focus inside the open list
      e.preventDefault();
      const all = Array.from(panel.querySelectorAll<HTMLElement>("button:not([disabled])")).filter((x) => x.tabIndex >= 0 || x.classList.contains("dd-close"));
      const k = all.indexOf(document.activeElement as HTMLElement);
      all[(k + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    } else if (e.key.length === 1 && /\S/.test(e.key)) {   // type to jump
      const n = enabled.findIndex((x, i) => i > f && (x.textContent ?? "").trim().toLowerCase().startsWith(e.key.toLowerCase()));
      const m = n >= 0 ? n : enabled.findIndex((x) => (x.textContent ?? "").trim().toLowerCase().startsWith(e.key.toLowerCase()));
      if (m >= 0) go(m);
    }
  });
}

export function installDropdowns(): void {
  const sel = (e: Event) => (e.target as HTMLElement | null)?.closest?.("select") as HTMLSelectElement | null;
  const stop = (e: Event) => { const s = sel(e); if (!s || s.multiple || s.disabled) return; e.preventDefault(); };
  for (const t of ["pointerdown", "mousedown"]) document.addEventListener(t, stop, true);
  // WebKit can send a full tap on a select without synthesizing a click after
  // native pointer handling is cancelled. Activate on a stationary touch only.
  let tap: { select: HTMLSelectElement; id: number; x: number; y: number } | null = null;
  const clearTap = () => { tap = null; };
  document.addEventListener("touchstart", e => {
    const select = sel(e), touch = e.touches[0];
    tap = select?.closest(".pr-shell") && !select.multiple && !select.disabled && e.touches.length === 1 && touch
      ? { select, id: touch.identifier, x: touch.clientX, y: touch.clientY } : null;
  }, { capture: true, passive: true });
  const moved = (t: Touch, initial: NonNullable<typeof tap>) => Math.hypot(t.clientX - initial.x, t.clientY - initial.y) > 10;
  document.addEventListener("touchmove", e => {
    if (!tap) return;
    const initial = tap;
    const touch = Array.from(e.touches).find(t => t.identifier === initial.id);
    if (e.touches.length !== 1 || !touch || moved(touch, initial)) clearTap();
  }, { capture: true, passive: true });
  document.addEventListener("touchcancel", clearTap, true);
  document.addEventListener("touchend", e => {
    if (!tap) return;
    const initial = tap; clearTap();
    const touch = Array.from(e.changedTouches).find(t => t.identifier === initial.id);
    if (!touch || moved(touch, initial) || e.touches.length || sel(e) !== initial.select || !initial.select.isConnected || initial.select.disabled || open) return;
    if (e.cancelable) e.preventDefault();
    show(initial.select);
  }, { capture: true, passive: false });
  document.addEventListener("click", (e) => { const s = sel(e); if (!s || s.multiple || s.disabled) return; e.preventDefault(); e.stopPropagation(); if (open?.sel === s) return; s.focus(); show(s); }, true);
  document.addEventListener("keydown", (e) => {
    const s = sel(e);
    if (!s || open || s.multiple || s.disabled) return;
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); show(s); }
  }, true);
  document.addEventListener("focusin", (e) => { const s = sel(e); if (s) { s.setAttribute("aria-haspopup", "dialog"); if (!s.hasAttribute("aria-expanded")) s.setAttribute("aria-expanded", "false"); } });
  const scan = (root: ParentNode) => {
    if (root instanceof HTMLSelectElement) addTrigger(root);
    root.querySelectorAll?.("select").forEach((node) => addTrigger(node as HTMLSelectElement));
  };
  const refreshFinanceTrigger = () => {
    if (open && !open.sel.isConnected) close(false);
    const app = document.getElementById("app");
    const select = app?.querySelector<HTMLSelectElement>(".pr-shell .pr-section-picker select");
    if (select) placeFinanceTrigger(select);
    else app?.querySelectorAll(".finance-section-trigger").forEach(trigger => trigger.remove());
  };
  scan(document);
  refreshFinanceTrigger();
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach((n) => { if (n instanceof HTMLElement && (n.closest(".pr-shell") || n.matches("select[data-wrapping-select]"))) scan(n); else if (n instanceof HTMLElement) n.querySelectorAll(".pr-shell select, select[data-wrapping-select]").forEach(sel => addTrigger(sel as HTMLSelectElement)); });
    refreshFinanceTrigger();
  }).observe(document.documentElement, { subtree: true, childList: true });
}

/** On touch screens a text field is never focused by code, so the keyboard only opens when the user taps a field. */
export const touchOnly = (): boolean => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export const isTextField = (el: Element | null): boolean => !!el && (el.matches("textarea, [contenteditable], input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=file])") || el.matches(".field:not(select)"));
/** Focus helper: skips text fields on touch screens (falls back to `fallback`). */
export function focusQuiet(el: HTMLElement | null | undefined, fallback?: HTMLElement | null): void {
  if (el instanceof HTMLSelectElement) addTrigger(el);
  const target = el instanceof HTMLSelectElement ? (triggerOf.get(el) ?? el) : el;
  if (!target) { fallback?.focus(); return; }
  if (touchOnly() && isTextField(target)) { fallback?.focus(); return; }
  target.focus();
}
