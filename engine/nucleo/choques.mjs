// Choques en profundidad real entre personas, muebles y objetos. Un volumen por segmento sale de la misma
// pose que se dibuja. Distingue el contacto buscado (agarre, apoyo, asiento) y lo que solo se tapa en pantalla
// de lo que de verdad se atraviesa.
import {clamp,lerp,add,sub,mul,mad,dot,len,mix,rot,qInv,norm,hypot3} from './vec.mjs';
import {volumenTronco,espina,perfilAnat,perfilTorso} from './tronco.mjs';
import {macizos,MUEBLES} from './objetos.mjs';

const CABEZA=new WeakMap();
/** Elipsoide de la cabeza tal como se dibuja, en su propio marco. Las puntas sueltas del pelo no cuentan. */
export function elipseCabeza(rig){
  let k=CABEZA.get(rig);if(k)return k;
  const a=rig.aspecto.arte?.cabeza;k={c:[0,0,0],r:[...rig.cuerpo.cabeza]};
  if(a){
    const F=new Map();let zm=0;for(const [x,y,z] of a.malla.V){const f=y>>4,q=F.get(f)??[1e9,-1e9];F.set(f,[Math.min(q[0],x),Math.max(q[1],x)]);zm=Math.max(zm,z);}
    const ancho=Math.max(...[...F.values()].map(q=>q[1]-q[0])),L=[...F].filter(([,q])=>q[1]-q[0]>ancho*.55),x0=Math.min(...L.map(q=>q[1][0])),x1=Math.max(...L.map(q=>q[1][1])),y0=Math.min(...L.map(q=>q[0]))*16,y1=Math.max(...L.map(q=>q[0]))*16+16,e=a.px;
    k={c:[((x0+x1)/2-a.centro[0])*e,(a.centro[1]-(y0+y1)/2)*e,0],r:[(x1-x0)/2*e,(y1-y0)/2*e,zm*.96*e]};
  }
  CABEZA.set(rig,k);return k;
}
const enElipse=(k,iq,o,p)=>{const l=sub(rot(iq,sub(p,o)),k.c),a=l.map((v,i)=>v/k.r[i]),m=len(a),n=len(a.map((v,i)=>v/k.r[i]));return m<1e-6?-Math.min(...k.r):m*(m-1)/n;};
/** Cuánto queda libre entre la cabeza dibujada y una caja: se mide hacia el punto de la caja más próximo. */
export function cabezaLibre(P,k){const K=elipseCabeza(P.rig),o=P.cabeza.centro,iq=qInv(k.q),l=rot(iq,sub(o,k.p)).map((v,i)=>clamp(v,-k.medio[i],k.medio[i]));return enElipse(K,qInv(P.cabeza.q),o,add(k.p,rot(k.q,l)));}
/** Distancia con signo a una caja de semilados `h`, en coordenadas de la propia caja. */
const sd=(x,y,z,h)=>{x=Math.abs(x)-h[0];y=Math.abs(y)-h[1];z=Math.abs(z)-h[2];const m=Math.max(x,y,z);return m<=0?m:hypot3(x>0?x:0,y>0?y:0,z>0?z:0);};
/** Puntos más próximos de dos segmentos: fracción en cada uno. */
function cercanos(a,b,c,d){
  const u=sub(b,a),v=sub(d,c),w=sub(a,c),A=dot(u,u)||1e-12,B=dot(u,v),C=dot(v,v)||1e-12,D=dot(u,w),E=dot(v,w),n=A*C-B*B;
  let s=n>1e-12?clamp((B*E-C*D)/n):0;const t=clamp((B*s+E)/C);s=clamp((B*t-D)/A);return [s,t];
}
// Los mismos puntos que mide la auditoría: el húmero desde su mitad y el antebrazo entero, hasta la muñeca.
export const PROPIO=[['hombro','codo',.5],['hombro','codo',2/3],['hombro','codo',5/6],...[0,1,2,3,4,5,6].map(i=>['codo','muneca',i/6])];
/** Volúmenes de una persona: cápsulas para los miembros, y tronco y cabeza como en el dibujo. */
export function solidos(P){
  const {rig,H}=P,c=rig.cuerpo,M=rig.largo.mano,ro=rig.estatura*.006,T=volumenTronco(rig,H),K=elipseCabeza(rig),iq=qInv(P.cabeza.q),o=P.cabeza.centro,caps=[];
  const pon=(parte,a,b,ra,rb)=>caps.push({parte,a,b,ra,rb});
  for(const [l,b] of Object.entries(P.brazos)){
    const z=rot(b.q,[0,0,1]);pon('brazo-'+l,mix(b.hombro,b.codo,.3),b.codo,c.brazo[0]+ro,c.brazo[1]+ro);const w=mix(b.codo,b.muneca,.78),rw=lerp(c.brazo[1],c.brazo[2],.78)+ro;pon('antebrazo-'+l,b.codo,w,c.brazo[1]+ro,rw);pon('mano-'+l,w,b.muneca,rw,c.brazo[2]+ro*.5);
    pon('mano-'+l,mad(b.muneca,z,M*.12),mad(b.muneca,z,M*.78),M*.17,M*.12);}
  for(const [l,g] of Object.entries(P.piernas)){pon('muslo-'+l,g.cadera,g.rodilla,c.pierna[0]*.94+ro,c.pierna[1]+ro);pon('tibia-'+l,g.rodilla,g.tobillo,c.pierna[1]+ro,c.pierna[2]+ro);pon('pie-'+l,g.pie.base,mad(g.pie.base,rot(g.pie.q,[0,0,1]),c.pie[0]*.55),c.pie[1]*.8,c.pie[1]*.7);}
  const centro=mix(H.pelvis.p,o,.4);let radio=len(sub(o,centro))+Math.max(...K.r);for(const k of caps)radio=Math.max(radio,len(sub(k.a,centro))+k.ra,len(sub(k.b,centro))+k.rb);
  // Esfera que encierra el tronco y la cabeza: descarta puntos lejanos sin evaluar los volúmenes.
  const ct=mix(H.pelvis.p,H.cuello.p,.5),rt=len(sub(H.cuello.p,ct))+Math.max(...c.pelvis,...c.pecho,...c.cintura)*1.1,ck=add(o,rot(P.cabeza.q,K.c)),rk=Math.max(...K.r);
  let piel=null;
  return {P,caps,centro,radio,
    /** Cuánto entra cada brazo en el propio tronco. El arranque del húmero nace dentro y no cuenta. */
    propio(){let m=null;for(const [l,b] of Object.entries(P.brazos))for(const [x,y,u] of PROPIO){const h=T.holgura(mix(b[x],b[y],u),c.brazo[2]*.25);if(!m||h<m.d)m={d:h,parte:(x==='hombro'?'brazo-':'antebrazo-')+l};}return m;},
    dentro(p,r=0){const u=len(sub(p,ct))-rt-r,v=len(sub(p,ck))-rk-r,a=u>.25?u:T.holgura(p,r+ro),b=v>.25?v:enElipse(K,iq,o,p)-r;return a<b?{d:a,parte:'torso'}:{d:b,parte:'cabeza'};},
    ct,rt,ck,rk,
    /** Puntos de la superficie del tronco y de la cabeza. */
    get piel(){
      if(piel)return piel;piel=[];const E=espina(rig,H),F=perfilTorso(rig);
      for(const u of [0,.2,.4,.6,.78]){const p=E.en(u),[x,f,b]=perfilAnat(rig,F,u),X=rot(p.q,[1,0,0]),Z=rot(p.q,[0,0,1]);for(let i=0;i<8;i++){const g=i*Math.PI/4,co=Math.cos(g),si=Math.sin(g);piel.push({parte:'torso',p:add(p.c,add(mul(X,x*co),mul(Z,(si>=0?f:b)*si)))});}}
      for(const v of [[1,0,0],[-1,0,0],[0,-1,0],[0,0,1],[0,0,-1],[.6,-.5,.6],[-.6,-.5,.6],[.7,.4,.5],[-.7,.4,.5],[.7,0,-.7],[-.7,0,-.7]]){const n=norm(v);piel.push({parte:'cabeza',p:add(o,rot(P.cabeza.q,add(K.c,n.map((q,i)=>q*K.r[i]))))});}
      return piel;}};
}
const MUESTRAS=[0,.2,.4,.6,.8,1];
/** Separación mínima entre dos personas (metros; negativa si se atraviesan), con las partes que la dan. */
export function entrePersonas(A,B,tope=.3,vale=null){
  let m={d:tope,a:null,b:null};const pon=(d,a,b)=>{if(d<m.d&&!(vale&&vale(a,b)))m={d,a,b};};
  if(len(sub(A.centro,B.centro))-A.radio-B.radio>tope)return m;
  for(const x of A.caps){if(len(sub(mix(x.a,x.b,.5),B.centro))-len(sub(x.a,x.b))*.5-x.ra-B.radio>m.d)continue;
    for(const y of B.caps){const [s,t]=cercanos(x.a,x.b,y.a,y.b);pon(len(sub(mix(x.a,x.b,s),mix(y.a,y.b,t)))-lerp(x.ra,x.rb,s)-lerp(y.ra,y.rb,t),x.parte,y.parte);}
    for(const k of MUESTRAS){const q=B.dentro(mix(x.a,x.b,k),lerp(x.ra,x.rb,k));pon(q.d,x.parte,q.parte);}}
  for(const y of B.caps){if(len(sub(mix(y.a,y.b,.5),A.centro))-len(sub(y.a,y.b))*.5-y.ra-A.radio>m.d)continue;for(const k of MUESTRAS){const q=A.dentro(mix(y.a,y.b,k),lerp(y.ra,y.rb,k));pon(q.d,q.parte,y.parte);}}
  if(Math.min(len(sub(A.ct,B.ct))-A.rt-B.rt,len(sub(A.ck,B.ck))-A.rk-B.rk,len(sub(A.ct,B.ck))-A.rt-B.rk,len(sub(A.ck,B.ct))-A.rk-B.rt)>m.d)return m;
  for(const x of A.piel){const q=B.dentro(x.p);pon(q.d,x.parte,q.parte);}
  for(const y of B.piel){const q=A.dentro(y.p);pon(q.d,q.parte,y.parte);}
  return m;
}
/** Piezas sólidas de un objeto, patas incluidas. */
export function piezas(o,pose){
  const L=macizos(o,pose);if(o.tipo!=='mesa'&&o.tipo!=='asiento')return L;
  const t=.022,g=o.tipo==='asiento'?.026:.022,[x,y,z]=o.medio;for(const a of [1,-1])for(const c of [1,-1])L.push({p:add(pose.p,rot(pose.q,[a*(x-t*1.8),-g,c*(z-t*1.8)])),q:pose.q,medio:[t,y-g,t],pata:true});
  return L;
}
/** Separación mínima entre una persona y una caja orientada. `vale(parte)` da cuánto contacto es buscado: Infinity lo exime. */
export function conCaja(A,k,tope=.3,vale=null){
  let m={d:tope,a:null};const pon=(d,a)=>{if(d>=m.d)return;d+=vale?.(a)??0;if(d<m.d)m={d,a};},R=len(k.medio);
  if(len(sub(A.centro,k.p))-A.radio-R>tope)return m;
  const iq=qInv(k.q),h=k.medio,en=p=>rot(iq,sub(p,k.p));
  for(const x of A.caps){if(len(sub(mix(x.a,x.b,.5),k.p))-len(sub(x.a,x.b))*.5-x.ra-R>m.d)continue;const a=en(x.a),b=en(x.b);for(const u of MUESTRAS)pon(sd(lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u),h)-lerp(x.ra,x.rb,u),x.parte);}
  if(Math.min(len(sub(k.p,A.ct))-A.rt,len(sub(k.p,A.ck))-A.rk)-R>m.d)return m;
  for(const x of A.piel){const l=en(x.p);pon(sd(l[0],l[1],l[2],h),x.parte);}
  // Piezas pequeñas que caben enteras dentro del cuerpo.
  for(const a of [-1,0,1])for(const b of [-1,1]){const q=A.dentro(add(k.p,rot(k.q,[a*k.medio[0],b*k.medio[1],0])));pon(q.d,q.parte);}
  return m;
}
/**
 * Contacto buscado entre cada parte de `id` y un objeto: lo que agarra o apoya, el asiento, la taza en los labios.
 * El antebrazo de una mano apoyada descansa en el borde: ahí la ropa cede un poco.
 */
