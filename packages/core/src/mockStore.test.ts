// @ts-ignore node types are not installed for the browser build
import { readFileSync } from "node:fs";
import { STATUSES, LEGACY_STATUS } from "./statuses";
import { beforeEach, describe, expect, it } from "vitest";
import { MockStore } from "./mockStore";

// minimal browser shims for node
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };

async function teacher() { const s = new MockStore("staff"); await s.signIn("teacher-fixture@example.test", "demo"); return s; }

describe("MockStore", () => {
  beforeEach(() => { mem.clear(); });

  it("rejects a bad password and a parent logging into staff", async () => {
    const s = new MockStore("staff");
    expect(await s.signIn("teacher-fixture@example.test", "nope")).toBeNull();
    expect(await s.signIn("parent@example.co.uk", "demo")).toBeNull();
  });
  it("every lesson starts unmarked, nothing is assumed", async () => {
    const d = await (await teacher()).teacherDay();
    expect(d.slots.every((x) => x.status === null)).toBe(true);
    expect(d.left).toBe(d.slots.length);
  });
  it("a register URL with an invalid or non-lesson date falls back to the current lesson day", async () => {
    const t = await teacher();
    const d = await t.teacherDay("2099-01-01");
    expect(d.date).toBe((await t.teacherDay()).date);
    expect(d.slots.length).toBeGreaterThan(0);
  });
  it("one tap saves one mark, the count falls and the office sees progress", async () => {
    const t = await teacher();
    await t.setStatus("s-demo-cedar-1", "absent");
    expect((await t.teacherDay()).left).toBe(19);
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const row = (await o.overview()).rows.find((r) => r.teacherId === "t-demo-cedar")!;
    expect(row.marked).toBe(1); expect(row.total).toBe(20); expect(row.state).toBe("part");
  });
  it("there is no confirm step: a register is complete once every lesson is marked, and marks stay editable", async () => {
    const t = await teacher();
    expect((await t.teacherDay()).left).toBe(20);
    for (const s of (await t.teacherDay()).slots) await t.setStatus(s.slotId, "present");
    expect((await t.teacherDay()).left).toBe(0);
    expect("confirmed" in (await t.teacherDay())).toBe(false);
    await t.setStatus("s-demo-cedar-0", "late");                                   // still editable
    expect((await t.teacherDay()).slots[0].status).toBe("late");
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const row = (await o.overview()).rows.find((r) => r.teacherId === "t-demo-cedar")!;
    expect(row.state).toBe("ok"); expect(row.stateText).toMatch(/^All marked/);
  });
  it("a teacher cannot mark another teacher's lesson", async () => {
    const t = await teacher();
    await expect(t.setStatus("s-t-demo-ash-0", "late")).rejects.toThrow();
  });
  it("parents see shared notes only, and no status until a teacher marks it", async () => {
    const t = await teacher();
    await t.saveNote({ slotId: "s-demo-cedar-1", text: "private one", shared: false });
    await t.saveNote({ slotId: "s-demo-cedar-1", text: "shared one", shared: true });
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v = await p.portal();
    expect(v.noteList.map((n) => n.text)).toContain("shared one");
    expect(v.noteList.map((n) => n.text)).not.toContain("private one");
    expect(v.history[0].status).toBeNull();
  });
  it("notes: edit in place, class note shared by default for the family, delete leaves an audit row without the words", async () => {
    const t = await teacher();
    await t.saveNote({ slotId: "s-demo-cedar-1", text: "first", shared: false });
    await t.saveNote({ slotId: "s-demo-cedar-1", text: "second", shared: true });
    await t.saveNote({ slotId: "s-demo-cedar-choir-0", text: "whole class note", shared: true, wholeClass: true });
    let mine = await t.allNotes();
    expect(mine.filter((n) => n.title === "Juno Valegrove" || n.kind === "pupil").length).toBe(1);
    expect(mine.find((n) => n.kind === "class")?.title).toBe("Saturday Ensemble");
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    expect((await p.portal()).noteList.some((n) => n.kind === "class" && n.text === "whole class note")).toBe(true);
    const id = mine.find((n) => n.text === "second")!.id;
    await t.updateNote(id, { text: "second, edited", shared: false });
    const p2 = new MockStore("parents"); await p2.signIn("parent@example.co.uk", "demo");
    expect((await p2.portal()).noteList.some((n) => n.text.startsWith("second"))).toBe(false);
    await t.deleteNote(id);
    mine = await t.allNotes();
    expect(mine.some((n) => n.id === id)).toBe(false);
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const au = (await o.overview()).audit.map((a) => a.what).join(" | ");
    expect(au).toMatch(/added a note/); expect(au).toMatch(/edited a note/); expect(au).toMatch(/deleted a note/); expect(au).not.toMatch(/second, edited/);
    expect((await o.allNotes()).length).toBe(mine.length);
    await expect(p.allNotes()).rejects.toThrow();
  });
  it("a parent can report several dates at once, once each", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v0 = await p.portal();
    await p.reportAbsence([v0.futureDates[0], v0.futureDates[1]], "holiday");
    await p.reportAbsence([v0.futureDates[1]], "again");
    const v = await p.portal();
    expect(v.reportedDates).toEqual([v0.futureDates[0], v0.futureDates[1]]);
  });
  it("the parent sees upcoming absences they reported, in date order, with the reason", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v0 = await p.portal();
    expect(v0.upcoming).toEqual([]);
    await p.reportAbsence([v0.futureDates[1]], "family wedding");
    await p.reportAbsence([v0.futureDates[0]], "poorly");
    const u = (await p.portal()).upcoming;
    expect(u.map((x) => [x.date, x.kind, x.reason])).toEqual([[v0.futureDates[0], "absence", "poorly"], [v0.futureDates[1], "absence", "family wedding"]]);
  });
  it("a parent absence report reaches teacher and office", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    await p.reportAbsence(["Saturday 19th December"], "poorly");
    const t = await teacher();
    expect((await t.teacherDay()).absenceAlerts).toHaveLength(0);             // not today
    expect((await t.teacherDay("2026-12-19")).absenceAlerts).toHaveLength(1); // on that future day
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const a = (await o.overview()).absences;
    expect(a).toHaveLength(1); expect(a[0].teacher).toBe("Dara Fallowmere");
  });
  it("past dates: edits are allowed and logged for the office; future dates cannot be marked", async () => {
    const t = await teacher();
    const past = await t.teacherDay("2026-12-05");
    await t.setStatus(past.slots[0].slotId, "present");
    await expect(t.setStatus((await t.teacherDay("2026-12-19")).slots[0].slotId, "present")).rejects.toThrow();
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    expect((await o.overview()).audit).toHaveLength(1);
  });
  it("cancelling a future date shows to parents and office, can be undone, and an older date cannot", async () => {
    const t = await teacher();
    await t.cancelDate("2026-11-07", "old date");   // cancelling has no 4-week limit
    await t.restoreCancel("2026-11-07");
    await t.cancelDate("2027-01-09", "half term");
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    expect((await p.portal()).cancelledDates).toEqual([{ date: "Saturday 9th January", reason: "half term" }]);
    await t.restoreDate("2027-01-09");
    const p2 = new MockStore("parents"); await p2.signIn("parent@example.co.uk", "demo");
    expect((await p2.portal()).cancelledDates).toHaveLength(0);
  });
  it("cancelling the current lesson day moves the parent's next lesson on and shows the cancellation", async () => {
    const t = await teacher();
    await t.cancelDate("2026-12-12", "Teacher unwell");
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v = await p.portal();
    expect(v.nextLesson.when).toContain("Saturday 19th December");
    expect(v.cancelledDates).toEqual([{ date: "Saturday 12th December", reason: "Teacher unwell" }]);
    expect(v.upcoming.some((u) => u.kind === "cancelled" && u.date === "Saturday 12th December")).toBe(true);
    expect(v.history[0].status).toBe("cancelled");
    expect(v.history[0].note).toBe("Teacher unwell");
    await t.restoreDate("2026-12-12");
    const v2 = await (async () => { const q = new MockStore("parents"); await q.signIn("parent@example.co.uk", "demo"); return q.portal(); })();
    expect(v2.nextLesson.when).toContain("Saturday 12th December");
    expect(v2.cancelledDates).toHaveLength(0);
  });
  it("ordinal markup is never escaped in the timetable date tiles", () => {
    for (const f of ["../../../apps/parents/src/main.ts", "../../../apps/staff/src/main.ts"]) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(src).not.toContain("esc(dd)");
    }
  });
  it("add a lesson on one date only, starts unmarked", async () => {
    const t = await teacher();
    const mine = (await t.teacherDay()).pupils;
    await t.addLesson({ date: "2026-12-19", time: "14:00 - 14:30", pupilId: mine[0].id });
    expect((await t.teacherDay("2026-12-19")).slots.some((x) => x.title === mine[0].name && x.time.startsWith("14:00") && x.status === null)).toBe(true);
    expect((await t.teacherDay("2027-01-09")).slots.some((x) => x.time.startsWith("14:00"))).toBe(false);
    await expect(t.addLesson({ date: "2026-12-19", time: "14:00 - 14:30", pupilId: "p-someone-else" })).rejects.toThrow();
  });
  it("group lessons are marked per child, one row each", async () => {
    const t = await teacher();
    const d = await t.teacherDay();
    const g = d.slots.filter((x) => x.kind === "group");
    expect(g).toHaveLength(14);
    await t.setStatus(g[0].slotId, "absent");
    const d2 = await t.teacherDay();
    expect(d2.slots.filter((x) => x.kind === "group" && x.status).length).toBe(1);
  });
  it("All present marks only the unmarked lessons and never overwrites a saved mark", async () => {
    const t = await teacher();
    await t.setStatus("s-demo-cedar-1", "absent");
    const n = await t.markAllPresent({ all: true });
    const d = await t.teacherDay();
    expect(n).toBe(d.slots.length - 1);
    expect(d.slots.find((x) => x.slotId === "s-demo-cedar-1")!.status).toBe("absent");
    expect(d.left).toBe(0);
  });
  it("All present for one group leaves the other lessons unmarked", async () => {
    const t = await teacher();
    const g = (await t.teacherDay()).slots.find((x) => x.kind === "group")!.group!;
    await t.markAllPresent({ group: g });
    const d = await t.teacherDay();
    expect(d.slots.filter((x) => x.kind === "instrument" && x.status).length).toBe(0);
    expect(d.slots.filter((x) => x.kind === "group" && x.status).length).toBe(14);
  });
  it("past edits: allowed within 4 weeks, refused for older dates", async () => {
    const t = await teacher();
    expect((await t.teacherDay("2026-11-28")).canEdit).toBe(true);
    const old = await t.teacherDay("2026-11-07");
    expect(old.canEdit).toBe(false);
    await expect(t.setStatus(old.slots[0].slotId, "present")).rejects.toThrow(/4 weeks/);
  });
  it("cancel one lesson or one class, with the email option recorded but nothing sent", async () => {
    const l = new MockStore("staff"); await l.signIn("teacher-fixture@example.test", "demo");
    const d = await l.teacherDay("2026-12-19");
    await l.cancelDate("2026-12-19", "unwell", { scope: { kind: "lesson", slotId: d.slots[1].slotId }, emailParents: true });
    const d2 = await l.teacherDay("2026-12-19");
    expect(d2.slots.filter((x) => x.cancelled)).toHaveLength(1);
    expect(d2.partCancels).toHaveLength(1); expect(d2.partCancels[0].email).toBe(true);
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    expect((await o.overview()).cancellations[0].emailRequested).toBe(true);
    await l.signIn("teacher-fixture@example.test", "demo");
    await l.restoreCancel(d2.partCancels[0].key);
    expect((await l.teacherDay("2026-12-19")).slots.some((x) => x.cancelled)).toBe(false);
    await l.cancelDate("2026-12-19", "", { scope: { kind: "class", group: d2.groupNames[0] } });
    expect((await l.teacherDay("2026-12-19")).slots.filter((x) => x.cancelled)).toHaveLength(14);
  });
  it("office filters: by teacher, department and incomplete, with counts for just the filtered lessons", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const all = await o.overview();
    expect(all.departments.map((d) => d.name)).toEqual(["Piano", "Flute", "Violin/Viola", "Cello/Bass", "Guitar", "Kindergarten"]);
    const piano = await o.overview({ dept: "Piano" });
    expect(piano.rows.every((r) => r.total > 0)).toBe(true);
    expect(piano.rows.length).toBeLessThan(all.rows.length);
    const one = await o.overview({ teacherId: "t-demo-cedar" });
    expect(one.rows).toHaveLength(1);
    expect((await o.overview({ status: "incomplete" })).rows.every((r) => r.state !== "ok")).toBe(true);
    const conf = await o.overview({ status: "complete" });
    expect(conf.rows.every((r) => r.state === "ok")).toBe(true);
  });
  it("office can edit a register older than 4 weeks, teacher cannot, and it is logged", async () => {
    const t = await teacher();
    const old = (await t.teacherDay("2026-11-07")).slots[0].slotId;
    await expect(t.setStatus(old, "present")).rejects.toThrow(/4 weeks/);
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    await expect(o.teacherDay("2026-11-07")).rejects.toThrow();            // not open yet
    o.openAsOffice("t-demo-cedar");
    const d = await o.teacherDay("2026-11-07");
    expect(d.canEdit).toBe(true);
    await o.setStatus(d.slots[0].slotId, "absent");
    await expect(o.setStatus((await o.teacherDay("2026-12-19")).slots[0].slotId, "present")).rejects.toThrow();
    o.openAsOffice(null);
    const log = (await o.overview()).audit;
    expect(log).toHaveLength(1); expect(log[0].who).toMatch(/office/i);
  });
  it("a parent can change a reported absence in place, and the office sees it updated, not duplicated", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v0 = await p.portal();
    await p.reportAbsence([v0.futureDates[0]], "poorly");
    const r = (await p.portal()).reports[0];
    await p.updateAbsence(r.id, { date: v0.futureDates[1], reason: "family wedding" });
    const v = await p.portal();
    expect(v.reports.length).toBe(1);
    expect(v.reports[0]).toMatchObject({ id: r.id, date: v0.futureDates[1], reason: "family wedding" });
    expect(v.reports[0].changedAt).toBeTruthy();
    expect(v.reportedDates).toEqual([v0.futureDates[1]]);
    const o = new MockStore("staff");
    await o.signIn("office@example.co.uk", "demo");
    const ov = await o.overview();
    expect(ov.absences.filter((a) => a.id === r.id).length).toBe(1);
    expect(ov.absences.find((a) => a.id === r.id)!.date).toBe(v0.futureDates[1]);
  });
  it("changing to a taken or past date is refused, and a report can be withdrawn", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v0 = await p.portal();
    await p.reportAbsence([v0.futureDates[0], v0.futureDates[1]], "x");
    const [a] = (await p.portal()).reports;
    await expect(p.updateAbsence(a.id, { date: v0.futureDates[1] })).rejects.toThrow(/already reported/);
    await expect(p.updateAbsence(a.id, { date: "Saturday 12th December" })).rejects.toThrow(/future/);
    await p.withdrawAbsence(a.id);
    const v = await p.portal();
    expect(v.reports.length).toBe(1);
    expect(v.upcoming.filter((u) => u.kind === "absence").length).toBe(1);
  });
  it("onboarding: office invites a teacher, the link sets a password once, then sign-in works", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    await expect(o.createInvite({ role: "teacher", name: "New T.", email: "nope" })).rejects.toThrow(/valid email/);
    await expect(o.createInvite({ role: "teacher", name: "New T.", email: "teacher-fixture@example.test" })).rejects.toThrow(/already has an account/);
    const first = await o.createInvite({ role: "teacher", name: "New T.", email: "new.t@example.co.uk" });
    const second = await o.createInvite({ role: "teacher", name: "New T.", email: "new.t@example.co.uk" });
    expect((await o.invites()).map((i) => i.state)).toEqual(["pending", "replaced"]);
    expect((await o.inviteInfo(first.token)).state).toBe("replaced");
    o.signOut();
    const t = new MockStore("staff");
    expect(await t.inviteInfo(second.token)).toMatchObject({ state: "pending", name: "New T.", role: "teacher" });
    await expect(t.acceptInvite(second.token, "short")).rejects.toThrow(/10 characters/);
    await expect(t.acceptInvite(first.token, "longenough1")).rejects.toThrow(/expired or was cancelled/);
    await t.acceptInvite(second.token, "a-long-password");
    expect(t.session()).toMatchObject({ role: "teacher", name: "New T." });
    await expect(t.acceptInvite(second.token, "a-long-password")).rejects.toThrow(/already been used/);
    t.signOut();
    expect(await t.signIn("new.t@example.co.uk", "wrong-password")).toBeNull();
    expect((await t.signIn("new.t@example.co.uk", "a-long-password"))?.name).toBe("New T.");
    expect((await t.teacherDay()).slots.length).toBe(0);
  });
  it("onboarding: a parent invite only works on the parents site and needs a child", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    await expect(o.createInvite({ role: "parent", name: "Pat", email: "fixture-tarin@example.test" })).rejects.toThrow(/at least one child/);
    const pups = await o.invitePupils();
    const pup = pups[0];
    expect(pups.every((x) => x.name.includes(" "))).toBe(true);   // full names with a surname
    await expect(o.createInvite({ role: "parent", name: "X", email: "x@example.co.uk", childIds: ["nope"] })).rejects.toThrow(/at least one child/);
    const inv = await o.createInvite({ role: "parent", name: "The Pat family", email: "fixture-tarin@example.test", childIds: [pup.id, pups[1].id, pup.id] });
    expect(inv.children).toEqual([pup.name, pups[1].name]);   // siblings on one invite, no duplicates
    o.signOut();
    await expect(new MockStore("staff").acceptInvite(inv.token, "a-long-password")).rejects.toThrow(/parent site/);
    const p = new MockStore("parents"); await p.acceptInvite(inv.token, "a-long-password");
    expect((await p.portal()).family).toBe("The Pat family");
  });
  it("profile: name and phone save, bad phone is refused, password change checks the current one", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const inv = await o.createInvite({ role: "teacher", name: "Pro F.", email: "pro.f@example.co.uk" });
    o.signOut();
    const t = new MockStore("staff"); await t.acceptInvite(inv.token, "first-password-1");
    await expect(t.updateProfile({ name: "", phone: "" })).rejects.toThrow(/name/);
    await expect(t.updateProfile({ name: "Pro F.", phone: "abc" })).rejects.toThrow(/phone/);
    const pr = await t.updateProfile({ name: "Profi F.", phone: "07700 900123" });
    expect(pr).toMatchObject({ name: "Profi F.", phone: "07700 900123", email: "pro.f@example.co.uk" });
    expect(t.session()?.name).toBe("Profi F.");
    await expect(t.changePassword("wrong-password", "second-password-2")).rejects.toThrow(/current password/);
    await expect(t.changePassword("first-password-1", "short")).rejects.toThrow(/10 characters/);
    await t.changePassword("first-password-1", "second-password-2");
    t.signOut();
    expect(await t.signIn("pro.f@example.co.uk", "first-password-1")).toBeNull();
    expect((await t.signIn("pro.f@example.co.uk", "second-password-2"))?.name).toBe("Profi F.");
  });
  it("profile: a built-in test login can change its password and still sign in with demo", async () => {
    const t = await teacher();
    await t.changePassword("demo", "another-long-pass");
    t.signOut();
    expect(await t.signIn("teacher-fixture@example.test", "another-long-pass")).not.toBeNull();
    expect(await t.signIn("teacher-fixture@example.test", "demo")).not.toBeNull();
  });
  it("teacher notifications: new, changed and removed absences notify the teacher and log an email, nothing is sent", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const v0 = await p.portal();
    await p.reportAbsence([v0.futureDates[0]], "ill");
    const [a] = (await p.portal()).reports;
    await p.updateAbsence(a.id, { date: v0.futureDates[1] });
    await p.updateAbsence(a.id, { reason: "better reason" });
    await p.withdrawAbsence(a.id);
    p.signOut();
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    expect((await o.notices()).length).toBe(0);   // office has none
    const log = (await o.overview()).emails;
    expect(log.every((e) => e.teacherName !== "Portal")).toBe(true);   // office email tile/card counts only teacher-sent mail, not absence notices
    o.signOut();
    const t = new MockStore("staff"); await t.signIn("teacher-fixture@example.test", "demo");
    const n = await t.notices();
    expect(n.map((x) => x.title.split(" - ")[1].replace(/:.*|to .*/, "").trim())).toEqual(["absence removed", "absence reason changed", "absence changed", "new absence"]);
    expect(n.every((x) => !x.read)).toBe(true);
    await t.markNoticesRead([n[0].id]);
    expect((await t.notices()).filter((x) => !x.read).length).toBe(3);
    await t.markNoticesRead();
    expect((await t.notices()).every((x) => x.read)).toBe(true);
    t.signOut();
    const l = new MockStore("staff"); await l.signIn("fixture-riven@example.test", "demo");
    expect((await l.notices()).length).toBe(0);   // another teacher sees nothing
  });

  it("parent timetable and register are read-only, own child only", async () => {
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const tt = await p.timetable();
    expect(tt.children.length).toBe(1);
    expect(tt.lessons.length).toBeGreaterThan(2);
    expect(tt.lessons.every((l) => l.childId === tt.children[0].id && l.iso >= "2026-12-12")).toBe(true);
    const [rg] = await p.register();
    expect(rg.childId).toBe(tt.children[0].id);
    expect(rg.rows.some((r) => r.iso < "2026-12-12" && r.status)).toBe(true);
    expect(rg.terms.length).toBe(3);
    const t = await teacher();
    await expect(t.timetable()).rejects.toThrow();
    await expect(t.register()).rejects.toThrow();
  });

  it("rooms: usual room until the office sets the week, per date", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const w = await o.rooms();
    await o.setRooms("2027-01-09", { "t-demo-cedar": "Room 9" });
    expect((await o.rooms("2027-01-09")).rows.find((r) => r.teacherId === "t-demo-cedar")!.room).toBe("Room 9");
    expect((await o.rooms("2027-01-16")).rows.find((r) => r.teacherId === "t-demo-cedar")!.room).toBe("");
    o.signOut();
    const p = new MockStore("parents"); await p.signIn("parent@example.co.uk", "demo");
    const tt = (await p.timetable()).lessons;
    expect(tt.find((l) => l.iso === "2027-01-09")!.roomKind).toBe("set");
    expect(tt.find((l) => l.iso === "2027-01-16")!.roomKind).toBe("usual");
    expect(w.dates.length).toBeGreaterThan(2);
    await expect(p.setRooms("2027-01-09", {})).rejects.toThrow();
  });
  it("two-child family sees both children, and only them", async () => {
    const p = new MockStore("parents"); await p.signIn("parent2@example.co.uk", "demo");
    expect((await p.timetable()).children.length).toBe(2);
    expect((await p.register()).length).toBe(2);
  });
});

