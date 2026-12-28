import { presentMenu } from './shared-navigation.js';
import { headerNavigation, type HeaderDestination } from "./headerNav";
import { guideDestination } from "./guideDestination";
import { esc, fmtDate } from "./format";
import logoDark from "./logo-dark.svg";
import { guestRoleLinks } from "./guestEntry";
import { admissionsGuestAvailable } from "./admissionsGuestRoute";
import { currentTheme, toggleTheme } from "./theme";
import type { Notice, Session } from "./types";

const svg = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SEARCH = svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>');
const SUN = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
const MOON = svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
/** The icon shows what a tap switches to: a sun while dark, a moon while light. */
export const themeIcon = (): string => (currentTheme() === "dark" ? SUN : MOON);
export const themeAria = (): string => (currentTheme() === "dark" ? "Switch to light mode" : "Switch to dark mode");

export interface MenuAccount { email: string; name: string; role: string; /** Staff: every role held, e.g. "Teacher, Director". */ label?: string }
type HeaderSession = Omit<Session, "role"> & { role: Session["role"] | "finance" | "admissions" };
export interface HeaderOpts {
  logo: string;
  homeHref: string;
  destinations?: HeaderDestination[];
  session: HeaderSession | null;
  open: boolean;
  view: "main" | "switch" | "profile";
  /** Display a role-only profile for the fictional Admissions example. Never an account editor. */
  admissionsExample?: boolean;
  /** Test-site extras (switch person, other app, reset data). The live build passes false. */
  demo: boolean;
  guest?: boolean;
  /** The Explore chooser links directly to the Guide below the roles. */
  exploreChooser?: boolean;
  /** Test site only: a Staff / Parents toggle between the two apps. */
  other?: { current: "staff" | "office" | "parents"; staffHref: string; parentsHref: string; officeHref: string; /** Staff app: Staff and Office switch in place (buttons) instead of linking. */ inPlace?: boolean };
  accounts?: MenuAccount[];
  canSwitch?: boolean;
  /** Staff who hold more than one role: the views they can work in. Shown only when there is more than one. */
  views?: { current: string; options: { role: string; label: string }[] };
  /** Teachers: the bell and its list. Leave out for everyone else. */
  notices?: { items: Notice[]; open: boolean; showLog: boolean };
  /** Teachers and parents: the Messages icon at the top, with the unread count. act is the click action the app already handles for its Messages tab. */
  messages?: { unread: number; active: boolean; act: string };
  /** Show the Take a tour menu item. The app handles the tour action. */
  tour?: boolean;
  /** Optional account-menu Guide entry plus explicit help for a screen with no distinct URL. */
  guideContext?: string;
  guide?: { href?: string; label: string; note?: string; sameTab?: boolean };
  /** Header Search button. open drives aria-expanded; the app renders the search panel and handles picks. */
  search?: boolean;
}

const BELL = svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>');
const CALX = svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M10 13.5l4 4M14 13.5l-4 4"/>');
const CHAT = svg('<path d="M4 5.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8l-4.5 3.5V17H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z"/>');
const CLOSE = svg('<path d="M6 6l12 12M18 6L6 18"/>');
const ago = (ms: number): string => {
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return fmtDate(new Date(ms).toISOString().slice(0, 10), { month: "short" });
};
function notesHtml(n: NonNullable<HeaderOpts["notices"]>): string {
  const unread = n.items.filter((x) => !x.read).length;
  const rows = n.items.length ? n.items.map((x) => `<button type="button" class="hd-item hd-row nt-row${x.read ? "" : " unread"}" data-act="noticeopen" data-id="${esc(x.id)}" data-date="${esc(x.dateIso ?? "")}"><span class="hd-ic">${CALX}</span><span class="hd-lbl nt-t"><strong>${esc(x.title)}</strong><small>${esc(x.detail)} &middot; ${esc(ago(x.at))}</small></span>${x.read ? (x.dateIso ? `<span class="hd-chev">${svg('<path d="M9 6l6 6-6 6"/>')}</span>` : "") : '<span class="nt-dot" aria-label="Unread"></span>'}</button>`).join("") : '<div class="nt-empty">No notifications yet.</div>';
  return `<div class="hd-scrim nt-scrim" data-act="menuclose"></div><div class="hd-menu hd-notes" role="dialog" aria-label="Notifications" data-view="notes" tabindex="-1">
    <div class="nt-head"><strong>Notifications</strong>${unread ? '<button type="button" class="hd-item nt-mark" data-act="noticesread">Mark all read</button>' : ""}<button type="button" class="hd-item nt-x" data-act="menuclose" aria-label="Close">${CLOSE}</button></div>
    <div class="nt-list">${rows}</div></div>`;
}

