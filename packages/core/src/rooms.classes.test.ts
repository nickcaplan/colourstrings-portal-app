import { describe, expect, it, vi } from "vitest";

// minimal browser shims for node
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };

const D = "2026-12-12";
const demo = {
  teachers: [{ id: "t-a", name: "Rowan Mirevale", room: "Room 1" }, { id: "t-b", name: "Briar Flintmere", room: "Room 2" }, { id: "t-c", name: "Tarin Dovewell", room: "" }],
  slots: [
    { id: "a-1", teacherId: "t-a", date: D, time: "09:00 - 09:30", title: "Pupil One", kind: "instrument", pupilId: "p-1" },
    { id: "a-g1", teacherId: "t-a", date: D, time: "10:00 - 10:45", title: "Pupil One", kind: "group", pupilId: "p-1", group: "Kindergarten Group 1 (shared with Briar Flintmere)" },
    { id: "a-g2", teacherId: "t-a", date: D, time: "11:00 - 11:45", title: "Pupil Two", kind: "group", pupilId: "p-2", group: "Kindergarten Group 2" },
    { id: "c-g3", teacherId: "t-c", date: D, time: "09:00 - 09:45", title: "Pupil Three", kind: "group", pupilId: "p-3", group: "Kindergarten Group 3" },
    { id: "c-g4", teacherId: "t-c", date: D, time: "10:00 - 10:45", title: "Pupil Four", kind: "group", pupilId: "p-4", group: "Kindergarten Group 4" },
  ],
  accounts: [
    { email: "office@example.co.uk", password: "demo", session: { userId: "office-1", role: "office", name: "Office", email: "office@example.co.uk" } },
    { email: "teacher-rowan@example.test", password: "demo", session: { userId: "t-a", role: "teacher", name: "Rowan Mirevale", email: "teacher-rowan@example.test" } },
    { email: "fixture-tarin@example.test", password: "demo", session: { userId: "t-c", role: "teacher", name: "Tarin Dovewell", email: "fixture-tarin@example.test" } },
    { email: "par@example.co.uk", password: "demo", session: { userId: "par-x", role: "parent", name: "Parent", email: "par@example.co.uk" } },
  ],
  portal: { id: "p-1", name: "Pupil One", time: "09:00 - 09:30", teacher: "Rowan Mirevale", what: "Piano" },
  families: { "par-x": ["p-1"] },
};

