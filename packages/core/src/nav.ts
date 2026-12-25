import { icon } from "./icons";
import { presentMenu } from "./shared-navigation.js";
import logoDark from "./logo-dark.svg";

/** Keep the desktop tabs and offer their same, flat section list on smaller screens. */
export interface NavItem { key: string; label: string; act: string }
const esc = (value: string): string => value.replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s] ?? s));
const btn = (i: NavItem, active: string, mobile = false): string => {
  const current = active === i.key;
  return `<button type="button" ${mobile ? `data-section-choice${current ? ' aria-current="page"' : ''}` : `aria-pressed="${current}"`} class="${current ? 'on' : ''}" data-act="${esc(i.act)}" data-tab="${esc(i.key)}"><span class="tl">${esc(i.label)}</span></button>`;
};
export function navHtml(items: NavItem[], active: string, cls: string, label: string): string {
  const desktop = items.slice(0,7), more = items.slice(7);
  const current = items.find(i => i.key === active);
  const title = current?.label ?? label;
  return `<div class="tabwrap section-nav"><div class="${esc(cls)}" aria-label="${esc(label)}">${desktop.map(i => btn(i, active)).join("")}${more.length ? `<button type="button" class="navmore${more.some(i=>i.key===active) ? " on" : ""}" aria-haspopup="true" aria-expanded="false" data-nav="more"><span class="tl">More</span></button>` : ""}</div>${more.length ? `<div class="tabmore" hidden>${more.map(i => btn(i, active)).join("")}</div>` : ""}
    <button type="button" class="hd-icon section-trigger" data-nav="sections" aria-haspopup="dialog" aria-expanded="false" aria-label="Menu" title="Menu"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg></button>
    <dialog class="section-panel" aria-label="${esc(title)}"><div class="section-panel-head"><h2>${esc(title)}</h2><button type="button" class="notebtn sec overlay-close" data-nav="close" aria-label="Close">${icon("close")}</button></div><nav class="section-panel-list" aria-label="${esc(label)}">${items.map(i => btn(i, active, true)).join("")}</nav><div class="section-panel-foot"><img src="${logoDark}" alt="Colourstrings Music School"></div></dialog>
    ${current ? `<h2 tabindex="-1" class="section-announcement">${esc(current.label)}</h2>` : ''}</div>`;
}
/** Focus the visible page heading when present, or the section's announcement when it has no heading. */
export function focusSectionPage(root: HTMLElement): void {
  const heading = Array.from(root.querySelectorAll<HTMLElement>(".content h1, .content h2, .content [role=heading]")).find(el => !el.closest(".section-nav, .sheet") && !!el.getClientRects().length);
  const sectionTitle = Array.from(root.querySelectorAll<HTMLElement>(".content .sect-title")).find(el => !el.closest(".section-nav, .sheet") && !!el.getClientRects().length);
  const target = heading ?? sectionTitle ?? root.querySelector<HTMLElement>(".section-announcement");
  if (target === sectionTitle) { target?.setAttribute("role", "heading"); target?.setAttribute("aria-level", "2"); }
  if (target) { target.tabIndex = -1; target.focus(); }
}
export function installNav(): void {
  const closeDesktop = () => document.querySelectorAll<HTMLElement>(".tabmore:not([hidden])").forEach(m=>{m.hidden=true;m.parentElement?.querySelector("[data-nav=more]")?.setAttribute("aria-expanded","false");});
  const placeTrigger = () => {
    const trigger = document.querySelector<HTMLElement>(".section-nav > .section-trigger");
    const head = document.querySelector<HTMLElement>(".cms-head");
    const right = head?.querySelector(".hd-right");
    if (!trigger || !head || !right || head.classList.contains("portal-shared-head")) return;
    head.prepend(trigger);
    head.classList.add("has-section-nav");
    head.classList.toggle("has-section-nav-many", right.querySelectorAll("button").length >= 5);
  };
  placeTrigger();
  let releaseMenu: (() => void) | undefined;
  const openPanel = () => document.querySelector<HTMLDialogElement>(".section-panel[open]");
  new MutationObserver(() => {
    if (releaseMenu && !openPanel()) { releaseMenu(); releaseMenu = undefined; }
    placeTrigger();
  }).observe(document.documentElement, { childList: true, subtree: true });
  const close = (panel: HTMLDialogElement, restore: boolean) => {
    const trigger = document.querySelector<HTMLElement>(".section-trigger");
    panel.close();
    releaseMenu?.(); releaseMenu = undefined;
    trigger?.setAttribute("aria-expanded", "false");
    if (restore) trigger?.focus({ preventScroll: true });
  };
  document.addEventListener("click", e => {
    const t = e.target as HTMLElement;
    const more = t.closest<HTMLElement>("[data-nav=more]");
    if (more) { const list=more.closest(".section-nav")?.querySelector<HTMLElement>(".tabmore"); if(list){const wasOpen=!list.hidden; closeDesktop(); if(!wasOpen){list.hidden=false;more.setAttribute("aria-expanded","true");}} return; }
    if (!t.closest(".tabmore")) closeDesktop();
    const trigger = t.closest<HTMLElement>("[data-nav=sections]");
    if (trigger) {
      const panel = document.querySelector<HTMLDialogElement>(".section-panel");
      if (!panel || typeof panel.showModal !== "function" || panel.open) return;
      panel.showModal(); trigger.setAttribute("aria-expanded", "true");
      releaseMenu = presentMenu(panel);
      (panel.querySelector<HTMLElement>("[aria-current=page]") ?? panel.querySelector<HTMLElement>("[data-section-choice]") ?? panel.querySelector<HTMLElement>("[data-nav=close]"))?.focus();
      return;
    }
    const panel = openPanel();
    if (!panel) return;
    if (t.closest("[data-nav=close]")) close(panel, true);
    else if (t === panel) {
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(panel, true);
    }
  }, true);
  document.addEventListener("keydown", e => {
    const panel = openPanel(); if (!panel) { if(e.key==="Escape"){const more=document.querySelector<HTMLElement>("[data-nav=more][aria-expanded=true]");closeDesktop(); more?.focus();} return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(panel, true); }
    if (e.key === "Tab") {
      const items = Array.from(panel.querySelectorAll<HTMLElement>("button"));
      if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0]?.focus(); }
    }
  }, true);
  document.addEventListener("click", e => {
    const panel = openPanel();
    if (panel && (e.target as HTMLElement).closest("[data-section-choice]")) close(panel, false);
  }, true);
  if (typeof matchMedia === "function") matchMedia("(min-width: 700px)").addEventListener("change", e => {
    const panel = openPanel();
    if (!e.matches || !panel) return;
    const tabs = panel.closest(".section-nav")?.querySelector<HTMLElement>(".ptabs");
    close(panel, false);
    (tabs?.querySelector<HTMLElement>('[aria-pressed="true"], .navmore.on') ?? tabs?.querySelector<HTMLElement>("button"))?.focus();
  });
}
