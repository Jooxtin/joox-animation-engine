// Phase 2: validate raw scene data before the planner enters sampled searches.
import {ErrorPlan} from './objetos.mjs';
export const MAX_TIMELINE_SECONDS=3600;
export const MAX_ACTION_SECONDS=600;
const MAX_COORDINATE=100;
const TIME_TRACKS=['palabras','fonemas','visemas'];
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const invalid=(field,value,expected)=>{throw new ErrorPlan('parametro-invalido',`«${field}»: ${expected}`,{campo:field,valor:value});};
const between=(n,field,lo,hi)=>{
  if(typeof n!=='number'||!Number.isFinite(n)||n<lo||n>hi)invalid(field,n,`requiere un número finito entre ${lo} y ${hi}`);
  return n;
};
const optional=(o,key,field,lo,hi)=>{if(o[key]!==undefined)between(o[key],field+'.'+key,lo,hi);};
function position(p,field,components){
  if(!Array.isArray(p)||!components.includes(p.length))invalid(field,p,`requiere un vector de ${components.join(' o ')} coordenadas`);
  for(let i=0;i<p.length;i++)between(p[i],field+'['+i+']',-MAX_COORDINATE,MAX_COORDINATE);
}
function finiteTree(x,field,depth=0,ancestors=new Set()){
  if(typeof x==='number'&&!Number.isFinite(x))invalid(field,x,'requiere un número finito');
  if(x===null||typeof x!=='object')return;
  if(depth>20||ancestors.has(x))invalid(field,undefined,'estructura demasiado profunda o circular');
  ancestors.add(x);
  for(const [k,v] of Object.entries(x))finiteTree(v,Array.isArray(x)?field+'['+k+']':field+'.'+k,depth+1,ancestors);
  ancestors.delete(x);
}
function tracks(a,key,field){
  const track=a[key];
  if(track===undefined)return;
  if(!Array.isArray(track))invalid(field+'.'+key,track,'requiere una lista de intervalos');
  track.forEach((entry,i)=>{
    const p=`${field}.${key}[${i}]`;
    if(!object(entry))invalid(p,entry,'requiere un intervalo con forma de objeto');
    between(entry.ini,p+'.ini',0,MAX_ACTION_SECONDS);
    between(entry.fin,p+'.fin',entry.ini,MAX_ACTION_SECONDS);
    for(const k of ['t','t0','t1','start','end','desde','hasta','inicio','tiempo']){
      optional(entry,k,p,0,MAX_ACTION_SECONDS);
    }
  });
}
export function validateTimeline(t,field='tiempo'){
  return between(t,field,0,MAX_TIMELINE_SECONDS);
}
export function validateSceneInput(s){
  if(!object(s))invalid('escena',s,'requiere un objeto');
  optional(s,'duracion','escena',0,MAX_TIMELINE_SECONDS);
  if(s.choques!==undefined&&typeof s.choques!=='boolean')invalid('escena.choques',s.choques,'requiere un booleano');
  for(const key of ['actores','objetos']){
    if(s[key]!==undefined&&!object(s[key]))invalid('escena.'+key,s[key],'requiere un mapa de objetos');
    for(const [id,item] of Object.entries(s[key]??{})){
      const field='escena.'+key+'.'+id;
      if(!id.trim()||id==='prototype'||Object.hasOwn(Object.prototype,id))invalid(field,id,'identificador reservado o vacío');
      if(!object(item))invalid(field,item,'requiere un objeto');
      if(item.en!==undefined)position(item.en,field+'.en',key==='actores'?[2]:[2,3]);
      if(key==='actores'){optional(item,'desde',field,0,MAX_TIMELINE_SECONDS);optional(item,'mira',field,-Number.MAX_VALUE,Number.MAX_VALUE);}
    }
  }
  if(s.acciones!==undefined&&!Array.isArray(s.acciones))invalid('escena.acciones',s.acciones,'requiere una lista ordenada');
  for(const [i,a] of (s.acciones??[]).entries()){
    const p='escena.acciones['+i+']';
    if(!object(a))invalid(p,a,'requiere un objeto');
    if(typeof a.actor!=='string'||!a.actor.trim())invalid(p+'.actor',a.actor,'requiere un identificador');
    if(typeof a.hace!=='string'||!a.hace.trim())invalid(p+'.hace',a.hace,'requiere un nombre de acción');
    finiteTree(a,p);
    optional(a,'t',p,0,MAX_TIMELINE_SECONDS);
    for(const k of ['segundos','duracion','durante','retraso'])optional(a,k,p,0,MAX_ACTION_SECONDS);
    for(const k of TIME_TRACKS)tracks(a,k,p);
    for(const k of ['fuerza','prioridad','cuanto','mira','distancia','manos','porDelante']){
      optional(a,k,p,k==='fuerza'||k==='manos'||k==='porDelante'?0:-Number.MAX_VALUE,k==='manos'?1:k==='porDelante'?MAX_COORDINATE:Number.MAX_VALUE);
    }
    if(a.mano!==undefined&&!['izq','der'].includes(a.mano))invalid(p+'.mano',a.mano,'requiere «izq» o «der»');
    if(a.hace==='ir')position(a.a,p+'.a',[2]);
    if(a.hace==='empujar'||a.hace==='arrastrar')optional(a,'hacia',p,-Number.MAX_VALUE,Number.MAX_VALUE);
    if(a.hace==='girar'&&a.hacia!==undefined&&typeof a.hacia!=='string')optional(a,'hacia',p,-Number.MAX_VALUE,Number.MAX_VALUE);
    if(Array.isArray(a.a)&&a.hace!=='ir')position(a.a,p+'.a',[2,3]);
    if(Array.isArray(a.en))position(a.en,p+'.en',[2,3]);
  }
}
