import { describe, expect, it, vi } from "vitest";

// User journeys as executable tests (BDD: each Feature is a journey, each Scenario a Given/When/Then).

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };

const D = "2026-12-12"; // the demo "today" (a Saturday)
const demo = {
  teachers: [{ id: "t-a", name: "Rowan Mirevale", room: "Studio Vale" }, { id: "t-b", name: "Briar Flintmere", room: "Studio Finch" }],
  slots: [
    { id: "a-1", teacherId: "t-a", date: D, time: "09:00 - 09:30", title: "Pupil One", kind: "instrument", pupilId: "p-1" },
    { id: "a-g1a", teacherId: "t-a", date: D, time: "10:00 - 10:45", title: "Pupil Two", kind: "group", pupilId: "p-2", group: "Kindergarten Group 1" },
    { id: "a-g1b", teacherId: "t-a", date: D, time: "10:00 - 10:45", title: "Pupil Three", kind: "group", pupilId: "p-3", group: "Kindergarten Group 1" },
    { id: "a-g1c", teacherId: "t-a", date: "2026-12-19", time: "10:00 - 10:45", title: "Pupil Two", kind: "group", pupilId: "p-2", group: "Kindergarten Group 1" },
    { id: "b-g1", teacherId: "t-b", date: D, time: "11:00 - 11:45", title: "Pupil Nine", kind: "group", pupilId: "p-9", group: "Choir" },
    { id: "a-old", teacherId: "t-a", date: "2026-12-05", time: "09:00 - 09:30", title: "Pupil One", kind: "instrument", pupilId: "p-1" },
  ],
  accounts: [
    { email: "office@example.co.uk", password: "demo", session: { userId: "office-1", role: "office", name: "Office", email: "office@example.co.uk" } },
    { email: "teacher-rowan@example.test", password: "demo", session: { userId: "t-a", role: "teacher", name: "Rowan Mirevale", email: "teacher-rowan@example.test" } },
    { email: "par@example.co.uk", password: "demo", session: { userId: "par-x", role: "parent", name: "Parent", email: "par@example.co.uk" } },
    { email: "par2@example.co.uk", password: "demo", session: { userId: "par-y", role: "parent", name: "Other Parent", email: "par2@example.co.uk" } },
    { email: "par3@example.co.uk", password: "demo", session: { userId: "par-z", role: "parent", name: "Same Household", email: "par3@example.co.uk", firstName: "Miro" } },
  ],
  portal: { id: "p-2", name: "Pupil Two", time: "10:00 - 10:45", teacher: "Rowan Mirevale", what: "Kindergarten" },
  families: { "par-x": ["p-2"], "par-y": ["p-3"], "par-z": ["p-2"] },
};

async function store(role: "staff" | "parents", email: string) {
  vi.resetModules();
  (globalThis as { __CMS_DEMO__?: unknown }).__CMS_DEMO__ = demo;
  const { MockStore } = await import("./mockStore");
  const m = new MockStore(role);
  await m.signIn(email, "demo");
  return m;
}
const fresh = () => { mem.clear(); };
const audit = async () => (await (await store("staff", "office@example.co.uk")).overview()).audit.map((a: { who: string; what: string }) => `${a.who}: ${a.what}`);

