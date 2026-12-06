// Auditoría técnica de un plan, fotograma a fotograma. Mide; no corrige ni aprueba
// la actuación: que un número esté bien no demuestra que el gesto se lea bien.
import {clamp,lerp,add,sub,mul,mad,dot,len,dist,mix,rot,qInv,norm,angulo} from './vec.mjs';
import {largosMedidos,LADOS,signo} from './cuerpo.mjs';
import {MUEBLES,macizos} from './objetos.mjs';
import {espina,perfilTorso,volumenTronco,pico} from './tronco.mjs';

const enPerfil=(K,u)=>{let i=0;while(i<K.length-2&&u>K[i+1][0])i++;const a=K[i],b=K[i+1],t=clamp((u-a[0])/(b[0]-a[0]));return [1,2,3].map(k=>lerp(a[k],b[k],t));};
export const distCaja=(o,pose,p)=>{const l=rot(qInv(pose.q),sub(p,pose.p)).map((x,i)=>Math.abs(x)-o.medio[i]);return Math.hypot(Math.max(l[0],0),Math.max(l[1],0),Math.max(l[2],0))+Math.min(0,Math.max(...l));};
const tramo=(a,b,n=6)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
/** Cuánto entran la mano y el antebrazo de un brazo resuelto en los muebles de un estado: lo mismo que mide `auditar`. */
export function brazoEnMuebles(plan,P,b,s){
  let peor=0;const H=P.rig.largo.mano,f=rot(b.q,[0,0,H*.45]);
  for(const [oid,pose] of Object.entries(s.objetos)){const o=plan.objetos[oid];if(!MUEBLES.includes(o.tipo))continue;
    for(const k of macizos(o,pose)){const m={medio:k.medio};peor=Math.max(peor,H*.10-distCaja(m,k,add(b.muneca,f)));for(const p of tramo(mix(b.codo,b.muneca,.3),b.muneca,3))peor=Math.max(peor,P.rig.cuerpo.brazo[2]*.6-distCaja(m,k,p));}}
  return peor;
}

