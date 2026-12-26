// @ts-ignore node types are not installed for the browser build
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
const block = (sel: string) => { const m = css.match(new RegExp(sel.replace(/[.]/g, "\\.") + "\\{([^}]*)\\}")); return m?.[1] ?? ""; };

describe("design rules that must not regress", () => {
  it("register note/email pills and state chips are 42px high with one shared width", () => {
    expect(block(".pupil .notebtn")).toContain("height:42px");
    expect(block(".pupil .nb-w")).toContain("height:42px");
    expect(block(".pupil .chip")).toContain("height:42px");
    expect(block(".pupil .notebtn")).toContain("min-width:92px");
  });
  it("one blue everywhere, no stray blue literals", () => {
    expect(css).toContain("--cms-blue:#1D4FD7");
    expect(css).not.toContain("#2563eb");
    expect(css.toLowerCase()).not.toContain("#1b4fd8");
  });
  it("buttons are not full width above phone size, and the invites list is its own card", () => {
    const m = css.match(/@media \(min-width:600px\)\{\s*\.bigbtn\{([^}]*)\}/);
    expect(m?.[1]).toContain("width:fit-content!important");
    expect(m?.[1]).toContain("max-width:360px");
    expect(css).toContain(".invsent .invrow{border:1px solid");
  });
  it("the Rooms Groups toggle fits its label and keeps a 44px minimum target", () => {
    expect(block(".rooms-editor .kgtoggle")).toContain("width:auto");
    const baseToggle = css.match(/^\s*\.kgtoggle\{([^}]*)\}/m)?.[1];
    expect(baseToggle).toContain("max-width:100%");
    expect(baseToggle).toContain("min-height:44px");
    expect(block(".kgsub")).toContain("border-left:3px solid var(--line2)");
  });
  it("text that cannot be tapped is not blue: the next lesson lines on parent Home and notice labels use the ink colour", () => {
    expect(block(".portal-next .what")).toContain("color:var(--ink)");
    expect(block(".portal-next .what")).not.toContain("blue");
    expect(block(".nc-for")).toContain("color:var(--ink)");
  });
});
