// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import {crearRig, compilar, crearPintor, crearPintorGPU} from './index.mjs';

const has=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
const identity=x=>x;
const strings={left:'izq',right:'der'};
const propTypes={box:'caja',table:'mesa',seat:'asiento',shelf:'estante',furniture:'mueble',cup:'taza',phone:'telefono'};
const actionFields={
  walk:['ir',{to:['a',v=>vector(v,2)]},['to']],
  turn:['girar',{yawRadians:['hacia',finite]},['yawRadians']],
  wait:['esperar',{seconds:['segundos',nonnegative]},['seconds']],
  pickUp:['tomar',{prop:['que',identifier],hand:['mano',v=>choice(v,strings)]},['prop']],
  lift:['levantar',{prop:['que',identifier]},['prop']],
  putDown:['dejar',{on:['sobre',identifier],position:['en',v=>vector(v,2)]},[]],
  handOff:['entregar',{prop:['que',identifier],toActor:['a',identifier]},['toActor']],
  push:['empujar',{prop:['que',identifier],distanceMeters:['distancia',positive],yawRadians:['hacia',finite]},['prop']],
  pull:['arrastrar',{prop:['que',identifier],distanceMeters:['distancia',positive],yawRadians:['hacia',finite]},['prop']],
  sit:['sentarse',{seat:['en',identifier]},['seat']],
  stand:['pararse',{},[]],
};
const fields=(record,map,label)=>{
  if(record===null||typeof record!=='object'||Array.isArray(record))throw new TypeError(label+' must be a record');
  return Object.fromEntries(Object.entries(record).map(([key,value])=>{
    if(!has(map,key))throw new TypeError('Unknown '+label+' field: '+key);
    const spec=map[key], [to,convert]=typeof spec==='string'?[spec,identity]:spec;
    return [to,value===undefined?value:convert(value)];
  }));
};
function finite(value){if(!Number.isFinite(value))throw new TypeError('Expected a finite number');return value;}
function nonnegative(value){if(finite(value)<0)throw new RangeError('Expected a nonnegative number');return value;}
function positive(value){if(finite(value)<=0)throw new RangeError('Expected a positive number');return value;}
function positiveInteger(value){if(!Number.isSafeInteger(value)||value<1)throw new RangeError('Expected a positive safe integer');return value;}
function vector(value,...sizes){if(!Array.isArray(value)||!sizes.includes(value.length))throw new TypeError('Expected a '+sizes.join(' or ')+' element array');return Array.from(value,finite);}
function identifier(value){if(typeof value!=='string'||!/^[a-z0-9][a-z0-9-]*$/.test(value)||has(Object.prototype,value))throw new TypeError('Expected a safe lowercase identifier');return value;}
function text(value){if(typeof value!=='string')throw new TypeError('Expected a string');return value;}
function boolean(value){if(typeof value!=='boolean')throw new TypeError('Expected a boolean');return value;}
function choice(value,options){if(typeof value!=='string'||!has(options,value))throw new TypeError('Unknown option: '+String(value));return options[value];}
const heightParts={head:['cabeza',finite],neck:['cuello',finite],torso:['torso',finite],leg:['pierna',finite],arm:['brazo',finite],hand:['mano',finite]};
const anatomyFields={muscle:['musculo',finite],thighs:['muslos',finite],calves:['pantorrillas',finite],pelvis:['pelvis',finite],chest:['torax',finite],upperArms:['brazos',finite]};
const actorFields={rig:'rig',position:['en',v=>vector(v,2)],yawRadians:['mira',finite],startSeconds:['desde',nonnegative]};
const propsFields={type:['tipo',v=>choice(v,propTypes)],size:['medidas',v=>vector(v,3).map(positive)],position:['en',v=>vector(v,2,3)],massKg:['masa',nonnegative],
  yawRadians:['giro',finite],fixed:['fijo',boolean],friction:['roce',nonnegative],color:['color',text],accentColor:['color2',text]};
const timing={actor:['actor',identifier],atSeconds:['t',nonnegative],delaySeconds:['retraso',nonnegative]};
const paintFields={width:['W',positiveInteger],height:['H',positiveInteger],supersample:['ss',positiveInteger],pixelsPerMeter:['escala',positive],
  center:['centro',v=>vector(v,3)],tiltRadians:['picado',finite],light:['luz',v=>{const l=vector(v,3);if(!l.some(x=>x!==0))throw new RangeError('Light direction must be nonzero');return l;}]};
const cameraFields={x:['x',finite],y:['y',finite],zoom:['zoom',positive],rotationRadians:['rotation',finite]};
const ownRecord=(record,fn,label)=>{
  if(record===null||typeof record!=='object'||Array.isArray(record))throw new TypeError(label+' must be a record');
  return Object.fromEntries(Object.entries(record).map(([key,value])=>[identifier(key),fn(value)]));
};
function translateAction(action){
  if(action===null||typeof action!=='object'||Array.isArray(action))throw new TypeError('action must be a record');
  const {type,...rest}=action;
  const [hace,map,required]=choice(type,actionFields);
  for(const key of ['actor',...required])if(rest[key]===undefined)throw new TypeError(type+' requires '+key);
  return {...fields(rest,{...timing,...map},type),hace};
}
export function createRig(spec){
  const args=fields(spec,{id:['id',identifier],heightMeters:['estatura',positive],name:['nombre',text],
    proportions:['proporciones',v=>fields(v,heightParts,'proportions')],anatomy:['anatomia',v=>fields(v,anatomyFields,'anatomy')]},'rig');
  return crearRig(args);
}
export function compileScene(scene){
  const args=fields(scene,{actors:['actores',v=>ownRecord(v,a=>fields(a,actorFields,'actor'),'actors')],
    props:['objetos',v=>ownRecord(v,o=>fields(o,propsFields,'prop'),'props')],
    actions:['acciones',v=>{if(!Array.isArray(v))throw new TypeError('actions must be an array');return v.map(translateAction);}],
    durationSeconds:['duracion',nonnegative]},'scene');
  if(!args.actores)throw new TypeError('scene requires actors');
  const plan=compilar(args);
  Object.defineProperties(plan,{durationSeconds:{get:()=>plan.duracion},at:{value:(t)=>plan.en(nonnegative(t))}});
  return plan;
}
function wrapPainter(painter){
  return Object.freeze({raw:painter,paint(timeSeconds,camera){
    let camara;if(camera!==undefined){camara=fields(camera,cameraFields,'camera');finite(camara.x);finite(camara.y);}
    const {rgba,piso,estado,vista}=painter.pintar(nonnegative(timeSeconds),{camara});
    return {rgba,shadows:piso,state:estado,view:vista};
  },...(typeof painter.dispose==='function'?{dispose:()=>painter.dispose()}:{} )});
}
export function createCpuPainter(plan, options={}){
  return wrapPainter(crearPintor(plan,fields(options,{...paintFields,separateShadows:['estilo',v=>({separar:boolean(v)})]},'CPU painter options')));
}
export async function createGpuPainter(plan,options={}){
  return wrapPainter(await crearPintorGPU(plan,fields(options,{...paintFields,canvas:'canvas',three:'three'},'GPU painter options')));
}
