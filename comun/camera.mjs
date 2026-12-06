// Absolute-time camera. Scene coordinates and contacts are inputs, never mutated.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const rotate=([x,y],a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];

const ease={
  linear:t=>t,
  smooth:t=>t*t*(3-2*t),
  smoother:t=>t*t*t*(t*(6*t-15)+10),
  out:t=>1-(1-t)**3,
};
const mix=(a,b,t)=>a+(b-a)*t;
export const cameraShots=Object.freeze({
  wide:{zoom:1,focus:[.5,.5]},
  medium:{zoom:1.5,focus:[.5,.47]},
  close:{zoom:1.82,focus:[.5,.36]},
  detail:{zoom:2.85,focus:[.55,.45]},
});

export function cameraView(viewBox) {
  const [x,y,width,height]=viewBox.trim().split(/[\s,]+/).map(Number);
  return {x,y,width,height,cx:x+width/2,cy:y+height/2};
}

function followPoint(time,target,lag,resolve) {
  if(Array.isArray(target))return target;
  if(!target)return null;
  const count=lag>0?4:1;
  const points=Array.from({length:count},(_,i)=>resolve(target,Math.max(0,time-i*lag/Math.max(1,count-1))));
  if(!points.every(Boolean))return null;
  // A finite causal window, independent of evaluation order and frame rate.
  const weights=count===1?[1]:[4,3,2,1];
  return [0,1].map(axis=>points.reduce((sum,p,i)=>sum+p[axis]*weights[i],0)/(count===1?1:10));
}

function shotPose(key,time,view,resolve) {
  const preset=cameraShots[key.shot]??cameraShots.wide;
  const zoom=clamp(key.zoom??preset.zoom,.2,8),rotation=key.rotation??0;
  const focus=key.focus??preset.focus;
  const target=followPoint(time,key.target,key.lag??.24,resolve);
  const offset=rotate([(focus[0]-.5)*view.width/zoom,(focus[1]-.5)*view.height/zoom],rotation);
  return {x:(key.x??(target?0:view.cx))+(target?.[0]??0)-offset[0],
    y:(key.y??(target?0:view.cy))+(target?.[1]??0)-offset[1],zoom,rotation};
}

export function sampleCamera(time,track,view,resolve=()=>null) {
  // Las claves se evalúan por orden de tiempo sobre una copia: la pista no se muta y las claves fuera de orden dan lo
  // mismo que ordenadas. Con empates de tiempo, la última clave empatada es la activa en ese instante (la interpolación
  // termina en ella) y entre empatadas se conserva su orden de aparición.
  if(!Array.isArray(track.keys)||!track.keys.length)throw new RangeError('Camera requires at least one keyframe');
  const keys=[...track.keys].sort((a,b)=>a.time-b.time);
  if(!keys.every(key=>Number.isFinite(key.time)))throw new RangeError('Camera keyframe time must be a finite number');
  const next=keys.findIndex(key=>key.time>time);
  const a=keys[Math.max(0,(next<0?keys.length:next)-1)];
  const b=next>0?keys[next]:a;
  const start=shotPose(a,time,view,resolve),end=b===a?start:shotPose(b,time,view,resolve);
  const u=b===a?0:(ease[b.ease??'smooth']??ease.smooth)(clamp((time-a.time)/(b.time-a.time),0,1));
  const turn=Math.atan2(Math.sin(end.rotation-start.rotation),Math.cos(end.rotation-start.rotation));
  const pose={x:mix(start.x,end.x,u),y:mix(start.y,end.y,u),
    zoom:mix(start.zoom,end.zoom,u),rotation:start.rotation+turn*u};
  const shake=track.shake;
  if(!shake||time<shake.start||time>=shake.end)return pose;
  const t=time-shake.start,duration=shake.end-shake.start;
  const envelope=Math.sin(Math.PI*t/duration)**2;
  const phase=(shake.seed??0)*2.399963229728653,tick=t*(shake.frequency??5)*Math.PI*2;
  return {x:pose.x+(shake.x??0)*envelope*Math.sin(tick+phase),
    y:pose.y+(shake.y??0)*envelope*Math.sin(tick*1.37+phase+1.1),
    zoom:pose.zoom,rotation:pose.rotation+(shake.rotation??0)*envelope*Math.sin(tick*.73+phase)};
}
