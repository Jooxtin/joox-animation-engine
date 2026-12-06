// Compile-only consumer contract. Uses package exports rather than private paths.
import { crearRig, crearPintor } from 'joox-animation-engine';
import type { Frame } from 'joox-animation-engine';
import { compileScene, createCpuPainter, createRig, createGpuPainter } from 'joox-animation-engine/english';

const rig = createRig({id:'nova',heightMeters:1.65,anatomy:{pelvis:1.02}});
const spanishRig = crearRig({id:'spike',estatura:1.63});
const plan = compileScene({actors:{nova:{rig,position:[0,0]},spike:{rig:spanishRig,position:[1,0]}},
  actions:[{actor:'nova',type:'walk',to:[0,.5]},{actor:'nova',type:'turn',yawRadians:.4}]});
const base: Frame = crearPintor(plan,{W:64,H:48}).pintar(0);
const frame = createCpuPainter(plan,{width:64,height:48,separateShadows:true}).paint(plan.durationSeconds / 2);
const pixels: Uint8ClampedArray = frame.rgba;
const shadows: Uint8ClampedArray|null = base.piso;
void [pixels, shadows, createGpuPainter];

// @ts-expect-error wrong unit property
createRig({id:'wrong',heightCm:165});
// @ts-expect-error only documented actions are accepted
compileScene({actors:{nova:{rig}},actions:[{actor:'nova',type:'teleport'}]});
// @ts-expect-error handoff requires a receiver
compileScene({actors:{nova:{rig}},actions:[{actor:'nova',type:'handOff',prop:'cup'}]});
