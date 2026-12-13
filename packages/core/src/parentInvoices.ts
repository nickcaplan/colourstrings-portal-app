/** Separate fictional parent examples. The app never reads the Office invoices ledger. */
export interface ParentInvoice {
  id: string; description: string; issued: string; total: number; paid: number; dueNow: number; timingNote?: string;
}
export const SAMPLE_PARENT_INVOICES: readonly (readonly ParentInvoice[])[] = [
  [
    { id: 'FAM-204', description: 'Autumn term tuition', issued: '7 September 2026', total: 48600, paid: 32400, dueNow: 16200 },
    { id: 'FAM-117', description: 'Summer term tuition', issued: '20 April 2026', total: 45600, paid: 45600, dueNow: 0 },
  ],
  [{ id: 'FAM-309', description: 'Autumn term tuition', issued: '7 September 2026', total: 31200, paid: 10400, dueNow: 10400 }],
];

// Guest-only example for the existing fictional household. No standard invoice changes.
export const GUEST_NOT_YET_DUE: ParentInvoice = {
  id: 'FAM-412', description: 'Spring term tuition', issued: '12 December 2026', total: 42000, paid: 0, dueNow: 0,
  timingNote: 'Payment date not available.',
};
