import {describe, expect, it} from 'vitest';
import {applyAdmissionAction as act, availableAdmissionActions, type AdmissionState} from './admissions';
const start: AdmissionState = {stage:'new',events:[]};
describe('Admissions workflow',()=>{
  it('allows the direct offer path without conflating offer, terms, finance or enrolment',()=>{
    const offered=act(start,'offer'), reminded=act(offered,'terms'), signed=act(reminded,'receive-terms');
    expect(reminded.stage).toBe('offered');
    expect(signed.stage).toBe('terms-received');
    expect(()=>act(offered,'handoff')).toThrow();
    expect(()=>act(signed,'enrol')).toThrow();
    const handoff=act(signed,'handoff');
    expect(()=>act(handoff,'enrol')).toThrow();
    expect(act(act(handoff,'ready'),'enrol')).toEqual({stage:'enrolled',events:['offer','terms','receive-terms','handoff','ready','enrol']});
  });
  it('records separate outcomes for an invitation and allows retry after a missed trial',()=>{
    const invited=act(start,'trial'), waited=act(invited,'did-not-attend');
    expect(waited.stage).toBe('waiting');
    expect(act(waited,'trial').stage).toBe('trial-invited');
    expect(act(act(invited,'attended'),'offer').stage).toBe('offered');
  });
  it('does not reopen closed cases or mutate the initial case',()=>{
    expect(availableAdmissionActions(act(start,'close'))).toEqual([]);
    expect(act(start,'withdraw')).toEqual({stage:'withdrawn',events:['withdraw']});
    expect(availableAdmissionActions(act(start,'withdraw'))).toEqual([]);
    const enrolled=act(act(act(act(act(start,'offer'),'receive-terms'),'handoff'),'ready'),'enrol');
    expect(()=>act(enrolled,'withdraw')).toThrow();
    expect(()=>act(start,'receive-terms')).toThrow();
    expect(start).toEqual({stage:'new',events:[]});
  });
});
