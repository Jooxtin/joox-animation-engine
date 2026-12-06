// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {once} from 'node:events';
import http from 'node:http';
import {fileURLToPath} from 'node:url';

const entry=fileURLToPath(new URL('../scripts/serve-lab.mjs',import.meta.url));
const run=(args,PORT='not-used')=>new Promise(resolve=>{
 execFile(process.execPath,[entry,...args],{env:{...process.env,PORT},timeout:3000},(err,stdout,stderr)=>resolve({code:err?.code??0,stdout,stderr}));
});

test('CLI help and invalid parameters are explicit, without starting a server',async()=>{
 for(const cmd of [['--help'],['lab','-h']]){
  const x=await run(cmd);assert.equal(x.code,0);assert.match(x.stdout,/joox-animation-engine lab \[--port <number>\]/);
  assert.match(x.stdout,/127\.0\.0\.1/);assert.equal(x.stderr,'');
 }
 for(const [args,PORT,re] of [
  [['unknown'],'0',/Unknown argument/],
  [['lab','--port'],'0',/requires a number/],
  [['lab','--port','0x20'],'0',/decimal integer/],
  [['lab','--port','65536'],'0',/between 0 and 65535/],
  [['lab','--port','0','--extra'],'0',/Unexpected argument/],
  [['lab'],'',/PORT must be/]
 ]){
  const x=await run(args,PORT);assert.equal(x.code,2);assert.match(x.stderr,re);assert.equal(x.stdout,'');
 }
});

test('explicit port overrides PORT and reports a loopback bind conflict',async()=>{
 const blocker=http.createServer();
 try{
  blocker.listen(0,'127.0.0.1');
  await once(blocker,'listening');
  const port=blocker.address().port,x=await run(['lab','--port',String(port)]);
  assert.equal(x.code,1);assert.equal(x.stdout,'');
  assert.match(x.stderr,new RegExp('Port '+port+' is already in use on 127\\.0\\.0\\.1'));
 }finally{
  await new Promise(resolve=>blocker.close(()=>resolve()));
 }
});
