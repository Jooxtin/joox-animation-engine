// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import {crearRig, compilar, crearPintor, crearPintorGPU, pintarDecorado} from '../index.mjs';
import {pintarDiagnostico} from '../engine/diagnostico.mjs';
import {CUSTOM, SCENE_FORMAT, LIMITS, makeScene, customSource, validateScene} from './scene-model.mjs';
import {mountAuthor} from './scene-editor.mjs';
import {getWebMType,recordWebM,VIDEO_MAX_SECONDS} from './webm-export.mjs';

const $=id=>document.getElementById(id);
const surface=$('stage'), context=surface.getContext('2d');
const scratch=document.createElement('canvas');
const W=scratch.width=surface.width,H=scratch.height=surface.height;
const pixels=scratch.getContext('2d');
const image=pixels.createImageData(W,H);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const own=(o,k)=>Object.hasOwn(o,k);
const safeId=k=>typeof k==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(k)&&!['constructor','prototype','__proto__'].includes(k);
const label=k=>String(k).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]/g,' ').replace(/^./,v=>v.toUpperCase());
const hasValues=o=>Object.keys(o).length>0;
const finish=f=>{try{f?.dispose?.();}catch{/* Replacing a failed renderer must not strand the UI. */}};
const cameraModes=['director','wide','actor','prop'];
const lightModes=['default','soft','edge','top'];
const lights={soft:[-.18,.94,.60],edge:[.90,.53,-.35],top:[-.10,.99,.16]};
const anatomyFields=[
  {key:'pelvis',name:'Pelvis width',min:.8,max:1.3,neutral:1},
  {key:'torax',name:'Torso width',min:.8,max:1.25,neutral:1},
  {key:'muslos',name:'Thigh volume',min:.8,max:1.3,neutral:1},
  {key:'brazos',name:'Arm volume',min:.7,max:1.3,neutral:1},
];
const offsets=[{key:'x',name:'Left / right',min:-.7,max:.7},{key:'z',name:'Forward / back',min:-.7,max:.7}];
const localPalette={fondo:-1.8,ancho:7,alto:4,pared:['#272238','#3a3e58'],suelo:['#36384b','#1d2537'],ventana:null,friso:'#59567022',listones:'#9283a6',zocalo:'#393847'};
const eventLabels={contacto:'Contact',despegue:'Lift-off',suelta:'Release',mano:'Hand',sentado:'Seated','de-pie':'Standing',apoyo:'Support',empuja:'Push',arrastra:'Pull',detiene:'Stop',corrige:'Correction',entrega:'Handoff'};
const FALLBACK={id:'floor-study',title:'Floor study',description:'A procedural walk and wave. Switch on the rig overlay to inspect balance and joint paths.',create(){
  const spec={id:'pilot',estatura:1.64,aspecto:{colores:{piel:'#bc896f',camisa:'#317a82',pantalon:'#30284b'}}};
  const rig=crearRig(spec);
  return {rigSpecs:{pilot:spec},scene:{actores:{pilot:{rig,en:[-.95,.06],mira:.45}},
    objetos:{block:{tipo:'caja',en:[.89,.28],medidas:[.5,.36,.45],color:'#b77d54'}},
    acciones:[{actor:'pilot',hace:'ir',a:[.25,.35]},{actor:'pilot',hace:'saludar'},{actor:'pilot',hace:'esperar',segundos:.7}]},
    view:{centro:[0,.82,0],escala:154,H:360},decorado:localPalette};
}};
let presets=[FALLBACK],presetId=FALLBACK.id,source,plan,painter,options,active='cpu',desired='cpu';
let selectedActor='',selectedProp='',anatomy=Object.create(null),props=Object.create(null);
let at=0,playing=false,last=null,raf=0,rendererTicket=0,threePromise;
let eventButtons=[],exportController=null;
const videoSupported=Boolean(getWebMType(surface));
let authored=null,authoredPreview=null;
const author=mountAuthor({onApply:s=>applyCustom(s),onSeek:t=>{pause();seek(t);}});