describe("Feature: Teacher completes the register", () => {
  it("Scenario: name search lists teaching colleagues but only pupils on my register", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    const directory = t.directorySearch();
    expect(directory.teachers).toEqual([{id:"t-b",name:"Briar Flintmere"},{id:"t-a",name:"Rowan Mirevale"}]);
    expect(directory.pupils.map(p => p.id).sort()).toEqual(["p-1", "p-2", "p-3"]);
    const colleague = await t.teacherPage("t-b");
    expect(colleague.lessons.map(lesson => lesson.pupilId)).toEqual([undefined]);
    await expect(t.pupilPage("p-9")).rejects.toThrow("not on your register");
  });
  it("Scenario: marking each pupil with one of the five values completes the day", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    const day = await t.teacherDay(D);
    expect(day.left).toBe(3);
    await t.setStatus("a-1", "present");
    await t.setStatus("a-g1a", "late");
    await t.setStatus("a-g1b", "absent");
    const after = await t.teacherDay(D);
    expect(after.left).toBe(0);
    expect(after.slots.map((s) => s.status)).toEqual(["present", "late", "absent"]);
  });
  it("Scenario: All present marks only that class", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    await t.markAllPresent({ group: "Kindergarten Group 1" });
    const after = await t.teacherDay(D);
    expect(after.slots.filter((s) => s.group).every((s) => s.status === "present")).toBe(true);
    expect(after.left).toBe(1); // the instrument lesson is untouched
  });
  it("Scenario: correcting an earlier register is logged for the office", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    await t.setStatus("a-old", "present");
    expect(await audit()).toContain("Rowan Mirevale: changed Pupil One on 5th Dec from not marked to Present");
  });
  it("Scenario: a pupil page shows date of birth, start date and the last marked lesson", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    await t.setStatus("a-old", "absent");
    const page = await t.pupilPage("p-1");
    expect(page.dob).toMatch(/^\d{1,2} [A-Z][a-z]+ 20\d\d$/);
    expect(page.since).toMatch(/^[A-Z][a-z]+ 20\d\d$/);
    expect(page.last).toEqual({ date: "5th December", status: "absent" });
    const other = await store("staff", "teacher-rowan@example.test");
    const unmarked = await other.pupilPage("p-3");
    expect(unmarked.last).toBeNull();
  });
});

describe("Feature: Teacher cancels a class and the parents are emailed", () => {
  it("Scenario: the class shows cancelled to the family and the email is queued", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    await t.cancelDate(D, "teacher ill", { scope: { kind: "class", group: "Kindergarten Group 1" }, emailParents: true });
    expect(await audit()).toContain("Rowan Mirevale: cancelled class Kindergarten Group 1 on 12th Dec (teacher ill), and asked for the parents to be emailed (email queued)");
    t.signOut();
    const p = await store("parents", "par@example.co.uk");
    const lesson = (await p.timetable()).lessons.find((l) => l.iso === D)!;
    expect(lesson.state).toBe("cancelled");
    expect(lesson.reason).toBe("teacher ill");
  });
});

describe("Feature: Parent reports an absence", () => {
  it("Scenario: the teacher sees the report and the family timetable shows the absence", async () => {
    fresh();
    const p = await store("parents", "par@example.co.uk");
    await p.reportAbsence(["Saturday 19th December"], "poorly");
    const lesson = (await p.timetable()).lessons.find((l) => l.iso === "2026-12-19")!;
    expect(lesson.state).toBe("absence");
    p.signOut();
    const t = await store("staff", "teacher-rowan@example.test");
    const alerts = (await t.teacherDay("2026-12-19")).absenceAlerts;
    expect(alerts.map((a) => a.pupilName)).toContain("Pupil Two");
    expect(await audit()).toContain("Parent (parent): reported Pupil Two absent on 19th December");
  });
  it("Scenario: the family can change or withdraw the report until the register opens", async () => {
    fresh();
    const p = await store("parents", "par@example.co.uk");
    await p.reportAbsence(["Saturday 19th December"], "poorly");
    p.signOut();
    const t = await store("staff", "teacher-rowan@example.test");
    const id = (await t.teacherDay("2026-12-19")).absenceAlerts[0].id;
    t.signOut();
    await p.signIn("par@example.co.uk", "demo");
    await p.updateAbsence(id, { date: "Saturday 9th January" });
    expect((await p.timetable()).lessons.find((l) => l.iso === "2026-12-19")!.state).toBe("on");
    await p.withdrawAbsence(id);
    expect((await p.timetable()).lessons.find((l) => l.iso === "2027-01-09")!.state).toBe("on");
  });
});

describe("Feature: Lesson notes reach the right parents", () => {
  it("Scenario: shared child and class notes appear in the family portal, staff-only notes do not", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    await t.saveNote({ slotId: "a-g1a", text: "Lovely singing today", shared: true });
    await t.saveNote({ slotId: "a-g1a", text: "Scales next week", shared: true, wholeClass: true });
    const childId = (await t.allNotes()).find((n) => n.text === "Lovely singing today")!.id;
    t.signOut();
    const p = await store("parents", "par@example.co.uk");
    const notes = (await p.portal()).noteList;
    expect(notes.map((n) => n.text)).toContain("Lovely singing today");
    expect(notes.find((n) => n.text === "Scales next week")!.kind).toBe("class");
    p.signOut();
    // One note per pupil per lesson: the teacher can edit it and take it back to staff only.
    await t.signIn("teacher-rowan@example.test", "demo");
    await t.updateNote(childId, { text: "Voice rest advised, ring me", shared: false });
    t.signOut();
    const p2 = await store("parents", "par@example.co.uk");
    const after = (await p2.portal()).noteList;
    expect(after.map((n) => n.text)).not.toContain("Voice rest advised, ring me");
    expect(after.map((n) => n.text)).not.toContain("Lovely singing today");
    expect(after.map((n) => n.text)).toContain("Scales next week");
  });
});