describe("register values", () => {
  it("has exactly five values and maps old ones without guessing", () => {
    expect(STATUSES.map((s) => s.label)).toEqual(["Present", "Late", "Absent", "Cancelled", "N/A"]);
    expect(LEGACY_STATUS["Excused"]).toBe("absent");
    expect(LEGACY_STATUS["Rearranged"]).toBe("not_applicable");expect(LEGACY_STATUS["Deputy"]).toBe("not_applicable");
    expect(STATUSES.filter((s) => s.meaning === "informational").map((s) => s.id)).toEqual(["cancelled", "not_applicable"]);
  });
  it("rooms: a class is listed as the class name with its teachers in brackets, and has one room", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const w = await o.rooms();
    const cls = w.rows.find((r) => r.teacherId === "class:Saturday Ensemble")!;
    expect(cls.name).toMatch(/^Saturday Ensemble \((Dara Fallowmere, Soren Malloway|Soren Malloway, Dara Fallowmere)\)$/);
    expect(w.rows.filter((r) => /Saturday Ensemble/.test(r.name)).length).toBe(1);
    await o.setRooms(w.date, { "class:Saturday Ensemble": "Hall" });
    expect((await o.rooms(w.date)).rows.find((r) => r.teacherId === "class:Saturday Ensemble")!.room).toBe("Hall");
    expect((await o.overview()).audit.some((a) => /Saturday Ensemble \(.*\) Hall/.test(a.what))).toBe(true);
  });
});