/** Name shown beside the avatar on desktop. Parents show their own first name only (accounts are family names), staff show the first word of their name. */
export const firstNameOf = (s: { role: string; name: string; firstName?: string }): string =>
  s.firstName?.trim() || (s.role === "parent" ? "" : s.name.trim().split(/\s+/)[0] || "");
export const initialOf = (name: string): string => {
  const w = name.replace(/\(.*?\)/g, "").split(/\s+/).filter((x) => x && x.toLowerCase() !== "the");
  return (w[0]?.[0] ?? "?").toUpperCase();
};
const heldLine = (s: HeaderSession): string => (s.role === "parent" && !s.held?.length ? "Parent" : (s.held?.length ? s.held.map((r) => r[0].toUpperCase() + r.slice(1)).join(", ") : roleLabel(s.role)) + (s.hodTitle ? ` \u00b7 ${s.hodTitle}` : ""));
const roleLabel = (r: string) => (r === "office" ? "Office" : r === "teacher" ? "Teacher" : r === "finance" ? "Finance" : r === "admissions" ? "Admissions" : "Parent");

/** Toggle in place so the menu stays open, focus stays put, and hidden duplicates stay current on resize. */
export function toggleHeaderTheme(root: HTMLElement): void {
  toggleTheme();
  root.querySelectorAll<HTMLElement>('[data-act="theme"]').forEach(button => {
    const label = themeAria();
    button.setAttribute('aria-label', label);
    button.title = label;
    const text = button.querySelector('.hd-lbl');
    if (text) {
      text.textContent = label;
      const icon = button.querySelector('.hd-ic');
      if (icon) icon.innerHTML = themeIcon();
    } else button.innerHTML = themeIcon();
  });
}