function status(message,warn=false){
  $('status').textContent=message;
  $('status').dataset.level=warn?'warn':'info';
}
function rendererDetail(message,warn=false){
  const n=$('renderer-detail');n.textContent=message;n.dataset.level=warn?'warn':'info';
}
function mode(next){
  active=next;
  $('render-mode').textContent=next==='gpu'?'GPU / WEBGL 2':'CPU / RASTER';
  surface.dataset.renderer=next;
}
function selection(select,keys,value,map=label){
  select.replaceChildren();
  if(!keys.length){const o=new Option('None','');select.add(o);select.disabled=true;return '';}
  for(const id of keys)select.add(new Option(map(id),id));
  select.disabled=false;
  select.value=keys.includes(value)?value:keys[0];
  return select.value;
}
function buildScene(base,currentAnatomy,currentProps){
  const s=base.scene;
  const actors=Object.fromEntries(Object.entries(s.actores??{}).map(([id,a])=>{
    if(!own(currentAnatomy,id))return [id,a];
    const original=a.rig, edit=currentAnatomy[id], known=base.rigSpecs?.[id];
    const next={...original.anatomia,...edit},m=original.cuerpo,previous=original.anatomia;
    const shape={...known?.cuerpo},fallback={...m};
    const volume=(k,target,blend)=>{const before=previous[k]??1,after=next[k]??1;return target.map((v,i)=>v*blend(after,i)/blend(before,i));};
    if(own(edit,'pelvis')){
      shape.pelvis=volume('pelvis',m.pelvis,(v,i)=>i?.6+.4*v:v);
      shape.caderas=m.caderas*(1+.55*(next.pelvis-1))/(1+.55*((previous.pelvis??1)-1));
    }
    if(own(edit,'torax'))shape.pecho=volume('torax',m.pecho,(v,i)=>i?.45+.55*v:v);
    if(own(edit,'brazos'))shape.brazo=volume('brazos',m.brazo,(v,i)=>1+(v-1)*[1,.95,.75][i]);
    const rig=known?crearRig({...known,cuerpo:shape,anatomia:next}):
      Object.freeze({...original,cuerpo:{...fallback,...shape},anatomia:crearRig({id:'lab-anatomy',estatura:original.estatura,anatomia:next}).anatomia});
    return [id,{...a,rig}];
  }));
  const objects=Object.fromEntries(Object.entries(s.objetos??{}).map(([id,o])=>{
    if(!own(currentProps,id))return [id,o];
    const q=currentProps[id],pos=[...(o.en??[0,0])];
    pos[0]+=q.x??0;pos[pos.length-1]+=q.z??0;
    return [id,{...o,en:pos}];
  }));
  return {...s,actores:actors,objetos:objects};
}
function painterOptions(src,light=$('light').value){
  const {H:sourceHeight=H, W:ignored, escala=145,...view}=src.view??{};
  const scale=escala*(H/sourceHeight);
  return {...view,W,H,ss:1,escala:scale,estilo:{...view.estilo,separar:true},...(lights[light]?{luz:lights[light]}:{})};
}
function chosenCamera(camera,src,actor,prop,t,state,base){
  if(camera==='director'&&typeof src.camera==='function')return src.camera(t,state,base);
  if(camera==='actor'){
    const p=state.actores?.[actor]?.P?.cabeza?.centro;
    if(p){const [x,y]=base.escenario([p[0],p[1]-.27,p[2]]);return {x,y,zoom:1.65,rotation:0};}
  }else if(camera==='prop'){
    const p=state.objetos?.[prop]?.p;
    if(p){const [x,y]=base.escenario([p[0],p[1]+.10,p[2]]);return {x,y,zoom:1.8,rotation:0};}
  }
  return {x:W/2,y:H/2,zoom:1,rotation:0};
}
function cameraAt(t,state,base){return chosenCamera($('camera').value,source,selectedActor,selectedProp,t,state,base);}
function composite(target,layer,buffer,frame,src){
  target.setTransform(1,0,0,1,0,0);target.globalAlpha=1;
  if(src.decorado||!src.background)pintarDecorado(target,frame.vista,src.decorado??localPalette);
  else target.clearRect(0,0,W,H);
  if(frame.piso?.length===buffer.data.length){buffer.data.set(frame.piso);layer.putImageData(buffer,0,0);target.drawImage(layer.canvas,0,0);}
  if(frame.rgba?.length!==buffer.data.length)throw new Error('Renderer returned an invalid pixel buffer.');
  buffer.data.set(frame.rgba);layer.putImageData(buffer,0,0);target.drawImage(layer.canvas,0,0);
}
function videoControls(){
  $('export-video').disabled=!videoSupported||!plan||plan.duracion<=0||Boolean(exportController);
  $('cancel-video').hidden=!exportController;
  $('video-progress').hidden=!exportController;
  $('play').disabled=Boolean(exportController);
}
async function exportVideo(){
  if(!videoSupported||!plan||plan.duracion<=0||exportController)return;
  pause();
  const controller=new AbortController();
  exportController=controller;
  videoControls();
  const src=source,snapshot=plan,camera=$('camera').value,actor=selectedActor,prop=selectedProp;
  const name=safeId(presetId)?presetId:'scene';
  const clipped=snapshot.duracion>VIDEO_MAX_SECONDS;
  const progress=$('video-progress'),info=$('video-status');
  progress.value=0;
  info.textContent=clipped?'Recording the first 15 seconds…':'Recording locally…';
  try{
    const canvas=document.createElement('canvas'),layer=document.createElement('canvas');
    canvas.width=layer.width=W;canvas.height=layer.height=H;
    const target=canvas.getContext('2d',{alpha:false}),pixelLayer=layer.getContext('2d'),buffer=pixelLayer.createImageData(W,H);
    const cpu=crearPintor(snapshot,{...painterOptions(src),camara:(t,state,base)=>chosenCamera(camera,src,actor,prop,t,state,base)});
    const blob=await recordWebM({canvas,duration:snapshot.duracion,signal:controller.signal,
      draw:t=>composite(target,pixelLayer,buffer,cpu.pintar(t),src),onProgress:value=>{progress.value=value;}});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='jae-'+name+'.webm';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    info.textContent=clipped?'WebM downloaded · first 15 seconds.':'WebM downloaded.';
  }catch(err){
    info.textContent=controller.signal.aborted?'Export cancelled.':'Export failed: '+err.message;
  }finally{
    exportController=null;
    videoControls();
  }
}
function render(){
  if(!painter)return;
  const start=performance.now();
  let f;
  try{f=painter.pintar(at);}
  catch(e){
    pause();
    if(active==='gpu'){
      finish(painter);
      painter=crearPintor(plan,{...options,camara:cameraAt});
      mode('cpu');rendererDetail('GPU failed to draw. Using CPU.',true);status('GPU could not draw this frame. Using CPU: '+e.message,true);
      f=painter.pintar(at);
    }else{
      status('Frame could not be rendered: '+e.message,true);return;
    }
  }
  try{composite(context,pixels,image,f,source);}
  catch(e){pause();status(e.message,true);return;}
  videoControls();
  if($('overlay').checked&&Object.keys(f.estado.actores??{}).length)pintarDiagnostico(context,f.vista,f.estado,plan);
  const now=performance.now();
  $('timeline').value=String(at);
  $('timeline').setAttribute('aria-valuetext',at.toFixed(2)+' seconds of '+plan.duracion.toFixed(2));
  $('time').textContent=at.toFixed(2)+' / '+plan.duracion.toFixed(2)+' s';
  $('frame-cost').textContent=(now-start).toFixed(1)+' ms';
  for(const item of eventButtons)item.node.dataset.past=String(item.t<=at);
  surface.dataset.time=at.toFixed(3);
}
function buttonSync(){
  $('play').replaceChildren(document.createTextNode(playing?'❚❚ ':'▶ '),Object.assign(document.createElement('span'),{textContent:playing?'Pause':'Play'}));
  $('play').setAttribute('aria-label',playing?'Pause animation':'Play animation');
}
function pause(){
  playing=false;last=null;cancelAnimationFrame(raf);raf=0;buttonSync();
}
function seek(t){
  if(!plan)return;
  at=clamp(t,0,plan.duracion);render();
}
function tick(now){
  if(!playing)return;
  if(last===null)last=now;
  const delta=now-last;
  if(delta>=28){
    last=now;
    const speed=Number($('speed').value);
    at+=Math.min(delta,260)*.001*speed;
    if(at>=plan.duracion){
      if($('loop').checked&&plan.duracion>.0001)at%=plan.duracion;
      else{at=plan.duracion;pause();}
    }
    render();
  }
  if(playing)raf=requestAnimationFrame(tick);
}
function togglePlay(){
  if(!plan||plan.duracion<=0||exportController)return;
  if(playing){pause();return;}
  if(at>=plan.duracion)seek(0);
  playing=true;last=null;buttonSync();raf=requestAnimationFrame(tick);
}
function rebuildGpu(){
  const ticket=++rendererTicket;
  if(desired!=='gpu'||!plan)return;
  if(!Object.keys(plan.actores).length&&!Object.keys(plan.objetos).length){
    rendererDetail('Add an actor or prop to use GPU preview.');return;
  }
  rendererDetail('Loading local Three.js…');status('Loading optional local Three.js…');
  threePromise??=import('../node_modules/three/build/three.module.js');
  threePromise.then(three=>{
    if(ticket!==rendererTicket)return null;
    return crearPintorGPU(plan,{...options,three,camara:cameraAt});
  }).then(next=>{
    if(!next)return;
    if(ticket!==rendererTicket){finish(next);return;}
    finish(painter);painter=next;
    mode('gpu');rendererDetail('WebGL 2 active via local Three.js.');status('GPU active · local Three.js and WebGL 2');render();
  }).catch(e=>{
    if(ticket!==rendererTicket)return;
    mode('cpu');rendererDetail('GPU unavailable. Using CPU.',true);
    status('GPU unavailable. Using CPU. '+(e instanceof TypeError?'Install the optional Three.js peer in the package folder before selecting GPU.':e.message),true);
  });
}
function bindPainter(light=$('light').value){
  ++rendererTicket;
  options=painterOptions(source,light);
  const next=crearPintor(plan,{...options,camara:cameraAt});
  finish(painter);painter=next;mode('cpu');
  if(desired==='cpu')rendererDetail('CPU rendering uses no dependencies.');
  rebuildGpu();
}
function fieldRange(container,prefix,spec,value,update){
  const row=document.createElement('div');row.className='rangewrap';
  const ui=document.createElement('label');ui.className='range-caption';ui.htmlFor=prefix+spec.key;ui.textContent=spec.name;
  const o=document.createElement('output');o.htmlFor=ui.htmlFor;
  const r=document.createElement('input');r.type='range';r.id=ui.htmlFor;r.min=String(spec.min);r.max=String(spec.max);r.step='.01';r.value=String(value);
  const unit=prefix==='prop-'?' m':'';
  function display(){o.textContent=Number(r.value).toFixed(2)+unit;r.setAttribute('aria-valuetext',o.textContent);}
  display();
  r.addEventListener('input',display);
  r.addEventListener('change',()=>update(spec.key,Number(r.value)));
  ui.append(o);row.append(ui,r);container.append(row);
}
function changeScene(nextAnatomy,nextProps,message){
  const base=presetId===CUSTOM?{create:()=>customSource(authored)}:presets.find(x=>x.id===presetId);
  let candidate, nextPlan;
  try{
    candidate=base.create();
    nextPlan=compilar(buildScene(candidate,nextAnatomy,nextProps));
  }catch(e){status('Edit not applied: '+e.message,true);refreshInspectors();return;}
  pause();
  source=candidate;plan=nextPlan;anatomy=nextAnatomy;props=nextProps;
  at=clamp(at,0,plan.duracion);
  bindPainter();updatePlanPanels();render();
  if(desired==='cpu')status(message);
}
function applySlider(kind,id,key,value){
  if(!id)return;
  const nextAnatomy={...anatomy},nextProps={...props};
  const target=kind==='anatomy'?nextAnatomy:nextProps;
  target[id]={...(target[id]??{}),[key]:value};
  changeScene(nextAnatomy,nextProps,kind==='anatomy'?'Anatomy updated.':'Prop placement updated.');
}
function refreshInspectors(){
  selectedActor=selection($('actor'),Object.keys(source.scene.actores??{}),selectedActor,k=>source.scene.actores[k].rig.nombre!==k?source.scene.actores[k].rig.nombre:label(k));
  selectedProp=selection($('prop'),Object.keys(source.scene.objetos??{}),selectedProp,k=>source.scene.objetos[k].nombre??label(k));
  const ac=$('anatomy-controls'),pc=$('prop-controls');
  ac.replaceChildren();pc.replaceChildren();
  $('reset-anatomy').disabled=!selectedActor||!own(anatomy,selectedActor)||!hasValues(anatomy[selectedActor]);
  $('reset-prop').disabled=!selectedProp||!own(props,selectedProp)||!hasValues(props[selectedProp]);
  if(selectedActor)for(const field of anatomyFields){
    const value=anatomy[selectedActor]?.[field.key]??source.scene.actores[selectedActor].rig.anatomia[field.key]??field.neutral;
    fieldRange(ac,'rig-',field,value,(key,val)=>applySlider('anatomy',selectedActor,key,val));
  }
  if(selectedProp)for(const field of offsets)fieldRange(pc,'prop-',field,props[selectedProp]?.[field.key]??0,(key,val)=>applySlider('props',selectedProp,key,val));
}
function updatePlanPanels(){
  refreshInspectors();
  $('timeline').max=String(plan.duracion);
  $('actor-count').textContent=Object.keys(plan.actores).length;
  $('prop-count').textContent=Object.keys(plan.objetos).length;
  $('event-count').textContent=(plan.eventos??[]).length;
  const panel=$('event-list');panel.replaceChildren();eventButtons=[];
  const events=(plan.eventos??[]).filter(e=>Number.isFinite(e.t)).sort((a,b)=>a.t-b.t);
  const warnings=(plan.avisos??[]).filter(n=>Number.isFinite(n.t));
  const entries=[...events,...warnings.map(e=>({...e,tipo:e.tipo??'Notice'}))].sort((a,b)=>a.t-b.t);
  if(!entries.length){
    panel.append(Object.assign(document.createElement('p'),{className:'quiet',textContent:'This plan has no recorded contact or motion events.'}));return;
  }
  for(const e of entries){
    const node=document.createElement('button');node.className='event';node.type='button';
    const name=eventLabels[e.tipo]??label(e.tipo),meta=[e.actor,e.objeto].filter(s=>typeof s==='string'&&s).map(label);
    node.append(Object.assign(document.createElement('b'),{textContent:e.t.toFixed(2)+' s'}),document.createTextNode(name+(meta.length?' · '+meta.join(' / '):'')));
    node.addEventListener('click',()=>{pause();seek(e.t);});
    eventButtons.push({node,t:e.t});panel.append(node);
  }
}
function cards(){
  const list=$('preset-list');list.replaceChildren();
  $('edit-scene').textContent=presetId===CUSTOM?'Edit scene':'New scene';
  const c=$('new-scene');c.textContent=authored?'◇ My scene':'＋ New scene';
  c.setAttribute('aria-pressed',String(presetId===CUSTOM));
  presets.forEach((p,i)=>{
    const b=document.createElement('button');b.className='preset';b.type='button';
    b.setAttribute('aria-pressed',String(p.id===presetId));b.dataset.preset=p.id;
    b.append(Object.assign(document.createElement('span'),{className:'preset-index',textContent:'SCENE / '+String(i+1).padStart(2,'0')}),
      Object.assign(document.createElement('span'),{className:'preset-name',textContent:p.title}));
    b.addEventListener('click',()=>{if(p.id!==presetId)loadPreset(p.id);});
    list.append(b);
  });
}
function setSettings(next={}){
  for(const [id, allowed, fallback] of [['camera',cameraModes,'director'],['light',lightModes,'default'],['renderer',['cpu','gpu'],'cpu']]){
    $(id).value=allowed.includes(next[id])?next[id]:fallback;
  }
  $('speed').value=[.25,.5,1,1.5,2].includes(next.speed)?String(next.speed):'1';
  $('loop').checked=typeof next.loop==='boolean'?next.loop:true;
  $('overlay').checked=next.overlay===true;
  desired=$('renderer').value;
}
function previewState(){
  return {actor:selectedActor,prop:selectedProp,time:at,camera:$('camera').value,light:$('light').value,
    renderer:desired,speed:Number($('speed').value),loop:$('loop').checked,overlay:$('overlay').checked,anatomy,props};
}
function filterEdits(edits,keys){
  return Object.fromEntries(Object.entries(edits??{}).filter(([id])=>keys.includes(id)));
}
function applyCustom(data,preview=null){
  const src=customSource(data);
  const defaults=preview??(presetId===CUSTOM?previewState():authoredPreview??{});
  const actorKeys=Object.keys(src.scene.actores),propKeys=Object.keys(src.scene.objetos);
  const a=filterEdits(defaults.anatomy,actorKeys),o=filterEdits(defaults.props,propKeys);
  const compiled=compilar(buildScene(src,a,o));
  pause();presetId=CUSTOM;authored=data;source=src;plan=compiled;anatomy=a;props=o;
  selectedActor=defaults.actor??'';selectedProp=defaults.prop??'';
  setSettings(defaults);at=clamp(defaults.time??0,0,plan.duracion);
  $('viewport').style.background='';
  $('stage-title').textContent=data.name;
  $('stage-description').textContent='Custom scene · edit the cast, props and ordered actions in the scene editor.';
  surface.setAttribute('aria-label',data.name+' procedural animation preview');
  $('view-caption').textContent='CUSTOM SCENE';
  document.documentElement.dataset.sceneMode='custom';
  bindPainter();cards();updatePlanPanels();render();document.documentElement.dataset.labReady='true';
  authoredPreview=previewState();
  if(desired==='cpu')status('Custom scene compiled · CPU ready');
  return compiled;
}
function loadPreset(id,session){
  const item=presets.find(p=>p.id===id);
  if(!item){status('That scene preset is not available in this build.',true);return false;}
  let src,model;
  const a=session?.anatomy??Object.create(null),o=session?.props??Object.create(null);
  try{src=item.create();model=compilar(buildScene(src,a,o));}
  catch(e){status('Scene could not compile: '+e.message,true);return false;}
  if(presetId===CUSTOM)authoredPreview=previewState();
  pause();presetId=id;source=src;plan=model;anatomy=a;props=o;
  author.hide();document.documentElement.dataset.sceneMode='preset';
  selectedActor=session?.actor??'';selectedProp=session?.prop??'';
  if(session)setSettings(session);
  at=clamp(session?.time??0,0,plan.duracion);
  const bg=typeof src.background==='string'&&src.background.length<200&&!/url\s*\(/i.test(src.background)?src.background:'';
  $('viewport').style.background=bg;
  $('stage-title').textContent=item.title;
  $('stage-description').textContent=item.description;
  surface.setAttribute('aria-label',item.title+' procedural animation preview');
  $('view-caption').textContent='SCENE '+String(presets.indexOf(item)+1).padStart(2,'0');
  bindPainter();cards();updatePlanPanels();render();document.documentElement.dataset.labReady='true';
  if(desired==='cpu')status(session?'Session loaded locally.':'Scene compiled · CPU ready');
  return true;
}
const maxBytes=16*1024;
function checkMap(raw,keys,fields){
  const out=Object.create(null);
  if(raw===undefined)return out;
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid edit map.');
  for(const [id,values] of Object.entries(raw)){
    if(!safeId(id)||!keys.includes(id)||!values||typeof values!=='object'||Array.isArray(values))throw Error('Invalid actor or prop in edit map.');
    const clean=Object.create(null);
    for(const [k,v] of Object.entries(values)){
      const f=fields.find(field=>field.key===k);
      if(!f||!Number.isFinite(v)||v<f.min||v>f.max)throw Error('Edit value is outside the allowed range: '+k);
      clean[k]=v;
    }
    out[id]=clean;
  }
  return out;
}
function readSession(t,size){
  const data=JSON.parse(t);
  if(data?.format===SCENE_FORMAT){
    if(data.version!==1||!['format','version','scene','preview'].every(k=>own(data,k))||Object.keys(data).length!==4)throw Error('Not a version 1 JAE custom scene.');
    const scene=validateScene(data.scene);
    const p=data.preview??{};
    if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid custom preview settings.');
    const actorKeys=scene.actors.map(a=>a.id),propKeys=scene.props.map(a=>a.id);
    return {custom:scene,preview:{actor:actorKeys.includes(p.actor)?p.actor:'',prop:propKeys.includes(p.prop)?p.prop:'',
      time:Number.isFinite(p.time)?clamp(p.time,0,3600):0,camera:p.camera,light:p.light,renderer:p.renderer,
      speed:p.speed,loop:p.loop,overlay:p.overlay,anatomy:checkMap(p.anatomy,actorKeys,anatomyFields),props:checkMap(p.props,propKeys,offsets)}};
  }
  if(size>maxBytes)throw Error('Preset session files are limited to 16 KiB.');
  if(!data||data.format!=='jae-lab-session'||data.version!==1||!safeId(data.preset))throw Error('Not a version 1 JAE Lab session.');
  const p=presets.find(x=>x.id===data.preset);
  if(!p)throw Error('Unknown scene preset: '+data.preset);
  const base=p.create();
  const actorKeys=Object.keys(base.scene.actores??{}),propKeys=Object.keys(base.scene.objetos??{});
  return {preset:p.id,actor:actorKeys.includes(data.actor)?data.actor:'',prop:propKeys.includes(data.prop)?data.prop:'',
    time:Number.isFinite(data.time)?clamp(data.time,0,3600):0,
    camera:data.camera,light:data.light,renderer:data.renderer,speed:data.speed,loop:data.loop,overlay:data.overlay,
    anatomy:checkMap(data.anatomy,actorKeys,anatomyFields),props:checkMap(data.props,propKeys,offsets)};
}
function saveSession(){
  if(!plan)return;
  const data=presetId===CUSTOM?{format:SCENE_FORMAT,version:1,scene:authored,preview:previewState()}:
    {format:'jae-lab-session',version:1,preset:presetId,...previewState()};
  const file=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download='jae-'+presetId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  status('Session exported locally.');
}
$('play').addEventListener('click',togglePlay);
$('reset-time').addEventListener('click',()=>{pause();seek(0);});
$('timeline').addEventListener('input',e=>{pause();seek(Number(e.currentTarget.value));});
$('camera').addEventListener('change',render);
$('overlay').addEventListener('change',render);
$('light').addEventListener('change',()=>{if(plan){bindPainter();render();if(desired==='cpu')status('Stage lighting updated.');}});
$('renderer').addEventListener('change',()=>{desired=$('renderer').value;if(plan){bindPainter();render();if(desired==='cpu')status('CPU active.');}});
$('actor').addEventListener('change',()=>{selectedActor=$('actor').value;refreshInspectors();render();});
$('prop').addEventListener('change',()=>{selectedProp=$('prop').value;refreshInspectors();render();});
$('reset-anatomy').addEventListener('click',()=>{const a={...anatomy};delete a[selectedActor];changeScene(a,props,'Anatomy reset.');});
$('reset-prop').addEventListener('click',()=>{const p={...props};delete p[selectedProp];changeScene(anatomy,p,'Prop placement reset.');});
$('new-scene').addEventListener('click',()=>{
  if(presetId===CUSTOM){$('author-name').focus();return;}
  try{const first=!authored,s=authored??makeScene(true);const p=applyCustom(s,authoredPreview??{});
    author.show(s,p,{resetHistory:first});$('author-name').focus();
  }catch(e){status('Custom scene could not open: '+e.message,true);}
});
$('export').addEventListener('click',saveSession);
$('edit-scene').addEventListener('click',()=>{
  if(presetId!==CUSTOM)$('new-scene').click();
  if(!$('author').hidden){
    $('author').scrollIntoView({block:'start',behavior:'instant'});
    $('author-title').focus({preventScroll:true});
  }
});
$('export-video').addEventListener('click',exportVideo);
$('cancel-video').addEventListener('click',()=>exportController?.abort());
if(!videoSupported)$('video-status').textContent='WebM unavailable in this browser. Try a recent Chromium.';
videoControls();

$('import').addEventListener('click',()=>$('import-file').click());
$('import-file').addEventListener('change',async e=>{
  const input=e.currentTarget,file=input.files?.[0];
  input.value='';
  if(!file)return;
  try{
    if(file.size>LIMITS.bytes)throw Error('Files are limited to 48 KiB.');
    const data=readSession(await file.text(),file.size);
    if(data.custom){
      const model=applyCustom(data.custom,data.preview);
      author.show(data.custom,model,{resetHistory:true});
      status('Custom scene imported locally.');
    }else loadPreset(data.preset,data);
  }catch(err){status('Import rejected: '+err.message,true);}
});
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented||e.target.closest?.('input,select,textarea,button,a,[contenteditable]'))return;
  if(e.code==='Space'){e.preventDefault();togglePlay();}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pause();seek(at+(e.key==='ArrowRight'?1:-1)/30);}
  if(e.key==='Home'){e.preventDefault();pause();seek(0);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();exportController?.abort();}});
window.addEventListener('pagehide',()=>{pause();exportController?.abort();++rendererTicket;finish(painter);});
window.addEventListener('pageshow',e=>{if(e.persisted&&plan){bindPainter();render();}});

try {
  const {DEMO_PRESETS}=await import('../demos/index.mjs');
  const eligible=DEMO_PRESETS.filter(p=>p&&safeId(p.id)&&typeof p.title==='string'&&typeof p.description==='string'&&typeof p.create==='function');
  if(eligible.length)presets=eligible;
}catch{/* The local floor study remains usable without the preset bundle. */}
if(!loadPreset(presets[0].id)&&presets[0]!==FALLBACK){presets=[FALLBACK];loadPreset(FALLBACK.id);}

