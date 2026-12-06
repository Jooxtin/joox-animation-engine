// Puente con HyperFrames: un lienzo evaluado por tiempo absoluto. Reutiliza la
// cámara del laboratorio y la luz aprobada; aquí no hay reloj ni render propio.
import {sampleCamera} from '../comun/camera.mjs';
import {crearLookCinematico} from '../comun/look-cinematico.mjs';
import {compilar} from './nucleo/plan.mjs';
import {crearPintor} from './nucleo/escena.mjs';
import {pintarDecorado} from './decorado.mjs';
import {pintarDiagnostico} from './diagnostico.mjs';

export function montar({id,lienzo,escena,plan=compilar(escena),vista={},camara=null,decorado={},fondo=null,luz=true,diagnostico=false,ss=2,despues=null,antes=null,pintor:dado=null}){
  const W=lienzo.width,H=lienzo.height,c=lienzo.getContext('2d'),capa=Object.assign(document.createElement('canvas'),{width:W,height:H}),k=capa.getContext('2d',{willReadFrequently:false});
  // `pintor`: otro dibujante con la misma interfaz (el GPU de nucleo/escena-gpu.mjs); si no, el CPU de siempre.
  const pintor=dado??crearPintor(plan,{W,H,ss,...vista,estilo:{separar:true,...vista.estilo}}),cine=crearLookCinematico({enabled:luz}),area={x:0,y:0,width:W,height:H,cx:W/2,cy:H/2};
  // Anclas baratas para el seguimiento: no resuelven el cuerpo completo.
  const ancla=(q,t)=>{const [tipo,n,parte]=q.split(':');let p;
    if(tipo==='actor'){const a=plan.actor(n),o=plan.ojos(a,t);p=parte==='cabeza'?o:[o[0],o[1]*.60,o[2]];}else if(tipo==='objeto')p=plan.pose(plan.objeto(n),t).p;else return null;
    return pintor.base.escenario(p).slice(0,2);};
  let estado=null;
  function dibujar(t){
    t=Math.max(0,Math.min(plan.duracion,t));const cam=camara?sampleCamera(t,camara,area,ancla):null,r=pintor.pintar(t,{camara:cam}),V=r.vista;
    c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;
    if(fondo)fondo(c,V,t,cine);else pintarDecorado(c,V,decorado);
    antes?.(c,V,t,r.estado);
    k.putImageData(new ImageData(r.piso,W,H),0,0);c.drawImage(capa,0,0);
    k.putImageData(new ImageData(r.rgba,W,H),0,0);
    if(luz)cine.iluminarCapa(k,{width:W,height:H,temperatura:'calida',rim:true,strength:.8});
    c.drawImage(capa,0,0);
    despues?.(c,V,t,r.estado);
    if(diagnostico)pintarDiagnostico(c,V,r.estado,plan);
    return estado={t,...r.estado,camara:cam};
  }
  let cur=0;const dur=plan.duracion,tl={seek(t){cur=t;dibujar(t);return tl;},time(t){return t===undefined?cur:tl.seek(t);},duration:()=>dur,totalDuration:()=>dur,progress(p){return p===undefined?cur/dur:tl.seek(p*dur);}};
  if(id)registrar(id,tl);window.motorUniversal={plan,dibujar,estado:()=>estado};dibujar(0);return {plan,dibujar,tl};
}
/** Publica una línea de tiempo con el contrato que espera HyperFrames. */
export function registrar(id,tl){window.__timelines={...window.__timelines,[id]:tl};window.addEventListener('hf-seek',e=>tl.seek(e.detail.time));}
/** Varias partes en una composición; `desde`/`hasta` permiten cortar entre planes en un mismo lienzo. */
export function coordinar(id,partes,dur){
  let cur=0;const tl={seek(t){cur=t;for(const p of partes)if(t>=(p.desde??0)&&t<(p.hasta??Infinity))p.dibujar(t-(p.desde??0));return tl;},time(t){return t===undefined?cur:tl.seek(t);},duration:()=>dur,totalDuration:()=>dur,progress(p){return p===undefined?cur/dur:tl.seek(p*dur);}};
  registrar(id,tl);tl.seek(0);return tl;
}
