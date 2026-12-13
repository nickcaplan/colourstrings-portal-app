import { beforeEach, describe, expect, it } from "vitest";
import { MockStore, auditCat } from "./mockStore";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };

describe("activity log", () => {
  beforeEach(() => { mem.clear(); });

  it("puts every kind of action in a category", () => {
    const cases: [string, string][] = [
      ["changed Ada on 5th Dec from Present to Late", "Registers"], ["confirmed the 5th Dec register again", "Registers"],
      ["cancelled Rowan's lesson on 5th Dec", "Cancellations"], ["un-cancelled a lesson", "Cancellations"],
      ["reported Maisie absent on 19th Dec", "Absences"], ["removed the absence for Noah on 19th Dec", "Absences"],
      ["edited a note for Ada (5th Dec), staff only", "Notes"], ["deleted a note for Ada", "Notes"],
      ["set rooms for 12th Dec: Dara Fallowmere Studio Cedar", "Rooms"], ["added an extra lesson for Ada", "Lessons"],
      ["saved an email to Group 1 parents", "Emails"], ["invited Miro (parent) by link.", "Invites"], ["cancelled the invite for Miro", "Invites"],
      ["changed their password", "Accounts"], ["updated their profile details", "Accounts"], ["changed the email for Miro from a to b", "Accounts"],
    ];
    for (const [what, cat] of cases) expect([what, auditCat(what)]).toEqual([what, cat]);
  });

  it("lists newest first with a category and role, and never carries note text", async () => {
    const t = new MockStore("staff"); await t.signIn("teacher-fixture@example.test", "demo");
    await t.saveNote({ slotId: "s-demo-cedar-1", text: "secret words about a child", shared: false });
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const a = (await o.overview()).audit;
    expect(a.length).toBeGreaterThan(0);
    for (let i = 1; i < a.length; i++) expect((a[i - 1].ts ?? 0)).toBeGreaterThanOrEqual(a[i].ts ?? 0);
    expect(a.every((x) => !!x.cat && x.ts)).toBe(true);
    expect(a.find((x) => x.cat === "Notes")?.role).toBe("teacher");
    expect(JSON.stringify(a)).not.toMatch(/secret words/);
  });
});
