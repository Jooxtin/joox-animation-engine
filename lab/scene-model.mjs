// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// Intentionally finite subset of the engine schema. Scene files are data, never modules.
import {crearRig} from '../index.mjs';
import {CHARACTER_FIELDS,validateRigProfile,rigSpecFor} from './character-model.mjs';

export const CUSTOM='custom-scene';
export const SCENE_FORMAT='jae-lab-scene';
export const LIMITS=Object.freeze({actors:6,props:12,actions:28,bytes:48*1024});
const F=(type,title,opts={})=>Object.freeze({type,title,...opts});
const N=(title,min,max,value)=>F('number',title,{min,max,value});
const A=(title,min,max,value)=>F('number',title,{min,max,value,step:1});
const WORLD_MIN=-3,WORLD_MAX=3;
const X=N('X · metres',WORLD_MIN,WORLD_MAX,0);
const Z=N('Z · metres',WORLD_MIN,WORLD_MAX,0);
const TARGET=F('prop','Object');
export const FORM=Object.freeze({
  walk:{label:'Walk to',fields:{x:X,z:Z}},
  wait:{label:'Wait',fields:{seconds:N('Duration · seconds',.1,12,1)}},
  turn:{label:'Turn',fields:{angle:A('Facing · degrees',-180,180,0)}},
  wave:{label:'Wave',fields:{}},
  point:{label:'Point at prop',fields:{prop:TARGET}},
  pickUp:{label:'Pick up cup or phone',fields:{prop:F('prop','Cup or phone',{types:['cup','phone']})}},
  lift:{label:'Lift object',fields:{prop:F('prop','Movable object',{movable:true})}},
  drink:{label:'Drink held cup',fields:{}},
  release:{label:'Place held object',fields:{prop:F('prop','Held object',{movable:true}),x:X,z:Z}},
  handoff:{label:'Hand off',fields:{prop:F('prop','Held object',{movable:true}),target:F('actor','Receiver',{other:true})}},
  sit:{label:'Sit on seat',fields:{prop:F('prop','Seat',{types:['seat']})}},
  stand:{label:'Stand up',fields:{}},
  push:{label:'Push object',fields:{prop:F('prop','Movable object',{movable:true}),distance:N('Distance · metres',.1,1.5,.35)}},
  pull:{label:'Pull object',fields:{prop:F('prop','Movable object',{movable:true}),distance:N('Distance · metres',.1,1.5,.35)}},
});
export const ACTOR_FIELDS=Object.freeze({
  ...CHARACTER_FIELDS,x:X,z:Z,angle:A('Facing · degrees',-180,180,0)
});
export const PROP_FIELDS=Object.freeze({
  name:F('string','Name'),type:F('propType','Kind'),x:X,z:Z,
  elevation:N('Base elevation · metres',0,1.6,0),angle:A('Rotation · degrees',-180,180,0),
  width:N('Width · metres',.04,1.6,.32),height:N('Height · metres',.04,1.4,.28),depth:N('Depth · metres',.008,1.5,.26),
  mass:N('Mass · kilograms',.05,35,1.5),color:F('color','Color'),fixed:F('check','Fixed in place')
});
export const PROP_TYPES=Object.freeze({box:'Box',cup:'Cup',phone:'Phone',seat:'Seat',table:'Table'});
const propEngine={box:'caja',cup:'taza',phone:'telefono',seat:'asiento',table:'mesa'};
const typedDefaults={
  box:{width:.32,height:.28,depth:.26,mass:1.5,fixed:false},
  cup:{width:.08,height:.095,depth:.08,mass:.36,fixed:false},
  phone:{width:.075,height:.155,depth:.009,mass:.19,fixed:false},
  seat:{width:.48,height:.36,depth:.45,mass:6,fixed:true},
  table:{width:.9,height:.64,depth:.5,mass:12,fixed:true}
};
export const clone=o=>structuredClone(o);
const own=(o,k)=>Object.hasOwn(o,k);
function fail(s){throw Error(s);}
function record(v,keys,label){
  if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))fail(label+' must be an object.');
  for(const k of Object.keys(v))if(!keys.includes(k))fail(label+' contains an unknown field: '+String(k).slice(0,64));
  return v;
}
function id(v,label){if(typeof v!=='string'||!/^[a-z][a-z0-9-]{0,30}$/.test(v)||['constructor','prototype'].includes(v))fail(label+' needs a valid lowercase ID.');return v;}
function title(v,label){
  if(typeof v!=='string'||v.trim().length<1||v.length>48||/\p{Cc}/u.test(v))fail(label+' must contain 1–48 printable characters.');
  return v.trim();
}
function num(v,f,l=f.title) {if(!Number.isFinite(v)||v<f.min||v>f.max)fail(l+' must be between '+f.min+' and '+f.max+'.');return v;}
function color(v,l){if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))fail(l+' must be a six-digit color.');return v.toLowerCase();}
function items(v,max,l){if(!Array.isArray(v)||v.length>max)fail(l+' must be an array of at most '+max+' records.');return v;}
function entity(value,fields,family){
  const actor=family==='Actor';
  const r=record(value,['id',...Object.keys(fields),...(actor?['rig']:[])],family);
  const out={id:id(r.id,family)};
  for(const [key,f] of Object.entries(fields)){
    if(f.type==='number')out[key]=num(r[key],f,family+' '+f.title);
    else if(f.type==='string')out[key]=title(r[key],family+' '+f.title);
    else if(f.type==='color')out[key]=color(r[key],family+' '+f.title);
    else if(f.type==='check'){if(typeof r[key]!=='boolean')fail(family+' '+f.title+' must be true or false.');out[key]=r[key];}
    else if(f.type==='propType'){if(typeof r[key]!=='string'||!own(PROP_TYPES,r[key]))fail('Unknown prop type.');out[key]=r[key];}
  }
  if(actor&&own(r,'rig'))out.rig=validateRigProfile(r.rig);
  return out;
}
export function actionChoices(scene,f,current){
  const list=f.type==='actor'?scene.actors.filter(a=>!f.other||a.id!==current):
    scene.props.filter(p=>(!f.types||f.types.includes(p.type))&&(!f.movable||!p.fixed));
  return list;
}
export function validateScene(data){
  const r=record(data,['name','actors','props','actions'],'Scene');
  const actors=items(r.actors,LIMITS.actors,'Actors').map(v=>entity(v,ACTOR_FIELDS,'Actor'));
  const props=items(r.props,LIMITS.props,'Props').map(v=>entity(v,PROP_FIELDS,'Prop'));
  const used=[...actors,...props].map(a=>a.id);
  if(new Set(used).size!==used.length)fail('Actor and prop IDs must be unique.');
  const scope={actors,props};
  const actions=items(r.actions,LIMITS.actions,'Actions').map((input,index)=>{
    const l='Action '+(index+1);
    if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.kind!=='string'||!own(FORM,input.kind))fail(l+' uses an unsupported kind.');
    const def=FORM[input.kind],v=record(input,['actor','kind','at',...Object.keys(def.fields)],l);
    if(!actors.some(a=>a.id===v.actor))fail(l+' refers to a missing actor.');
    const work={actor:v.actor,kind:v.kind};
    if(v.at!==undefined&&v.at!==null)work.at=num(v.at,{min:0,max:180},l+' start time');
    for(const [k,f] of Object.entries(def.fields)){
      if(f.type==='number')work[k]=num(v[k],f,l+' '+f.title);
      else {
        if(!actionChoices(scope,f,v.actor).some(o=>o.id===v[k]))fail(l+' refers to an unavailable '+f.title.toLowerCase()+'.');
        work[k]=v[k];
      }
    }
    return work;
  });
  return {name:title(r.name,'Scene name'),actors,props,actions};
}
export function makeActor(id,index=0){
  return {id,name:'Actor '+(index+1),height:1.68,x:index?Math.min(2,index*.55):-.62,z:0,angle:18,legs:.42,arms:.33,
    shirt:['#78b8b7','#cc875d','#9b96ce'][index%3],skin:['#c18f73','#a16c58','#e0b18b'][index%3],pants:'#343c58'};
}
export function makeProp(id,index=0,type='box'){
  return {id,name:'Prop '+(index+1),type,x:.65,z:Math.min(2,.25+index*.36),elevation:0,angle:0,color:'#e5ad62',...propDefaults(type)};
}
export function propDefaults(type){return {...(typedDefaults[type]??typedDefaults.box)};}
export function makeScene(starter=true){
  return {name:'Untitled scene',actors:starter?[makeActor('actor-1')]:[],props:[],actions:[]};
}
export function nextID(scene,type){
  const ids=new Set([...scene.actors,...scene.props].map(x=>x.id));
  for(let i=1;i<1000;i++)if(!ids.has(type+'-'+i))return type+'-'+i;
  fail('No free identifier.');
}
export function defaultAction(scene,actor,kind){
  const a={actor,kind};
  for(const [k,f] of Object.entries(FORM[kind].fields)){
    if(f.type==='number'){
      const origin=scene.actors.find(o=>o.id===actor);
      a[k]=kind==='walk'&&origin?(k==='x'?Math.min(WORLD_MAX,origin.x+.55):origin.z):f.value;
    }else a[k]=actionChoices(scene,f,actor)[0]?.id??'';
  }
  return a;
}
export function usesEntity(action,kind,value){
  if(kind==='actor'&&(action.actor===value||action.target===value))return true;
  return kind==='prop'&&action.prop===value;
}
const radians=n=>n*Math.PI/180;
function toEngine(e){
  const a={actor:e.actor,...(e.at===undefined?{}:{t:e.at})};
  switch(e.kind){
    case 'walk':return {...a,hace:'ir',a:[e.x,e.z]};
    case 'wait':return {...a,hace:'esperar',segundos:e.seconds};
    case 'turn':return {...a,hace:'girar',hacia:radians(e.angle)};
    case 'wave':return {...a,hace:'saludar',a:'camara',segundos:.45};
    case 'point':return {...a,hace:'senalar',a:e.prop,segundos:.5};
    case 'pickUp':return {...a,hace:'tomar',que:e.prop};
    case 'lift':return {...a,hace:'levantar',que:e.prop};
    case 'drink':return {...a,hace:'beber'};
    case 'release':return {...a,hace:'dejar',que:e.prop,en:[e.x,e.z]};
    case 'handoff':return {...a,hace:'entregar',que:e.prop,a:e.target};
    case 'sit':return {...a,hace:'sentarse',en:e.prop};
    case 'stand':return {...a,hace:'pararse'};
    case 'push':case 'pull':return {...a,hace:e.kind==='push'?'empujar':'arrastrar',que:e.prop,distancia:e.distance};
    default:fail('Unsupported action.');
  }
}
export function customSource(input){
  const r=validateScene(input);
  const rigSpecs=Object.fromEntries(r.actors.map(a=>[a.id,rigSpecFor(a)]));
  const actors=Object.fromEntries(r.actors.map(a=>[a.id,{rig:crearRig(rigSpecs[a.id]),en:[a.x,a.z],mira:radians(a.angle)}]));
  const props=Object.fromEntries(r.props.map(a=>[a.id,{nombre:a.name,tipo:propEngine[a.type],medidas:[a.width,a.height,a.depth],
    en:[a.x,a.elevation,a.z],giro:radians(a.angle),masa:a.mass,fijo:a.fixed,color:a.color}]));
  const xx=[0,...r.actors.map(a=>a.x),...r.props.map(a=>a.x),...r.actions.filter(a=>a.kind==='walk'||a.kind==='release').map(a=>a.x)];
  const min=Math.min(...xx),max=Math.max(...xx),scale=Math.min(145,520/(max-min+1.65));
  return {rigSpecs,title:r.name,
    view:{centro:[(min+max)/2,.94,0],escala:scale,H:360,picado:.14},
    scene:{actores:actors,objetos:props,acciones:r.actions.map(toEngine)}};
}
