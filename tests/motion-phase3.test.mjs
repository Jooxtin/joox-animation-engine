import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerCurl} from '../engine/nucleo/perfil-movimiento.mjs';
import {mano} from '../engine/nucleo/piel.mjs';
import {Malla} from '../engine/nucleo/raster.mjs';
import {crearRig} from '../index.mjs';
test('finger curl converges smoothly to scripted grips and stays in bounds',()=>{
 const c=.42;
 for(const i of [0,1,2])assert.equal(fingerCurl(c,i,1),c*(1+.06*i));
 assert.ok(fingerCurl(c,2,0)-fingerCurl(c,0,0)>.3);
 for(let n=0;n<=20;n++)for(const weight of [0,.4,1]){
   const fingers=[0,1,2].map(i=>fingerCurl(n/20,i,weight));
   assert.ok(fingers.every(x=>x>=0&&x<=1));
 }
});
test('opt-in closure deforms free-hand geometry but preserves the solved grip',()=>{
 const base={id:'hand',estatura:1.67};
 const old=crearRig(base),profile=crearRig({...base,aspecto:{perfilMovimiento:'suave'}});
 const wrist={muneca:[0,1,0],q:[0,0,0,1],peso:0};
 function points(rig,arm){
   const m=new Malla(1500);
   mano(m,arm,rig,'izq',1,{cierre:.42,detalle:2});
   return m.P.slice(0,m.nv*3);
 }
 const a=points(old,wrist),b=points(profile,wrist);
 assert.equal(a.length,b.length);
 assert.ok(a.some((x,i)=>Math.abs(x-b[i])>1e-5));
 assert.deepEqual(points(profile,wrist),b);
 const grip={...wrist,peso:1,contacto:0};
 assert.deepEqual(points(profile,grip),points(old,grip));
});