/** Top bar: logo left; theme icon and, when signed in, an initial that opens the account menu. */
export function headerHtml(o: HeaderOpts): string {
  const s = o.session;
  const mobileThemeMenu = !!s;
  const nt = s && o.notices ? o.notices : null;
  const unreadN = nt ? nt.items.filter((x) => !x.read).length : 0;
  const bell = nt ? `<button type="button" class="hd-icon hd-bell" data-act="bell" aria-haspopup="dialog" aria-expanded="${nt.open}" aria-label="Notifications${unreadN ? ", unread" : ""}" title="Notifications">${BELL}${unreadN ? '<span class="hd-dot" aria-hidden="true"></span>' : ""}</button>` : "";
  const mg = s && o.messages ? `<button type="button" class="hd-icon hd-msg${o.messages.active ? " on" : ""}" data-act="${o.messages.act}" data-tab="messages" aria-pressed="${o.messages.active}" aria-label="Messages${o.messages.unread ? `, ${o.messages.unread} unread` : ""}" title="Messages">${CHAT}${o.messages.unread ? `<span class="hd-nb" aria-hidden="true">${o.messages.unread}</span>` : ""}</button>` : "";
  const search = s && o.search ? `<button type="button" class="hd-icon" data-act="search" aria-expanded="false" aria-haspopup="dialog" aria-controls="portal-search" aria-label="Search" title="Search">${SEARCH}</button>` : "";
  const switchDemo = !!o.guest && !!s;
  const viewIcon = svg('<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>');
  const account = s ? `<button type="button" class="hd-avatar${switchDemo ? " hd-switch" : ""}" data-act="menu" aria-haspopup="menu" aria-expanded="${o.open}" aria-label="${switchDemo ? "Switch view" : `Account menu for ${esc(s.name)}`}"${switchDemo ? ' title="Switch view"' : ''}><span class="hd-init">${switchDemo ? viewIcon : esc(initialOf(s.firstName?.trim() || s.name))}</span>${switchDemo || firstNameOf(s) ? `<span class="hd-first">${switchDemo ? "Switch view" : esc(firstNameOf(s))}</span>` : ""}<span class="hd-caret">${svg('<path d="M6 9l6 6 6-6"/>')}</span></button>` : "";
  const right = `<div class="hd-right">${mg}${bell}<button type="button" class="hd-icon${mobileThemeMenu ? " hd-theme-top-responsive" : ""}" data-act="theme" aria-label="${themeAria()}" title="${themeAria()}">${themeIcon()}</button>${search}${account}</div>`;
  const logo = `<img class="logo logo-l" src="${o.logo}" alt=""><img class="logo logo-d" src="${logoDark}" alt="">`;
  const thisHome = location.pathname.replace(/\/$/, '') === new URL(o.homeHref, location.href).pathname.replace(/\/$/, '');
  const homeControl = `<a class="hd-logo" href="${esc(o.homeHref)}" aria-label="Colourstrings Music School, Home"${thisHome ? ' aria-current="page"' : ''}>${logo}</a>`;
  const guideRole = s?.role ?? '';
  const guideContext = o.guideContext ?? o.guide?.href;
  const guideHref = guideContext ?? guideDestination(guideRole,location.pathname);
  const support = [{href:guideHref, label:'User guide', guide:true}];
  const themeControl = `<button type="button" class="portal-menu-control" data-act="theme" aria-label="${themeAria()}" title="${themeAria()}">${themeIcon()}</button>`;
  const nav = o.exploreChooser ? { button: '', shortcuts: '', panel: '' } : headerNavigation(s ? o.destinations ?? [] : [], support, themeControl, search ? SEARCH : "");
  return `<div class="cms-head portal-shared-head${search ? " has-search" : ""}" data-guide-role="${esc(guideRole)}"${guideContext ? ` data-guide-context="${esc(guideContext)}"` : ""}>${nav.button}${homeControl}${nav.shortcuts}${right}</div>${nav.panel}<p class="portal-crumb" hidden></p>${s && o.open ? menuHtml(o, s, mobileThemeMenu, guideHref) : ""}${nt && nt.open && !o.open ? notesHtml(nt) : ""}`;

}

function segHtml(x: NonNullable<HeaderOpts["other"]>): string {
  const one = (k: "staff" | "parents" | "office", label: string, href: string): string => {
    if (x.current === k) return `<a class="on" aria-current="page">${label}</a>`;
    if (x.inPlace && k !== "parents") return `<button type="button" class="hd-segbtn" data-act="viewas" data-as="${k}">${label}</button>`;
    return `<a href="${esc(href)}">${label}</a>`;
  };
  return `<div class="hd-seg" role="group" aria-label="View"><span class="hd-seg-l">View</span><span class="hd-segbtns">${one("staff", "Staff", x.staffHref)}${one("parents", "Parents", x.parentsHref)}${one("office", "Office", x.officeHref)}</span></div>`;
}

