const INDEX = '/guide/';
const START = 'getting-started';
const FINANCE = 'office-finance';
const article = (page: string, section?: string) => `${INDEX}${page}${section ? `#${section}` : ''}`;
const financeSections = new Map([
  ['','family-balances'], ['balances','family-balances'], ['exceptions','payment-exceptions'],
  ['reminders','payment-reminders'], ['deposits','deposits'], ['extras','extras-invoices'],
  ['staff','staff-invoices'], ['bursary','bursary-report'],
]);
export const financeGuideDestination = (view: string) => article(FINANCE, financeSections.get(view));
const parentChapters = new Map([
  ['', 'parent-home'], ['timetable','parent-timetable'], ['register','parent-register'], ['reports','parent-reports'],
  ['messages','parent-messages'], ['invoices','parent-invoices'], ['teachers','parent-home'],
  ['pupils','parent-home'], ['carers','parent-home'],
]);
const teacherChapters = new Map([
  ['', 'teacher-register'], ['register','teacher-register'], ['timetable','teacher-timetable'],
  ['notes','teacher-notes'], ['reports','teacher-reports'], ['messages','teacher-messages'],
]);
const officeChapters = new Map([
  ['', 'office-dashboard'], ['registers','office-registers'], ['teachers','office-registers'], ['people','office-people'],
  ['pupils','office-people'], ['carers','office-people'], ['activity','office-activity'], ['rooms','office-rooms'],
  ['onboarding','office-onboarding'], ['invites','office-onboarding'], ['notes','office-reports'], ['reports','office-reports'],
]);

/** Choose from published Guide sections only. Active view comes from the app,
 * never role/person identifiers or query parameters supplied by the URL. */
export function guideDestination(role: string, pathname: string): string {
  if (!role) return INDEX;
  const segments = pathname.split('/').filter(Boolean);
  if (segments[0] === 'explore') segments.shift();
  const [app, view = '', detail = ''] = segments;
  if (app === 'staff' && view === 'teacher-contacts') return role === 'admissions' ? '/explore/admissions/guide/' : article(START,'find-a-teacher');
  if (role === 'admissions' && app === 'admissions') return '/explore/admissions/guide/';
  if (role === 'finance' && app === 'finance') return financeGuideDestination(view);
  if (role === 'office' && app === 'staff' && view === 'finance') return financeGuideDestination(detail);
  if (role === 'parent' && app === 'parents') return article(parentChapters.get(view) ?? START);
  if (role === 'teacher' && app === 'staff') {
    if (['teachers','pupils','carers'].includes(view)) return article(START,'search-the-portal');
    return article(teacherChapters.get(view) ?? START);
  }
  if (role === 'office' && app === 'staff') return article(officeChapters.get(view) ?? START);
  return article(START);
}
