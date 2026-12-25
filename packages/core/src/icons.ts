// Button icons: one place, one style (24px grid, 2px round line, current colour).
// To add one: add a name and its path markup below, then use icon("name") before the button label.
const PATHS = {
  guide: '<path d="M12 6.5c-3-2-5.5-2-9-1v13c3.5-1 6-1 9 1 3-2 5.5-2 9-1v-13c-3.5-1-6-1-9 1zm0 0v13"/>',
  arrow: '<path d="m10 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  teaching: '<rect x="3" y="3" width="18" height="12" rx="2"/><path d="M8 21l4-6 4 6M8 9h8"/>',
  office: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12a20 20 0 0 0 18 0m-9 0v3"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  register: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2m-6 9 2 2 4-5"/>',
  activity: '<path d="M3 12h4l3-6 4 12 3-6h4"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  room: '<path d="M5 21h14M7 21V4h10v17m-4-9h.01"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2"/>',
  report: '<path d="M6 3h8l4 4v14H6zM14 3v5h4m-9 5h6m-6 4h6"/>',
  invoice: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zm4 6h6m-6 4h6"/>',
  invite: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m3-13v6m-3-3h6"/>',
  note: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 8.5l3 3"/>',
  message: '<path d="M20 4H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4l4 3v-3h8a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/>',
  contact: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8" cy="10" r="1.5"/><path d="M5.5 15c.4-2.3 4.6-2.3 5 0M13 10h4m-4 4h4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cancel: '<circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkall: '<path d="M2.5 12.5l4.5 4.5L15 8.5"/><path d="M11 16.5l1 1L21.5 8"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
} as const;
export type IconName = keyof typeof PATHS;
export const icon = (name: IconName): string =>
  `<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