describe("rooms for classes (data in the test-site shape)", () => {
  it("each lesson shows its own class room to the office, the teacher and the parent", async () => {
    vi.resetModules();
    (globalThis as { __CMS_DEMO__?: unknown }).__CMS_DEMO__ = demo;
    const { MockStore } = await import("./mockStore");
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const w = await o.rooms(D);
    // a class shared with another teacher lists both and keeps its own row; single-teacher KG groups sit in one team row per teacher
    expect(w.rows.map((r) => r.name)).toEqual(expect.arrayContaining(["Rowan Mirevale", "Kindergarten Group 1 (Rowan Mirevale, Briar Flintmere)", "Kindergarten Groups 2 (Rowan Mirevale)", "Kindergarten Groups 3 and 4 (Tarin Dovewell)"]));
    const team = w.rows.find((r) => r.teacherId === "kg:t-c")!;
    expect(team.kgChildOf).toBeUndefined();
    expect(w.rows.filter((r) => r.kgChildOf === "kg:t-c").map((r) => r.teacherId)).toEqual(["class:Kindergarten Group 3", "class:Kindergarten Group 4"]);
    expect(w.rows.find((r) => r.name === "Kindergarten Group 1 (Rowan Mirevale, Briar Flintmere)")!.kgChildOf).toBeUndefined();
    await o.setRooms(D, { "t-a": "Room 1", "class:Kindergarten Group 1": "Hall", "class:Kindergarten Group 2": "Studio", "class:Kindergarten Group 3": "Annex" });
    o.signOut();
    const t = new MockStore("staff"); await t.signIn("teacher-rowan@example.test", "demo");
    const row = (await t.teacherTimetable()).dates.find((x) => x.iso === D)!;
    expect(row.room.split(", ").sort()).toEqual(["Hall", "Room 1", "Studio"]);
    // the Home lesson-day card and the register header use the same per-lesson rooms as the timetable
    expect((await t.teacherDay(D)).room.split(", ").sort()).toEqual(["Hall", "Room 1", "Studio"]);
    t.signOut();
    // one set room and one TBC lesson: the day reads the set room, not "Usual room ..."
    const m = new MockStore("staff"); await m.signIn("fixture-tarin@example.test", "demo");
    const prow = (await m.teacherTimetable()).dates.find((x) => x.iso === D)!;
    expect(prow.room).toBe("Annex");
    expect(prow.roomKind).toBe("set");
    expect((await m.teacherDay(D)).room).toBe("Annex");
    m.signOut();
    // one room box per KG teacher team: setting the team room sets every group, a single group can override
    const o2 = new MockStore("staff"); await o2.signIn("office@example.co.uk", "demo");
    await o2.setRooms(D, { "kg:t-c": "Hall" });
    let rows = (await o2.rooms(D)).rows;
    expect(rows.find((r) => r.teacherId === "kg:t-c")!.room).toBe("Hall");
    const m2 = new MockStore("staff"); await m2.signIn("fixture-tarin@example.test", "demo");
    expect((await m2.teacherTimetable()).dates.find((x) => x.iso === D)!.room).toBe("Annex, Hall");
    expect((await m2.teacherDay(D)).room).toBe("Annex, Hall");
    m2.signOut();
    await o2.signIn("office@example.co.uk", "demo");
    await o2.setRooms(D, { "kg:t-c": "Hall", "class:Kindergarten Group 4": "Studio" });
    rows = (await o2.rooms(D)).rows;
    expect(rows.find((r) => r.teacherId === "kg:t-c")!.room).toBe("Hall");
    expect(rows.find((r) => r.teacherId === "class:Kindergarten Group 3")!.room).toBe("Annex");
    expect(rows.find((r) => r.teacherId === "class:Kindergarten Group 4")!.room).toBe("Studio");
    o2.signOut();
    t.signOut();
    const p = new MockStore("parents"); await p.signIn("par@example.co.uk", "demo");
    const lessons = (await p.timetable()).lessons.filter((l) => l.iso === D);
    expect(lessons.find((l) => /Kindergarten Group 1/.test(l.what))!.room).toBe("Hall");
    expect(lessons.find((l) => l.what === "Piano")!.room).toBe("Room 1");
    const home = await p.portal();
    expect(home.nextLessons.find((l) => /Kindergarten Group 1/.test(l.what))!.where).toContain("Hall");
  });

  it("changing the team room moves every group without an explicit override", async () => {
    vi.resetModules();
    mem.clear();
    (globalThis as { __CMS_DEMO__?: unknown }).__CMS_DEMO__ = demo;
    const { MockStore } = await import("./mockStore");
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    await o.setRooms(D, { "kg:t-c": "KG Hall A" });
    await o.setRooms(D, { "kg:t-c": "KG Hall B" });
    // one audit line per team save, not one per group
    const audit = (await o.overview()).audit.filter((a: { what: string }) => a.what.includes("set rooms"));
    expect(audit.map((a: { what: string }) => a.what)).toEqual([
      "set rooms for 12th Dec: Kindergarten Groups 3 and 4 (Tarin Dovewell) KG Hall B",
      "set rooms for 12th Dec: Kindergarten Groups 3 and 4 (Tarin Dovewell) KG Hall A",
    ]);
    const rows = (await o.rooms(D)).rows;
    expect(rows.find((r) => r.teacherId === "kg:t-c")!.room).toBe("KG Hall B");
    expect(rows.find((r) => r.teacherId === "class:Kindergarten Group 3")!.room).toBe("");
    expect(rows.find((r) => r.teacherId === "class:Kindergarten Group 4")!.room).toBe("");
    const m = new MockStore("staff"); await m.signIn("fixture-tarin@example.test", "demo");
    expect((await m.teacherDay(D)).room).toBe("KG Hall B");
    m.signOut();
    // an explicit group override survives the team change; a blank group box clears it
    await o.signIn("office@example.co.uk", "demo");
    await o.setRooms(D, { "kg:t-c": "KG Hall B", "class:Kindergarten Group 3": "Annex" });
    await o.setRooms(D, { "kg:t-c": "KG Hall C" });
    expect((await o.rooms(D)).rows.find((r) => r.teacherId === "class:Kindergarten Group 3")!.room).toBe("Annex");
    const m2 = new MockStore("staff"); await m2.signIn("fixture-tarin@example.test", "demo");
    expect((await m2.teacherDay(D)).room.split(", ").sort()).toEqual(["Annex", "KG Hall C"]);
    m2.signOut();
    await o.signIn("office@example.co.uk", "demo");
    await o.setRooms(D, { "class:Kindergarten Group 3": "" });
    expect((await o.rooms(D)).rows.find((r) => r.teacherId === "class:Kindergarten Group 3")!.room).toBe("");
    const m3 = new MockStore("staff"); await m3.signIn("fixture-tarin@example.test", "demo");
    expect((await m3.teacherDay(D)).room).toBe("KG Hall C");
  });
});
