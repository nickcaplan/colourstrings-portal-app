import { admissionsGuestAvailable } from "./admissionsGuestRoute";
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

const exploreDescriptions = {
  teacher: 'Registers and timetable',
  office: 'Registers, people and rooms',
  finance: 'Balances, invoices, payments',
  parent: 'Child’s timetable and invoices',
  admissions: 'Enquiries, trials and offers',
} as const;

const exploreForwardArrow = (className: string) => `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>`;

function exploreRole(role: keyof typeof exploreDescriptions, href: string, label: string, symbol: IconName): string {
  return `<a class="explore-role" href="${esc(href)}" aria-labelledby="explore-${role}" aria-describedby="explore-${role}-detail">
    <span class="explore-role-symbol">${icon(symbol)}</span>
    <span class="explore-role-text"><strong id="explore-${role}">${label}</strong><span id="explore-${role}-detail">${exploreDescriptions[role]}</span></span>
    ${exploreForwardArrow('explore-role-arrow')}
  </a>`;
}

export function guestEntryHtml(welcome = false): string {
  const roles = (Object.keys(guestRoleLinks) as (keyof typeof guestRoleLinks)[]).filter((role) => role !== 'finance' || import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging');
  const label = (role: string) => role[0].toUpperCase() + role.slice(1);
  if (welcome) return `<main class="explore-welcome">
    <div class="explore-overview">
      <h1>Explore <span>Colour<wbr>strings</span></h1>
      <p class="explore-intro">Choose a role to get started.</p>
    </div>
    <nav class="guest-roles explore-role-list" aria-label="Choose a role">
      ${roles.map((role) => exploreRole(role, guestRoleLinks[role], label(role), guestRoleIcons[role])).join('')}
      ${admissionsGuestAvailable() ? exploreRole('admissions', '/explore/admissions/', 'Admissions', 'invite') : ''}
    </nav>
    <a class="explore-guide-link" href="/guide/" aria-labelledby="explore-guide-title" aria-describedby="explore-guide-detail">
      <span class="explore-guide-symbol">${icon('guide')}</span>
      <span class="explore-guide-label explore-role-text"><strong id="explore-guide-title">User guide</strong><span id="explore-guide-detail">How to use the Portal</span></span>
      ${exploreForwardArrow('explore-guide-arrow')}
    </a>
  </main>`;
  return `<main class="wrap"><div class="content"><div class="signin-card"><div class="card">
    <h1 class="signin-title">Explore the Portal</h1>
    <nav class="guest-roles" aria-label="Choose a role">
      ${roles.map((role) => `<a class="chg" href="${esc(guestRoleLinks[role])}">${icon(guestRoleIcons[role])}<span>${label(role)}</span></a>`).join('')}
      ${admissionsGuestAvailable() ? `<a class="chg" href="/explore/admissions/">${icon("people")}<span>Admissions</span></a>` : ''}
    </nav>
  </div></div></div></main>`;
}
