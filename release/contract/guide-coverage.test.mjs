import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifyGuideCoverage } from './guide-coverage.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
function scenario(){
  const paths=['mobile-light','mobile-dark','desktop-light','desktop-dark'].map(x=>`assets/shots/current/chooser--${x}.webp`);
  const page='<h1 id="chooser">Explore Colourstrings</h1>'+paths.map(x=>`<img src="${x}">`).join('');
  const files={'getting-started.html':page,...Object.fromEntries(paths.map(x=>[x,'picture']))};
  return {inventory:['explore/chooser'],sourceDigest:hash('checked source'),coverage:{version:1,appSource:hash('checked source'),features:{'explore/chooser':{page:'getting-started.html',anchor:'chooser',text:'Explore Colourstrings'}},exceptions:{'school/login':{reason:'Explore does not connect to school accounts.',check:'school-login'}},screenshots:{chooser:{feature:'explore/chooser',surface:hash('current render signatures')}}},availability:{'school-login':false},readGuide:async file=>files[file],readInApp:async()=>'',proof:{files:Object.fromEntries(Object.entries(files).map(([name,bytes])=>[name,hash(bytes)])),surfaces:{'explore/chooser':hash('current render signatures')}}};
}
test('passes when exact files, coverage and screen signatures match',async()=>{assert.deepEqual(await verifyGuideCoverage(scenario()),{features:1,exceptions:1,screenshots:4});});
test('missing feature fails',async()=>{const inData=scenario();inData.inventory.push('finance/deposits');await assert.rejects(verifyGuideCoverage(inData),/Shipped feature missing.*finance\/deposits/);});
test('missing heading fails',async()=>{const inData=scenario();inData.coverage.features['explore/chooser'].anchor='old-heading';await assert.rejects(verifyGuideCoverage(inData),/Guide anchor missing/);});
test('stale rendered subject requires fresh screenshot evidence',async()=>{const inData=scenario();inData.proof.surfaces['explore/chooser']=hash('changed render');await assert.rejects(verifyGuideCoverage(inData),/Screenshot needs current Portal evidence/);});
test('missing theme variant fails',async()=>{const inData=scenario();delete inData.proof.files['assets/shots/current/chooser--mobile-dark.webp'];await assert.rejects(verifyGuideCoverage(inData),/Screenshot variant not pinned/);});
test('unexpected or unenforced exceptions fail',async()=>{const inData=scenario();inData.availability['school-login']=true;await assert.rejects(verifyGuideCoverage(inData),/Guide exception no longer holds/);});
test('wrong hosted guide version fails',async()=>{const inData=scenario(),read=inData.readGuide;inData.readGuide=file=>file.endsWith('mobile-dark.webp')?'stale pixels':read(file);await assert.rejects(verifyGuideCoverage(inData),/Published guide differs/);});

test('changed Portal source requires an independent guide review even if navigation is unchanged',async()=>{const inData=scenario();inData.sourceDigest=hash('changed source');await assert.rejects(verifyGuideCoverage(inData),/Portal UI source changed/);});
