import { describe, expect, it } from "vitest";

// minimal browser shims for node
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };
const sl = (id: string, teacherId: string, time: string, title: string, kind: "instrument" | "group", pupilId: string, group?: string) => ({ id, teacherId, date: "2026-12-12", time, title, kind, pupilId, ...(group ? { group } : {}) });
(globalThis as any).__CMS_DEMO__ = {
  teachers: [{ id: "t-a", name: "Piano Teacher", room: "1" }, { id: "t-b", name: "Class Teacher", room: "2" }],
  slots: [sl("s1", "t-a", "09:00 - 09:45", "Mia Test", "instrument", "p-mia"), sl("s2", "t-b", "10:15 - 11:00", "Mia Test", "group", "p-mia", "Kindergarten Group 1"), sl("s3", "t-b", "10:15 - 11:00", "Ned Test", "group", "p-ned", "Kindergarten Group 1")],
  accounts: [{ email: "fam@example.co.uk", password: "demo", session: { userId: "fam", role: "parent", name: "The Test Family", email: "fam@example.co.uk" } }],
  portal: { id: "p-mia", name: "Mia Test", time: "09:00 - 09:45", teacher: "Piano Teacher", what: "Piano" },
  families: { fam: ["p-mia", "p-ned"] },
};

describe("a family with individual and group lessons", () => {
  it("shows every lesson, with its own name, teacher and register", async () => {
    const { MockStore } = await import("./mockStore");
    const p = new MockStore("parents"); await p.signIn("fam@example.co.uk", "demo");
    const v = await p.portal();
    expect(v.children.map((c) => c.name)).toEqual(["Mia Test", "Ned Test"]);
    expect(v.nextLessons.map((n) => `${n.child}: ${n.what}`)).toEqual(["Mia Test: Piano", "Mia Test: Kindergarten Group 1", "Ned Test: Kindergarten Group 1"]);
    const tt = await p.timetable();
    expect(new Set(tt.lessons.filter((l) => l.childId === "p-mia").map((l) => l.what))).toEqual(new Set(["Piano", "Kindergarten Group 1"]));
    const reg = await p.register();
    expect(reg.map((r) => `${r.child}/${r.lesson}`)).toEqual(["Mia Test/Piano", "Mia Test/Kindergarten Group 1", "Ned Test/Kindergarten Group 1"]);
    expect(reg[1].rows.map((r) => r.status).join()).not.toBe(reg[2].rows.map((r) => r.status).join());
  });
});
