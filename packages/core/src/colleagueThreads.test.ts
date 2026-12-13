import { beforeEach, describe, expect, it, vi } from "vitest";
import { stagingFiction, guestColleagueAccounts } from "./stagingFiction";
const mem = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) });
vi.stubGlobal("window", { addEventListener() {} });
vi.stubGlobal("BroadcastChannel", undefined);
vi.stubGlobal("__CMS_DEMO__", { ...stagingFiction, accounts: [...stagingFiction.accounts, ...guestColleagueAccounts] });
const { MockStore } = await import("./mockStore");
const { beginTourReadOnly } = await import("./tourState");
const signIn = async (email: string, kind: "staff" | "parents" = "staff") => {
  const s = new MockStore(kind, true);
  expect(await s.signIn(`${email}@example.test`, "demo")).not.toBeNull();
  return s;
};
describe("one-to-one teacher messages", () => {
  beforeEach(() => mem.clear());
  it("shows only signed-in teacher colleagues, rejects invalid recipients, and keeps family and Office views unchanged", async () => {
    const s = await signIn("teacher");
    expect(s.colleagueRecipients()).toEqual([{ id:"t-elm", name:"Cleo Fernwick" }, { id:"t-oak", name:"Idris Bellmere" }]);
    for (const bad of ["t-maple", "office-fixture", "parent-fixture", "unlisted"]) expect(() => s.startColleagueThread(bad,"Cover","Hello")).toThrow("Choose another teacher");
    expect(() => s.startColleagueThread("t-oak","", "Hello")).toThrow("Add a subject");
    expect(() => s.startColleagueThread("t-oak","Cover", " ")).toThrow("Write your message");
    s.startColleagueThread("t-oak","Cover","Could you cover my lesson?");
    const [thread] = s.colleagueThreads();
    expect(thread).toMatchObject({ subject: "Cover", colleague: "Idris Bellmere", incoming: false, unread: false });
    expect(await s.teacherThreads()).toEqual([]);
    const third = await signIn("teacher3");
    expect(third.colleagueThreads()).toEqual([]);
    expect(() => third.replyToColleague(thread.id,"No")).toThrow("message was not found");
    const office = await signIn("office");
    expect(await office.officeThreads()).toEqual([]);
    expect(() => office.colleagueThreads()).toThrow();
    expect(() => office.startColleagueThread("t-oak","Cover","Hello")).toThrow();
    const parent = await signIn("parent", "parents");
    expect(await parent.parentMessages()).toEqual([]);
    expect(() => parent.colleagueThreads()).toThrow();
  });
  it("writes and reads replies in both directions, and the tour cannot write or mark anything read", async () => {
    const sender = await signIn("teacher");
    sender.startColleagueThread("t-oak","Cover","Can you cover my slot?");
    sender.signOut();
    const recipient = await signIn("teacher2"), [inbox] = recipient.colleagueThreads();
    expect(inbox).toMatchObject({ incoming: true, unread: true, colleague: "Nell Wrenford", messages: [{ mine:false, text:"Can you cover my slot?" }] });
    const exit = beginTourReadOnly()!;
    try {
      recipient.markColleagueThreadsRead([inbox.id]);
      expect(recipient.colleagueThreads()[0].unread).toBe(true);
      expect(() => recipient.replyToColleague(inbox.id, "Yes")).toThrow("Exit the tour");
      expect(() => recipient.startColleagueThread("t-elm", "Hello", "Hi")).toThrow("Exit the tour");
    } finally { exit(); }
    recipient.markColleagueThreadsRead([inbox.id]);
    expect(recipient.colleagueThreads()[0].unread).toBe(false);
    recipient.replyToColleague(inbox.id,"Yes, I can.");
    recipient.signOut();
    const again = await signIn("teacher");
    expect(again.colleagueThreads()[0]).toMatchObject({ unread:true, messages:[{ mine:true }, { mine:false, text:"Yes, I can." }] });
  });
});