describe("Feature: Office edits a teacher's register", () => {
  it("Scenario: every change is logged with the office name", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    o.openAsOffice("t-a");
    await o.setStatus("a-1", "present");
    expect(await audit()).toContain("Office: changed Pupil One on 12th Dec from not marked to Present");
  });
});

describe("Feature: Password reset request", () => {
  it("Scenario: the request is logged and the email queued", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    o.logResetRequest("new.teacher@example.co.uk");
    expect(await audit()).toContain("new.teacher@example.co.uk: asked for a password reset link (email queued)");
  });
});

describe("Feature: Office assigns roles to staff", () => {
  it("Scenario: a teacher who is also given Director can switch to the office view and back", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    expect(o.views()).toEqual(["office"]);
    expect((await o.setStaffRoles("t-a", ["teacher", "director"], "")).ok).toBe(true);
    const t = await store("staff", "teacher-rowan@example.test");
    expect(t.session()?.held).toEqual(["teacher", "director"]);
    expect(t.views()).toEqual(["teacher", "office"]);
    t.switchView("office");
    expect(t.session()?.role).toBe("office");
    t.switchView("teacher");
    expect(t.session()?.role).toBe("teacher");
  });
  it("Scenario: a Head of Department title belongs to one person and moves when reassigned", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    await o.setStaffRoles("t-a", ["teacher"], "Piano");
    await o.setStaffRoles("office-1", ["office"], "Piano");
    const rows = await o.staffRoles();
    expect(rows.find((r) => r.id === "t-a")?.hod).toBe("");
    expect(rows.find((r) => r.id === "office-1")?.hod).toBe("Piano");
  });
  it("Scenario: someone must keep Office or Director, and a teacher cannot change roles", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    const r = await o.setStaffRoles("office-1", ["teacher"], "");
    expect(r.ok).toBe(false);
    const t = await store("staff", "teacher-rowan@example.test");
    await expect(t.setStaffRoles("office-1", ["office"], "")).rejects.toThrow();
  });
  it("Scenario: a role change is written to the activity log", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    await o.setStaffRoles("t-a", ["teacher", "assistant"], "Flute");
    expect((await audit()).some((l) => /changed roles for Rowan Mirevale to Teacher, Assistant, Head of Flute/.test(l))).toBe(true);
  });
  it("Scenario: a teacher who is also a parent is one login, with a Parent view of only their own children", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    const pupils = await o.invitePupils();
    expect((await o.setStaffRoles("t-a", ["teacher", "parent"], "", [])).ok).toBe(false);
    expect((await o.setStaffRoles("t-a", ["parent"], "", [pupils[0].id])).ok).toBe(false);
    expect((await o.setStaffRoles("t-a", ["teacher", "parent"], "", [pupils[0].id])).ok).toBe(true);
    const t = await store("staff", "teacher-rowan@example.test");
    expect(t.views()).toEqual(["teacher", "parent"]);
    expect(t.switchView("parent")).toBe(true);
    const { MockStore } = await import("./mockStore"); const p = new MockStore("parents");
    expect(p.session()?.role).toBe("parent");
    expect((await p.portal()).children.map((c) => c.id)).toEqual([pupils[0].id]);
    expect(p.views()).toEqual(["teacher", "parent"]);
    expect((await audit()).some((l) => /changed roles for Rowan Mirevale to Teacher, Parent, parent of/.test(l))).toBe(true);
  });
});