export function auditar(plan,{fps=30,desde=0,hasta=plan.duracion}={}){
  if(!Number.isFinite(fps)||fps<=0||!Number.isFinite(desde)||!Number.isFinite(hasta)||hasta<desde||Math.round((hasta-desde)*fps)>250000)throw new RangeError('auditoría requiere FPS positivos y un intervalo finito de hasta 250000 muestras');
  const R={fotogramas:0,largo:0,contacto:0,penetraMueble:0,penetraMuebleEn:null,contactoEn:null,deslizaPie:0,deslizaEn:null,errorPie:0,muneca:0,penetraBrazo:0,penetraBrazoEn:null,penetraObjeto:0,penetraObjetoEn:null,bajoSuelo:0,
    aceleracion:0,aceleracionEn:null,margenMinimo:Infinity,margenEn:null,hunde:0,hundeEn:null,manos:0,manosEn:null,codo:[9,0],rodilla:[9,0],avisos:plan.avisos.length,sinAlcance:0};
  let a1=null,a2=null;const N=Math.round((hasta-desde)*fps);
  const alto=(k,v,en,t)=>{if(v>R[k]){R[k]=v;if(en)R[en]=t;}};
  for(let n=0;n<=N;n++){
    const t=desde+n/fps,s=plan.en(t),J={};R.fotogramas++;
    // Manos de personas distintas no pueden ocupar el mismo sitio sobre un objeto compartido.
    const hs=Object.entries(s.actores).flatMap(([id,A])=>Object.values(A.P.brazos).map(b=>({id,H:A.P.rig.largo.mano,p:b.muneca,q:b.q})));
    for(let i=0;i<hs.length;i++)for(let j=i+1;j<hs.length;j++)if(hs[i].id!==hs[j].id){const a=hs[i],b=hs[j];if(dist(a.p,b.p)>(a.H+b.H)*1.1)continue;
      for(const u of [.2,.45,.7,.92])for(const v of [.2,.45,.7,.92])alto('manos',(a.H+b.H)*.11-dist(add(a.p,rot(a.q,[0,0,a.H*u])),add(b.p,rot(b.q,[0,0,b.H*v]))),'manosEn',`${a.id}/${b.id}@${t.toFixed(2)}`);}
    for(const [id,A] of Object.entries(s.actores)){
      const P=A.P,E=espina(P.rig,P.H),K=perfilTorso(P.rig),V=volumenTronco(P.rig,P.H),c=P.rig.cuerpo;
      for(const v of Object.values(largosMedidos(P)))alto('largo',Math.abs(v));
      // Cuánto baja la cadera respecto a lo planeado, en proporción al cuerpo: delata apoyos mal situados.
      alto('hunde',(P.entrada.raiz.alto*P.rig.alturaPie-P.H.pelvis.p[1])/P.rig.estatura,'hundeEn',`${id}@${t.toFixed(2)}`);
      for(const [l,b] of Object.entries(P.brazos)){
        if(b.contacto!==null)alto('contacto',b.contacto,'contactoEn',`${id}/${l}@${t.toFixed(2)}`);
        if(b.peso>.99)alto('muneca',b.muñecaForzada);if(b.falta>.004)R.sinAlcance++;
        R.codo=[Math.min(R.codo[0],b.flexion),Math.max(R.codo[1],b.flexion)];
        // El húmero nace dentro del hombro; se mide desde su segundo tercio.
        for(const p of [...tramo(mix(b.hombro,b.codo,.5),b.codo,3),...tramo(b.codo,b.muneca,6)]){const d=-V.holgura(p,c.brazo[2]*.25);alto('penetraBrazo',d,'penetraBrazoEn',`${id}/${l}@${t.toFixed(2)}`);}
        J[id+l+'c']=b.codo;J[id+l+'m']=b.muneca;
      }
      for(const [l,g] of Object.entries(P.piernas)){
        alto('errorPie',g.error);R.rodilla=[Math.min(R.rodilla[0],g.flexion),Math.max(R.rodilla[1],g.flexion)];J[id+l+'r']=g.rodilla;
        const p=P.entrada.pies[l];if(!p.aire){J[id+l+'*']=g.pie.bola;const q=a1?.[id+l+'*'];if(q)alto('deslizaPie',dist(q,g.pie.bola),'deslizaEn',`${id}/${l}@${t.toFixed(2)}`);}
        if(g.rodilla[1]<c.pierna[1]*.5)alto('bajoSuelo',c.pierna[1]*.5-g.rodilla[1]);
      }
      J[id+'p']=P.H.pelvis.p;J[id+'t']=P.H.cuello.p;J[id+'k']=P.cabeza.centro;
      const quieto=LADOS.every(l=>!P.entrada.pies[l].aire);
      if(quieto&&P.apoyo.margen<R.margenMinimo){R.margenMinimo=P.apoyo.margen;R.margenEn=`${id}@${t.toFixed(2)}`;}
      for(const [oid,pose] of Object.entries(s.objetos)){
        const o=plan.objetos[oid];if(MUEBLES.includes(o.tipo)){
          // Muebles: manos, antebrazos, cabeza y tronco no pueden ocupar su volumen. El asiento se exime al sentarse.
          for(const k of macizos(o,pose)){
            const m={medio:k.medio},prueba=(p,r,q)=>{const d=r-distCaja(m,k,p);if(d>.004)alto('penetraMueble',d,'penetraMuebleEn',`${id}/${q}/${oid}@${t.toFixed(2)}`);};
            for(const b of Object.values(P.brazos)){const f=rot(b.q,[0,0,P.rig.largo.mano*.45]);prueba(add(b.muneca,f),P.rig.largo.mano*.10,'mano');for(const p of tramo(mix(b.codo,b.muneca,.3),b.muneca,3))prueba(p,c.brazo[2]*.6,'antebrazo');}
            prueba(P.cabeza.centro,Math.min(...c.cabeza)*.9,'cabeza');
            if(!(P.entrada.asiento?.peso>0)&&o.tipo!=='asiento')for(const g of Object.values(P.piernas))for(const p of [g.rodilla,mix(g.rodilla,g.tobillo,.5)])prueba(p,c.pierna[2]*.6,'pierna');
          }
          continue;
        }
        const prueba=(ps,r,q)=>{for(const p of ps){const d=r-distCaja(o,pose,p);if(d>0)alto('penetraObjeto',d,'penetraObjetoEn',`${id}/${q}/${oid}@${t.toFixed(2)}`);}};
        prueba([P.cabeza.centro],Math.min(...c.cabeza)*.93,'cabeza');
        for(const g of Object.values(P.piernas)){prueba(tramo(g.cadera,g.rodilla).slice(1),c.pierna[1]*.8,'muslo');prueba(tramo(g.rodilla,g.tobillo),c.pierna[2]*.8,'tibia');}
        for(let i=1;i<=6;i++){const e=E.en(i/7*.9),[x,f0,b]=enPerfil(K,i/7*.9),f=f0+pico(P.rig,i/7*.9)[0];prueba([mad(e.c,rot(e.q,[0,0,1]),f*.55)],f*.42,'torso');}
        for(const b of Object.values(P.brazos))prueba(tramo(b.codo,mix(b.codo,b.muneca,b.contacto===null?1:.66),4),c.brazo[2]*.6,'antebrazo');
      }
    }
    for(const [oid,pose] of Object.entries(s.objetos)){const o=plan.objetos[oid];alto('bajoSuelo',o.medio[1]-pose.p[1]-1e-6);J['o'+oid]=pose.p;}
    if(a1&&a2)for(const k in J)if(a1[k]&&a2[k]&&!k.endsWith('*')){const ac=len(add(sub(J[k],mul(a1[k],2)),a2[k]))*fps*fps;alto('aceleracion',ac,'aceleracionEn',`${k}@${t.toFixed(2)}`);}
    a2=a1;a1=J;
  }
  return R;
}
export const resumen=R=>Object.fromEntries(Object.entries(R).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(k==='largo'?12:4):Array.isArray(v)?v.map(x=>+(x*180/Math.PI).toFixed(0)):v]));
