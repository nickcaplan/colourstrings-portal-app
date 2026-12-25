import { ordDateText } from "./format";
import { describe, it, expect } from "vitest";
import { routeSegs, joinPath, parseStaffRoute, staffSegs, parseParentRoute, parentSegs } from "./route";

describe("per-tab URLs", () => {
  it("strips the base on the test site and on its own host", () => {
    expect(routeSegs("/staff/", "/staff/register/2026-12-12")).toEqual(["register", "2026-12-12"]);
    expect(routeSegs("/", "/timetable")).toEqual(["timetable"]);
    expect(routeSegs("/staff/", "/staff/")).toEqual([]);
    expect(joinPath("/staff/", [])).toBe("/staff/");
    expect(joinPath("/staff/", ["notes"])).toBe("/staff/notes");
  });
  it("teacher paths round trip", () => {
    for (const p of [[], ["register"], ["register", "2026-12-12"], ["timetable"], ["notes"], ["profile"]]) {
      const r = parseStaffRoute("teacher", p);
      expect(staffSegs("teacher", r)).toEqual(p);
    }
    expect(parseStaffRoute("teacher", ["register", "nonsense"]).date).toBe("");
    expect(parseStaffRoute("teacher", ["rooms"]).tView).toBe("home");
    expect(staffSegs("teacher", parseStaffRoute("teacher", ["finance"]))).toEqual([]);
  });
  it("office paths round trip and unknown tabs fall back to home", () => {
    for (const p of [[], ["registers"], ["rooms"], ["onboarding"], ["activity"], ["notes"], ["finance"], ["profile"]]) {
      expect(staffSegs("office", parseStaffRoute("office", p))).toEqual(p);
    }
    expect(parseStaffRoute("office", ["timetable"]).oTab).toBe("home");
    expect(parseStaffRoute("office", ["invites"]).oTab).toBe("onboarding");
  });
  it("parent paths round trip", () => {
    for (const p of [[], ["timetable"], ["register"], ["profile"], ["invoices"], ["invoices", "FAM-204"]]) expect(parentSegs(parseParentRoute(p))).toEqual(p);
    expect(parseParentRoute(["invoices", "%FF"]).invoiceId).toBe("invalid");
    expect(parseParentRoute(["wat"]).tab).toBe("home");
  });
  it('round trips all three profiles on each permitted app surface', () => {
    for (const kind of ['pupils','carers','teachers']) {
      const path = [kind,'record-01'];
      for (const role of ['office','teacher'] as const) expect(staffSegs(role,parseStaffRoute(role,path))).toEqual(path);
      expect(parentSegs(parseParentRoute(path))).toEqual(path);
    }
  });
  it('rejects malformed and extra person segments without throwing', () => {
    for (const path of [['pupils','%E0%A4%A'],['carers','a%2Fb'],['teachers','a','b'],['pupils','a'.repeat(181)]]) {
      expect(parseStaffRoute('office',path).person).toBeNull();
      expect(parentSegs(parseParentRoute(path))).toEqual([]);
    }
  });

});

describe("legacy long dates", () => {
  it("adds the ordinal and leaves other text alone", () => {
    expect(ordDateText("Saturday 19 December")).toBe("Saturday 19th December");
    expect(ordDateText("Saturday 19th December")).toBe("Saturday 19th December");
    expect(ordDateText("Saturday 2 January")).toBe("Saturday 2nd January");
    expect(ordDateText("None")).toBe("None");
  });
});
