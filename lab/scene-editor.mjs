// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import {FORM,ACTOR_FIELDS,PROP_FIELDS,PROP_TYPES,LIMITS,clone,validateScene,makeActor,makeProp,makeScene,nextID,defaultAction,actionChoices,usesEntity,propDefaults} from './scene-model.mjs';
import {CHARACTER_BYTES,RIG_FIELDS,ANATOMY_FIELDS,parseCharacter,serializeCharacter} from './character-model.mjs';

const get=id=>document.getElementById(id);
const shape=(tag,className,text)=>Object.assign(document.createElement(tag),{className,...(text===undefined?{}:{textContent:text})});
const button=(text,action,{className='',label='',disabled=false,pressed}={})=>{
  const b=shape('button',className,text);b.type='button';b.disabled=disabled;
  if(label)b.setAttribute('aria-label',label);
  if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));
  b.addEventListener('click',action);return b;
};
const fmt=t=>Number(t).toFixed(2)+' s';
const FIELDS={actors:ACTOR_FIELDS,props:PROP_FIELDS};
const names={actors:'Actor',props:'Prop',actions:'Action'};
const keys=Object.keys(names);
const HISTORY_LIMIT=15;
function values(select,opts,current){
  if(!opts.length)select.add(new Option('No matching items',''));
  for(const [key,text] of opts)select.add(new Option(text,key));
  if([...select.options].some(o=>o.value===current))select.value=current;
}
function formField(frm,key,spec,v,options=[]){
  const label=shape('label','author-field'+(spec.type==='check'?' author-check':''));
  label.append(shape('span','',spec.title));
  const choice=spec.type==='select'||['prop','actor','propType'].includes(spec.type);
  const input=document.createElement(choice?'select':'input');
  input.name=key;
  if(choice){values(input,options,v);input.required=true;}
  else if(spec.type==='check'){input.type='checkbox';input.checked=v;}
  else if(spec.type==='number'){
    input.type='number';input.min=String(spec.min);input.max=String(spec.max);
    input.step='any';input.value=v??'';input.required=spec.required!==false;
  }else if(spec.type==='color'){input.type='color';input.value=v;input.required=true;}
  else{input.type='text';input.maxLength=48;input.value=v??'';input.required=true;}
  label.append(input);frm.append(label);return input;
}
function collect(form,specs){
  const out={};
  for(const [key,f] of Object.entries(specs)){
    const value=form.elements.namedItem(key);
    out[key]=f.type==='check'?value.checked:f.type==='number'?value.valueAsNumber:value.value;
  }
  return out;
}
const move=(list,from,to)=>{const [e]=list.splice(from,1);list.splice(to,0,e);};
export function mountAuthor({onApply,onSeek}){
  const root=get('author'),group=get('author-tabs'),list=get('author-list'),body=get('author-form'),inline=get('author-status'),title=get('author-name'),timeline=get('author-track');
  let scene=null,plan=null,tab='actors',selected=null,undo=[],redo=[],busy=false,advancedOpen=false;
  const report=(text,warning=false)=>{inline.textContent=text;inline.dataset.level=warning?'warn':'info';};
  const keyOf=()=>typeof selected==='string'?scene[tab].findIndex(a=>a.id===selected):selected;
  function syncTools(){
    get('author-undo').disabled=busy||!undo.length;
    get('author-redo').disabled=busy||!redo.length;
    get('author-add').disabled=busy||scene[tab].length>=LIMITS[tab]||(tab==='actions'&&!scene.actors.length);
    get('author-import-character').hidden=tab!=='actors';
    get('author-character-example').hidden=tab!=='actors';
    get('author-import-character').disabled=busy||scene.actors.length>=LIMITS.actors;
    get('author-export-character').hidden=tab!=='actors';
    get('author-export-character').disabled=busy||!scene.actors.some(a=>a.id===selected);
  }
  function go(mutator,message){
    if(busy||!scene)return;
    const before=scene,candidate=clone(before);
    mutator(candidate);
    update(candidate,message,{history:'push'});
  }
  function update(candidate,message,{history}={}){
    busy=true;syncTools();
    try{
      const normalized=validateScene(candidate),next=onApply(normalized);
      if(history==='push'){undo.push(scene);if(undo.length>HISTORY_LIMIT)undo.shift();redo=[];}
      if(history==='undo'){redo.push(scene);undo.pop();}
      if(history==='redo'){undo.push(scene);redo.pop();}
      scene=normalized;plan=next;report(message);return true;
    }catch(e){report('Not applied: '+e.message,true);return false;}
    finally{busy=false;if(scene)draw(history!=='push'||inline.dataset.level!=='warn');}
  }
  function deleteSelected(i){
    const owner=scene[tab][i];
    const kind=tab==='actors'?'actor':'prop';
    const count=tab==='actions'?0:scene.actions.filter(a=>usesEntity(a,kind,owner.id)).length;
    go(d=>{
      d[tab].splice(i,1);
      if(count)d.actions=d.actions.filter(a=>!usesEntity(a,kind,owner.id));
      selected=tab==='actions'?Math.min(i,d[tab].length-1):(d[tab][i]??d[tab][i-1])?.id??null;
    },names[tab]+' removed'+(count?' along with '+count+' referencing action'+(count===1?'':'s'):'')+'. Undo is available.');
  }
  function add(){
    const kind=tab==='actors'?'actor':'prop';
    go(d=>{
      if(tab==='actions'){
        selected=d.actions.length;
        d.actions.push(defaultAction(d,d.actors[0].id,'wait'));
      }else{
        const id=nextID(d,kind);selected=id;
        d[tab].push(tab==='actors'?makeActor(id,d[tab].length):makeProp(id,d[tab].length));
      }
    },names[tab]+' added.');
  }
  function editEntity(i){
    const item=scene[tab][i],fields=FIELDS[tab],form=document.createElement('form'),grid=shape('div','author-fields');
    form.className='author-form-inner';
    for(const [k,spec] of Object.entries(fields))formField(grid,k,spec,item[k],k==='type'?Object.entries(PROP_TYPES):[]);
    form.append(grid);
    let advanced;
    if(tab==='actors'){
      advanced=document.createElement('details');
      advanced.className='author-advanced';
      advanced.open=advancedOpen;
      const advancedGrid=shape('div','author-fields');
      advanced.append(shape('summary','','Rig proportions and anatomy'));
      advanced.append(shape('p','quiet','Edit the procedural shape. The planner and preview recompile after Apply changes.'));
      for(const [key,f] of Object.entries(RIG_FIELDS))formField(advancedGrid,'rig-'+key,f,item.rig?.[key]??f.value);
      for(const [key,f] of Object.entries(ANATOMY_FIELDS))formField(advancedGrid,'anatomy-'+key,f,item.rig?.anatomy?.[key]??f.value);
      advanced.addEventListener('toggle',()=>{advancedOpen=advanced.open;});
      advanced.append(advancedGrid);form.append(advanced);
    }
    if(tab==='props')grid.querySelector('[name=type]').addEventListener('change',e=>{
      for(const [k,v] of Object.entries(propDefaults(e.currentTarget.value))){
        const f=form.elements.namedItem(k);
        if(f.type==='checkbox')f.checked=v;else f.value=String(v);
      }
    });
    form.append(finishButtons(i));
    form.addEventListener('submit',e=>{
      e.preventDefault();const values=collect(form,fields);
      if(tab==='actors'){
        const take=(section,prefix)=>Object.fromEntries(Object.entries(section).flatMap(([k,f])=>{
          const v=form.elements.namedItem(prefix+k).valueAsNumber;
          return v===f.value?[]:[[k,v]];
        }));
        const r=take(RIG_FIELDS,'rig-'),a=take(ANATOMY_FIELDS,'anatomy-');
        if(Object.keys(a).length)r.anatomy=a;
        if(Object.keys(r).length)values.rig=r;
      }
      go(d=>{d[tab][i]={id:item.id,...values};},names[tab]+' updated.');
    });
    body.replaceChildren(form);
  }
  function finishButtons(i){
    const row=shape('div','author-form-buttons'),apply=shape('button','author-accent','Apply changes');
    apply.type='submit';row.append(apply);
    const item=scene[tab][i];
    const count=tab==='actions'?0:scene.actions.filter(a=>usesEntity(a,tab==='actors'?'actor':'prop',item.id)).length;
    const trash=button('Remove',()=>deleteSelected(i),{className:'author-delete',label:'Remove '+names[tab].toLowerCase()});
    row.append(trash);
    if(count)row.append(shape('p','quiet',count+' action'+(count===1?' refers':'s refer')+' to this '+names[tab].toLowerCase()+'. Removing it removes '+(count===1?'that action':'those actions')+' too.'));
    return row;
  }
  function editAction(i){
    const entry=scene.actions[i],form=document.createElement('form'),header=shape('div','author-fields'),fields=shape('div','author-fields');
    form.className='author-form-inner';
    const actor=formField(header,'actor',{type:'select',title:'Actor'},entry.actor,scene.actors.map(a=>[a.id,a.name]));
    const kind=formField(header,'kind',{type:'select',title:'Action'},entry.kind,Object.entries(FORM).map(([k,f])=>[k,f.label]));
    const when=formField(header,'at',{type:'number',title:'Start time · optional seconds',min:0,max:180,required:false},entry.at);
    when.placeholder='Automatic';
    form.append(header,fields,finishButtons(i));body.replaceChildren(form);
    const newFields=(saved)=>{
      fields.replaceChildren();const def=FORM[kind.value],initial={...defaultAction(scene,actor.value,kind.value),...saved};
      for(const [key,f] of Object.entries(def.fields))formField(fields,key,f,initial[key],f.type==='number'?[]:actionChoices(scene,f,actor.value).map(v=>[v.id,v.name]));
    };
    newFields(entry);
    kind.addEventListener('change',()=>newFields({}));
    actor.addEventListener('change',()=>newFields(collect(form,FORM[kind.value].fields)));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const fresh={actor:actor.value,kind:kind.value,...collect(form,FORM[kind.value].fields)};
      if(when.value!=='')fresh.at=when.valueAsNumber;
      go(d=>{d.actions[i]=fresh;},'Action updated.');
    });
  }
  function drawTrack(){
    timeline.replaceChildren();
    if(!scene.actions.length){timeline.append(shape('p','quiet','No actions yet. Add one from the Actions tab.'));return;}
    const cursor=new Map();
    for(const [i,a] of scene.actions.entries()){
      const n=cursor.get(a.actor)??0,record=plan?.actores[a.actor]?.hechos?.[n];
      cursor.set(a.actor,n+1);
      const who=scene.actors.find(o=>o.id===a.actor)?.name??a.actor;
      const t=record?.t0??a.at??0,end=record?.t1??t;
      const b=button('',()=>onSeek(t),{className:'author-beat',label:'Seek to action '+(i+1)+': '+FORM[a.kind].label+' at '+fmt(t)});
      const trow=shape('span','author-beat-name',who+' · '+FORM[a.kind].label);
      const range=shape('span','author-beat-time',fmt(t)+' → '+fmt(end));
      const track=shape('span','author-beat-track'),bar=shape('i','');
      track.setAttribute('aria-hidden','true');
      bar.style.setProperty('--left',Math.min(99,100*t/Math.max(.1,plan?.duracion??1))+'%');
      bar.style.setProperty('--width',Math.max(1,100*(end-t)/Math.max(.1,plan?.duracion??1))+'%');
      track.append(bar);b.append(trow,range,track);timeline.append(b);
    }
  }
  function draw(resetForm=true){
    if(!scene)return;
    title.value=scene.name;
    const tabs=keys.map(k=>button(names[k]+'s · '+scene[k].length,()=>activate(k),{pressed:tab===k,className:'author-tab'}));
    group.replaceChildren(...tabs);
    get('author-add').textContent='Add '+names[tab].toLowerCase();
    const entries=scene[tab];
    let i=keyOf();
    if(!Number.isInteger(i)||i<0||i>=entries.length)i=entries.length?0:-1;
    selected=i<0?null:tab==='actions'?i:entries[i].id;
    syncTools();
    list.replaceChildren();
    for(const [j,e] of entries.entries()){
      const row=shape('li','author-row'),spec=tab==='actions'?(j+1)+'. '+FORM[e.kind].label:e.name;
      const detail=tab==='actions'?(e.at===undefined?'Auto':fmt(e.at)):tab==='props'?PROP_TYPES[e.type]:e.height.toFixed(2)+' m';
      const b=button('',()=>{selected=tab==='actions'?j:e.id;draw();body.querySelector('form input,form select')?.focus();},{pressed:j===i,className:'author-select'});
      b.append(shape('span','',spec),shape('small','quiet',detail));
      row.append(b);
      if(tab==='actions'){
        const orders=shape('span','author-orders');
        for(const [delta,label,icon] of [[-1,'up','↑'],[1,'down','↓']]){
          orders.append(button(icon,()=>{
            go(d=>{move(d.actions,j,j+delta);selected=j+delta;},'Action moved '+label+'.');
          },{disabled:j+delta<0||j+delta>=entries.length,label:'Move action '+(j+1)+' '+label}));
        }
        row.append(orders);
      }
      list.append(row);
    }
    if(!entries.length){const x=shape('li','quiet','No '+names[tab].toLowerCase()+'s.');list.append(x);}
    if(resetForm){
      if(i<0)body.replaceChildren(shape('p','quiet','Add '+(tab==='actors'?'a character':tab==='props'?'a prop':'an action')+' to open editing controls.'));
      else if(tab==='actions')editAction(i);else editEntity(i);
    }
    drawTrack();
  }
  function activate(k){
    tab=k;selected=null;draw();
    [...group.children][keys.indexOf(k)]?.focus();
  }
  get('author-add').addEventListener('click',add);
  const characterInput=get('author-character-file');
  get('author-import-character').addEventListener('click',()=>characterInput.click());
  characterInput.addEventListener('change',async()=>{
    const file=characterInput.files?.[0];characterInput.value='';
    if(!file)return;
    const current=scene;
    try{
      if(file.size>CHARACTER_BYTES)throw Error('Character files are limited to 16 KiB.');
      const profile=parseCharacter(await file.text());
      if(!scene||root.hidden||scene!==current)throw Error('The scene changed while reading. Open the file again.');
      if(scene.actors.length>=LIMITS.actors)throw Error('This scene already has '+LIMITS.actors+' actors.');
      tab='actors';advancedOpen=true;
      go(d=>{const id=nextID(d,'actor');d.actors.push({...makeActor(id,d.actors.length),...profile});selected=id;},'Character imported as a new actor.');
    }catch(e){report('Character import rejected: '+e.message,true);}
  });
  get('author-export-character').addEventListener('click',()=>{
    const a=scene?.actors.find(x=>x.id===selected);
    if(!a)return;
    try{
      const data=new Blob([serializeCharacter(a)],{type:'application/json'});
      const href=URL.createObjectURL(data),anchor=document.createElement('a');
      anchor.href=href;anchor.download='jae-character-'+a.id+'.json';anchor.click();
      setTimeout(()=>URL.revokeObjectURL(href),2000);
      report('Saved character exported locally. Only committed rig settings are included.');
    }catch(e){report('Character could not export: '+e.message,true);}
  });

  get('author-undo').addEventListener('click',()=>{if(undo.length)update(undo.at(-1),'Undid last scene change.',{history:'undo'});});
  get('author-redo').addEventListener('click',()=>{if(redo.length)update(redo.at(-1),'Redid scene change.',{history:'redo'});});
  get('author-name-form').addEventListener('submit',e=>{e.preventDefault();go(d=>{d.name=title.value;},'Scene renamed.');});
  get('author-clear').addEventListener('click',()=>{if(scene)update(makeScene(false),'Blank scene ready. Undo is available.',{history:'push'});});
  return {
    show(s,p,{resetHistory=false}={}){
      scene=s;plan=p;root.hidden=false;
      if(resetHistory){undo=[];redo=[];tab='actors';selected=null;}
      report('Changes are compiled locally. A rejected edit never replaces the current scene.');
      draw();
    },
    hide(){root.hidden=true;}
  };
}
