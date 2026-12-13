import { beforeEach, describe, expect, it } from "vitest";
import { MockStore } from "./mockStore";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };

const as = async (email: string) => { const S = new MockStore(email.startsWith("parent") ? "parents" : "staff"); await S.signIn(email, "demo"); return S; };

describe("end of year reports", () => {
  beforeEach(() => { mem.clear(); });

  it("is off until the office opens it, then teachers write, then families read once published", async () => {
    const o = { setReportStage: async (x: any) => (await as("office@example.co.uk")).setReportStage(x), reportsOverview: async () => (await as("office@example.co.uk")).reportsOverview(), overview: async () => (await as("office@example.co.uk")).overview() };
    const t = { teacherReports: async () => (await as("teacher-fixture@example.test")).teacherReports(), saveReport: async (k: string, x: string) => (await as("teacher-fixture@example.test")).saveReport(k, x) };
    const p = { parentReports: async () => (await as("parent@example.co.uk")).parentReports() };
    expect((await t.teacherReports()).items).toEqual([]);
    await expect(t.saveReport("x", "hello")).rejects.toThrow();
    await o.setReportStage("writing");
    const items = (await t.teacherReports()).items;
    expect(items.length).toBeGreaterThan(5);
    const mine = items.find((i) => i.pupilId === "p-demo-juno" && i.label === "Individual lesson")!;
    expect(mine).toBeTruthy();
    await t.saveReport(mine.key, "  Amelia has had a lovely year.  ");
    expect((await t.teacherReports()).items.find((i) => i.key === mine.key)!.text).toBe("Amelia has had a lovely year.");
    expect(await p.parentReports()).toEqual([]);                       // not published yet
    expect((await o.reportsOverview()).written).toBe(1);
    await o.setReportStage("published");
    const seen = await p.parentReports();
    expect(seen.length).toBe(1);
    expect(seen[0].text).toBe("Amelia has had a lovely year.");
    await t.saveReport(mine.key, "");                                  // removing it
    expect(await p.parentReports()).toEqual([]);
    const audit = (await o.overview()).audit.filter((a) => a.cat === "Reports").map((a) => a.what);
    expect(audit.length).toBe(5);
    expect(audit.join(" ")).not.toContain("lovely");                   // the words are never logged
  });
  it("a teacher cannot write a report for another teacher's pupil", async () => {
    await (await as("office@example.co.uk")).setReportStage("writing");
    const t = await as("teacher-fixture@example.test");
    const mine = (await t.teacherReports()).items[0];
    await t.saveReport(mine.key.replace(/^[^|]*/, "t-someone-else"), "nope");
    expect((await t.teacherReports()).items.every((i) => i.text === "")).toBe(true);
    expect((await (await as("office@example.co.uk")).reportsOverview()).written).toBe(0);
  });
  it("publishing queues an email to families (never says sent), teachers can edit after, the office can read and each read is logged without the words", async () => {
    const off = await as("office@example.co.uk"); await off.setReportStage("writing");
    const t = await as("teacher-fixture@example.test");
    const key = (await t.teacherReports()).items[0].key;
    await t.saveReport(key, "Secret words about the year.");
    await (await as("office@example.co.uk")).setReportStage("published");
    await (await as("teacher-fixture@example.test")).saveReport(key, "Edited after publishing.");          // allowed
    const o = await as("office@example.co.uk");
    expect(await o.readReport(key)).toBe("Edited after publishing.");
    expect(await o.readReport(key)).toBe("Edited after publishing.");   // second read the same day
    expect((await o.officeReportList()).length).toBe(1);
    expect(await o.readReport("nonsense")).toBe("");
    const log = (await o.overview()).audit.filter((a) => a.cat === "Reports").map((a) => a.what).join(" | ");
    expect(log).toContain("(email queued)");
    expect(log).not.toMatch(/\bsent\b/);
    expect(log).toContain("read the end of year report for");
    expect(log.match(/read the end of year report/g)!.length).toBe(1);   // once per report per day
    expect(log).not.toContain("Secret");
    expect(log).not.toContain("Edited after");
    await expect((await as("teacher-fixture@example.test")).readReport(key)).rejects.toThrow();            // teachers cannot use the office read
  });

  it("republishing never queues a second family email for the same report", async () => {
    const off = async () => await as("office@example.co.uk");
    const tt = async () => await as("teacher-fixture@example.test");
    await (await off()).setReportStage("writing");
    const t = await tt();
    const mine = (await t.teacherReports()).items.find((i) => i.pupilId === "p-demo-juno" && i.label === "Individual lesson")!;
    await t.saveReport(mine.key, "A lovely year.");
    const queued = async () => (await (await off()).overview()).audit.filter((a) => /\(email queued\)/.test(a.what)).length;
    await (await off()).setReportStage("published");
    expect(await queued()).toBe(1);
    await (await off()).setReportStage("writing");
    await (await off()).setReportStage("published");
    expect(await queued()).toBe(1);                                      // same report, no second email
    const other = (await (await tt()).teacherReports()).items.find((i) => i.key !== mine.key && i.pupilId !== "p-demo-juno")!;
    await (await off()).setReportStage("writing");
    await (await tt()).saveReport(other.key, "Another report.");
    await (await off()).setReportStage("published");
    expect(await queued()).toBe(2);                                      // a new report is emailed once
    await (await off()).setReportStage("writing");
    await (await off()).setReportStage("published");
    expect(await queued()).toBe(2);
  });
});
