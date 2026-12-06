// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {compilar,crearPintor,auditar} from '../index.mjs';
import {DEMO_PRESETS} from '../demos/index.mjs';

test('the packaged library has distinct, reproducible demo factories',()=>{
 assert.ok(DEMO_PRESETS.length>=3);
 assert.equal(new Set(DEMO_PRESETS.map(p=>p.id)).size,DEMO_PRESETS.length);
 for(const p of DEMO_PRESETS){
   const a=p.create(), b=p.create();
   assert.notEqual(a.scene,b.scene);
   assert.deepEqual(a.scene,b.scene);
   assert.ok(p.title&&p.description);
 }
});
for(const preset of DEMO_PRESETS)test(`demo ${preset.id}: procedural render, motion and numerical integrity`,()=>{
 const {scene,view={},camera}=preset.create();
 const plan=compilar(scene);
 assert.ok(plan.duracion>1);
 const W=144,H=84;
 const options={...view,W,H,ss:1,escala:(view.escala??120)*W/(view.W??720),camara:camera};
 const painter=crearPintor(plan,options);
 const frame=t=>painter.pintar(t).rgba.slice();
 const initial=frame(0),middle=frame(plan.duracion*.47);
 const covered=rgba=>rgba.filter((x,i)=>i%4===3&&x>0).length;
 assert.ok(covered(initial)>120&&covered(middle)>120,'not a blank frame');
 assert.notDeepEqual(initial,middle);
 assert.deepEqual(frame(0),initial);
 const R=auditar(plan,{fps:24});
 assert.ok(R.largo<1e-9,`bone length: ${R.largo}`);
 assert.ok(R.contacto<.005,`contact: ${R.contacto}`);
 assert.ok(R.penetraBrazo<.008,`arm intersects torso: ${R.penetraBrazo}`);
});
