import test from 'node:test';
import assert from 'node:assert/strict';
import {crearRig,compilar,auditar} from '../index.mjs';
const rig=crearRig({id:'case',estatura:1.64});
const S=(actions=[],options={})=>({actores:{a:{rig}},acciones:actions,...options});
const action=(hace,extra={})=>({actor:'a',hace,...extra});
const rejects=(fn,field)=>assert.throws(fn,e=>e.codigo==='parametro-invalido'&&e.datos.campo===field);
test('validation rejects infinite waits before scheduling, including on later actions',()=>{
 for(const value of [Infinity,-Infinity,NaN])rejects(()=>compilar(S([action('esperar',{segundos:value})])),'escena.acciones[0].segundos');
 rejects(()=>compilar(S([action('esperar',{segundos:.1}),action('esperar',{segundos:Infinity})])),'escena.acciones[1].segundos');
});
test('negative and coerced durations are rejected explicitly',()=>{
 for(const value of [-1,'2',null,Infinity])rejects(()=>compilar(S([],{duracion:value})),'escena.duracion');
 for(const key of ['segundos','duracion','durante','retraso','t'])rejects(()=>compilar(S([action('esperar',{[key]:-.1})])),'escena.acciones[0].'+key);
 assert.equal(compilar(S([],{duracion:0})).duracion,0);
});
test('invalid actions, coordinates and coarse timeline budgets are rejected',()=>{
 rejects(()=>compilar(S([null])),'escena.acciones[0]');
 rejects(()=>compilar(S([action('ir',{a:['0',1]})])),'escena.acciones[0].a[0]');
 rejects(()=>compilar(S([action('ir',{a:[1e300,0]})])),'escena.acciones[0].a[0]');
 rejects(()=>compilar(S([action('esperar',{segundos:601})])),'escena.acciones[0].segundos');
 rejects(()=>compilar(S([action('esperar',{t:3600,segundos:1})])),'escena.acciones[0].fin');
 rejects(()=>compilar(S([action('decir',{palabras:[{texto:'hola',ini:0,fin:Infinity}]})])),'escena.acciones[0].palabras[0].fin');
});
test('valid action schedule and animation tolerances stay unchanged',()=>{
 const p=compilar(S([action('esperar',{segundos:1.25}),action('ir',{a:[.43,0]})]));
 assert.equal(p.actores.a.hechos[0].t1,1.25);
 const audit=auditar(p,{fps:30});
 assert.ok(audit.largo<1e-9&&audit.errorPie<.002);
});
test('auditing rejects unbounded and backwards sampling windows',()=>{
 const p=compilar(S());
 assert.throws(()=>auditar(p,{fps:Infinity}),RangeError);
 assert.throws(()=>auditar(p,{fps:0}),RangeError);
 assert.throws(()=>auditar(p,{desde:2,hasta:1}),RangeError);
});

test('reserved map identifiers and inherited property names do not resolve as entities',()=>{
 rejects(()=>compilar({actores:{['__proto__']:{rig}},acciones:[]}),'escena.actores.__proto__');
 assert.throws(()=>compilar(S([{actor:'toString',hace:'esperar'}])),e=>e.codigo==='actor-desconocido');
});
