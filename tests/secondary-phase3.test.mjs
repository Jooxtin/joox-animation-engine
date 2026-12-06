import test from 'node:test';
import assert from 'node:assert/strict';
import {crearRig,compilar,crearPintor,auditar} from '../index.mjs';
import {reactionPulses,secondaryLag} from '../engine/nucleo/perfil-movimiento.mjs';

test('opt-in reactions use opposing anticipation, peak and damped settle',()=>{
 const pulses=reactionPulses(1.3);
 assert.equal(pulses.length,3);
 assert.deepEqual(pulses.map(p=>Math.sign(p[2])),[-1,1,-1]);
 assert.ok(pulses[0][0]+pulses[0][1]<pulses[2][0]&&Math.abs(pulses[2][2])<Math.abs(pulses[1][2]));
 const rig=crearRig({id:'a',estatura:1.68,aspecto:{perfilMovimiento:'suave'}});
 const p=compilar({actores:{a:{rig}},acciones:[{actor:'a',hace:'reaccionar',como:'sorpresa',a:'camara',t:.3}]});
 const pose=t=>p.actores.a.inclina.en(t);
 assert.ok(pose(.44)>0&&pose(.90)<0);
 const r=auditar(p);assert.ok(r.largo<1e-9&&r.bajoSuelo<.002&&r.penetraBrazo<.008);
});

test('lag is bounded, persists briefly after a turn, then rests exactly',()=>{
 assert.deepEqual(secondaryLag(0,0,0),{lateral:-0,back:-0});
 assert.ok(secondaryLag(0,.5,0).lateral<0);
 assert.ok(Math.abs(secondaryLag(15,15,9).lateral)<=.035);
 assert.ok(Math.abs(secondaryLag(15,15,9).back)<=.028);
 const base={id:'actor',estatura:1.67};
 const actions=[{actor:'a',hace:'ir',a:[.55,0]},{actor:'a',hace:'girar',hacia:1.05}];
 const fixture=aspecto=>compilar({actores:{a:{rig:crearRig({...base,aspecto})}},acciones:actions});
 const p=fixture({perfilMovimiento:'suave',pelo:{tipo:'melena'}});
 const q=fixture({pelo:{tipo:'melena'}});
 const vista={W:152,H:91,ss:1,escala:41};
 const a=crearPintor(p,vista),b=crearPintor(q,vista);
 const t=Array.from({length:38},(_,i)=>i*p.duracion/38).find(t=>Math.abs(p.en(t).actores.a.P.secundario.lateral)>.006);
 assert.ok(Number.isFinite(t));
 const first=a.pintar(t).rgba.slice();
 assert.notDeepEqual(first,b.pintar(t).rgba);
 a.pintar(p.duracion);assert.deepEqual(a.pintar(t).rgba,first);
});
