// Actuaciones por canal: ojos, cabeza, expresión, cuerpo y manos. Cada canal tiene un fondo que persiste y capas con
// ventana que mandan mientras duran y luego devuelven lo que hubiera debajo. Los agarres y los apoyos van siempre
// primero: un gesto usa la mano libre, y si no hay ninguna se queda en los demás canales.
import {clamp,lerp,suave,minjerk,add,sub,mul,mad,norm,cross,qBase,qMul,qEje,envolver,len} from './vec.mjs';
import {signo} from './cuerpo.mjs';
import {ErrorPlan} from './objetos.mjs';
import {reactionPulses} from './perfil-movimiento.mjs';
// Let the arm lift before the wrist articulates; settle it before lowering again.
export const waveSwing=(elapsed,hold)=>{
  const s=elapsed-.37,d=hold+.20;
  if(!(d>0)||s<=0||s>=d)return 0;
  const ramp=Math.min(.18,d*.22),w=minjerk(clamp(s/ramp))*minjerk(clamp((d-s)/ramp));
  return .30*w*Math.sin(s*2*Math.PI*1.9);
};
const frenteDe=y=>[Math.sin(y),0,Math.cos(y)],izqDe=y=>[Math.cos(y),0,-Math.sin(y)],U=[0,1,0];
/** Cara, cabeza y cuerpo de cada reacción. `cuerpo`: inclinación (rad); `brazos`: cuánto se adelantan los brazos libres. */
export const REACCIONES=Object.freeze({
  sorpresa:{cara:'sorpresa',cabeza:'atras',cuerpo:-.11,brazos:.42},susto:{cara:'sorpresa',cabeza:'atras',cuerpo:-.20,brazos:.75},
  alegria:{cara:'alegria',cabeza:'asiente',cuerpo:.06,brazos:.12},interes:{cara:'atencion',cabeza:'ladea',cuerpo:.12,brazos:0},duda:{cara:'duda',cabeza:'ladea',cuerpo:-.03,brazos:0}});
