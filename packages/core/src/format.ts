const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** "A", "A and B", "A, B and C". */
export const joinNames = (n: string[] | undefined): string => !n?.length ? "your child" : n.length === 1 ? n[0] : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];

export const ordinal = (n: number): string => { const t = n % 100; return n + (t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]); };
/** One date format for the whole portal: "Saturday 5th December", "Sat 5th Dec", "5th December", "5th December 2026". */
export function fmtDate(iso: string, o: { weekday?: "long" | "short"; month?: "long" | "short"; year?: boolean } = {}): string {
  const d = new Date(iso + "T12:00:00Z");
  const wd = o.weekday ? d.toLocaleDateString("en-GB", { weekday: o.weekday, timeZone: "UTC" }) + " " : "";
  const mo = d.toLocaleDateString("en-GB", { month: o.month ?? "long", timeZone: "UTC" });
  return `${wd}${ordinal(d.getUTCDate())} ${mo}${o.year ? " " + d.getUTCFullYear() : ""}`;
}
export function longDate(iso: string): string { return fmtDate(iso, { weekday: "long", month: "long" }); }
/** Today's real date in London, as YYYY-MM-DD. */
export const realToday = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
/** The demo's open register day is a fixed lesson day, not necessarily today: only say "Today" when it really is. */
export const dayWord = (iso: string): string => (iso === realToday() ? "Today" : "Lesson day");
export function clock(d = new Date()): string {
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

/** "12" with a small raised suffix, for date tiles: safe HTML. */
export const ordSup = (n: number): string => `${n}<small class="ord">${ordinal(n).replace(/^\d+/, "")}</small>`;

/** "Saturday 19 December" to "Saturday 19th December". Text that is not a long date is returned as it is. */
export const ordDateText = (t: string): string => t.replace(/^([A-Za-z]+day )(\d{1,2})( [A-Za-z]+)$/, (_m, a: string, n: string, b: string) => `${a}${ordinal(Number(n))}${b}`);