export function buscado(plan,s,id,oid,t){
  // El asiento propio es contacto buscado desde que empieza a bajar hasta que acaba de levantarse, aunque la cadera aún no baje.
  const ses=t===undefined?null:plan.actores[id]?.sesiones?.find(q=>q.o===oid&&t>=q.t0-.02&&t<=(q.t1??Infinity));
  const A=s.actores[id].P,e=A.entrada,o=plan.objetos[oid],M=e.manos??{},suyos=Object.entries(M).filter(([,m])=>m.objeto===oid&&m.peso>.02).map(q=>q[0]),apoya=Object.entries(M).filter(([,m])=>!m.objeto&&m.peso>.02).map(q=>q[0]),sienta=o.tipo==='asiento'&&(!!ses||(e.asiento?.peso??0)>0||e.raiz.alto<.97);
  const taza=o.tipo==='taza'&&suyos.length>0,mueble=MUEBLES.includes(o.tipo);
  return parte=>{const [q,l]=parte.split('-');
    if(suyos.includes(l)&&q==='mano'||sienta&&(q==='muslo'||q==='torso'||q==='tibia')||taza&&q==='cabeza')return Infinity;
    if(suyos.includes(l)&&q==='antebrazo')return .018;
    // La mano que descansa en el muslo queda pegada al borde del asiento.
    if(sienta&&q==='mano'&&apoya.includes(l))return .04;
    return mueble&&apoya.includes(l)?q==='mano'?Infinity:q==='antebrazo'?.022:0:0;};
}
const PUNTAS=[-1,0,1].flatMap(x=>[-1,0,1].flatMap(y=>[-1,0,1].map(z=>[x,y,z]))).filter(p=>p.some(v=>v));
/** Separación entre dos cajas orientadas: puntas, aristas y caras de cada una en la otra. */
export function entreCajas(a,b){let m=Infinity;for(const [x,y] of [[a,b],[b,a]]){const iq=qInv(y.q),o=rot(iq,sub(x.p,y.p)),E=[0,1,2].map(i=>rot(iq,rot(x.q,[0,1,2].map(j=>j===i?x.medio[i]:0))));for(const [u,v,w] of PUNTAS)m=Math.min(m,sd(o[0]+u*E[0][0]+v*E[1][0]+w*E[2][0],o[1]+u*E[0][1]+v*E[1][1]+w*E[2][1],o[2]+u*E[0][2]+v*E[1][2]+w*E[2][2],y.medio));}return m;}
/**
 * Lo peor que pasa en un instante. `quien` limita la revisión a quienes actúan.
 * Devuelve {d, a, pa, b, pb}: cuánto queda libre (negativo: se atraviesan) y entre qué partes.
 */