export const deActuacion={
  /** Punto al que se atiende, vivo en el tiempo: una persona, un objeto, la cámara o un sitio. */
  blanco(a,q){
    if(q===undefined||q===null)return null;if(Array.isArray(q))return()=>q;if(q==='camara')return s=>add(this.ojos(a,s),[0,0,4]);
    if(this.actores[q])return s=>this.ojos(this.actores[q],s);if(this.objetos[q])return s=>this.pose(this.objetos[q],s).p;
    throw new ErrorPlan('mirada-desconocida',`no hay a quién mirar: «${q}»`,{opciones:['camara',...Object.keys(this.actores),...Object.keys(this.objetos)]});
  },
  /** Expresiones ya resueltas en el tiempo: en cada momento manda la capa abierta de mayor nivel. */
  caras(a){
    const L=a.expresiones;if(!L.some(m=>m.hasta!==undefined))return L;
    const rango=m=>m.hasta===undefined?0:1+(m.nivel??0),en=t=>L.reduce((r,m)=>m.t>t||t>=(m.hasta??Infinity)||r&&rango(m)<rango(r)?r:m,null),o=[];
    for(const t of [...new Set(L.flatMap(m=>m.hasta===undefined?[m.t]:[m.t,m.hasta]))].sort((x,y)=>x-y)){const m=en(t),e=m?.e??'neutral';if(e!==(o.at(-1)?.e??'neutral'))o.push({t,e,d:m&&m.t===t?m.d:.34});}
    return o;
  },
  /** Gestos de cabeza: se suman a la mirada y a la voz. */
  cabezadas(a,t,o){
    for(const g of a.gestos){const s=t-g.t;if(s<=0||s>=g.d)continue;const w=suave(s/.18)*suave((g.d-s)/.28)*g.f;
      if(g.tipo==='asiente')o.cabeceo+=.19*w*Math.sin(s*2*Math.PI*1.75)**2;else if(g.tipo==='niega')o.giro+=.30*w*Math.sin(s*2*Math.PI*1.45);
      else if(g.tipo==='ladea')o.ladeo+=.15*w*(a.n%2?1:-1);else if(g.tipo==='atras')o.cabeceo-=.15*w;}
  },
  asentir(a,x,t){const d=x.segundos??1.15;a.gestos.push({tipo:'asiente',t,d,f:x.fuerza??1});return t+d;},
  negar(a,x,t){const d=x.segundos??1.4;a.gestos.push({tipo:'niega',t,d,f:x.fuerza??1});return t+d;},
  /** Primero los ojos, después la cabeza, la cara y el cuerpo. Lo que las manos sostienen no se suelta. */
  reaccionar(a,x,t){
    const R=REACCIONES[x.como??'sorpresa'],f=x.fuerza??1,d=x.segundos??1.3,q=this.blanco(a,x.a);if(!R)throw new ErrorPlan('reaccion-desconocida',`no existe la reacción «${x.como}»`,{opciones:Object.keys(REACCIONES)});
    if(q){this.mirar(a,t,q,.15,{canal:'ojos',hasta:t+d+.45,nivel:2});this.mirar(a,t+.10,q,.30,{canal:'cabeza',hasta:t+d+.45,nivel:2});}
    this.expresar(a,t+.10,R.cara,.20,{hasta:t+d+.30,nivel:2});a.gestos.push({tipo:R.cabeza,t:t+.16,d:d*.95,f});
    const amplitude=R.cuerpo*f*(a.silla?.7:1);
    if(a.rig.aspecto.perfilMovimiento==='suave')for(const [inicio,duracion,ganancia] of reactionPulses(d))a.inclina.pulso(t+inicio,duracion,amplitude*ganancia);
    else a.inclina.pulso(t+.14,d*1.05,amplitude);
    if(R.brazos)for(const l of a.rig.topologia.brazos)if(!a.mano[l]&&!a.sostiene)a.cuelga[l].pulso(t+.16,d*1.1,R.brazos*f);
    this.eventos.push({t,tipo:'reacciona',actor:a.id,como:x.como??'sorpresa'});return t+d+.45;
  },
  /** Gira tronco y cabeza sin mover los pies ni soltar lo que lleva. `cuanto: 0` lo devuelve al frente. */
  volverse(a,x,t){
    const d=x.segundos??.75,T=a.rig.limites.columnaGiro*.82,q=x.cuanto===0?null:this.blanco(a,x.hacia);let k=0;
    if(q){const c=this.sitio(a,t),p=q(t);k=clamp(envolver(Math.atan2(p[0]-c[0],p[2]-c[1])-a.yaw.fin)*.62,-T,T);this.mirar(a,t-.06,q,.36);}
    a.giro.ir(t,d,k,{rebote:.015});return t+d;
  },
  /** La mano libre del lado del destino. Una mano que solo descansa puede levantarse: al acabar vuelve a su apoyo. */
  manoLibre(a,x,p,t){
    const c=this.sitio(a,t),ang=envolver(Math.atan2(p[0]-c[0],p[2]-c[1])-a.yaw.fin),L=a.rig.topologia.brazos.filter(l=>!a.mano[l]&&!a.sostiene&&!a.contactos[l].some(k=>k.t2===Infinity&&!k.apoyo));
    let lado=ang>=0?'izq':'der';
    // Con el destino casi enfrente, la mano del lado de quien está muy cerca le pasaría por delante de la cara: va la otra.
    if(Math.abs(ang)<.44){const iz=izqDe(a.yaw.fin),v=Object.values(this.actores).filter(b=>b!==a&&b.id!==x.a).map(b=>{const q=this.sitio(b,t),dx=q[0]-c[0],dz=q[1]-c[1];return {d:Math.hypot(dx,dz),lado:dx*iz[0]+dz*iz[2]};}).filter(w=>w.d<1.2).sort((u,w)=>u.d-w.d)[0];
      if(v){const otro=v.lado>0?'der':'izq';if(L.includes(otro))lado=otro;}}
    if(x.mano&&!L.includes(x.mano))throw new ErrorPlan('manos-ocupadas',`«${a.id}» tiene ocupada esa mano`);return x.mano??(L.includes(lado)?lado:L[0]);
  },
  hombro(a,l,s){const c=a.rig.cuerpo,b=this.sitio(a,s),y=a.yaw.en(s)+a.giro.en(s)*.8,r=izqDe(y),k=signo(l)*c.hombros*.5;return [b[0]+r[0]*k,a.rig.alturaPie*a.alto.en(s)+a.rig.largo.torso*(.53+.47*c.hombroAlto),b[1]+r[2]*k];},
  /** Señala con la mano abierta. Sin mano libre, lo indica con la mirada y la cabeza. */
  senalar(a,x,t){
    const q=this.blanco(a,x.a),d=x.segundos??1.3,l=this.manoLibre(a,x,q(t),t),A=a.rig.alcanceBrazo;this.mirar(a,t-.05,q,.30,{hasta:t+d+.55,nivel:1});
    // La mano apunta, no toca: si lo señalado está cerca (alguien al lado), el brazo se queda a un palmo de él.
    const quien=this.actores[x.a],aire=.18+(quien?Math.max(...quien.rig.cuerpo.cabeza)*1.15:.08);
    if(l){const s=signo(l),f=u=>{const S=this.hombro(a,l,u),w=sub(q(u),S),z=norm(w),lat=mul(izqDe(a.yaw.en(u)),s),Y=norm(cross(z,norm(cross(mad(lat,U,.55),z)))),X=norm(cross(Y,z)),k=Math.max(A*.35,Math.min(A*.90,len(w)-aire));return {p:mad(S,z,k),q:qBase(X,Y,z),normal:mul(z,-1)};};
      a.contactos[l].push({f,g:{cierre:.14,pulgar:.15},t0:t,t1:t+.52,t2:t+.52+d,t3:t+1.10+d,previo:.04,gesto:true});}
    else a.gestos.push({tipo:'asiente',t:t+.2,d:.7,f:.6});
    this.eventos.push({t,tipo:'senala',actor:a.id,mano:l??null});return t+1.10+d;
  },
  saludar(a,x,t){
    const q=this.blanco(a,x.a??'camara'),d=x.segundos??1.5,l=this.manoLibre(a,x,q(t),t),A=a.rig.alcanceBrazo;this.mirar(a,t-.05,q,.32,{hasta:t+d+.7,nivel:1});this.expresar(a,t+.1,'alegria',.28,{hasta:t+d+.9,nivel:1});
    if(l){const s=signo(l),f=u=>{const y=a.yaw.en(u),S=this.hombro(a,l,u),F=frenteDe(y),L=mul(izqDe(y),s),g=waveSwing(u-t,d),Z=norm(add(mul(U,Math.cos(g)),mul(L,Math.sin(g)+.12)));const Y=mul(norm(sub(F,mul(Z,F[0]*Z[0]+F[1]*Z[1]+F[2]*Z[2]))),-1);
        return {p:add(S,add(mul(L,A*(.46+g*.10)),add(mul(U,A*.30),mul(F,A*.34)))),q:qBase(norm(cross(Y,Z)),Y,Z),normal:F};};
      a.contactos[l].push({f,g:{cierre:.04,pulgar:-.1},t0:t,t1:t+.48,t2:t+.48+d,t3:t+1.05+d,previo:.04,gesto:true});}
    else a.gestos.push({tipo:'asiente',t:t+.2,d:.9,f:.8});
    this.eventos.push({t,tipo:'saluda',actor:a.id,mano:l??null});return t+1.05+d;
  }
};
