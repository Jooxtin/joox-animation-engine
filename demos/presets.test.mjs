// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DEMO_PRESETS} from './index.mjs';
import {compilar,crearPintor,auditar} from '../index.mjs';

const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const assertPhysical=(p)=>{
  const a=auditar(p,{fps:30});
  assert.ok(a.fotogramas>=150);
  assert.ok(a.largo<1e-9&&a.errorPie<.002&&a.deslizaPie<1e-6,'joint lengths and planted feet are stable');
  assert.ok(a.contacto<.003&&a.penetraBrazo<.004&&a.penetraMueble<.015&&a.penetraObjeto<.006,'contact and collision bounds');
  assert.ok(a.margenMinimo>.01&&a.aceleracion<120&&a.avisos===0,'balance margin and dynamics');
};
for(const d of DEMO_PRESETS)test(d.title+' compiles, keeps physical tolerances, and renders a deterministic moving composition',()=>{
  const a=d.create(),b=d.create();
  assert.notEqual(a.scene,b.scene);
  const plan=compilar(a.scene);
  assertPhysical(plan);
  const painter=crearPintor(plan,{...a.view,camara:a.camera});
  const t=plan.duracion*.32, initial=hash(painter.pintar(t).rgba);
  assert.notEqual(hash(painter.pintar(plan.duracion*.82).rgba),initial);
  assert.equal(hash(painter.pintar(t).rgba),initial);
  const {W,H}=a.view;
  for(let i=0;i<=16;i++){
    const r=painter.pintar(plan.duracion*i/16), {rgba}=r;
    // Ignore very translucent outline samples, but catch actual cropped cast and props.
    let x0=W,y0=H,x1=0,y1=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(rgba[(y*W+x)*4+3]>100){
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
    }
    assert.ok(x0<x1&&y0<y1&&x0>4&&y0>4&&x1<W-5&&y1<H-5,`cropped/empty at ${i}/16: ${[x0,y0,x1,y1]}`);
  }
});

test('Transit Beacon visits ordered locomotion, point and wave beats',()=>{
  const p=compilar(DEMO_PRESETS[0].create().scene), e=(type)=>p.eventos.find(v=>v.tipo===type);
  assert.ok(e('pasos').t<e('senala').t&&e('senala').t<e('saluda').t);
  const from=p.sitio(p.actor('vale'),0), walkEnd=p.sitio(p.actor('vale'),e('senala').t);
  assert.ok(Math.hypot(walkEnd[0]-from[0],walkEnd[1]-from[1])>1);
});

test('Signal Relay transfers support before release and places the case on the tabletop',()=>{
  const {scene}=DEMO_PRESETS[1].create(),p=compilar(scene);
  const e=(actor,type)=>p.eventos.find(v=>v.actor===actor&&v.tipo===type&&v.objeto==='case');
  const pickup=e('mira','contacto'),rise=e('mira','despegue'),handoff=e('fen','contacto'),release=p.eventos.find(v=>v.tipo==='transferencia'&&v.objeto==='case'),place=e('fen','apoyo'),letGo=e('fen','suelta');
  assert.ok(pickup.t<rise.t&&rise.t<handoff.t&&handoff.t<release.t&&release.t<place.t&&place.t<letGo.t);
  const start=p.en(0).objetos.case.p, airborne=p.en(release.t).objetos.case.p, end=p.en(p.duracion).objetos.case.p;
  assert.ok(airborne[1]>start[1]+.11,'case visibly leaves the surface');
  assert.ok(Math.abs(end[1]-scene.objetos.bench.medidas[1]-p.objetos.case.medio[1])<1e-9);
  assert.ok(Math.hypot(end[0]-start[0],end[2]-start[2])>.18,'case comes to rest at a new table position');
  const hands=(actor,t)=>Object.values(p.en(t).actores[actor].P.brazos).filter(b=>b.peso>.99&&b.contacto!==null).length;
  assert.equal(hands('mira',release.t)+hands('fen',release.t),4,'four hands share custody at the transfer instant');
  assert.equal(hands('mira',release.t+.75),0,'giver releases before the receiver moves the case');
  assert.equal(hands('fen',release.t+.75),2,'receiver retains both grips after release');
  const m=auditar(p,{fps:30});
  assert.ok(m.manos<.004,`inter-character hand penetration: ${m.manos} at ${m.manosEn}`);
});

test('Silhouette Study exercises distinct rigs and supported sit/rise posture',()=>{
  const a=DEMO_PRESETS[2].create(),p=compilar(a.scene);
  const down=p.eventos.find(v=>v.tipo==='sentado'),up=p.eventos.find(v=>v.tipo==='de-pie');
  assert.ok(down.t<up.t);
  const hip=t=>p.en(t).actores.sol.P.H.pelvis.p[1];
  const sitting=hip(down.t+.2), seatTop=a.scene.objetos.seat.medidas[1];
  const legRadius=a.scene.actores.sol.rig.cuerpo.pierna[0];
  assert.ok(Math.abs(sitting-(seatTop+legRadius))<.035,'pelvis rests close to the seat plane');
  assert.ok(hip(0)-sitting>.15&&Math.abs(hip(up.t)-hip(0))<.01,'sit and recover the standing height');
  const r=a.scene.actores;
  assert.equal(r.arden.rig.anatomia.torax,1.19);
  assert.equal(r.sol.rig.anatomia.pelvis,1.18);
  assert.ok(Math.abs(r.arden.rig.largo.pierna-r.sol.rig.largo.pierna)>.22);
});