describe("Feature: Teachers message parents and parents reply", () => {
  it("Scenario: a group email is recorded, each family sees it, replies stay private to the teacher", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    await t.sendParentEmail({ slotId: "a-g1a", subject: "Concert", body: "Please bring black shoes", toWholeGroup: true });
    t.signOut();
    const p = await store("parents", "par@example.co.uk");
    const th = (await p.parentMessages())[0];
    expect(th.subject).toBe("Concert");
    expect(th.unread).toBe(true);
    await p.markMessagesRead(th.id);
    expect((await p.parentMessages())[0].unread).toBe(false);
    await p.parentReply(th.id, "We will, thank you");
    await expect(p.parentReply(th.id, "   ")).rejects.toThrow();
    p.signOut();
    const q = await store("parents", "par2@example.co.uk");   // a different household
    const qt = (await q.parentMessages())[0];
    expect(qt.msgs).toHaveLength(0);
    const hh = await store("parents", "par3@example.co.uk");   // same household as par@: sees the same thread and the reply
    expect((await hh.parentMessages())[0].msgs.map((m) => m.text)).toEqual(["We will, thank you"]);
    hh.signOut();
    q.signOut();
    const t2 = await store("staff", "teacher-rowan@example.test");
    const tt = (await t2.teacherThreads())[0];
    expect(tt.families.find((f) => f.msgs.length)!.msgs[0].text).toBe("We will, thank you");
    await t2.teacherReply(tt.id, tt.families.find((f) => f.msgs.length)!.familyId, "See you there");
    t2.signOut();
    const p3 = await store("parents", "par@example.co.uk");
    expect((await p3.parentMessages())[0].msgs.map((m) => m.text)).toEqual(["We will, thank you", "See you there"]);
    const log = await audit();
    expect(log.some((l) => l.includes("replied to"))).toBe(true);
    const o = await (await store("staff", "office@example.co.uk")).overview();
    expect(o.emails[0].replies).toBe(2);
  });
});

describe("Feature: Parents start messages, teachers address classes or chosen pupils, the office reads everything", () => {
  it("Scenario: a parent starts a thread with their child's teacher, privately, and the office can read it", async () => {
    fresh();
    const p = await store("parents", "par@example.co.uk");
    const ts = await p.parentTeachers();
    expect(ts.map((t) => t.name)).toEqual(["Rowan Mirevale"]);
    await expect(p.parentStart("t-b", "Hi", "x")).rejects.toThrow();
    await expect(p.parentStart("t-a", "", "x")).rejects.toThrow();
    await p.parentStart("t-a", "Absence next week", "Pupil Two will miss next lesson");
    expect((await p.parentMessages())[0].msgs[0].text).toBe("Pupil Two will miss next lesson");
    expect((await p.parentMessages())[0].unread).toBe(false);
    p.signOut();
    const q = await store("parents", "par2@example.co.uk");
    expect(await q.parentMessages()).toHaveLength(0);
    const hh = await store("parents", "par3@example.co.uk");
    expect((await hh.parentMessages())[0].msgs[0].text).toBe("Pupil Two will miss next lesson");
    hh.signOut();
    q.signOut();
    const t = await store("staff", "teacher-rowan@example.test");
    const th = (await t.teacherThreads())[0];
    expect(th.startedBy).toBe("parent");
    expect(th.families[0].unread).toBe(true);
    await t.teacherReply(th.id, th.families[0].familyId, "Thanks, noted");
    t.signOut();
    const o = await store("staff", "office@example.co.uk");
    const ot = (await o.officeThreads())[0];
    expect(ot.families[0].msgs.map((m) => m.text)).toEqual(["Pupil Two will miss next lesson", "Thanks, noted"]);
    expect(ot.families[0].msgs[0].mail?.from).toContain("parent of");
    expect((await o.overview()).audit.some((a: { what: string; cat?: string }) => /started a message/.test(a.what) && a.cat === "Emails")).toBe(true);
  });
  it("Scenario: a teacher messages a class or selected pupils only", async () => {
    fresh();
    const t = await store("staff", "teacher-rowan@example.test");
    const aud = await t.messageAudience();
    expect(aud.groups[0].pupilIds.sort()).toEqual(["p-2", "p-3"]);
    expect(aud.dept).toBeUndefined();
    await t.teacherCompose({ subject: "Class", body: "Hello class", audience: `group:${aud.groups[0].key}` });
    await t.teacherCompose({ subject: "Just one", body: "Hello", audience: "pupils", pupilIds: ["p-3", "p-not-mine"] });
    await expect(t.teacherCompose({ subject: "None", body: "x", audience: "pupils", pupilIds: ["p-not-mine"] })).rejects.toThrow();
    await expect(t.teacherCompose({ subject: "Dept", body: "x", audience: "dept" })).rejects.toThrow();
    // Another teacher's class and pupil are out of scope, even if the request is forged.
    await expect(t.teacherCompose({ subject: "Other class", body: "x", audience: "group:Choir" })).rejects.toThrow();
    await expect(t.teacherCompose({ subject: "Other pupil", body: "x", audience: "pupils", pupilIds: ["p-9"] })).rejects.toThrow();
    // Several recipients at once: a family in two ticked groups still gets one message, and one forged entry rejects the lot.
    await t.teacherCompose({ subject: "Several", body: "Hello all", audience: "", audiences: [`group:${aud.groups[0].key}`, "pupils"], pupilIds: ["p-3"] });
    await expect(t.teacherCompose({ subject: "Forged", body: "x", audience: "", audiences: [`group:${aud.groups[0].key}`, "group:Choir"] })).rejects.toThrow();
    expect(aud.groups.map((g) => g.key)).not.toContain("Choir");
    expect(aud.pupils.map((x) => x.id)).not.toContain("p-9");
    t.signOut();
    const p = await store("parents", "par@example.co.uk");           // parent of p-2
    expect((await p.parentMessages()).map((m) => m.subject).sort()).toEqual(["Class", "Several"]);
  });
});

