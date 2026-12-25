import { describe, expect, it } from 'vitest';
import { portalTypoMatch } from './portalSearchMatching';
import { matchingSuggestions } from './suggest';

describe('Portal search typo fallback', () => {
  const bellmere = {id:'1',label:'Idris Bellmere',hint:'Teacher'};
  it('matches a single missing, extra, wrong or transposed letter in a name or page', () => {
    for (const query of ['Belmere','Bellmmere','Bellmire','Bellmeer',' Idris Belmere ']) {
      expect(portalTypoMatch(query,bellmere.label),query).toBe(true);
    }
    expect(portalTypoMatch('Regitsers','Registers')).toBe(true);
    expect(portalTypoMatch('Belmire',bellmere.label)).toBe(false);
    expect(portalTypoMatch('nel','Nell Wrenford')).toBe(false);
    expect(portalTypoMatch('anything zz',bellmere.label)).toBe(false);
  });
  it('puts unchanged case-insensitive substring matches, including hints, ahead of near matches', () => {
    const literal = {id:'2',label:'Etta Belmere'};
    const hint = {id:'3',label:'Nell Wrenford',hint:'Belmere'};
    const items = [bellmere,literal,hint];
    expect(matchingSuggestions(items,'belmere',portalTypoMatch)).toEqual([literal,hint,bellmere]);
    expect(matchingSuggestions(items,'bellmere',portalTypoMatch)).toEqual([bellmere,literal]);
    expect(matchingSuggestions(items,'bell',portalTypoMatch)[0]).toBe(bellmere);
  });
  it('keeps ordinary workflow matchers exact and retains the existing six-result limit', () => {
    expect(matchingSuggestions([bellmere],'belmere')).toEqual([]);
    expect(matchingSuggestions([{id:'4',label:'Staff record',hint:'Bellmere'}],'belmere',portalTypoMatch)).toEqual([]);
    const matches = Array.from({length:7},(_,i)=>({id:String(i+10),label:`Belmere ${i}`}));
    expect(matchingSuggestions([bellmere,...matches],'belmere',portalTypoMatch)).toEqual(matches.slice(0,6));
    expect(matchingSuggestions([bellmere,...matches.slice(0,5)],'belmere',portalTypoMatch)).toEqual([...matches.slice(0,5),bellmere]);
  });
});
