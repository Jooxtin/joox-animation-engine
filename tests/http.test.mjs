// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import http from 'node:http';
import {fileURLToPath} from 'node:url';

test('standalone lab server is loopback-only and serves only allowed assets',async()=>{
 const child=spawn(process.execPath,[fileURLToPath(new URL('../scripts/serve-lab.mjs',import.meta.url))],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});
 let log='',err='';
 child.stdout.on('data',s=>log+=s);
 child.stderr.on('data',s=>err+=s);
 try{
  for(let i=0;i<80&&!/127\.0\.0\.1:\d+/.test(log)&&child.exitCode===null;i++)await delay(35);
  const port=Number(/127\.0\.0\.1:(\d+)/.exec(log)?.[1]);assert.ok(port,err||log);
  const request=(path,method='GET',headers={})=>new Promise((resolve,reject)=>{
    const req=http.request({host:'127.0.0.1',port,path,method,headers,timeout:3000},res=>{
       let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);
       res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
    });
    req.on('timeout',()=>req.destroy(new Error('HTTP timeout')));
    req.on('error',reject);req.end();
  });
  const root=await request('/lab/'); assert.equal(root.status,200);
  assert.match(root.body,/Character Rig Lab/);
  const asset=await request('/lab/lab.mjs','HEAD');assert.equal(asset.status,200);
  assert.match(asset.headers['content-type'],/javascript/);assert.equal(asset.body,'');
  assert.equal((await request('/demos/index.mjs')).status,200);
  assert.equal((await request('/LICENSE')).status,404);
  assert.equal((await request('/lab/%2e%2e/%2e%2e/etc/passwd')).status,404);
  assert.equal((await request('/lab/','POST')).status,405);
  assert.equal((await request('/lab/','GET',{Host:'not-local.example'})).status,403);
 }finally{
  if(child.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}
 }
});
