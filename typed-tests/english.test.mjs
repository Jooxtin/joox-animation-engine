// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRig,compileScene,createCpuPainter,createGpuPainter} from '../english.mjs';
import {crearRig,compilar,crearPintor} from '../index.mjs';

const actor={rig:createRig({id:'lyra',heightMeters:1.65,anatomy:{pelvis:1.02}}),position:[-.65,0],yawRadians:1.2};
const scene={actors:{lyra:actor},props:{crate:{type:'box',size:[.3,.3,.3],position:[.65,.25],fixed:true}},
  actions:[{actor:'lyra',type:'walk',to:[.25,0]},{actor:'lyra',type:'wait',seconds:.1}]};

test('English and Spanish can share rigs, plans and byte-identical explicit-time results',()=>{
  const plan=compileScene(scene);
  const raw=compilar({actores:{lyra:{rig:actor.rig,en:actor.position,mira:actor.yawRadians}},
    objetos:{crate:{tipo:'caja',medidas:[.3,.3,.3],en:[.65,.25],fijo:true}},
    acciones:[{actor:'lyra',hace:'ir',a:[.25,0]},{actor:'lyra',hace:'esperar',segundos:.1}]});
  assert.equal(plan.durationSeconds,raw.duracion);
  assert.deepEqual(plan.at(.5),raw.en(.5));
  const english=createCpuPainter(raw,{width:64,height:48,supersample:1,pixelsPerMeter:20,separateShadows:true});
  const spanish=crearPintor(plan,{W:64,H:48,ss:1,escala:20,estilo:{separar:true}});
  const camera={x:32,y:24,zoom:1.1,rotationRadians:.04};
  const a=english.paint(.5,camera), b=spanish.pintar(.5,{camara:{x:32,y:24,zoom:1.1,rotation:.04}});
  assert.deepEqual(a.rgba,b.rgba);
  assert.deepEqual(a.shadows,b.piso);
  assert.ok(a.rgba.some((value,index)=>index%4===3&&value>0));
  assert.equal(a.rgba.length,64*48*4);
  const fromSpanish=crearRig({id:'other',estatura:1.6});
  assert.equal(compileScene({actors:{other:{rig:fromSpanish}}}).at(0).actores.other.P.rig.id,'other');
});

test('misspelled keys, bad names, malformed coordinates and unknown actions fail explicitly',()=>{
  assert.throws(()=>createRig({id:'lyra',heightMeter:1.6}),/heightMeter/);
  assert.throws(()=>compileScene({actors:{constructor:actor}}),/identifier/);
  assert.throws(()=>compileScene({...scene,actions:[{actor:'lyra',type:'walk',to:[1]}]}),/element array/);
  assert.throws(()=>compileScene({...scene,actions:[{actor:'lyra',type:'teleport'}]}),/Unknown option/);
  assert.throws(()=>compileScene({...scene,actions:[{actor:'lyra',type:'handOff',prop:'crate'}]}),/requires toActor/);
  assert.throws(()=>createCpuPainter(compileScene(scene),{width:0}),/positive safe integer/);
  assert.throws(()=>createCpuPainter(compileScene(scene),{light:[0,0,0]}),/nonzero/);
});

test('GPU façade forwards dimension validation before Three is requested',async()=>{
  await assert.rejects(createGpuPainter(compileScene(scene),{width:0}),/positive safe integer/);
});
