/**
 * A view whose code could not be fetched.
 *
 * Every deploy replaces the hashed chunks. A page still open from the previous
 * build, or a request that fails on the way, leaves the entry module unable to
 * import the chunk it needs. Without a guard the promise rejects, nothing mounts
 * and the visitor gets a blank page. This module turns that into one clear state
 * with a Reload button, after one guarded attempt to repair a stale page.
 */

export const VIEW_UNAVAILABLE = "This view is unavailable.";
export const RELOAD_LABEL = "Reload";
export const RELOAD_GUARD_KEY = "cms-portal-v1:chunk-reload";
export const RELOAD_WINDOW_MS = 30_000;

type GuardStore = Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;

/**
 * True when this visit may reload itself once, and records the attempt.
 * A second failure inside the window returns false, so the visitor is never
 * caught in a reload loop; storage that refuses access also returns false.
 */
export function guardReload(store: GuardStore, now = Date.now(), key = RELOAD_GUARD_KEY, windowMs = RELOAD_WINDOW_MS): boolean {
  try {
    const last = Number(store.getItem(key));
    if (Number.isFinite(last) && last > 0 && now - last < windowMs) return false;
    store.setItem(key, String(now));
    return true;
  } catch {
    return false;
  }
}

/** A view that mounted is evidence the chunks arrived, so the next failure may reload again. */
export function clearReloadGuard(store: GuardStore, key = RELOAD_GUARD_KEY): void {
  try {
    store.removeItem?.(key);
  } catch {
    /* storage can be unavailable in private modes */
  }
}

/** Render the state. Safe to call twice: the second call leaves the first in place. */
export function renderViewUnavailable(root: Element | null = globalThis.document?.getElementById("app") ?? null, reload: () => void = () => location.reload()): void {
  if (!root || root.querySelector("[data-view-unavailable]")) return;
  const panel = document.createElement("section");
  panel.className = "view-unavailable";
  panel.setAttribute("data-view-unavailable", "");
  panel.setAttribute("role", "alert");
  const heading = document.createElement("h1");
  heading.textContent = VIEW_UNAVAILABLE;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bigbtn";
  button.textContent = RELOAD_LABEL;
  button.addEventListener("click", reload);
  panel.append(heading, button);
  root.replaceChildren(panel);
}

let preloadFailed = false;

/** Only for tests: forget a preload failure recorded by an earlier case. */
export function resetPreloadFailure(): void {
  preloadFailed = false;
}

/**
 * Vite raises vite:preloadError when a module preload for a dynamic import
 * fails, which is what a page open across a deploy sees. Left alone Vite
 * reloads by itself and can loop; taking the event lets one guarded reload
 * happen below instead.
 */
export function installPreloadErrorHandler(win: Window = window): void {
  const target: EventTarget = win;
  target.addEventListener("vite:preloadError", ((event: Event) => {
    event.preventDefault();
    preloadFailed = true;
  }) as EventListener);
}

/**
 * Load a view and show the state if its chunk never arrives. A stale page gets
 * one automatic reload; a failure after that shows the state, so a visitor is
 * never left on a blank page or in a reload loop.
 */
export async function startView(load: () => Promise<unknown>, options: { root?: Element | null; reload?: () => void; store?: GuardStore | null } = {}): Promise<boolean> {
  try {
    await load();
    if (!preloadFailed) {
      preloadFailed = false;
      return true;
    }
  } catch {
    /* the chunk never arrived */
  }
  const store = options.store === undefined ? safeSessionStorage() : options.store;
  const reload = options.reload ?? (() => location.reload());
  if (store && guardReload(store)) {
    reload();
    return false;
  }
  renderViewUnavailable(options.root ?? globalThis.document?.getElementById("app") ?? null, reload);
  return false;
}

function safeSessionStorage(): GuardStore | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}
