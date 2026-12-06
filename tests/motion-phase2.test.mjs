import test from 'node:test';
import assert from 'node:assert/strict';
import {vaivenRisa} from '../engine/nucleo/gestos.mjs';

test('long laughter retains pulses through the old mid-laugh stall',()=>{
 const r={D:15,f:1};
 const values=Array.from({length:201},(_,i)=>vaivenRisa(r,6.7+i/200));
 assert.ok(Math.min(...values)<.05);
 assert.ok(Math.max(...values)>.95);
 assert.equal(vaivenRisa(r,7.3),vaivenRisa({...r},7.3));
});

test('laugh envelope returns smoothly to rest and short cues stay finite',()=>{
 for(const D of [0,.05,.2,1.7,15]){
   const r={D,f:.75};
   assert.equal(vaivenRisa(r,0),0);
   assert.equal(vaivenRisa(r,D+.250001),0);
   for(let i=0;i<101;i++){
     const k=vaivenRisa(r,i*(D+.3)/100);
     assert.ok(k>=0&&k<=.75);
   }
 }
});

import {waveSwing} from '../engine/nucleo/actuacion.mjs';
test('wave articulates after the arm lifts and settles before lowering',()=>{
 for(const hold of [.05,.5,1.5]){
   assert.equal(waveSwing(.2,hold),0);
   assert.equal(waveSwing(.57+hold+.001,hold),0);
   assert.ok(Math.abs(waveSwing(.37001,hold))<1e-10);
   const peak=Math.max(...Array.from({length:100},(_,i)=>Math.abs(waveSwing(.37+(hold+.2)*i/100,hold))));
   assert.ok(peak>.08&&peak<=.30);
 }
});
