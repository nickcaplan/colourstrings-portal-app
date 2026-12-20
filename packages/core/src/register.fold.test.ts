// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

// Behaviour test: boots the real staff app in jsdom and folds class cards.
const flush = () => new Promise((r) => setTimeout(r, 20));
const byText = (text: string) => Array.from(document.querySelectorAll<HTMLElement>("button, a")).find((e) => e.textContent?.trim() === text)!;

const D = "2026-12-12";
const demo = {
  teachers: [{ id: "t-a", name: "Rowan Mirevale", room: "Room 1" }, { id: "t-b", name: "Briar Flintmere", room: "Room 2" }],
  slots: [
    { id: "a-1", teacherId: "t-a", date: D, time: "09:00 - 09:30", title: "Pupil One", kind: "instrument", pupilId: "p-1" },
    { id: "a-g1a", teacherId: "t-a", date: D, time: "10:00 - 10:45", title: "Pupil Two", kind: "group", pupilId: "p-2", group: "Kindergarten Group 1" },
    { id: "a-g1b", teacherId: "t-a", date: D, time: "10:00 - 10:45", title: "Pupil Three", kind: "group", pupilId: "p-3", group: "Kindergarten Group 1" },
    { id: "a-g2", teacherId: "t-a", date: D, time: "11:00 - 11:45", title: "Pupil Four", kind: "group", pupilId: "p-4", group: "Kindergarten Group 2" },
  ],
  accounts: [
    { email: "office@example.co.uk", password: "demo", session: { userId: "office-1", role: "office", name: "Office", email: "office@example.co.uk" } },
    { email: "teacher-rowan@example.test", password: "demo", session: { userId: "t-a", role: "teacher", name: "Rowan Mirevale", email: "teacher-rowan@example.test" } },
  ],
  portal: { id: "p-1", name: "Pupil One", time: "09:00 - 09:30", teacher: "Rowan Mirevale", what: "Piano" },
  families: {},
};

describe("Class register cards (real app, jsdom)", () => {
  it("classes start collapsed, open in place, and stay open across re-renders", async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    window.scrollTo = () => {};
    (window as unknown as { __CMS_DEMO__: unknown }).__CMS_DEMO__ = demo;
    const setVal = (sel: string, v: string) => { const el = document.querySelector(sel) as HTMLInputElement; el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    document.body.innerHTML = '<div id="app"></div>';
    window.history.replaceState(null, "", "/staff/");
    await import("../../../apps/staff/src/main");
    await flush();
    byText("Teacher").click(); await flush();
    setVal("[name=email]", "teacher-rowan@example.test");
    setVal("input[type=password]", "demo");
    (document.querySelector("button[type=submit]") as HTMLButtonElement).click(); await flush(); await flush();
    const destination = Array.from(document.querySelectorAll<HTMLAnchorElement>("#portal-menu a")).find(link => link.textContent === "Register")!;
    expect(destination.pathname).toMatch(/\/register$/);
    // jsdom does not navigate real links; exercise the application's direct URL handler.
    window.history.pushState(null, "", destination.href);
    window.dispatchEvent(new PopStateEvent("popstate")); await flush(); await flush();

    // two class cards, collapsed: the instrument row shows but no class pupils
    const cards = () => Array.from(document.querySelectorAll<HTMLElement>(".gcard"));
    expect(cards().length).toBe(2);
    expect(document.querySelectorAll(".gcard.open").length).toBe(0);
    expect(document.body.textContent).not.toContain("Pupil Two");
    const head = cards()[0].querySelector<HTMLElement>(".gcard-head")!;
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(head.textContent).toContain("Kindergarten Group 1");
    expect(head.textContent).toContain("2 left");

    // open the first class: pupils and the class buttons appear, chevron flips
    head.click(); await flush();
    const openCard = document.querySelector<HTMLElement>(".gcard.open")!;
    expect(openCard.querySelector(".gcard-head")!.getAttribute("aria-expanded")).toBe("true");
    expect(document.body.textContent).toContain("Pupil Two");
    expect(openCard.textContent).toContain("Email all");
    expect(openCard.textContent).toContain("Class note");
    expect(openCard.textContent).toContain("2 children");
    expect(openCard.textContent).toContain("2 left");

    // stays open across an unrelated re-render (opening the Add a lesson sheet)
    byText("Add a lesson").click(); await flush();
    expect(document.querySelectorAll(".gcard.open").length).toBe(1);
    expect(document.body.textContent).toContain("Pupil Two");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await flush();

    // stays open across marking a pupil (the whole point: no lost place on a long day)
    const row = () => Array.from(document.querySelectorAll<HTMLElement>(".pupil[data-act=status]")).find((r) => r.textContent!.includes("Pupil Two"))!;
    row().click(); await flush();
    Array.from(document.querySelectorAll<HTMLElement>(".opt")).find((b) => b.textContent === "Present")!.click(); await flush(); await flush();
    expect(document.querySelectorAll(".gcard.open").length).toBe(1);
    expect(document.body.textContent).toContain("Pupil Two");
    expect(document.querySelector(".gcard.open .gcard-head")!.textContent).toContain("1 left");

    // the bottom chevron sits after the last pupil and collapses the class
    const fold = document.querySelector<HTMLElement>(".gcard-fold")!;
    expect(fold.previousElementSibling!.classList.contains("rrow")).toBe(true);
    fold.click(); await flush();
    expect(document.querySelectorAll(".gcard.open").length).toBe(0);
    expect(document.body.textContent).not.toContain("Pupil Two");

    // the head toggles too, and changing the date resets the folds
    (cards()[0].querySelector<HTMLElement>(".gcard-head"))!.click(); await flush();
    expect(document.querySelectorAll(".gcard.open").length).toBe(1);
    const other = Array.from(document.querySelectorAll<HTMLElement>(".dp")).find((b) => !b.classList.contains("on"))!;
    other.click(); await flush(); await flush();
    expect(document.querySelectorAll(".gcard.open").length).toBe(0);
  });
});