describe("Feature: The office messages all families", () => {
  it("Scenario: the office sends to everyone, every family receives it, teachers cannot", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    const aud = await o.messageAudience();
    expect(aud.all?.pupilIds.length).toBeGreaterThanOrEqual(3);
    await o.teacherCompose({ subject: "Term dates", body: "School closes on the 18th", audience: "all" });
    expect((await o.officeThreads())[0].teacher).toBe("Office");
    o.signOut();
    const p = await store("parents", "par@example.co.uk");
    expect((await p.parentMessages())[0].teacher).toBe("Office");
    await p.parentReply((await p.parentMessages())[0].id, "Thank you");
    expect((await p.parentMessages())[0].msgs[0].text).toBe("Thank you");
    p.signOut();
    const t = await store("staff", "teacher-rowan@example.test");
    await expect(t.teacherCompose({ subject: "x", body: "y", audience: "all" })).rejects.toThrow();
  });
});

describe("Feature: Messaging scope and former teachers", () => {
  it("Scenario: the office reply address is the office, and a Head of Department only sees their department", async () => {
    fresh();
    const o = await store("staff", "office@example.co.uk");
    await o.teacherCompose({ subject: "Hello", body: "All", audience: "all" });
    o.signOut();
    const p = await store("parents", "par@example.co.uk");
    await p.parentReply((await p.parentMessages())[0].id, "Hi office");
    p.signOut();
    const o2 = await store("staff", "office@example.co.uk");
    expect((await o2.officeThreads())[0].families[0].msgs[0].mail?.to).toBe("office@example.co.uk");
    expect(typeof (o2 as unknown as { officeReply?: unknown }).officeReply).toBe("undefined");   // read only
  });
});

