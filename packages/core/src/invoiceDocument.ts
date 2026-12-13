import logo from './logo.jpg?inline';

interface InvoiceLine { student: string; item: string; pence: number }
export interface InvoiceDocument { id: string; issued: string; recipient: string; lines: InvoiceLine[]; adjustments?: InvoiceLine[]; termOnly?: boolean; schedule?: string[]; staffPayPeriod?: string }
const money = (pence: number) => `${pence < 0 ? '-' : ''}£${(Math.abs(pence) / 100).toFixed(2)}`;
const escapePdf = (value: string) => value.replace(/[^\x20-\x7e£]/g, ' ').replace(/[()\\]/g, '\\$&').replace(/£/g, '\\243');
const sum = (lines: InvoiceLine[]) => lines.reduce((a, row) => a + row.pence, 0);
/** The school-issued layout with invented invoice details. It is not a payment request. */
export function sampleInvoicePdf(doc: InvoiceDocument): string {
  const jpg = atob(logo.slice(logo.indexOf(',') + 1));
  const out: string[] = ['0 g', 'q 165 0 0 69 331 713 cm /Logo Do Q'];
  const label = (str: string, x: number, y: number, size = 11, bold = false) => out.push(`BT /${bold ? 'Bold' : 'Regular'} ${size} Tf ${x} ${y} Td (${escapePdf(str)}) Tj ET`);
  const rule = (y: number) => out.push(`0.47 G 1 w 42 ${y} m 507 ${y} l S`);
  label('Invoice', 42, 785, 17, true);
  label('Colourstrings Music School', 42, 759);
  label('Issuer address not supplied', 42, 745);
  label(`Invoice Number: ${doc.id}`, 42, 722);
  label(`Issued on: ${doc.issued}`, 42, 702);
  label(doc.recipient, 42, 681);
  label(doc.staffPayPeriod ? `Pay period: ${doc.staffPayPeriod}` : 'Billing address not supplied', 42, 667);
  label(doc.staffPayPeriod ? 'Teacher' : 'Student Name', 45, 638, 11, true); label('Item', 175, 638, 11, true); label('Cost', 432, 638, 11, true);
  let y = 622;
  const rows = (lines: InvoiceLine[]) => { for (const row of lines) { label(row.student, 45, y, 10); label(row.item, 175, y, 10); label(money(row.pence), 432, y, 10); y -= 16; } };
  const total = (name: string, pence: number) => { rule(y + 9); label(name, 45, y - 2); label(money(pence), 432, y - 2, 11, true); rule(y - 7); y -= 29; };
  const adjustments = doc.adjustments ?? [], subtotal = sum(doc.lines), net = subtotal + sum(adjustments);
  rows(doc.lines); total(adjustments.length ? 'Tuition subtotal' : doc.termOnly ? 'Invoice total' : 'Total', subtotal);
  if (doc.schedule) {
    if (adjustments.length) { label('Adjustments', 42, y, 13, true); y -= 20; rows(adjustments); total('Total Adjustments', sum(adjustments)); }
    if (!doc.termOnly) total('Annual Total', net);
    for (const line of doc.schedule) { label(line, 42, y); y -= 16; }
  } else {
    label(`Total of all items: ${money(sum(doc.lines))}`, 42, y); y -= 19;
    if (!doc.staffPayPeriod) { label('To be paid in a single payment.', 42, y); y -= 16; }
  }
  label('Not a payment request. Do not pay.', 42, y - 15, 10, true);
  const stream = out.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /Regular 4 0 R /Bold 5 0 R >> /XObject << /Logo 6 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Type /XObject /Subtype /Image /Width 764 /Height 321 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n${jpg}\nendstream`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let text = '%PDF-1.4\n'; const offsets: number[] = [];
  objects.forEach((obj, i) => { offsets.push(text.length); text += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = text.length;
  text += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return 'data:application/pdf;base64,' + btoa(text);
}
