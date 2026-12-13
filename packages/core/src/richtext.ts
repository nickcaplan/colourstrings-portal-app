// Small, safe rich text for emails: bold, italic, bulleted list, link. Nothing else survives.
// sanitizeEmailHtml() is the gate: anything stored or logged goes through it, even if it came from our own editor.
const ALLOWED = new Set(["P", "BR", "STRONG", "EM", "UL", "OL", "LI", "A"]);
const RENAME: Record<string, string> = { B: "STRONG", I: "EM", DIV: "P" };
const safeUrl = (u: string): string | null => {
  try {
    const x = new URL(u.trim(), "https://invalid.invalid");
    if (x.hostname === "invalid.invalid" && !/^mailto:/i.test(u.trim())) return null;
    return ["http:", "https:", "mailto:"].includes(x.protocol) ? x.href.replace(/^https:\/\/invalid\.invalid\/?$/, "") || null : null;
  } catch { return null; }
};
export const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function walk(src: Node, out: string[]): void {
  src.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) { out.push(esc(n.textContent ?? "")); return; }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as HTMLElement;
    const tag = RENAME[el.tagName] ?? el.tagName;
    if (["SCRIPT", "STYLE", "SVG", "MATH", "TEMPLATE"].includes(el.tagName) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") return;      // drop with contents
    if (!ALLOWED.has(tag)) { walk(el, out); return; }                  // unknown tag: keep its text only
    const t = tag.toLowerCase();
    if (t === "br") { out.push("<br>"); return; }
    if (t === "a") {
      const href = safeUrl(el.getAttribute("href") ?? "");
      if (!href) { walk(el, out); return; }
      out.push(`<a href="${esc(href)}" rel="noopener noreferrer">`); walk(el, out); out.push("</a>"); return;
    }
    out.push(`<${t}>`); walk(el, out); out.push(`</${t}>`);
  });
}
export function sanitizeEmailHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out: string[] = []; walk(doc.body, out);
  return out.join("").replace(/<p>\s*<\/p>/g, "").replace(/(<br>\s*){3,}/g, "<br><br>").trim();
}
/** Plain-text version for email clients that cannot show HTML, and for the office log. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${sanitizeEmailHtml(html)}</body>`, "text/html");
  const text = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? "";
    const el = n as HTMLElement;
    if (el.tagName === "BR") return "\n";
    const children = () => Array.from(n.childNodes).map(text).join("");
    if (el.tagName === "A") { const t = children(); const h = el.getAttribute("href") ?? ""; return t.trim() === h ? h : `${t} (${h})`; }
    if (el.tagName === "UL" || el.tagName === "OL") return "\n" + Array.from(el.children).map((li, i) => `${el.tagName === "UL" ? "-" : `${i + 1}.`} ${text(li).trim()}`).join("\n") + "\n";
    if (el.tagName === "P") return "\n" + children().trim() + "\n";
    return children();
  };
  return text(doc.body).replace(/\n{3,}/g, "\n\n").trim();
}

/** Keep formatting controls and selection local to this editor. */
export function editorHtml(id: string, label: string, html = "", placeholder = "Write your message..."): string {
  return `<div data-rich-field><div class="fmtbar" role="toolbar" aria-label="Formatting">
        <button type="button" data-fmt="bold" aria-label="Bold (Ctrl+B)" title="Bold (Ctrl+B)" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7.5a3.5 3.5 0 0 1 0 7H7z"/></svg></button>
        <button type="button" data-fmt="italic" aria-label="Italic (Ctrl+I)" title="Italic (Ctrl+I)" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5h6M7 19h6M14 5L10 19"/></svg></button>
        <button type="button" data-fmt="ul" aria-label="Bulleted list (Ctrl+Shift+8)" title="Bulleted list (Ctrl+Shift+8)" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/></svg></button>
        <button type="button" data-fmt="link" aria-label="Add link (Ctrl+K)" title="Add link (Ctrl+K)"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg></button></div>
      <div class="linkrow" data-link-row hidden><input class="subj" data-link-url type="url" inputmode="url" placeholder="Web or email address" aria-label="Link address"><button type="button" class="fbtn" data-fmt="linkok">Add</button><button type="button" class="fbtn ghostb" data-fmt="linkcancel">Cancel</button></div>
      <div class="linkerr" data-link-error role="alert"></div>
      <div id="${id}" class="rte" data-rich-editor contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" data-placeholder="${esc(placeholder)}">${html ? sanitizeEmailHtml(html) : ""}</div></div>`;
}
export function messageHtml(text: string, html?: string): string {
  return (html && sanitizeEmailHtml(html)) || esc(text);
}
export function readEditor(id: string): string {
  const e = document.getElementById(id);
  return e ? sanitizeEmailHtml(e.innerHTML) : "";
}
export const emailEditorHtml = (): string => readEditor("emailBody");
export function installEmailEditor(): void {
  const ranges = new WeakMap<HTMLElement, Range>();
  const editorFor = (t: EventTarget | null): HTMLElement | null => (t as HTMLElement | null)?.closest?.("[data-rich-field]")?.querySelector("[data-rich-editor]") ?? null;
  function remember(ed: HTMLElement): void {
    const s = getSelection();
    if (s?.rangeCount && ed.contains(s.anchorNode) && ed.contains(s.focusNode)) ranges.set(ed, s.getRangeAt(0).cloneRange());
  }
  function restore(ed: HTMLElement): void {
    ed.focus(); const sel = getSelection(), r = ranges.get(ed);
    if (r && ed.contains(r.commonAncestorContainer)) { sel?.removeAllRanges(); sel?.addRange(r); }
  }
  function refresh(ed: HTMLElement): void {
    for (const [cmd, name] of [["bold", "bold"], ["italic", "italic"], ["insertUnorderedList", "ul"]] as const) {
      const b = ed.parentElement?.querySelector(`[data-fmt="${name}"]`);
      b?.setAttribute("aria-pressed", String(document.queryCommandState(cmd)));
    }
  }
  function edited(ed: HTMLElement): void {
    remember(ed); refresh(ed);
    ed.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function link(ed: HTMLElement, action: string): void {
    const row = ed.parentElement?.querySelector<HTMLElement>("[data-link-row]");
    const inp = row?.querySelector<HTMLInputElement>("[data-link-url]");
    const err = ed.parentElement?.querySelector("[data-link-error]");
    if (!inp || !row || !err) return;
    if (action === "link") { remember(ed); row.hidden = false; inp.value = ""; err.textContent = ""; inp.focus(); return; }
    if (action === "linkcancel") { row.hidden = true; err.textContent = ""; restore(ed); return; }
    let u = inp.value.trim();
    if (u && !/^(https?:|mailto:)/i.test(u) && !/^[a-z][a-z\d+.-]*:/i.test(u)) u = /@/.test(u) && !/\s/.test(u) ? "mailto:" + u : "https://" + u;
    const ok = safeUrl(u);
    if (!ok) { err.textContent = "Enter a web address or email address"; inp.focus(); return; }
    err.textContent = ""; row.hidden = true; restore(ed);
    if (getSelection()?.isCollapsed === false) document.execCommand("createLink", false, ok);
    else document.execCommand("insertHTML", false, `<a href="${esc(ok)}">${esc(ok.replace(/^mailto:/, ""))}</a>`);
    edited(ed);
  }
  document.addEventListener("selectionchange", () => {
    const node = getSelection()?.anchorNode;
    const ed = editorFor(node?.nodeType === Node.TEXT_NODE ? node.parentElement : node as HTMLElement | null);
    if (ed) { remember(ed); refresh(ed); }
  });
  document.addEventListener("input", (e) => {
    const ed = editorFor(e.target); if (!ed || e.target !== ed) return;
    ed.style.height = "auto"; ed.style.height = Math.min(ed.scrollHeight + 2, Math.round(window.innerHeight * 0.38)) + "px";
  });
  document.addEventListener("paste", (e) => {
    const ed = editorFor(e.target); if (!ed || e.target !== ed) return;
    e.preventDefault(); document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? ""); edited(ed);
  });
  document.addEventListener("drop", (e) => { if (e.target === editorFor(e.target)) e.preventDefault(); });
  document.addEventListener("keydown", (e) => {
    const ed = editorFor(e.target); if (!ed) return;
    const k = e.key.toLowerCase();
    if ((e.target as HTMLElement).matches("[data-link-url]")) {
      if (k === "enter" || k === "escape") { e.preventDefault(); e.stopPropagation(); link(ed, k === "enter" ? "linkok" : "linkcancel"); }
      return;
    }
    if (e.target !== ed || !(e.metaKey || e.ctrlKey) || e.altKey) return;
    const cmd = !e.shiftKey && k === "b" ? "bold" : !e.shiftKey && k === "i" ? "italic" : e.shiftKey && (k === "l" || e.code === "Digit8") ? "insertUnorderedList" : "";
    if (cmd || k === "u" || (k === "k" && !e.shiftKey)) {
      e.preventDefault(); e.stopPropagation();
      if (cmd) { document.execCommand(cmd); edited(ed); }
      else if (k === "k") link(ed, "link");
    }
  }, true);
  document.addEventListener("mousedown", (e) => { if ((e.target as HTMLElement).closest?.(".fmtbar button")) e.preventDefault(); }, true);
  document.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest?.<HTMLElement>("[data-fmt]"); if (!b) return;
    const ed = editorFor(b); if (!ed) return;
    e.preventDefault(); e.stopPropagation();
    const k = b.dataset.fmt;
    if (k === "link" || k === "linkok" || k === "linkcancel") { link(ed, k); return; }
    restore(ed); document.execCommand(k === "bold" ? "bold" : k === "italic" ? "italic" : "insertUnorderedList"); edited(ed);
  }, true);
}
