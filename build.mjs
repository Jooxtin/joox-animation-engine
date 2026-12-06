#!/usr/bin/env node
// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// Native ESM source is canonical; build validates it without reading an adjacent checkout.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isBuiltin} from 'node:module';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=fs.realpathSync(fileURLToPath(new URL('./',import.meta.url)));
const inRoot=p=>p===root||p.startsWith(root+path.sep);
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const rel=p=>path.relative(root,p).split(path.sep).join('/');
function checkFile(p){
  const info=fs.lstatSync(p);
  if(!inRoot(fs.realpathSync(p))||info.isSymbolicLink()||!info.isFile())throw Error('Unsafe package file: '+rel(p));
}
function walk(dir){
  if(fs.lstatSync(dir).isSymbolicLink())throw Error('Runtime directory cannot be a symlink: '+rel(dir));
  return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(e=>{
    const p=path.join(dir,e.name);
    if(e.isSymbolicLink())throw Error('Runtime entry cannot be a symlink: '+rel(p));
    return e.isDirectory()?walk(p):[p];
  });
}
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const local=['engine','comun','lab','demos','scripts'].flatMap(dir=>walk(path.join(root,dir)));
const entries=Object.values(pkg.exports).flatMap(x=>typeof x==='string'?[x]:Object.values(x));
for(const entry of entries){
  if(typeof entry!=='string'||!entry.startsWith('./'))throw Error('Exports must be explicit relative files');
  checkFile(path.resolve(root,entry));
}
const all=[...new Set([...local,...entries.map(e=>path.resolve(root,e))])];
const importSpec=/(?:^\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?|\bimport\s*\(\s*)['"]([^'"]+)['"]/gm;
for(const abs of all.filter(p=>/\.[cm]?js$/.test(p))){
  checkFile(abs);
  const contents=fs.readFileSync(abs,'utf8');
  for(const [,s] of contents.matchAll(importSpec)){
    if(!s.startsWith('.')){
      if(!isBuiltin(s)&&s!=='three')throw Error('Undeclared runtime import '+s+' in '+rel(abs));
      continue;
    }
    const target=path.resolve(path.dirname(abs),s);
    if(!inRoot(target))throw Error('Module import escapes package: '+s+' in '+rel(abs));
    if(rel(abs)==='lab/lab.mjs'&&s==='../node_modules/three/build/three.module.js')continue;
    checkFile(target);
  }
  const r=spawnSync(process.execPath,['--check',abs],{encoding:'utf8',timeout:10000});
  if(r.error||r.status!==0)throw Error('Syntax check failed '+rel(abs)+': '+(r.error??r.stderr));
}
const provenancePath=path.join(root,'engine/PROVENANCE.json');
checkFile(provenancePath);
const provenance=JSON.parse(fs.readFileSync(provenancePath,'utf8'));
const seen=new Set();
const origins=new Set(['jae-original-core','jae-local-support','jae-standalone']);
const required=new Set([...local.map(rel).filter(p=>
  (/\.(?:mjs|html|css|sh)$/.test(p)&& !p.endsWith('.test.mjs') && (!p.startsWith('scripts/') || p==='scripts/serve-lab.mjs'))
    || p==='lab/example-character.json'),
  ...entries.map(e=>e.slice(2))]);
for(const row of provenance){
  if(typeof row.destination!=='string'||!required.has(row.destination)||seen.has(row.destination)
    || !origins.has(row.origin)||row.license!=='Apache-2.0') throw Error('Invalid source inventory entry: '+row.destination);
  const p=path.resolve(root,row.destination);
  checkFile(p);seen.add(row.destination);
  row.packageSha256=sha(p);
}
if(seen.size!==required.size)throw Error('Missing inventory entries: '+[...required].filter(p=>!seen.has(p)).join(', '));
const inventory=provenance.map(p=>p.packageSha256+'  '+p.destination).sort().join('\n')+'\n';
const manifestPath=path.join(root,'engine/MANIFEST.sha256');
checkFile(manifestPath);
const json=JSON.stringify(provenance,null,2)+'\n';
if(fs.readFileSync(provenancePath,'utf8')!==json)fs.writeFileSync(provenancePath,json);
if(fs.readFileSync(manifestPath,'utf8')!==inventory)fs.writeFileSync(manifestPath,inventory);
console.log('Autonomous source build: '+all.filter(p=>/\.[cm]?js$/.test(p)).length+' JavaScript modules checked; '+seen.size+' source digests checked.');
