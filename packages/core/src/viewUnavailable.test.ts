// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  RELOAD_GUARD_KEY,
  RELOAD_LABEL,
  VIEW_UNAVAILABLE,
  clearReloadGuard,
  guardReload,
  installPreloadErrorHandler,
  renderViewUnavailable,
  resetPreloadFailure,
  startView,
} from "./viewUnavailable";

const memoryStore = () => {
  const mem = new Map<string, string>();
  return {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    has: (k: string) => mem.has(k),
  };
};

describe("guarded reload", () => {
  it("allows one reload, then refuses inside the window", () => {
    const store = memoryStore();
    expect(guardReload(store, 1_000)).toBe(true);
    expect(guardReload(store, 2_000)).toBe(false);
  });

  it("allows another reload once the window has passed", () => {
    const store = memoryStore();
    expect(guardReload(store, 1_000, RELOAD_GUARD_KEY, 30_000)).toBe(true);
    expect(guardReload(store, 40_000, RELOAD_GUARD_KEY, 30_000)).toBe(true);
  });

  it("clears the guard after a view mounts", () => {
    const store = memoryStore();
    expect(guardReload(store, 1_000)).toBe(true);
    clearReloadGuard(store);
    expect(store.has(RELOAD_GUARD_KEY)).toBe(false);
    expect(guardReload(store, 2_000)).toBe(true);
  });

  it("refuses to reload when storage throws", () => {
    const store = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(guardReload(store)).toBe(false);
  });
});

describe("the unavailable state", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it("names the view, explains nothing extra and offers one Reload button", () => {
    renderViewUnavailable(document.getElementById("app"));
    const panel = document.querySelector("[data-view-unavailable]")!;
    expect(panel.getAttribute("role")).toBe("alert");
    expect(panel.querySelector("h1")!.textContent).toBe(VIEW_UNAVAILABLE);
    const buttons = panel.querySelectorAll("button");
    expect(buttons.length).toBe(1);
    expect(buttons[0].textContent).toBe(RELOAD_LABEL);
    expect(panel.querySelectorAll("a").length).toBe(0);
  });

  it("reloads when the button is pressed", () => {
    let reloads = 0;
    renderViewUnavailable(document.getElementById("app"), () => reloads++);
    (document.querySelector("[data-view-unavailable] button") as HTMLButtonElement).click();
    expect(reloads).toBe(1);
  });

  it("does not stack a second copy", () => {
    renderViewUnavailable(document.getElementById("app"));
    renderViewUnavailable(document.getElementById("app"));
    expect(document.querySelectorAll("[data-view-unavailable]").length).toBe(1);
  });

  it("replaces a half-built page rather than appending to it", () => {
    const root = document.getElementById("app")!;
    root.innerHTML = "<div class='wrap'><p>Loading</p></div>";
    renderViewUnavailable(root);
    expect(root.textContent).toContain(VIEW_UNAVAILABLE);
    expect(root.textContent).not.toContain("Loading");
  });
});

describe("starting a view", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    resetPreloadFailure();
  });

  it("reloads once when the chunk import rejects on a fresh visit", async () => {
    const store = memoryStore();
    let reloads = 0;
    const mounted = await startView(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")), { store, reload: () => reloads++ });
    expect(mounted).toBe(false);
    expect(reloads).toBe(1);
    expect(document.querySelector("[data-view-unavailable]")).toBeNull();
  });

  it("shows the state when the chunk fails again inside the window", async () => {
    const store = memoryStore();
    store.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    let reloads = 0;
    const mounted = await startView(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")), { store, reload: () => reloads++ });
    expect(mounted).toBe(false);
    expect(reloads).toBe(0);
    expect(document.querySelector("[data-view-unavailable] h1")!.textContent).toBe(VIEW_UNAVAILABLE);
  });

  it("leaves the page alone when the view mounts", async () => {
    await startView(async () => undefined, { store: memoryStore() });
    expect(document.querySelector("[data-view-unavailable]")).toBeNull();
  });
});

describe("vite:preloadError", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    resetPreloadFailure();
  });

  const windowStub = (store: ReturnType<typeof memoryStore>) => {
    const win = {
      handlers: [] as EventListener[],
      addEventListener: (type: string, handler: EventListener) => {
        if (type === "vite:preloadError") win.handlers.push(handler);
      },
      sessionStorage: store,
      document,
    };
    return win;
  };

  it("stops Vite reloading by itself and marks the view as failed", async () => {
    const store = memoryStore();
    const win = windowStub(store);
    installPreloadErrorHandler(win as unknown as Window);
    const event = new Event("vite:preloadError", { cancelable: true });
    win.handlers[0](event);
    expect(event.defaultPrevented).toBe(true);
    // A preload failure can resolve the import with nothing, so the marker decides.
    let reloads = 0;
    const mounted = await startView(async () => undefined, { store, reload: () => reloads++ });
    expect(mounted).toBe(false);
    expect(reloads).toBe(1);
  });

  it("shows the state instead of reloading again", async () => {
    const store = memoryStore();
    store.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    const win = windowStub(store);
    installPreloadErrorHandler(win as unknown as Window);
    win.handlers[0](new Event("vite:preloadError", { cancelable: true }));
    let reloads = 0;
    const mounted = await startView(async () => undefined, { store, reload: () => reloads++ });
    expect(mounted).toBe(false);
    expect(reloads).toBe(0);
    expect(document.querySelector("[data-view-unavailable]")).not.toBeNull();
  });
});
