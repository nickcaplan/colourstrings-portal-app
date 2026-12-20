// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

// Behaviour test: boots the real staff app in jsdom and presses keys.
const flush = () => new Promise((r) => setTimeout(r, 20));
const byText = (text: string) => Array.from(document.querySelectorAll<HTMLElement>("button, a")).find((e) => e.textContent?.trim() === text)!;

describe("Cancel invite confirmation (real app, jsdom)", () => {
  it("Escape backs out of the inline confirmation, and Yes cancels", async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    window.scrollTo = () => {};
    const setVal = (sel: string, v: string) => { const el = document.querySelector(sel) as HTMLInputElement; el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    document.body.innerHTML = '<div id="app"></div>';
    window.history.replaceState(null, "", "/staff/");
    await import("../../../apps/staff/src/main");
    await flush();
    byText("Office").click(); await flush();
    setVal("[name=email]", "office@example.co.uk");
    setVal("input[type=password]", "demo");
    (document.querySelector("button[type=submit]") as HTMLButtonElement).click(); await flush(); await flush();
    const destination = Array.from(document.querySelectorAll<HTMLAnchorElement>("#portal-menu a")).find(link => link.textContent === "Onboarding")!;
    expect(destination.pathname).toMatch(/\/onboarding$/);
    // jsdom does not navigate real links; exercise the application's direct URL handler.
    window.history.pushState(null, "", destination.href);
    window.dispatchEvent(new PopStateEvent("popstate")); await flush();
    (document.querySelector("[data-role=parent]") as HTMLElement).click(); await flush();
    setVal("#invName", "Escapefamily");
    setVal("#invEmail", "escape.demo@example.co.uk"); await flush();
    (document.querySelector("[data-kid]") as HTMLInputElement).click(); await flush();
    byText("Create invite link").click(); await flush(); await flush();
    const row = () => Array.from(document.querySelectorAll<HTMLElement>(".invrow")).find((r) => r.textContent!.includes("escape.demo@example.co.uk"))!;
    expect(row()).toBeTruthy();
    // one tap only asks
    Array.from(row().querySelectorAll("button")).find((b) => b.textContent === "Cancel invite")!.click(); await flush();
    expect(row().textContent).toContain("Cancel this invite?");
    expect(row().textContent).toContain("Waiting");
    // Escape backs out, invite untouched
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await flush();
    expect(row().textContent).not.toContain("Cancel this invite?");
    expect(row().textContent).toContain("Waiting");
    // the confirm path still cancels
    Array.from(row().querySelectorAll("button")).find((b) => b.textContent === "Cancel invite")!.click(); await flush();
    Array.from(row().querySelectorAll("button")).find((b) => b.textContent === "Yes, cancel it")!.click(); await flush(); await flush();
    expect(row().textContent).toContain("Cancelled");
  });
});
