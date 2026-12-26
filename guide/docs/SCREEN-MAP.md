# Screen map — portal screens to guide pages

Every portal screen below was walked in a real browser on the test build on **11 December 2026**.
When a portal release changes one of these screens, update its guide page and re-shoot its screenshots (see `RELEASE-CHECKLIST.md`).

## Shell (both apps)

| Portal screen / route | Guide page | Verified |
| --- | --- | --- |
| Explore Colourstrings (`/explore/`, no sign-in; Teacher, Office, Finance, Parent and Admissions; separate User guide box with a book and forward arrow below the role choices) | getting-started.html | 21 Dec 2026 |
| Account menu: Switch view, Take a tour, User guide; Admissions has a role-only Profile; long menus use the page, without paging | getting-started.html | 25 Dec 2026, Staging candidate |
| Portal and Guide search: suggested pages, icon-only X dismisses without navigation; Portal search matches exact text first, allows small typos, opens teacher and pupil profiles by name and restores the query on Back | getting-started.html#search-the-portal | 25 Dec 2026 |
| Shared Menu: current section, Search where available, X and theme controls; long menus use the page, without paging | getting-started.html | 26 Dec 2026, Staging candidate |
| Teachers directory with instrument/class filter, contact and new message in all five Staging roles, with the shared Portal menu and linked teacher names in the composer, plus Office-only staff status, personal and parking details and current pupils (`/explore/staff/teacher-contacts/`) | getting-started.html | 26 Dec 2026, Staging candidate |
| Notifications bell | getting-started.html | 11 Dec 2026 |
| Profile (`/staff/profile`, `/parents/profile`) — not reachable in the no-login preview | not covered for now | 11 Dec 2026 |

## Staff — teacher view

| Portal screen / route | Guide page | Verified |
| --- | --- | --- |
| Teacher profile from a name: teaching areas and Message teacher; Back restores Search | getting-started.html#search-the-portal | 25 Dec 2026, Staging candidate |
| Teacher home (`/staff/`) | teacher-register.html (intro) | 11 Dec 2026 |
| Register day view (`/staff/register`, `/staff/register/<date>`) | teacher-register.html | 11 Dec 2026 |
| Status picker (Present/Late/Absent/Cancelled/N/A) | teacher-register.html | 11 Dec 2026 |
| All present for the day; Add/Cancel a lesson | teacher-register.html | 11 Dec 2026 |
| Lesson note dialog (visible-to-parents switch) | teacher-notes.html | 11 Dec 2026 |
| Email household from register row | teacher-notes.html | 11 Dec 2026 |
| Timetable (`/staff/timetable`) | teacher-timetable.html | 11 Dec 2026 |
| Teacher reports in Notes when the round is open (`/staff/reports` legacy route) | teacher-reports.html | 11 Dec 2026 |
| Messages + New message + recipient picker (`/staff/messages`) | teacher-messages.html | 11 Dec 2026 |
| Teacher Home sample staff invoice (`/explore/staff/`) | teacher-invoices.html | 26 Dec 2026; choose a pay period before adding a sample to the browser-only queue |

## Staff — office view

| Portal screen / route | Guide page | Verified |
| --- | --- | --- |
| Office home (`/staff/`) | office-dashboard.html | 11 Dec 2026 |
| Registers overview, filter-preserving Back, and teacher profile (`/staff/registers`, `/staff/teachers/<id>`) | office-registers.html | 25 Dec 2026, Staging candidate |
| Activity log (`/staff/activity`) | office-activity.html | 11 Dec 2026 |
| People and roles, including opening a pupil page (`/staff/pupils/<id>`) or teacher contact (`/explore/staff/people/`) | office-people.html | 24 Dec 2026, Staging candidate |
| Onboarding and invites (unavailable in tour; legacy `/staff/onboarding`, `/staff/invites`) | office-onboarding.html | 11 Dec 2026 |
| Rooms (`/staff/rooms`): room fields first, with a separate teacher profile link | office-rooms.html | 25 Dec 2026, Staging candidate |
| Report progress in Office Notes (`/staff/reports` legacy route) | office-reports.html | 11 Dec 2026 |
| Finance: family balances, payment exceptions, payment reminders, deposits, extras invoices, staff invoices and bursary report (`/explore/finance/`) | office-finance.html | 18 Dec 2026; Family balances search, status and Totals rechecked 19 Dec 2026; overlay dismissal rechecked 23 Dec 2026; Finance profile and return checked 25 Dec 2026 |

## Parents app

| Portal screen / route | Guide page | Verified |
| --- | --- | --- |
| Parent home, family and teacher profiles (`/parents/`, `/parents/carers/<id>`, `/parents/pupils/<id>`, `/parents/teachers/<id>`) | parent-home.html | 25 Dec 2026, Staging candidate |
| Report an absence dialog | parent-home.html | 11 Dec 2026 |
| Timetable (`/parents/timetable`) | parent-timetable.html | 11 Dec 2026 |
| Register / attendance (`/parents/register`) | parent-register.html | 11 Dec 2026 |
| Invoices (`/explore/parents/invoices`) | parent-invoices.html | 13 Dec 2026 |
| Reports for families with visible reports (`/parents/reports`) | parent-reports.html | 11 Dec 2026 |
| Messages + New message (`/parents/messages`) | parent-messages.html | 11 Dec 2026 |

## Known not live (documented on not-yet-live.html)

Real email sending; real accounts and data; real billing and payments; teacher-to-teacher messaging.

## In preview, not on the hosted test build (builder branch portal-feedback-all, local commits through 03e99ee, 11 Dec 2026)

| Portal screen / route | Guide page | Status |
| --- | --- | --- |
| Desktop layout refresh, picker without Done, Reports landing expanded, name-as-heading Home | teacher-register.html, teacher-reports.html, teacher-messages.html (when live) | preview only; re-walk these screens when the preview deploys and update the pages then |

## Contextual User guide links

Both Portal menus link to the Guide chapter for the visible Teacher, Office or Parent screen. Finance links to the current section of the Finance chapter, including Family balances, Staff invoices, Payment exceptions, Payment reminders, Deposits, Extras invoices and Bursary report. The Teachers directory opens the matching Getting started section. Admissions keeps its own guide, and the role chooser opens the Guide welcome page.

## Link styling recheck, 25 December 2026

Profile links use arrows in the Portal. Recaptured the affected phone and desktop examples in both themes for Office home, activity, registers, rooms, people and the teacher records; Teacher register, status and message examples; Parent home, absence, timetable, attendance and family profile; and the Finance balances, sections and staff invoices examples. The Guide also uses arrows in article text and button-style links to open full-size screenshots or return to Explore.

## Copy review

- Welcome, Getting started, Teacher messages/reports/invoices, Office reports/registers, Finance, Parent reports/invoices and Not live yet use plain language about where edits are saved and which services are unavailable. Finance reminder steps are paired with the Portal copy PR; do not publish the guide ahead of that change.
- The Admissions guide remains in the Portal and is linked from Getting started.

### Phone navigation

The shared Portal and Guide menus fit without scrolling. If compact spacing still cannot fit every item, the drawer shows arrows to turn pages. Search results and long content on a Guide page are separate from menus.