function menuHtml(o: HeaderOpts, s: HeaderSession, mobileThemeMenu: boolean, guideHref: string): string {
  const person = svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>');
  const people = svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.6 3.5 2.6 3.5 5.7"/>');
  const out = svg('<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"/><path d="M16 8l4 4-4 4M20 12H9"/>');
  const arrow = svg('<path d="M9 6l6 6-6 6"/>');
  const back = svg('<path d="M15 6l-6 6 6 6"/>');
  const compass = svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z"/>');
  const book = svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>');
  const item = (act: string, label: string, icon: string, chev: boolean, cls = "") => `<button type="button" role="menuitem" class="hd-item hd-row ${cls}" data-act="${act}"><span class="hd-ic">${icon}</span><span class="hd-lbl">${label}</span>${chev ? `<span class="hd-chev">${arrow}</span>` : ""}</button>`;
  const shownEmail = o.guest ? s.email?.replace(/@[^@]+\.test$/i, "@example.com") : s.email;
  const oneSwitcher = o.guest && import.meta.env.VITE_PORTAL_GUEST_TARGET === "staging";
  const guestRoles = oneSwitcher ? [...Object.entries(guestRoleLinks), ...(admissionsGuestAvailable() ? [["admissions", "/explore/admissions/"]] : [])].map(([role, href]) => {
    const next = s.role === "parent" && role === "teacher";
    const current = role === "admissions" && s.role === role;
    return `<a role="menuitem" class="hd-item hd-row${current ? " cur" : ""}" href="${esc(href)}"${current ? ' aria-current="page"' : ""}${next ? ' aria-labelledby="hd-teacher-view" aria-describedby="hd-teacher-switch-note"' : ""}><span class="hd-ic">${compass}</span><span class="hd-lbl"><span${next ? ' id="hd-teacher-view"' : ""}>${esc(role[0].toUpperCase() + role.slice(1))}</span>${next ? '<small id="hd-teacher-switch-note">Switch teachers from this view</small>' : ""}</span></a>`;
  }).join("") : "";
  let body: string;
  if (o.view === "switch") {
    body = `<div class="hd-switch-head" role="group" aria-label="Account switcher controls"><button type="button" role="menuitem" class="hd-item hd-row hd-back" data-act="menuback"><span class="hd-ic">${back}</span><span class="hd-lbl">Back</span></button><button type="button" role="menuitem" class="hd-switch-close" data-act="menuclose" aria-label="Close account switcher" title="Close account switcher">${svg('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div>
      ${guestRoles}${oneSwitcher && o.accounts?.length ? '<div class="hd-switch-label">Teachers</div>' : ""}
      ${(o.accounts ?? []).map((a) => `<button type="button" role="menuitem" class="hd-item hd-row${a.email === s.email ? " cur" : ""}" data-act="switchto" data-email="${esc(a.email)}"${a.email === s.email ? ' aria-current="true"' : ""}><span class="hd-ic">${person}</span><span class="hd-lbl">${esc(a.name)}<small>${esc(a.label ?? roleLabel(a.role))}</small></span>${a.email === s.email ? `<span class="hd-chev hd-tick">${svg('<path d="M5 12l5 5 9-10"/>')}</span>` : ""}</button>`).join("")}`;
  } else if (o.view === "profile" && o.guest && o.admissionsExample && s.role === "admissions") {
    body = `<button type="button" role="menuitem" class="hd-item hd-row hd-back" data-act="menuback"><span class="hd-ic">${back}</span><span class="hd-lbl">Back</span></button><div class="hd-who"><strong>Profile</strong><small>Role: Admissions</small></div>`;
  } else {
    body = `<div class="hd-who"><strong>${esc(s.name)}</strong>${o.admissionsExample ? "" : `<small>${esc(heldLine(s))}${shownEmail ? ` &middot; ${esc(shownEmail)}` : ""}</small>`}</div>
      ${!oneSwitcher && o.views && o.views.options.length > 1 ? `<div class="hd-seg" role="group" aria-label="Your view"><span class="hd-seg-l">Your view</span><span class="hd-segbtns">${o.views.options.map((v) => v.role === o.views!.current ? `<a class="on" aria-current="page">${esc(v.label)}</a>` : `<button type="button" class="hd-segbtn" data-act="switchview" data-v="${esc(v.role)}">${esc(v.label)}</button>`).join("")}</span></div>` : ""}
      ${!o.guest || o.admissionsExample ? item("profile", "Profile", person, true) : ""}
      ${(oneSwitcher || o.demo && o.canSwitch) ? `<button type="button" role="menuitem" class="hd-item hd-row" data-act="menuswitch"><span class="hd-ic">${people}</span><span class="hd-lbl">${oneSwitcher ? "Switch view" : "Switch person"}</span><span class="hd-chev">${arrow}</span></button>` : ""}
      ${!oneSwitcher && o.demo && o.other ? segHtml(o.other) : ""}
      ${mobileThemeMenu ? item("theme", themeAria(), themeIcon(), false, "hd-theme-menu-responsive") : ""}
      ${o.tour ? item("tour", "Take a tour", compass, false) : ""}
      ${o.guide ? `<a class="hd-item hd-row" role="menuitem" data-portal-guide href="${esc(guideHref)}" ${o.guide.sameTab ? "" : 'target="_blank" rel="noopener"'}><span class="hd-ic">${book}</span><span class="hd-lbl">${esc(o.guide.label)}${o.guide.note ? `<small>${esc(o.guide.note)}</small>` : ""}</span></a>` : ""}
      ${oneSwitcher ? "" : o.guest ? `<a class="hd-item hd-row" role="menuitem" href="/explore/"><span class="hd-ic">${out}</span><span class="hd-lbl">Choose a role</span></a>` : item("signout", "Sign out", out, false, "hd-out")}`;
  }
  return `<div class="hd-scrim" data-act="menuclose"></div><div class="hd-menu" role="menu" data-view="${o.view}"${oneSwitcher ? ' data-switcher-menu aria-label="Portal view menu"' : ""}>${body}</div>`;
}