export function revisar(plan,t,{quien=null,tope=.12,estado=null}={}){
  // Solo cuentan quienes están al alcance de alguien que actúa.
  const cerca=quien&&!estado?Object.values(plan.actores).filter(b=>quien.some(i=>{const a=plan.actores[i];if(a===b)return true;const p=plan.sitio(a,t),q=plan.sitio(b,t);return Math.hypot(p[0]-q[0],p[1]-q[1])<(a.rig.alcanceBrazo+b.rig.alcanceBrazo)*1.5+a.rig.largo.pierna*.4;})).map(b=>b.id):null;
  const s=estado??plan.en(t,cerca),ids=Object.keys(s.actores),S=Object.fromEntries(ids.map(i=>[i,solidos(s.actores[i].P)])),R=[];
  for(const [i,a] of ids.entries()){
    for(const b of ids.slice(i+1)){if(quien&&!quien.includes(a)&&!quien.includes(b))continue;
      // Quienes comparten un objeto en una entrega pueden rozarse las manos.
      const comun=Object.values(s.actores[a].P.entrada.manos??{}).some(m=>m.objeto&&Object.values(s.actores[b].P.entrada.manos??{}).some(n=>n.objeto===m.objeto)),m=entrePersonas(S[a],S[b],tope,comun?(x,y)=>x.startsWith('mano')&&y.startsWith('mano'):null);
      if(m.a)R.push({d:m.d,a,pa:m.a,b,pb:m.b});}
    if(quien&&!quien.includes(a))continue;
    const p=S[a].propio();if(p&&p.d<0)R.push({d:p.d,a,pa:p.parte,b:a,pb:'torso'});
    // Una mano que se despega de lo que sujeta también es un fallo, aunque no atraviese nada.
    for(const [l,b] of Object.entries(s.actores[a].P.brazos))if(b.contacto>.005)R.push({d:-b.contacto,a,pa:'mano-'+l,b:s.actores[a].P.entrada.manos[l].objeto??'apoyo',pb:'agarre'});
    for(const [oid,pose] of Object.entries(s.objetos)){const o=plan.objetos[oid],vale=buscado(plan,s,a,oid,t);
      for(const k of piezas(o,pose)){const m=conCaja(S[a],k,tope,vale);if(m.a)R.push({d:m.d,a,pa:m.a,b:oid,pb:k.pata?'pata':o.tipo});}}
  }
  // Lo que alguien lleva en las manos tampoco atraviesa muebles ni a otras personas.
  for(const a of ids){if(quien&&!quien.includes(a))continue;
    for(const oid of new Set(Object.values(s.actores[a].P.entrada.manos??{}).filter(m=>m.objeto&&m.contacto).map(m=>m.objeto))){const o=plan.objetos[oid],k={...s.objetos[oid],medio:o.medio};if(MUEBLES.includes(o.tipo)||o.fijo)continue;
      for(const [f,pose] of Object.entries(s.objetos)){const q=plan.objetos[f];if(f===oid||!MUEBLES.includes(q.tipo)||len(sub(pose.p,k.p))>len(q.medio)+len(k.medio)+tope)continue;for(const z of piezas(q,pose)){const d=entreCajas(k,z);if(d<tope)R.push({d,a,pa:'lleva-'+oid,b:f,pb:z.pata?'pata':q.tipo});}}
      for(const b of ids)if(b!==a&&quien&&!quien.includes(b)){const m=conCaja(S[b],k,tope,buscado(plan,s,b,oid,t));if(m.a)R.push({d:m.d,a,pa:'lleva-'+oid,b,pb:m.a});}}}
  return R.sort((x,y)=>x.d-y.d);
}
/**
 * Qué pasa entre dos cuerpos en un instante, visto con una cámara `V`: «penetracion» si se atraviesan, «contacto» si se
 * tocan sin entrar, «oclusion» si uno tapa al otro en pantalla sin tocarlo, o «libre».
 */
export function clasificar(A,B,V,tol=.006){
  const d=entrePersonas(A,B,.05).d;if(d<-tol)return {tipo:'penetracion',d};if(d<tol)return {tipo:'contacto',d};
  const k=V.pxPorMetro,pt=p=>V.pantalla(p),bolas=S=>[...S.caps.flatMap(c=>[0,.5,1].map(u=>({p:pt(mix(c.a,c.b,u)),r:lerp(c.ra,c.rb,u)*k}))),...S.piel.map(x=>({p:pt(x.p),r:.04*k}))];
  const a=bolas(A),b=bolas(B);for(const x of a)for(const y of b)if(Math.hypot(x.p[0]-y.p[0],x.p[1]-y.p[1])<x.r+y.r)return {tipo:'oclusion',d};
  return {tipo:'libre',d};
}
