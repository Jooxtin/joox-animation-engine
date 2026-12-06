import test from 'node:test';
import assert from 'node:assert/strict';
import {crearRig,compilar,crearPintor,auditar} from '../index.mjs';
import {shoulderSection,supportCorrection} from '../engine/nucleo/perfil-movimiento.mjs';
import {len} from '../engine/nucleo/vec.mjs';
import {resolverCuerpo} from '../engine/nucleo/cuerpo.mjs';
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const opt={perfilMovimiento:'suave'};
const get=(aspecto={})=>crearRig({id:'r',estatura:1.67,aspecto});
const data=rig=>({actores:{a:{rig,en:[-.4,0],mira:0}},acciones:[{actor:'a',hace:'saludar',a:'camara',segundos:1.5}]});

test('shoulder cross-section remains area-preserving and tapers to the old shape',()=>{
 const u=[.09,0,0],v=[0,0,.06], base={u,v,s:.1};
 assert.equal(shoulderSection(base,.1,.28,0),base);
 const raised=shoulderSection(base,.1,.28,Math.PI/2);
 assert.ok(len(raised.u)>len(u));assert.ok(len(raised.v)<len(v));
 assert.ok(Math.abs(len(raised.u)*len(raised.v)-len(u)*len(v))<1e-12);
 const far={...base,s:.3};assert.equal(shoulderSection(far,.1,.28,Math.PI/2),far);
});

test('profile moves target toward load-bearing foot with a bounded correction',()=>{
 const samples=[{point:[-.1,0],load:1,lift:0},{point:[.1,0],load:1,lift:.06}];
 const adjusted=supportCorrection(samples,[0,0]);
 assert.ok(adjusted[0]<0&&Math.hypot(...adjusted)<=.0180000001);
 assert.deepEqual(supportCorrection(samples.map(x=>({...x,lift:.1})),[0,0]),[0,0]);
 const rig=get(opt),raw=compilar({actores:{a:{rig}}}).en(0).actores.a.P.entrada;
 const e={...raw,pies:{...raw.pies,der:{...raw.pies.der,y:.045}},equilibrio:{}};
 const previous=resolverCuerpo(get(),e),profile=resolverCuerpo(rig,e);
 assert.ok(dist(previous.apoyo.meta,profile.apoyo.meta)>1e-4);
 assert.ok(dist(previous.apoyo.meta,profile.apoyo.meta)<=.0180000001);
 const grounded=e.pies.izq.p;
 assert.ok(dist(profile.apoyo.meta,grounded)<dist(previous.apoyo.meta,grounded));
});

test('opt-in pose renders deterministically and preserves limb and floor guards',()=>{
 const p=compilar(data(get(opt))),q=compilar(data(get()));
 const o={W:140,H:100,ss:1,escala:49};
 const a=crearPintor(p,o),b=crearPintor(q,o);
 const time=.70,x=a.pintar(time).rgba.slice(),y=b.pintar(time).rgba.slice();
 assert.notDeepEqual(x,y);
 a.pintar(0);assert.deepEqual(a.pintar(time).rgba,x);
 const m=auditar(p,{fps:30});
 assert.ok(m.largo<1e-9&&m.errorPie<.002&&m.bajoSuelo<.002);
});
