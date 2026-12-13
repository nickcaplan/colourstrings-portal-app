// A per-document write gate for the fictional Portal. Navigation and reads stay available.
let active = false;
export const tourReadOnly = (): boolean => active;
export function beginTourReadOnly(): (() => void) | undefined {
  if (active) return;
  active = true;
  return () => { active = false; };
}
export function requireTourWritable(): void {
  if (active) throw new Error('Exit the tour to make changes.');
}
