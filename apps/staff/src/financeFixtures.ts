import { stagingDirectEntry } from "@cms/core";
const fullNames = typeof location !== 'undefined' && stagingDirectEntry();
const clean = import.meta.env.VITE_STAGING_FICTION === '1' || import.meta.env.MODE === 'portal-guest';
// Fictional finance fixtures. Due now is supplied, not calculated from a schedule.
export const invoices = [
  { id: 'EX-104', family: (clean ? 'Glenmere family' : 'Alder family'), pupils: (clean ? (clean ? (clean ? (clean ? (clean ? (clean ? (clean ? (clean ? (clean ? (clean ? (clean ? 'Lyra and Otis' : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli') : 'Maya and Eli'), total: 64800, tuition: 64800, posted: [21600, 21600], dueNow: 10800, contacts: [{ id: 'a1', name: (clean ? (fullNames ? 'Remy Glenmere' : 'Remy') : 'Casey') }, { id: 'a2', name: (clean ? (fullNames ? 'Willa Glenmere' : 'Willa') : 'Taylor') }] },
  { id: 'EX-128', family: (clean ? 'Sorrelby family' : 'Rowan family'), pupils: (clean ? 'Nia' : 'Sam'), total: 36000, tuition: 33600, posted: [12000], dueNow: 0, contacts: [{ id: 'r1', name: (clean ? (fullNames ? 'Perry Sorrelby' : 'Perry') : 'Morgan') }] },
  { id: 'EX-136', family: (clean ? 'Foxhollow family' : 'Hawthorn family'), pupils: (clean ? 'Tariq' : 'Avery'), total: 24000, tuition: 24000, posted: [24000], dueNow: 0, contacts: [{ id: 'h1', name: (clean ? (fullNames ? 'Sera Foxhollow' : 'Sera') : 'Jamie') }] },
  ...(clean ? [{ id: 'EX-142', family: 'Mossvale family', pupils: 'Finch', total: 20000, tuition: 20000, posted: [22500], dueNow: 0, contacts: [{ id: 'm1', name: fullNames ? 'Pip Mossvale' : 'Pip' }] }] : []),
];
export type Invoice = typeof invoices[number];

// Invented bank matches and instalment dates for the fictional guest Finance flow.
export const useFictionalInvoiceTools = import.meta.env.MODE === 'portal-guest' && import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging' && typeof location !== 'undefined' && location.protocol === 'https:' && (
  location.hostname === 'staging.colourstrings-portal.pages.dev' || (stagingDirectEntry() && location.hostname === 'colourstrings-portal-staging.pages.dev') || (
    location.hostname === 'colourstrings-portal.pages.dev' && import.meta.env.VITE_PORTAL_PUBLIC_ENTRY === '1' &&
    import.meta.env.VITE_PORTAL_SHARED_PRELAUNCH === '1' && import.meta.env.VITE_PORTAL_PUBLIC_SAMPLE_INVOICES === '1'
  )
);
const glenmereRows = [
  {date:'12 September 2026', pence:10800, state:'Paid', matched:'12 September · BANK-GL-01'},
  {date:'10 October 2026', pence:10800, state:'Paid', matched:'10 October · BANK-GL-02'},
  {date:'7 November 2026', pence:10800, state:'Paid', matched:'7 November · BANK-GL-03'},
  {date:'28 November 2026', pence:10800, state:'Paid', matched:'28 November · BANK-GL-04'},
  {date:'5 December 2026', pence:10800, state:'Due now', matched:''},
  {date:'16 January 2027', pence:10800, state:'Not yet due', matched:''},
] as const;
export const invoiceLedger = (id: string) => useFictionalInvoiceTools && id === 'EX-104' ? glenmereRows : [];

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
export const amount = (pence: number) => gbp.format(pence / 100);
export const paid = (invoice: Invoice) => invoice.posted.reduce((a, b) => a + b, 0);
export const owed = (invoice: Invoice) => invoice.total - paid(invoice);
export const bankExceptions = [
  { id: 'BANK-EX-01', date: '8 December 2026', reference: (clean ? 'MOSSVALE 882' : 'ALDER 882'), amount: 10800, type: 'Unmatched' },
  { id: 'BANK-EX-02', date: '9 December 2026', reference: (clean ? 'SORRELBY EX-128' : 'ROWAN EX-128'), amount: 12000, type: 'Possible duplicate' },
  { id: 'BANK-EX-03', date: '10 December 2026', reference: (clean ? 'FOXHOLLOW RETURN' : 'HAWTHORN RETURN'), amount: -9500, type: 'Returned' },
] as const;

// Fictional deposits, extras, staff-invoice and bursary fixtures. Read-only demo data; no money moves.
export const deposits = [
  { pupil: (clean ? 'Lyra' : 'Maya'), family: (clean ? 'Glenmere family' : 'Alder family'), total: 15000, invoiced: 10000, bursary: 2500, held: 2500 },
  { pupil: (clean ? 'Otis' : 'Eli'), family: (clean ? 'Glenmere family' : 'Alder family'), total: 15000, invoiced: 15000, bursary: 0, held: 0 },
  { pupil: (clean ? 'Nia' : 'Sam'), family: (clean ? 'Sorrelby family' : 'Rowan family'), total: 12000, invoiced: 9000, bursary: 0, held: 3000 },
  { pupil: (clean ? 'Tariq' : 'Avery'), family: (clean ? 'Foxhollow family' : 'Hawthorn family'), total: 12000, invoiced: 6000, bursary: 6000, held: 0 },
];
export const depositOutstanding = (d: typeof deposits[number]) => d.total - d.invoiced - d.bursary - d.held;
export const depositTransactions = [
  { id: 'DEP-31', date: '2 December 2026', pupil: (clean ? 'Lyra' : 'Maya'), detail: 'Deposit invoice part posted', amount: 5000, refund: false },
  { id: 'DEP-32', date: '4 December 2026', pupil: (clean ? 'Nia' : 'Sam'), detail: 'Deposit held on withdrawal notice', amount: 3000, refund: false },
  { id: 'DEP-33', date: '7 December 2026', pupil: (clean ? 'Otis' : 'Eli'), detail: 'Deposit refund after final invoice', amount: -2500, refund: true },
  { id: 'DEP-34', date: '9 December 2026', pupil: (clean ? 'Tariq' : 'Avery'), detail: 'Bursary award applied', amount: 6000, refund: false },
] as const;
export const extrasItems = [
  { id: 'X-211', family: (clean ? 'Glenmere family' : 'Alder family'), pupil: (clean ? 'Lyra' : 'Maya'), item: 'Music book loan, autumn term', amount: 1800, status: 'Marked for next invoice' },
  { id: 'X-214', family: (clean ? 'Sorrelby family' : 'Rowan family'), pupil: (clean ? 'Nia' : 'Sam'), item: 'Concert accompanist fee', amount: 3500, status: 'Marked for next invoice' },
  { id: 'X-219', family: (clean ? 'Foxhollow family' : 'Hawthorn family'), pupil: (clean ? 'Tariq' : 'Avery'), item: 'Graded exam entry', amount: 4200, status: 'Added to EX-136' },
] as const;
export const payPeriods = [
  { id: 'PP-10', label: 'Autumn 2026, second half', short: 'Autumn 2026 (2)', start: '2 November 2026', end: '18 December 2026' },
  { id: 'PP-11', label: 'Spring 2027, first half', short: 'Spring 2027 (1)', start: '4 January 2027', end: '12 February 2027' },
] as const;
export const staffNames = clean ? ['Nell Wrenford', 'Idris Bellmere', 'Cleo Fernwick'] as const : ['Orla Fernholm', 'Soren Malloway', 'Mila Westfen'] as const;
export const staffInvoiceSeed = clean ? [
  { id: 'FI-11', staff: 'Nell Wrenford', period: 'Autumn 2026, second half', file: 'teacher-invoice-11.pdf', state: 'Submitted', at: '3 December 2026' },
] as const : [
  { id: 'SI-88', staff: 'Orla Fernholm', period: 'Autumn 2026, second half', file: 'orla-autumn-2.pdf', state: 'Submitted', at: '8 December 2026' },
  { id: 'SI-89', staff: 'Soren Malloway', period: 'Autumn 2026, second half', file: 'soren-autumn-2.docx', state: 'Under review', at: '10 December 2026' },
] as const;
export const bursaries: Record<string, { pupil: string; family: string; award: number; note: string }[]> = {
  '2026': [
    { pupil: (clean ? 'Lyra' : 'Maya'), family: (clean ? 'Glenmere family' : 'Alder family'), award: 2500, note: 'Trustee approved, autumn review' },
    { pupil: (clean ? 'Tariq' : 'Avery'), family: (clean ? 'Foxhollow family' : 'Hawthorn family'), award: 6000, note: 'Trustee approved, annual' },
  ],
  '2025': [{ pupil: (clean ? 'Nia' : 'Sam'), family: (clean ? 'Sorrelby family' : 'Rowan family'), award: 3000, note: 'Trustee approved, spring review' }],
};
