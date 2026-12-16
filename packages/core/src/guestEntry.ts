import { stagingDirectEntry } from "./stagingDirectEntry";
import { esc } from "./format";
import { icon, type IconName } from "./icons";

export const guestRoleLinks = {
  teacher: "/explore/staff/?role=teacher",
  office: "/explore/staff/?role=office",
  finance: "/explore/finance/?role=finance",
  parent: "/explore/parents/?role=parent",
} as const;

const guestRoleIcons: Record<keyof typeof guestRoleLinks, IconName> = {
  teacher: "teaching", office: "office", finance: "invoice", parent: "people",
};

const roleKey = 'cms-portal-guest-v1:chosen-role';
export function rememberGuestRole(role: 'teacher' | 'office' | 'finance' | 'parent'): void {
  try { localStorage.setItem(roleKey, role); } catch { /* invoices remain unavailable */ }
}
export function choseGuestRole(role: keyof typeof guestRoleLinks): boolean {
  try { return localStorage.getItem(roleKey) === role; } catch { return false; }
}
export function choseGuestParent(): boolean { return choseGuestRole('parent'); }

export function guestEntryHtml(): string {
  return `<main class="wrap"><div class="content"><div class="signin-card"><div class="card">
    <h1 class="signin-title">Explore the Portal</h1>
    <nav class="guest-roles" aria-label="Choose a role">
      ${(Object.keys(guestRoleLinks) as (keyof typeof guestRoleLinks)[]).filter((role) => role !== 'finance' || import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging').map((role) => `<a class="chg" href="${esc(guestRoleLinks[role])}">${icon(guestRoleIcons[role])}<span>${role[0].toUpperCase() + role.slice(1)}</span></a>`).join("")}
      ${stagingDirectEntry() && import.meta.env.VITE_PORTAL_ADMISSIONS_REVIEW === '1' ? `<a class="chg" href="/explore/admissions/">${icon("people")}<span>Admissions</span></a>` : ""}
    </nav>
  </div></div></div></main>`;
}
