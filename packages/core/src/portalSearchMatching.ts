// Only the Portal header opts into this fallback. Compare complete words or
// phrases in the displayed label, not role hints or data outside the current list.
const words = /[\p{L}\p{N}\p{M}]+(?:['’\-][\p{L}\p{N}\p{M}]+)*/gu;
const spelling = (text: string) => (text.toLowerCase().normalize('NFC').match(words) ?? []).join(' ');

function oneEdit(a: string[], b: string[]): boolean {
  if (a.length > b.length) return oneEdit(b, a);
  if (b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i).every((c,j) => c === b[i+j+1]);
  if (i === a.length) return false;
  if (a.slice(i+1).every((c,j) => c === b[i+1+j])) return true;
  return i+1 < a.length && a[i] === b[i+1] && a[i+1] === b[i] && a.slice(i+2).every((c,j) => c === b[i+2+j]);
}

export function portalTypoMatch(query: string, label: string): boolean {
  const normal = spelling(query);
  if ((normal.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 4) return false;
  const q = Array.from(normal), terms = spelling(label).split(' ');
  for (let start = 0; start < terms.length; start++) {
    let text: string[] = [];
    for (let end = start; end < terms.length; end++) {
      text = [...text, ...(end === start ? [] : [' ']), ...Array.from(terms[end])];
      if (text.length > q.length + 1) break;
      if (oneEdit(q, text)) return true;
    }
  }
  return false;
}
