// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// Exact path inventories for the public source tree and the npm distribution.
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=path=>readFileSync(join(root,path),'utf8');
function manifest(name){
  const paths=read(name).trimEnd().split('\n');
  assert.ok(paths.length>1&&paths.length===new Set(paths).size,name+': empty or duplicate paths');
  for(const path of paths){
    assert.match(path,/^(?:[\w.-]+\/)*[\w.-]+$/);
    assert.ok(!path.split('/').some(p=>p==='.'||p==='..'),name+': invalid path '+path);
  }
  assert.deepEqual(paths,[...paths].sort(),name+': paths not sorted');
  return paths;
}
function compare(label,wanted,found){
  const a=new Set(wanted),b=new Set(found);
  const extra=found.filter(path=>!a.has(path)),missing=wanted.filter(path=>!b.has(path));
  if(extra.length||missing.length||b.size!==found.length)
    throw Error(label+' failed.\nUnexpected: '+(extra.join(', ')||'none')+'\nMissing: '+(missing.join(', ')||'none'));
}
function list(rootDir,rel=''){
  const files=[];
  for(const entry of readdirSync(rootDir,{withFileTypes:true})){
    if(!rel&&(entry.name==='.git'||(entry.name==='node_modules'&&entry.isDirectory())))continue;
    const path=join(rootDir,entry.name),key=rel+entry.name;
    if(lstatSync(path).isSymbolicLink())throw Error('Unexpected symbolic link: '+key);
    if(entry.isDirectory()) files.push(...list(path,key+'/'));
    else if(entry.isFile()) files.push(key);
    else throw Error('Unexpected source entry: '+key);
  }
  return files;
}
const source=manifest('COMMUNITY-SOURCE.txt'),pack=manifest('COMMUNITY-NPM.txt');
const pkg=JSON.parse(read('package.json'));
assert.ok(pack.includes('package.json')&&pack.includes('LICENSE')&&pack.includes('NOTICE.md'));
assert.equal(pkg.license,'Apache-2.0');
assert.equal(pkg.author,'Jooxtin');
assert.match(read('LICENSE'),/Copyright 2026 Jooxtin/);
assert.match(read('NOTICE.md'),/Copyright 2026 Jooxtin/);
assert.ok(pack.every(path=>source.includes(path)),'Package allowlist is not a subset of source');
compare('Package files field',pack.filter(path=>path!=='package.json'),pkg.files);
compare('Community source paths',source,list(root));
if(process.argv[2]){
  const raw=JSON.parse(readFileSync(process.argv[2],'utf8'));
  const result=Array.isArray(raw)?raw:Object.values(raw);
  assert.equal(result.length,1);
  assert.equal(result[0].name,pkg.name);
  assert.equal(result[0].version,pkg.version);
  compare('npm tarball paths',pack,result[0].files.map(f=>f.path));
}
console.error('Community allowlists verified: '+source.length+' source paths; '+pack.length+' npm paths');

