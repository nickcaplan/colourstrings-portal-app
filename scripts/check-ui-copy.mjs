import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';

const banned = /\b(?:fictional|demo|test)\b/i;
const failures = [];
function check(text, file, line, knownUI = false) {
  const copy = text.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/gi,' ').trim();
  if (banned.test(copy) && (knownUI || /\s/.test(copy))) failures.push(`${file}:${line}: ${copy.slice(0,120)}`);
}
function visitDirectory(root) {
  for (const entry of readdirSync(root,{withFileTypes:true})) {
    const file=join(root,entry.name);
    if (entry.isDirectory()) visitDirectory(file);
    if (!entry.isFile() || !file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
    const source=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
    const visit=node=>{
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
        const at=source.getLineAndCharacterOfPosition(node.getStart(source)).line+1;
        const value=node.text;
        // Template tokens may finish mid-element at a substitution. Check plain
        // text and text nodes, without mistaking storage keys/markup for copy.
        if (!/[<>]/.test(value)) check(value,file,at);
        for (const m of value.matchAll(/>([^<>]+)</g)) check(m[1],file,at,true);
        for (const m of value.matchAll(/\b(?:aria-label|title|alt|placeholder)=["']([^"']+)["']/g)) check(m[1],file,at,true);
      }
      ts.forEachChild(node,visit);
    };visit(source);
  }
}
for (const root of ['apps/staff/src','apps/parents/src','packages/core/src']) visitDirectory(root);
assert.equal(failures.length,0,failures.join('\n'));
console.log('PASS Portal user-facing copy guard');
