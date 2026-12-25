import { describe, expect, it } from 'vitest';
import { financePeople, financeProfileFacts } from '../../../apps/staff/src/financeProfiles';
import { deposits, extrasItems, invoices } from '../../../apps/staff/src/financeFixtures';

describe('Finance profile identity', () => {
  it('keeps same-name families, pupils and contacts separate by fixture identity', () => {
    const [one, two] = invoices;
    const pupil = two.children[0], contact = two.contacts[0];
    const deposit = deposits.find(row => row.pupilId === pupil.pupilId)!;
    const extra = extrasItems.find(row => row.pupilId === pupil.pupilId)!;
    const before = [two.family, pupil.pupil, contact.name, deposit.pupil, deposit.family, extra.pupil, extra.family];
    try {
      two.family = deposit.family = one.family;
      Object.assign(extra,{family:one.family});
      pupil.pupil = deposit.pupil = one.children[0].pupil;
      Object.assign(extra,{pupil:one.children[0].pupil});
      contact.name = one.contacts[0].name;
      const candidates = financePeople();
      expect(candidates.family.filter(value=>value.name===one.family).map(value=>value.id)).toEqual([one.familyId,two.familyId]);
      for (const [kind, first, second] of [
        ['family', one.familyId, two.familyId],
        ['student', one.children[0].pupilId, pupil.pupilId],
        ['parent', one.contacts[0].id, contact.id],
      ] as const) {
        const left = financeProfileFacts(kind,first)!;
        const right = financeProfileFacts(kind,second)!;
        expect(left.title).toBe(right.title);
        expect(Object.fromEntries(left.facts).Invoices).toBe(one.id);
        expect(Object.fromEntries(right.facts).Invoices).toBe(two.id);
      }
      expect(Object.fromEntries(financeProfileFacts('student',pupil.pupilId)!.facts).Extras).toContain(extra.item);
      expect(Object.fromEntries(financeProfileFacts('student',one.children[0].pupilId)!.facts).Extras).not.toContain(extra.item);
      expect(financeProfileFacts('student','nonexistent-person')).toBeUndefined();
    } finally {
      [two.family, pupil.pupil, contact.name, deposit.pupil, deposit.family] = before;
      Object.assign(extra,{pupil:before[5],family:before[6]});
    }
  });
});
