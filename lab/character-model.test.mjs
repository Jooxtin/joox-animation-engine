// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compilar} from '../index.mjs';
import {parseCharacter,serializeCharacter,validateCharacter,validateRigProfile,CHARACTER_BYTES} from './character-model.mjs';
import {makeScene,makeActor,customSource,validateScene} from './scene-model.mjs';

const example=readFileSync(new URL('./example-character.json',import.meta.url),'utf8');
const base=()=>JSON.parse(example);
const check=(change,re)=>{const x=base();change(x);assert.throws(()=>parseCharacter(JSON.stringify(x)),re);};
test('portable character imports a procedural rig under a new actor ID and preserves anatomy in scene JSON',()=>{
  const profile=parseCharacter(example);
  const authored=makeScene();authored.actors.push({...makeActor('actor-added',1),...profile});
  const reopened=validateScene(JSON.parse(JSON.stringify(authored)));
  assert.deepEqual(reopened.actors[1].rig,profile.rig);
  assert.deepEqual(parseCharacter(serializeCharacter(reopened.actors[1])),profile);
  const normal=customSource(authored),restored=customSource(reopened);
  assert.deepEqual(restored.rigSpecs,normal.rigSpecs);
  const plan=compilar(restored.scene);
  const a=plan.actores['actor-added'].rig;
  assert.equal(a.estatura,profile.height);
  assert.equal(a.largo.cabeza,profile.height*profile.rig.head);
  assert.equal(a.largo.mano,profile.height*profile.rig.hand);
  assert.equal(a.anatomia.torax,profile.rig.anatomy.torax);
  assert.ok(a.cuerpo.pecho[0]>a.estatura*.235*.44);
  assert.ok(a.cuerpo.caderas>a.estatura*.105);
  assert.equal(a.nombre,profile.name);
});
test('legacy scene actor stays a neutral rig and exports no stage controls',()=>{
  const s=makeScene();
  const reopened=validateScene(s);
  assert.deepEqual(reopened,s);
  const source=customSource(s);
  assert.equal(source.rigSpecs['actor-1'].proporciones.torso,.73-s.actors[0].legs);
  assert.ok(!Object.hasOwn(source.rigSpecs['actor-1'],'cuerpo'));
  const result=JSON.parse(serializeCharacter({...s.actors[0],x:1,z:-2,angle:55}));
  for(const key of ['id','x','z','angle','rig','actions'])assert.ok(!Object.hasOwn(result.character,key));
});
test('character import rejects untrusted keys, meshes, URLs, executable-looking shapes and invalid values',()=>{
  check(x=>x.version=2,/version 1/);
  check(x=>x.character.skin='url(https://example.org/texture.png)',/six-digit color/);
  check(x=>x.character.rig.mesh='model.fbx',/unknown field/);
  check(x=>x.character.rig.head=30,/Head/);
  check(x=>x.character.rig.anatomy.musculo=-1,/Muscle/);
  check(x=>x.character.rig.anatomy.pantorrillas='1',/Calf/);
  check(x=>x.character.name='A\nB',/printable characters/);
  check(x=>x.character.name='A\u202eB',/printable characters/);
  check(x=>x.character=JSON.parse('{"__proto__":{}}'),/unknown field/);
  assert.throws(()=>parseCharacter(' '.repeat(CHARACTER_BYTES+1)),/16 KiB/);
  assert.throws(()=>validateRigProfile(Object.create({head:.2})),/must be an object/);
  assert.throws(()=>validateCharacter({...base().character,height:Infinity}),/Height/);
});
