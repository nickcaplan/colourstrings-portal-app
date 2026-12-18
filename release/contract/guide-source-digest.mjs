import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export function guideSourceDigest(root=fileURLToPath(new URL('../..',import.meta.url))){
  const roots=['apps/staff/src','apps/parents/src','packages/core/src'];
  const tracked=execFileSync('git',['ls-files','-z','--',...roots],{cwd:root,encoding:'utf8'}).split('\0').filter(p=>p&&!/\.test\.[a-z]+$/.test(p)).sort();
  if(tracked.length<3)throw new Error('Missing Portal UI source inventory');
  const hash=createHash('sha256');
  for(const file of tracked){const data=readFileSync(resolve(root,file));hash.update(`${file}\0${data.length}\0`);hash.update(data);}
  return hash.digest('hex');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)console.log(guideSourceDigest(process.argv[2]));