/** Keyboard: when the account menu opens (or changes view), focus its first row. When it closes, focus goes back to the avatar. */
export function installMenuFocus(): void {
  let last: string | null = null;
  let fitted: HTMLElement | null = null;
  let unfit: (() => void) | undefined;
  const check = () => {
    const menu = document.querySelector<HTMLElement>(".hd-menu");
    const account = menu?.classList.contains('hd-notes') ? null : menu;
    if (account !== fitted) {
      unfit?.(); fitted = account;
      unfit = account ? presentMenu(account) : undefined;
    }
    const key = menu ? (menu.dataset.view ?? "main") : null;
    const lost = document.activeElement === document.body || !document.activeElement;
    if (menu && (key !== last || lost)) {
      const drillIn = last === "switch" && key === "main" ? menu.querySelector<HTMLElement>('[data-act="menuswitch"]') : null;
      const first = Array.from(menu.querySelectorAll<HTMLElement>(".hd-item:not([disabled])")).find(item => item.getClientRects().length > 0);
      (drillIn?.getClientRects().length ? drillIn : first ?? menu).focus({preventScroll:true});
    } else if (!menu && last !== null && lost) document.querySelector<HTMLElement>(last === "notes" ? ".hd-bell" : ".hd-avatar")?.focus({preventScroll:true});
    last = key;
  };
  new MutationObserver(check).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("keydown", (event) => {
    if (!(event.target instanceof HTMLElement) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const menu = event.target.closest<HTMLElement>("[data-switcher-menu]");
    if (!menu || !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')).filter(item => item.getClientRects().length > 0);
    if (!items.length) return;
    const focused = items.indexOf(event.target);
    const last = items.length - 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? last
      : event.key === "ArrowUp" ? focused <= 0 ? last : focused - 1
      : (focused + 1) % items.length;
    event.preventDefault();
    items[next].focus();
  });
}

/** Keeps the current tab or date visible in a scrolling strip: centres it when the page or the selection changes. */
export function installStripCentre(): void {
  const seen = new WeakMap<Element, string>();
  const run = () => {
    document.querySelectorAll<HTMLElement>(".dates, .ptabs").forEach((strip) => {
      const on = strip.querySelector<HTMLElement>(".on"); if (!on) return;
      const key = on.textContent ?? ""; if (seen.get(strip) === key) return; seen.set(strip, key);
      if (strip.scrollWidth <= strip.clientWidth) return;
      const a = strip.getBoundingClientRect(), b = on.getBoundingClientRect(); strip.scrollLeft += (b.left - a.left) - (a.width - b.width) / 2;
    });
  };
  new MutationObserver(() => requestAnimationFrame(run)).observe(document.body, { childList: true, subtree: true });
  requestAnimationFrame(run);
}
