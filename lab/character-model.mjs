// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// A deliberately constrained procedural character profile, not a deserialized engine rig.
import {crearRig,ANATOMIA,ANATOMIA_NEUTRA} from '../engine/nucleo/contrato.mjs';

export const CHARACTER_FORMAT='jae-lab-character';
export const CHARACTER_BYTES=16*1024;
const number=(title,min,max,value)=>Object.freeze({type:'number',title,min,max,value});
const field=(type,title)=>Object.freeze({type,title});
export const CHARACTER_FIELDS=Object.freeze({
  name:field('string','Name'),height:number('Height · metres',.9,2.25,1.68),
  legs:number('Leg share of total height',.36,.51,.42),arms:number('Arm length / height',.27,.39,.33),
  shirt:field('color','Shirt'),skin:field('color','Skin'),pants:field('color','Trousers')
});
export const RIG_FIELDS=Object.freeze({
  head:number('Head / height',.16,.30,.25),
  neck:number('Neck / height',.012,.05,.02),
  hand:number('Hand / height',.06,.10,.085)
});
const anatomyNames={
  pelvis:'Pelvis width',torax:'Thorax width',brazos:'Arm thickness',muslos:'Thigh volume',
  pantorrillas:'Calf volume',deltoides:'Shoulder volume',caidaHombros:'Shoulder slope',
  musculo:'Muscle definition',talle:'Waist position',trapecios:'Trapezius width'
};
export const ANATOMY_FIELDS=Object.freeze(Object.fromEntries(Object.entries(anatomyNames).map(([key,title])=>
  [key,number(title,...ANATOMIA[key],ANATOMIA_NEUTRA[key])])));
const own=(o,k)=>Object.hasOwn(o,k);
function known(v,names,r){
  if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error(r+' must be an object.');
  for(const k of Object.keys(v))if(!names.includes(k))throw Error(r+' contains an unknown field: '+k.slice(0,64));
  return v;
}
function within(v,f){
  if(!Number.isFinite(v)||v<f.min||v>f.max)throw Error(f.title+' must be between '+f.min+' and '+f.max+'.');
  return v;
}
function copyFields(src,schema,label){
  known(src,Object.keys(schema),label);
  return Object.fromEntries(Object.entries(src).map(([k,v])=>[k,within(v,schema[k])]));
}
export function validateRigProfile(r){
  known(r,[...Object.keys(RIG_FIELDS),'anatomy'],'Rig profile');
  const ratios=Object.fromEntries(Object.entries(RIG_FIELDS).filter(([k])=>own(r,k)).map(([k,f])=>[k,within(r[k],f)]));
  return {...ratios,...(own(r,'anatomy')?{anatomy:copyFields(r.anatomy,ANATOMY_FIELDS,'Anatomy')}:{})};
}
export function validateCharacter(profile){
  const fields=Object.keys(CHARACTER_FIELDS);
  known(profile,[...fields,'rig'],'Character');
  const normalized=Object.fromEntries(fields.map(k=>{
    const f=CHARACTER_FIELDS[k],v=own(profile,k)?profile[k]:undefined;
    if(f.type==='number')return [k,within(v,f)];
    if(f.type==='string'){
      if(typeof v!=='string'||v.trim().length<1||v.length>48||/[\p{Cc}\p{Cf}]/u.test(v))throw Error('Character name must contain 1–48 printable characters.');
      return [k,v.trim()];
    }
    if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))throw Error(f.title+' must be a six-digit color.');
    return [k,v.toLowerCase()];
  }));
  if(own(profile,'rig'))normalized.rig=validateRigProfile(profile.rig);
  // Verify the exact generated procedural rig, not only the superficial wrapper.
  crearRig(rigSpecFor({id:'profile-check',...normalized}));
  return normalized;
}
export function parseCharacter(text){
  if(typeof text!=='string'||text.length>CHARACTER_BYTES||new TextEncoder().encode(text).length>CHARACTER_BYTES)throw Error('Character files are limited to 16 KiB.');
  const wrapper=known(JSON.parse(text),['format','version','character'],'Character file');
  if(wrapper.format!==CHARACTER_FORMAT||wrapper.version!==1||!own(wrapper,'character'))throw Error('Not a version 1 JAE character file.');
  return validateCharacter(wrapper.character);
}
export function characterFromActor(actor){
  const p=Object.fromEntries(Object.keys(CHARACTER_FIELDS).map(k=>[k,actor[k]]));
  if(own(actor,'rig'))p.rig=actor.rig;
  return validateCharacter(p);
}
export const serializeCharacter=actor=>JSON.stringify({format:CHARACTER_FORMAT,version:1,character:characterFromActor(actor)},null,2)+'\n';

// Ratios are measured relative to the engine's neutral renderer geometry. Persist raw ratios
// in the profile, never the baked radii, so reopening does not compound scale factors.
export function rigSpecFor(actor){
  const r=actor.rig??{},a=r.anatomy??{},H=actor.height;
  const head=r.head??RIG_FIELDS.head.value,neck=r.neck??RIG_FIELDS.neck.value;
  const spec={
    id:actor.id,nombre:actor.name,estatura:H,
    proporciones:{cabeza:head,cuello:neck,torso:1-head-neck-actor.legs,pierna:actor.legs,brazo:actor.arms,
      ...(r.hand===undefined?{}:{mano:r.hand})},
    aspecto:{colores:{piel:actor.skin,camisa:actor.shirt,pantalon:actor.pants,zapato:'#25283c',pelo:'#392c30',suela:'#e0d9c5'},ropa:{manga:.70,pantalon:.97}}
  };
  // Legacy actors retain their original arithmetic path, including .73 minus leg share.
  if(r.head===undefined&&r.neck===undefined)spec.proporciones.torso=.73-actor.legs;
  if(Object.keys(a).length)spec.anatomia={...a};
  const c={},pelvis=a.pelvis??1,thorax=a.torax??1,arms=a.brazos??1,muscle=a.musculo??0,slope=a.caidaHombros??0;
  if(pelvis!==1){c.caderas=H*.105*(1+.55*(pelvis-1));c.pelvis=[(H*.105/2+H*.058)*pelvis,H*.076*(.6+.4*pelvis),H*.084*(.6+.4*pelvis)];}
  if(thorax!==1)c.pecho=[H*.235*.44*thorax,H*.082*(.45+.55*thorax),H*.078*(.45+.55*thorax)];
  if(arms!==1||muscle)c.brazo=[.036,.03,.023].map((v,i)=>H*v*(1+(arms-1)*[1,.95,.75][i])*(1+muscle*[.16,.12,.05][i]));
  if(muscle)c.pierna=[.056,.041,.03].map((v,i)=>H*v*(1+muscle*[.08,.10,.03][i]));
  if(slope)c.hombroAlto=.715-.085*slope;
  if(Object.keys(c).length)spec.cuerpo=c;
  return spec;
}