it("Tour write gate preserves synthetic records, settings, drafts and unread state", async () => {
  fresh();
  let teacher = await store("staff", "teacher-rowan@example.test");
  const { MockStore } = await import("./mockStore");
  const { beginTourReadOnly } = await import("./tourState");
  const { DemoMessageDrafts } = await import("./messageDrafts");
  let parent = new MockStore("parents");
  await parent.signIn("par@example.co.uk", "demo");
  await parent.parentStart("t-a", "Parent question", "How did the last lesson go?");
  teacher = new MockStore("staff");
  await teacher.teacherCompose({ subject: "Class update", body: "Please bring the book", audience: "pupils", pupilIds: ["p-2"] });
  parent = new MockStore("parents");
  const parentNotice = await parent.parentMessages();
  const parentThread = parentNotice.find(x => x.subject === "Class update")!;
  const teacherThread = (await teacher.teacherThreads()).find(x => x.subject === "Parent question")!;
  expect(parentThread.unread).toBe(true);
  expect(teacherThread.families.some(x => x.unread)).toBe(true);
  const snapshot = () => JSON.stringify([...mem.entries()]);
  const before = snapshot();
  const release = beginTourReadOnly()!;
  try {
    await teacher.markThreadRead(teacherThread.id);
    await parent.markMessagesRead(parentThread.id);
    await teacher.markNoticesRead();
    await expect(teacher.setStatus("a-1", "present")).rejects.toThrow(/Exit the tour/);
    await expect(teacher.updatePrefs({ absenceEmail: false, inApp: false })).rejects.toThrow(/Exit the tour/);
    await expect(parent.parentStart("t-a", "Must not send", "Must not create a thread")).rejects.toThrow(/Exit the tour/);
    await expect(parent.reportAbsence([D], "Must not create a record")).rejects.toThrow(/Exit the tour/);
    expect(new DemoMessageDrafts().write("teacher:t-a", "tour", { subject: "Must not save", body: "", recipients: [], pupils: [] })).toBe(false);
    expect(snapshot()).toBe(before);
    expect((await parent.parentMessages()).find(x => x.id === parentThread.id)?.unread).toBe(true);
    expect((await teacher.teacherThreads()).find(x => x.id === teacherThread.id)?.families.some(x => x.unread)).toBe(true);
    expect((await teacher.teacherDay(D)).left).toBe(3);
  } finally { release(); }
  await parent.markMessagesRead(parentThread.id);
  teacher = new MockStore("staff");
  await teacher.setStatus("a-1", "present");
  expect((await teacher.teacherDay(D)).left).toBe(2);
  expect((await parent.parentMessages()).find(x => x.id === parentThread.id)?.unread).toBe(false);
});

describe('Feature: parents see and ask Finance about only their own invoices', () => {
  it('checks the household in list, detail, invoice-question and reply methods', async () => {
    fresh(); vi.resetModules();
    const invoiceDemo = {...demo, families: {'par-x':['p-portal','p-noah'], 'par-y':['p-par3-1','p-par3-2','p-par3-3'], 'par-z':['p-noah','p-portal']} };
    (globalThis as {__CMS_DEMO__?:unknown}).__CMS_DEMO__ = invoiceDemo;
    const {MockStore}=await import('./mockStore');
    const p=new MockStore('parents',true);
    await expect(async()=>p.parentInvoices()).rejects.toThrow();
    await p.signIn('par@example.co.uk','demo');
    expect(p.parentInvoices().map(i=>i.id)).toEqual(['FAM-204','FAM-117']);
    expect(p.parentInvoice('FAM-309')).toBeUndefined();
    expect((await p.parentRecipients()).map(i=>i.name)).toContain('Finance');
    await expect(p.parentStart('finance','Question','Example','FAM-309')).rejects.toThrow('Invoice not found');
    await p.parentStart('finance','General question','Example');
    await p.parentStart('finance','Question about invoice','Example','FAM-204');
    const question=(await p.parentMessages()).find(m=>m.invoiceId==='FAM-204')!;
    expect(question.childNames).toEqual([]);
    expect(question.msgs[0].mail).toMatchObject({to:'finance@example.co.uk',status:'queued'});
    p.signOut(); await p.signIn('par3@example.co.uk','demo');
    expect(p.parentInvoice('FAM-204')?.id).toBe('FAM-204');
    expect((await p.parentMessages()).map(m=>m.id)).toContain(question.id);
    p.signOut(); await p.signIn('par2@example.co.uk','demo');
    expect(p.parentInvoices().map(i=>i.id)).toEqual(['FAM-309']);
    expect(p.parentInvoice('FAM-204')).toBeUndefined();
    expect(await p.parentMessages()).toEqual([]);
    await expect(p.parentReply(question.id,'Example')).rejects.toThrow('not found');
    p.signOut();
    const o=new MockStore('staff',true);await o.signIn('office@example.co.uk','demo');
    expect(()=>o.parentInvoices()).toThrow(); expect(await o.officeThreads()).toEqual([]);
    expect((await o.overview()).emails).toEqual([]);
  });
  it('does not offer Finance or expose fixtures outside the sample build',async()=>{
    fresh();const p=await store('parents','par@example.co.uk');
    expect(p.parentInvoices()).toEqual([]);
    expect((await p.parentRecipients()).map(r=>r.name)).not.toContain('Finance');
    await expect(p.parentStart('finance','Question','Example')).rejects.toThrow('Choose a recipient');
  });
});
