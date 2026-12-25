// @vitest-environment jsdom
import { expect, it } from "vitest";
import { DemoMessageDrafts, emptyDraft, draftCaption, draftPreviewHtml, showDraftStatus } from "./messageDrafts";
import { htmlToText, messageHtml, sanitizeEmailHtml } from "./richtext";

it("keeps drafts separate by owner, active view and reply", () => {
  const store = new DemoMessageDrafts();
  const d = { subject: "Practice notes", body: "<strong>Friday</strong>", recipients: ["pupils"], pupils: ["p1"] };
  expect(store.write("teacher:A", "staff:new", d)).toBe(true);
  expect(new DemoMessageDrafts().read("teacher:A", "staff:new")).toEqual(d);
  expect(store.read("teacher:B", "staff:new")).toEqual(emptyDraft());
  expect(store.read("office:A", "staff:new")).toEqual(emptyDraft());
  expect(store.read("teacher:A", "staff:reply:t1")).toEqual(emptyDraft());
  expect(store.write("teacher:A", "staff:new", emptyDraft())).toBe(true);
  expect(store.read("teacher:A", "staff:new")).toEqual(emptyDraft());
});
it("offers no false success if storage cannot be accessed", () => {
  const store = new DemoMessageDrafts(() => { throw new Error("storage is disabled"); });
  expect(store.write("parent:A", "parent:new", { ...emptyDraft(), body: "Hello" })).toBe(false);
  expect(store.read("parent:A", "parent:new")).toEqual(emptyDraft());
});
it("preserves simple formatting and a useful plain-text fallback", () => {
  expect(htmlToText('<b>Keep</b> <i>quiet</i><div>From 4pm</div><ul><li>Bring music</li></ul>')).toBe("Keep quiet\nFrom 4pm\n\n- Bring music");
  const html = '<strong>Hello</strong> <a href="https://example.test/">details</a>';
  expect(sanitizeEmailHtml(html)).toContain('<strong>Hello</strong> <a href="https://example.test/"');
  expect(htmlToText(html)).toBe("Hello details (https://example.test/)");
  expect(messageHtml("<plain>")).toBe("&lt;plain&gt;");
  expect(messageHtml("<plain>", "<style>unused</style>")).toBe("&lt;plain&gt;");
});

it("ignores legacy recipient-only drafts and clears a draft with no meaningful text", () => {
  const key = 'spec:draft:' + JSON.stringify(["t1", "new"]);
  const store = new DemoMessageDrafts(() => localStorage, "spec:draft:", true);
  const blank = { ...emptyDraft(), recipients: ["dept"], subject: " ", body: "<ul><li><br></li></ul><p>&nbsp;</p>" };
  localStorage.setItem(key, JSON.stringify(blank));
  expect(store.read("t1", "new")).toEqual(emptyDraft());
  expect(store.write("t1", "new", { ...blank, subject: "Practice" })).toBe(true);
  expect(store.read("t1", "new").subject).toBe("Practice");
  expect(store.write("t1", "new", blank)).toBe(true);
  expect(localStorage.getItem(key)).toBeNull();
});
it("makes a plain-text, escaped and bounded draft cue", () => {
  const cue = draftPreviewHtml({ ...emptyDraft(), body: "<p>Ask <strong>about</strong> piano.</p>" }, "Sam <example>", true);
  expect(cue).toContain("<strong>Ask about piano.</strong>");
  expect(cue).toContain("To: Sam &lt;example&gt;");
  expect(draftPreviewHtml({ ...emptyDraft(), body: "<p>" }, "", false)).toContain("&lt;p&gt;");
  expect(draftPreviewHtml({ ...emptyDraft(), subject: "A".repeat(120) }, "", false)).toContain("A".repeat(95) + "…");
});

it("shows a neutral and truthful autosave status", () => {
  expect(draftCaption(null)).toBe("");
  expect(draftCaption(true)).toBe("Draft saved");
  expect(draftCaption(false)).toBe("Couldn't save this draft");
  const status = document.createElement("p");
  status.id = "spec-draft-status";
  document.body.append(status);
  try {
    showDraftStatus(status.id, false);
    expect(status.textContent).toBe("Couldn't save this draft");
    expect(status.classList.contains("draft-failed")).toBe(true);
    showDraftStatus(status.id, true);
    expect(status.textContent).toBe("Draft saved");
    expect(status.classList.contains("draft-failed")).toBe(false);
    showDraftStatus(status.id, null);
    expect(status.textContent).toBe("");
  } finally { status.remove(); }
});
