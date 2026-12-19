import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const repo=fileURLToPath(new URL('../../',import.meta.url));
const row=(run_number,id,conclusion)=>({run_number,id,run_attempt:1,conclusion});

test('a deliberately blocked no-write run does not replace the unresolved Production incident',()=>{
  const dir=mkdtempSync(join(tmpdir(),'portal-incident-gate-'));
  try {
    const mock=join(dir,'gh'), output=join(dir,'output');
    writeFileSync(mock,'#!/bin/sh\nprintf "%s\\n" "$GH_MOCK_RESPONSE"\n',{mode:0o700});
    const gate=(number, prior, acknowledged='')=>{
      writeFileSync(output,'');
      const child=spawnSync('bash',['scripts/production-incident-gate.sh'],{cwd:repo,encoding:'utf8',env:{...process.env,
        PATH:`${dir}:${process.env.PATH}`,GITHUB_REPOSITORY:'nickcaplan/colourstrings-portal-app',
        GITHUB_OUTPUT:output,GITHUB_RUN_NUMBER:String(number),ACKNOWLEDGED_FAILURE:acknowledged,
        GH_MOCK_RESPONSE:JSON.stringify({workflow_runs:prior})}});
      assert.equal(child.status,0,child.stderr);
      return {stdout:child.stdout,outputs:readFileSync(output,'utf8')};
    };
    const first=[row(10,1010,'success'),row(11,1011,'failure')];
    const blocked=gate(12,first);
    assert.equal(blocked.outputs,'');
    assert.match(blocked.stdout,/failed publish run 1011/);
    // A clean exit with no ready output becomes a successful, non-deploying run.
    const later=[...first,row(12,1012,'success')];
    const wrongAcknowledge=gate(13,later,'1012');
    assert.equal(wrongAcknowledge.outputs,'');
    assert.match(wrongAcknowledge.stdout,/failed publish run 1011/);
    assert.deepEqual(gate(14,later,'1011'),{stdout:'',outputs:'ready=true\n'});
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
