// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {compilar,crearPintor} from '../index.mjs';
import {makeScene,makeProp,makeActor,validateScene,customSource,defaultAction,usesEntity} from './scene-model.mjs';

const stage=type=>{
  const s=makeScene();
  Object.assign(s.actors[0],{x:-.8,angle:44});
  if(type)s.props=[{...makeProp('prop-1',0,type),x:-.22,z:.42}];
  return s;
};
function run(s,kinds){
  s.actions=kinds.map(k=>({...defaultAction(s,'actor-1',k),...(k==='release'?{x:-.15,z:.58}:{})}));
  const {scene}=customSource(s), plan=compilar(scene);
  const shots=crearPintor(plan,{W:160,H:90,ss:1,escala:40});
  assert.ok(shots.pintar(plan.duracion/2).rgba.some(x=>x>0));
  assert.ok(plan.duracion>1);
  return new Set(plan.eventos.map(e=>e.tipo));
}
test('authoring schema rehydrates movement, gestures and absolute time',()=>{
  const s=stage('box'),events=run(s,['walk','wait','turn','wave','point']);
  assert.ok(events.has('saluda')&&events.has('senala'));
  s.actions=[{actor:'actor-1',kind:'wait',seconds:1,at:3}];
  const p=compilar(customSource(s).scene);
  assert.equal(p.actores['actor-1'].hechos[0].t0,3);
});
test('authoring schema drives supported manipulations through engine planning',()=>{
  for(const [type,actions,expected] of [
    ['cup',['pickUp','drink','release'],['contacto','bebe','suelta']],
    ['box',['lift','release'],['contacto','despegue','suelta']],
    ['seat',['sit','stand'],['sentado','de-pie']]
  ]){
    const events=run(stage(type),actions);
    for(const event of expected)assert.ok(events.has(event),type+' missing '+event);
  }
  const s=stage('cup');s.actors.push({...makeActor('actor-2',1),x:.85,z:0,angle:-62});
  const pass=run(s,['pickUp','handoff']);assert.ok(pass.has('contacto')&&pass.has('suelta'));
  assert.ok(usesEntity(s.actions[1],'actor','actor-2')&&usesEntity(s.actions[1],'prop','prop-1'));
});
test('authoring validates hostile or malformed data before compiling',()=>{
  const pristine=stage('box');
  const cases=[
    [s=>s.actors[0].id='__proto__',/valid lowercase ID/],
    [s=>s.props[0].id=s.actors[0].id,/IDs must be unique/],
    [s=>s.props[0].mass=Infinity,/Mass/],
    [s=>s.actors[0].height=.1,/Height/],
    [s=>s.actions=[{actor:'actor-1',kind:'wait',seconds:100}],/Duration/],
    [s=>s.actions=[{actor:'constructor',kind:'wait',seconds:1}],/missing actor/],
    [s=>s.actions=[{actor:'actor-1',kind:'wait',seconds:1,at:-1}],/start time/],
    [s=>s.actions=[{actor:'actor-1',kind:'point',prop:'missing'}],/unavailable/],
    [s=>s.actions=[{actor:'actor-1',kind:'wait',seconds:1,choques:false}],/unknown field/],
    [s=>s.name='Bad\nName',/printable characters/],
  ];
  for(const [mutate,match] of cases){const s=structuredClone(pristine);mutate(s);assert.throws(()=>validateScene(s),match);}
});
