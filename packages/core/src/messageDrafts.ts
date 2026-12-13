import { tourReadOnly } from "./tourState";
import { esc, htmlToText, sanitizeEmailHtml } from "./richtext";

export interface MessageDraft { subject: string; body: string; recipients: string[]; pupils: string[] }
export const emptyDraft = (): MessageDraft => ({ subject: "", body: "", recipients: [], pupils: [] });
const compactText = (value: string): string => value.replace(/[\s\u200b\ufeff]+/gu, " ").trim();
function hasRichText(body: string): boolean {
  if (!body) return false;
  const doc = new DOMParser().parseFromString(sanitizeEmailHtml(body), "text/html");
  return !!compactText(doc.body.textContent ?? "");
}
export function hasDraftContent(subject: string, body: string, rich = false): boolean {
  return !!compactText(subject) || (rich ? hasRichText(body) : !!compactText(body));
}
export function draftPreviewHtml(d: MessageDraft, recipient: string, rich = false): string {
  const text = compactText(d.subject) || compactText(rich ? htmlToText(d.body) : d.body);
  const chars = Array.from(text);
  const preview = chars.length <= 96 ? text : `${chars.slice(0, 95).join("").trimEnd()}…`;
  return `<div class="draft-preview"><strong>${esc(preview)}</strong><span>${recipient ? `To: ${esc(recipient)}` : "No recipient selected"}</span></div>`;
}
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const PREFIX = "cms-portal-demo-v4:draft:";

/** Fictional data only. Real drafts need an authenticated, owner-only store. */
export class DemoMessageDrafts {
  constructor(private storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem"> = () => localStorage, private prefix = PREFIX, private rich = false) {}
  private key(owner: string, context: string): string { return this.prefix + JSON.stringify([owner, context]); }
  read(owner: string, context: string): MessageDraft {
    if (!owner || !context) return emptyDraft();
    try {
      const d = JSON.parse(this.storage().getItem(this.key(owner, context)) ?? "null");
      if (d && typeof d.subject === "string" && typeof d.body === "string" && strings(d.recipients) && strings(d.pupils) && hasDraftContent(d.subject, d.body, this.rich)) return d;
    } catch { /* malformed or unavailable; do not display it */ }
    return emptyDraft();
  }
  write(owner: string, context: string, draft: MessageDraft): boolean {
    if (tourReadOnly() || !owner || !context) return false;
    try {
      if (!hasDraftContent(draft.subject, draft.body, this.rich)) this.storage().removeItem(this.key(owner, context));
      else this.storage().setItem(this.key(owner, context), JSON.stringify(draft));
      return true;
    } catch { return false; }
  }
}
export const draftCaption = (saved: boolean | null): string => saved === null ? "" : saved ? "Draft saved on this device" : "Couldn't save this draft on this device";
export const draftStatusHtml = (id: string, saved: boolean | null): string => `<div id="${id}" class="draft-status${saved === false ? " draft-failed" : ""}" role="status">${esc(draftCaption(saved))}</div>`;
export function showDraftStatus(id: string, saved: boolean | null): void {
  const status = document.getElementById(id), caption = draftCaption(saved);
  if (status && status.textContent !== caption) { status.classList.toggle("draft-failed", saved === false); status.textContent = caption; }
}
