// @ts-ignore node types are not installed for the browser build
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { MockStore } from "./mockStore";

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = { addEventListener() {} };

describe("onboarding list", () => {
  beforeEach(() => { mem.clear(); });

  it("walks a family from Not invited to Invited to Logged in, and keeps the audit trail", async () => {
    const o = new MockStore("staff"); await o.signIn("office@example.co.uk", "demo");
    const kid = (await o.invitePupils())[0];
    const row = async () => (await o.onboarding()).find((r) => r.childIds.includes(kid.id))!;
    expect((await row()).status).toBe("Not invited");
    const inv = await o.createInvite({ role: "parent", name: "Ashdown family", email: "ashdown@example.co.uk", childIds: [kid.id] });
    expect((await row()).status).toBe("Invited");
    const p = new MockStore("parents"); await p.acceptInvite(inv.token, "a-long-password-1");
    const o2 = new MockStore("staff"); await o2.signIn("office@example.co.uk", "demo");
    const after = (await o2.onboarding()).find((r) => r.childIds.includes(kid.id))!;
    expect(after.status).toBe("Logged in");
    expect((await o2.onboarding()).filter((r) => r.role === "teacher").length).toBeGreaterThan(0);
    expect((await o2.overview()).audit.some((a) => a.cat === "Invites")).toBe(true);
  });
  it("cancelling an invite always asks first: no single tap can revoke", () => {
    const src = readFileSync(new URL("../../../apps/staff/src/main.ts", import.meta.url), "utf8");
    expect(src).not.toContain('data-act="invrevoke"');
    expect(src).toContain('data-act="invrevokeask"');
    const yes = src.indexOf('act === "invrevokeyes"');
    const call = src.indexOf("revokeInvite(id)", yes);
    expect(call).toBeGreaterThan(yes);
    expect(call).toBeLessThan(yes + 200);
  });
});
