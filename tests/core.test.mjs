// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {crearRig,compilar,crearPintor,crearPintorGPU,auditar} from '../index.mjs';
const R=(id,estatura=1.68,anatomia={})=>crearRig({id,estatura,anatomia});
const walking=(rig)=>compilar({actores:{actor:{rig,en:[-.42,0],mira:Math.PI/2}},acciones:[{actor:'actor',hace:'ir',a:[.47,0]}]});

test('public CPU path animates and renders deterministically across seeks',()=>{
 const plan=walking(R('solo')),p=crearPintor(plan,{W:120,H:96,ss:1,escala:42});
 assert.ok(plan.duracion>.2);
 const frame=t=>p.pintar(t).rgba.slice();
 const f0=frame(0),f1=frame(plan.duracion);
 assert.ok(new Set(f0).size>14);
 assert.notDeepEqual(f0,f1);
 assert.deepEqual(frame(0),f0);
});

test('custom anatomy remains finite and conserves bone length while walking',()=>{
 for(const rig of [R('short',1.45,{pelvis:1.12}),R('tall',1.99,{deltoides:1.14}),R('athlete',1.78,{musculo:.85})]){
  const p=walking(rig), r=auditar(p,{fps:30});
  assert.ok(r.fotogramas>10);
  assert.ok(r.largo<1e-9,`bone length — ${rig.id}: ${r.largo}`);
  assert.ok(r.errorPie<.002,`feet — ${rig.id}: ${r.errorPie}`);
  assert.ok(r.bajoSuelo<.002,`floor — ${rig.id}: ${r.bajoSuelo}`);
  assert.ok(r.penetraBrazo<.006,`arm — ${rig.id}: ${r.penetraBrazo}`);
  assert.throws(()=>p.en(Infinity),/finito/);
 }
});

test('GPU stays optional and rejects invalid settings before allocating',async()=>{
 await assert.rejects(crearPintorGPU(walking(R('gpu')),{W:0}),/válidas/);
});

test('source manifest hashes shipped bytes and separates package author from optional dependencies',async()=>{
 const file=path=>new URL('../'+path,import.meta.url);
 const manifest=JSON.parse(await readFile(file('engine/PROVENANCE.json'),'utf8'));
 const pkg=JSON.parse(await readFile(file('package.json'),'utf8'));
 const sha=x=>createHash('sha256').update(x).digest('hex');
 const found=new Set(), origins={};
 for(const row of manifest){
  const {destination,origin,license,packageSha256}=row;
  assert.match(destination,/^[\w./-]+\.(?:mjs|ts|html|css|sh|json)$/);
  assert.ok(!destination.includes('..')&&!/vendor|elenco|\.mp3/i.test(destination)&&!found.has(destination),destination);
  assert.deepEqual(Object.keys(row).sort(),['destination','license','origin','packageSha256']);
  found.add(destination);
  origins[origin]=(origins[origin]??0)+1;
  assert.equal(license,'Apache-2.0');
  assert.equal(sha(await readFile(file(destination))),packageSha256,destination);
 }
 const digests=manifest.map(r=>r.packageSha256+'  '+r.destination).sort().join('\n')+'\n';
 assert.equal(await readFile(file('engine/MANIFEST.sha256'),'utf8'),digests);
 assert.equal(origins['jae-original-core'],40);
 assert.equal(origins['jae-local-support'],2);
 assert.ok(found.has('engine/nucleo/escena-gpu.mjs')&&found.has('lab/lab.mjs')&&found.has('english.d.ts'));
 assert.ok(!(await readdir(file('engine/'))).includes('pruebas'));
 assert.equal(pkg.author,'Jooxtin');
 assert.equal(pkg.license,'Apache-2.0');
 assert.notEqual(pkg.private,true);
 assert.deepEqual(pkg.publishConfig,{access:'public',tag:'alpha'});
 assert.equal(pkg.peerDependenciesMeta.three.optional,true);
 assert.match(await readFile(file('NOTICE.md'),'utf8'),/optional, unbundled MIT-licensed dependency/);
 assert.deepEqual(await readdir(file('LICENSES/')),['Apache-2.0.txt']);
});

test('standalone subpaths expose clean adapters, demos and the optional painter',async()=>{
 const {CUERPOS,cuerpoBase,generarPersonaje,rigDesdeLaboratorio}=await import('joox-animation-engine/adapters');
 assert.ok(!Object.hasOwn(CUERPOS,'ancho')&&!Object.hasOwn(CUERPOS,'esbelto'));
 const options={semilla:610,edad:31,sexo:'masculino',estilo:'elegante'};
 const ficha=generarPersonaje(options);
 assert.deepEqual(ficha,generarPersonaje(options));
 const rig=crearRig({id:'new-actor',...cuerpoBase(ficha.cuerpo,ficha)});
 assert.ok(walking(rig).duracion>0);
 assert.equal(typeof rigDesdeLaboratorio,'function');
 assert.equal((await import('joox-animation-engine/gpu')).crearPintorGPU,crearPintorGPU);
 assert.ok((await import('joox-animation-engine/demos')).DEMO_PRESETS.length>=3);
});
