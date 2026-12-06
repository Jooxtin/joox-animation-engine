import {secondaryLag} from './perfil-movimiento.mjs';
import {validateSceneInput,validateTimeline} from './validacion-escena.mjs';
// Planificador: acciones declarativas → pistas de tiempo absoluto. Las posturas
// clave se buscan con el mismo solucionador que dibuja, para cada rig; ninguna
// acción conoce a un personaje. Si algo no se alcanza, lo dice o lo muestra.
import {clamp,lerp,suave,minjerk,add,sub,mul,mad,dot,norm,mix,dist,len,rot,qInv,qMul,qEje,qBase,qSlerp,cross,envolver,angulo,QI,hypot3} from './vec.mjs';
import {resolverCuerpo,signo,LADOS} from './cuerpo.mjs';
import {deMano} from './mano.mjs';
import {deVoz} from './dialogo.mjs';
import {deGesto,vaivenRisa} from './gestos.mjs';
import {deRutas} from './rutas.mjs';
import {deActuacion} from './actuacion.mjs';
import {piezas,cabezaLibre,elipseCabeza,PROPIO} from './choques.mjs';
import {esfuerzoDe} from './contrato.mjs';
import {volumenTronco,frenteMax} from './tronco.mjs';
import {Canal,Pie,poseMezcla,gesto} from './pistas.mjs';
import {crearObjeto,agarres,enMundo,cara,ErrorPlan,MUEBLES,UTILERIA,macizos} from './objetos.mjs';
import {EXPRESIONES,mezclarExpresion} from './piel.mjs';
export {ErrorPlan};
const frenteDe=y=>[Math.sin(y),0,Math.cos(y)],izqDe=y=>[Math.cos(y),0,-Math.sin(y)],yawDe=v=>Math.atan2(v[0],v[2]);
/** «a», «a y b», «a, b y c». */
const lista=L=>L.length<2?L.join(''):L.slice(0,-1).join(', ')+' y '+L.at(-1);
const ABIERTO=.95,G9=9.81,mad3=(m,v,k)=>[m[0]+v[0]*k,m[1]+v[2]*k];

function postura(rig,yaw,pies,o){
  const th=o.inclina,raiz=o.silla?{x:o.silla.x,z:o.silla.z,yaw,alto:o.alto,pitch:th*.46}:{x:(pies.izq.p[0]+pies.der.p[0])/2,z:(pies.izq.p[1]+pies.der.p[1])/2,yaw,alto:o.alto,pitch:th*.46};
  return resolverCuerpo(rig,{raiz,columna:{flexion:th*.54,lado:o.lado??0,giro:o.giro??0},pies,manos:o.manos,carga:o.carga,equilibrio:{desvio:o.desvio},cabeza:{objetivo:o.mira??null},acompana:false,...(o.silla&&{asiento:{peso:1}})});
}
/** Distancia de las piernas a una caja orientada (negativa: la atraviesan). */
function holguraPiernas(P,rig,q,medio){
  const iq=qInv(q.q),R=rig.cuerpo.pierna[1];let h=Infinity;
  for(const g of Object.values(P.piernas))for(const [x,w] of [[mix(g.cadera,g.rodilla,.5),1.1],[mix(g.cadera,g.rodilla,.8),1],[g.rodilla,1],[mix(g.rodilla,g.tobillo,.3),.9],[mix(g.rodilla,g.tobillo,.65),.8]]){
    const v=rot(iq,sub(x,q.p)),l0=Math.abs(v[0])-medio[0],l1=Math.abs(v[1])-medio[1],l2=Math.abs(v[2])-medio[2];h=Math.min(h,hypot3(Math.max(l0,0),Math.max(l1,0),Math.max(l2,0))+Math.min(0,Math.max(l0,l1,l2))-R*w);}
  return h;
}
/** Distancia de un punto a una caja orientada (negativa dentro). */
const sdCaja=(o,p)=>{const v=rot(qInv(o.q),sub(p,o.p)),l0=Math.abs(v[0])-o.medio[0],l1=Math.abs(v[1])-o.medio[1],l2=Math.abs(v[2])-o.medio[2];return hypot3(Math.max(l0,0),Math.max(l1,0),Math.max(l2,0))+Math.min(0,Math.max(l0,l1,l2));};
const flexCadera=P=>Math.max(...LADOS.map(l=>Math.PI-angulo(sub(P.piernas[l].rodilla,P.piernas[l].cadera),sub(P.H.torax.p,P.H.pelvis.p))));
// Clave exacta de unas entradas: distingue -0, NaN e infinitos y no admite funciones (entonces no se guarda nada).
const clave=v=>{
  if(typeof v==='number')return Object.is(v,-0)?'-0':String(v);if(v===null)return 'n';if(v===undefined)return 'u';
  if(typeof v==='string')return JSON.stringify(v);if(typeof v==='boolean')return v?'t':'f';
  if(Array.isArray(v)){let s='[';for(const x of v)s+=clave(x)+',';return s+']';}
  if(typeof v==='object'){let s='{';for(const k in v)s+=k+':'+clave(v[k])+',';return s+'}';}
  throw new TypeError('sin clave');
};
const MEMO=new WeakMap();
/**
 * Sentado no se dan pasos ni se baja la cadera: se buscan la inclinación y el giro del tronco con que la mano llega,
 * con el mismo coste que de pie más lo que cuesta girar. `giroHacia` centra la búsqueda del giro hacia el objetivo.
 */
function sentado(o,coste){
  const G=o.giroMax??.6,gh=clamp(o.giroHacia??0,-G,G),[g0,g1]=[Math.min(0,gh)-.12,Math.max(0,gh)+.12].map(v=>clamp(v,-G,G)),[i0,i1]=o.rangoInclina??[-.10,1.0],ki=o.cuestaInclinar??.62,vistos=new Set();let m=null;
  const prueba=(giro,inclina)=>{if(m&&Math.abs(inclina)*ki>=m.c-1e-9)return;const k=giro+','+inclina;if(vistos.has(k))return;vistos.add(k);const r=coste(o.alto,inclina,giro);if(!m||r.c<m.c-1e-9)m=r;};
  for(let i=0;i<=6;i++)for(let j=0;j<=8;j++)prueba(lerp(g0,g1,i/6),lerp(i0,i1,j/8));
  for(let k=0,dg=(g1-g0)/12,di=(i1-i0)/16;k<5;k++,dg/=2,di/=2)for(const [x,y] of [[dg,0],[-dg,0],[0,di],[0,-di],[dg,di],[-dg,-di],[dg,-di],[-dg,di]])prueba(clamp(m.giro+x,g0,g1),clamp(m.inclina+y,i0,i1));
  return m;
}
/**
 * Busca altura de cadera e inclinación del tronco para que las manos lleguen con apoyo estable. Es una función pura de
 * sus entradas: el ensayo vuelve a pedir muchas veces la misma búsqueda (una por cada variante que prueba), así que cada
 * rig guarda las que ya hizo. El resultado solo se lee; devolver el guardado da exactamente lo mismo que repetirla.
 */
export function buscarPostura(rig,yaw,pies,o){
  let k=null;try{k=clave([yaw,pies,o]);}catch{}
  let M=MEMO.get(rig);if(!M)MEMO.set(rig,M=new Map());
  if(k!==null){const r=M.get(k);if(r)return r;}
  const r=buscar(rig,yaw,pies,o);if(k!==null)M.set(k,r);return r;
}
function buscar(rig,yaw,pies,o){
  const L=rig.limites,coste=(alto,inclina,giro)=>{
    const P=postura(rig,yaw,pies,giro===undefined?{...o,alto,inclina}:{...o,alto,inclina,giro});let c=0,falta=0;
    for(const b of Object.values(P.brazos)){if(!b.peso)continue;falta=Math.max(falta,b.error);if(o.estiradoIdeal)c+=Math.abs(b.estirado-o.estiradoIdeal)*5;c+=b.error*420+Math.max(0,b.estirado-(o.estirado??.955))*26+Math.max(0,.58-b.estirado)*3.5+b.muñecaForzada*2.4;}
    c+=(1-alto)*(o.cuestaBajar??1.25)+Math.abs(inclina)*(o.cuestaInclinar??.62)+Math.max(0,.028-P.apoyo.margen)*42+Math.max(0,flexCadera(P)-L.caderaFlexion[1]*.92)*9;
    if(o.evita){const f=mad(mix(P.H.lumbar.p,P.H.torax.p,.4),rot(P.H.torax.q,[0,0,1]),rig.cuerpo.cintura[1]);c+=Math.max(0,o.evita.m+.012-dot(sub(o.evita.p,f),frenteDe(yaw)))*(Math.abs(f[1]-o.evita.p[1])<o.evita.h?28:0);}
    if(o.objeto){ // la cabeza y el pecho no pueden ocupar el sitio del objeto
      const q=qInv(o.objeto.pose.q),M=o.objeto.medio,sd=(p,r)=>{const v=rot(q,sub(p,o.objeto.pose.p)),l0=Math.abs(v[0])-M[0],l1=Math.abs(v[1])-M[1],l2=Math.abs(v[2])-M[2];return hypot3(Math.max(l0,0),Math.max(l1,0),Math.max(l2,0))+Math.min(0,Math.max(l0,l1,l2))-r;};
      c+=Math.max(0,.035-sd(P.cabeza.centro,rig.cuerpo.cabeza[1]*1.02))*70;if(rig.aspecto.arte)c+=Math.max(0,.02-cabezaLibre(P,{...o.objeto.pose,medio:o.objeto.medio}))*60;
      // El muslo con su grosor real, no con el de la rodilla: con muslos llenos, a un tercio de la rodilla ya es más ancho.
      const pr=rig.cuerpo.pierna,mu=rig.anatomia?.muslos??1,rm=lerp(pr[0],pr[1],.7)+pr[0]*Math.max(0,mu-1)*.9*Math.sin(Math.PI*.7*1.35);
      for(const g of Object.values(P.piernas))c+=Math.max(0,.012-Math.min(sd(g.rodilla,pr[1]),sd(mix(g.cadera,g.rodilla,.7),rm),sd(mix(g.cadera,g.rodilla,.45),lerp(pr[0],pr[1],.45)),sd(mix(g.rodilla,g.tobillo,.4),pr[1]*.9)))*38;
      c+=Math.max(0,.015-sd(mad(mix(P.H.lumbar.p,P.H.torax.p,.5),rot(P.H.lumbar.q,[0,0,1]),rig.cuerpo.cintura[1]*.5),rig.cuerpo.cintura[1]*.5))*38;
    }
    // Ningún brazo dentro del propio tronco: si el agarre queda pegado al cuerpo, conviene otra distancia u otra postura.
    {let V=null;const r=rig.cuerpo.brazo[2]*.25;for(const b of Object.values(P.brazos))if(b.peso){V??=volumenTronco(rig,P.H);for(const [x,y,u] of PROPIO)c+=Math.max(0,.004-V.holgura(mix(b[x],b[y],u),r))*90;}}
    if(o.muebles)for(const b of Object.values(P.brazos))if(b.peso)for(const k of [.25,.5,.75]){const p=mix(b.codo,b.muneca,k);for(const m of o.muebles){const d=rig.cuerpo.brazo[2]*.8-sdCaja(m,p);if(d>0)c+=d*55;}}
    // Sentado a una mesa también cuentan el codo y el húmero: con el canto a la altura del pecho son lo primero que tropieza.
    if(o.silla&&o.muebles)for(const b of Object.values(P.brazos))if(b.peso)for(const [x,y,k,R] of [['hombro','codo',.6,rig.cuerpo.brazo[0]],['hombro','codo',1,rig.cuerpo.brazo[1]]]){const p=mix(b[x],b[y],k);for(const m of o.muebles){const d=R*.9-sdCaja(m,p);if(d>0)c+=d*55;}}
    // Al agacharse, las rodillas tampoco entran en el mueble ni en sus patas.
    // Tampoco queda una pata entre los pies: de ahí no se sale sin cruzarla.
    if(o.muebles)for(const m of o.muebles){c+=Math.max(0,.016-holguraPiernas(P,rig,m,m.medio))*38;if(m.pata){const p=mix(P.piernas.izq.tobillo,P.piernas.der.tobillo,.5);c+=Math.max(0,.09-Math.hypot(p[0]-m.p[0],p[2]-m.p[2]))*30;}}
    if(giro!==undefined)c+=Math.abs(giro)*(o.cuestaGirar??.45);
    return {c,alto,inclina,falta,P,...(giro!==undefined&&{giro})};
  };
  if(o.silla)return sentado(o,coste);
  // Todos los términos del coste son positivos y dos no necesitan resolver el cuerpo (bajar la cadera e inclinar el tronco),
  // así que un punto cuya cota ya no mejora al mejor se descarta sin resolverlo; un punto repetido —al recortar contra el
  // borde del rango— tampoco se resuelve dos veces. El resultado es exactamente el mismo que evaluándolo todo.
  let m=null;const [a0,a1]=o.rangoAlto??[.40,.985],[i0,i1]=o.rangoInclina??[-.12,1.32],vistos=new Set(),kb=o.cuestaBajar??1.25,ki=o.cuestaInclinar??.62;
  const prueba=(alto,inclina)=>{if(m){if((1-alto)*kb+Math.abs(inclina)*ki>=m.c-1e-9)return;const k=alto+','+inclina;if(vistos.has(k))return;vistos.add(k);}else vistos.add(alto+','+inclina);
    const r=coste(alto,inclina);if(!m||r.c<m.c-1e-9)m=r;};
  for(let i=0;i<=9;i++)for(let j=0;j<=8;j++)prueba(lerp(a1,a0,i/9),lerp(i0,i1,j/8));
  for(let k=0,da=(a1-a0)/18,di=(i1-i0)/16;k<5;k++,da/=2,di/=2)for(const [x,y] of [[da,0],[-da,0],[0,di],[0,-di],[da,di],[-da,-di],[da,-di],[-da,di]])prueba(clamp(m.alto+x,a0,a1),clamp(m.inclina+y,i0,i1));
  return m;
}

export class Plan{
  constructor(escena){
    // Install mixins at runtime so importing mano before plan cannot read an uninitialized export.
    Object.assign(Plan.prototype,deMano,deVoz,deGesto,deRutas,deActuacion);
    this.actores={};this.objetos={};this.voces=[];this.vozFin=0;this.eventos=[];this.avisos=[];this.escena=escena;this.fin=0;
    for(const [id,o] of Object.entries(escena.objetos??{}))this.objetos[id]={...crearObjeto(id,o),fases:[],custodio:null};
    let n=0;for(const [id,a] of Object.entries(escena.actores??{})){
      if(!a.rig?.largo)throw new ErrorPlan('rig-invalido',`«${id}» no trae un rig creado con crearRig()`);
      const rig=a.rig,yaw=a.mira??0,c=a.en??[0,0];
      if(!Array.isArray(c)||c.length!==2||!c.every(Number.isFinite)||!Number.isFinite(yaw)||!Number.isFinite(a.desde??0))throw new ErrorPlan('actor-invalido',`«${id}»: posición, giro y tiempo deben ser finitos`);
      const p=this.stance(rig,c,yaw);
      this.actores[id]={id,n:n++,rig,libre:a.desde??0,pies:{izq:new Pie(p.izq,yaw+.15),der:new Pie(p.der,yaw-.15)},yaw:new Canal(yaw),
        alto:new Canal(.998),inclina:new Canal(0),giro:new Canal(0),lado:new Canal(0),asiento:new Canal(0),extiende:new Canal(0),eleva:new Canal(0),
        dx:new Canal(0),dz:new Canal(0),puntas:new Canal(0),cabezaX:new Canal(0),cabezaR:new Canal(0),cuelga:{izq:new Canal(0),der:new Canal(0)},silla:null,contactos:{izq:[],der:[]},miradas:[],expresiones:[],cargas:[],sigue:[],sostiene:null,mano:{izq:null,der:null},usos:[],hablas:[],escuchas:[],sorbos:[],risas:[],gestos:[]};
    }
  }
  stance(rig,c,yaw,{ancho=1,zancada=0}={}){
    const h=rig.cuerpo.caderas*.60*ancho+rig.cuerpo.pie[1]*.35,x=izqDe(yaw),f=frenteDe(yaw);
    return {izq:[c[0]+x[0]*h+f[0]*zancada,c[1]+x[2]*h+f[2]*zancada],der:[c[0]-x[0]*h-f[0]*zancada,c[1]-x[2]*h-f[2]*zancada]};
  }
  actor(id){const a=Object.hasOwn(this.actores,id)?this.actores[id]:null;if(!a)throw new ErrorPlan('actor-desconocido',`no existe el actor «${id}»`,{opciones:Object.keys(this.actores)});return a;}
  objeto(id){const o=Object.hasOwn(this.objetos,id)?this.objetos[id]:null;if(!o)throw new ErrorPlan('objeto-desconocido',`no existe el objeto «${id}»`,{opciones:Object.keys(this.objetos)});return o;}
  pose(o,t){let f=null;for(const x of o.fases){if(x.t<=t)f=x;else break;}return f?f.f(t):o.inicial;}
  /** El objeto pasa a otra referencia; parte siempre de donde estaba. */
  mover(o,t0,d,destino,{arco=0,forma=minjerk}={}){
    arco+=this.arco??0;
    const ant=o.fases.at(-1)?.f??(()=>o.inicial);
    const F={t:t0,fuera:0,f:t=>{const u=(t-t0)/d;if(u>=1)return destino(t);const w=forma(clamp(u)),q=poseMezcla(ant(t),destino(t),w,arco);return F.fuera?{...q,p:mad(q.p,F.hacia(t),F.fuera*4*w*(1-w))}:q;}};
    o.fases.push(F);
  }
  /** Al subir o bajar, la carga rodea las piernas: se separa del cuerpo lo mínimo que pide ese rig. */
  despejar(a,o,t0,t1){
    const F=o.fases.at(-1),r=a.rig;let m=null;F.hacia=t=>frenteDe(a.yaw.en(t));
    for(const k of [0,.02,.04,.06,.08,.105,.13]){
      F.fuera=k*r.estatura;let h=Infinity;
      for(let i=1;i<12;i++){
        // Ni las piernas ni la cabeza: al inclinarse sobre una caja grande, una cabeza grande o un cuerpo bajo caen sobre ella.
        const t=lerp(t0,t1,i/12),P=resolverCuerpo(r,this.entrada(a,t).e),k=this.pose(o,t);h=Math.min(h,holguraPiernas(P,r,k,o.medio),cabezaLibre(P,{...k,medio:o.medio}));
      }
      if(!m||h>m.h+.002)m={h,k:F.fuera};if(h>=0)break;
    }
    F.fuera=m.k;
  }
  centro(a,t){const p=LADOS.map(l=>a.pies[l].en(t).p);return [(p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2];}
  centroFin(a){const p=LADOS.map(l=>a.pies[l].fin.p);return [(p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2];}
  /** Hacia dónde se va el peso al andar: la carga acompaña al cuerpo, no a los pies. */
  vaivenPeso(a,t){const i=a.pies.izq.en(t).p,d=a.pies.der.en(t).p,k=(a.pies.izq.fase(t)-a.pies.der.fase(t))*.30;return [(d[0]-i[0])*k,(d[1]-i[1])*k];}
  sosten(a,o,giro){
    const r=a.rig,c=r.cuerpo,hz=Math.abs(Math.sin(giro))*o.medio[0]+Math.abs(Math.cos(giro))*o.medio[2],e=esfuerzoDe(r,o.masa);
    const d=Math.max(c.cintura[1],c.pecho[1],frenteMax(r))+hz+.022+r.estatura*.012+c.pie[0]*.17,codo=r.alturaPie+r.largo.torso*(.53+.47*c.hombroAlto)-r.largo.humero;
    // La mano queda a la altura del codo, esté donde esté el agarre en la caja.
    const agarre=Object.values(a.contactos).flat().findLast(k=>k.o===o)?.g?.toque?.[1]??-o.medio[1]*.42,h=codo-agarre-r.estatura*(.012+.035*e);
    return t=>{const y=a.yaw.en(t),f=frenteDe(y),c0=this.centro(a,t),w=this.vaivenPeso(a,t),p=[c0[0]+w[0],c0[1]+w[1]],k=d+a.extiende.en(t);
      return {p:[p[0]+f[0]*k,h*(.55+.45*a.alto.en(t)/.998)+a.eleva.en(t),p[1]+f[2]*k],q:qEje([0,1,0],y+giro)};};
  }
  /** Lo que estorba al caminar: [x, z, giro, semiancho, semifondo], ya con el sitio que ocupa quien pasa. */
  bultos(a,t,ignora){
    const c=a.rig.cuerpo,codos=a.sostiene?a.rig.largo.humero*.30+c.brazo[1]:0,R0=Math.max((c.hombros*.5+codos)*(codos?1:.82),c.cintura[0]*.82),R=lerp(R0+.045,Math.max(R0,c.caderas*.60+c.pie[1]*.35+c.pierna[0]+.02)+.07,this.amplio??0),L=[]; // quien carga ocupa también el ancho de sus codos
    for(const o of Object.values(this.objetos)){if(ignora.includes(o.id)||o.custodio)continue;const p=this.pose(o,t);if(p.p[1]-o.medio[1]>.35||o.medio[1]<.05)continue;L.push([p.p[0],p.p[2],2*Math.atan2(p.q[1],p.q[3]),o.medio[0]+R,o.medio[2]+R]);}
    for(const b of Object.values(this.actores))if(b!==a&&!ignora.includes(b.id)){const p=this.centro(b,t);const q=b.sostiene?this.objetos[b.sostiene.id].medio:null,f=frenteDe(b.yaw.en(t)),k=q?q[2]+.10:0;
      // Quien está cogiendo, dando o recibiendo algo en los próximos segundos estira el brazo: se le deja ese sitio.
      const brazo=Object.values(b.contactos).some(C=>C.some(c=>c.o&&!c.apoyo&&c.t0<t+3&&c.t3>t))?b.rig.alcanceBrazo*.45:0;
      // Sentado ocupa también los muslos, hacia delante, y las rodillas algo abiertas.
      // Y con los codos y las caderas más abiertos: al pasar junto a alguien sentado, el brazo que se balancea no lo roza.
      const sen=clamp(b.asiento.en(t)),mu=b.rig.largo.muslo*sen,ca=b.rig.cuerpo.caderas*.5*sen,ex=.14*sen;
      L.push([p[0]+f[0]*(k+mu*.5),p[1]+f[2]*(k+mu*.5),b.yaw.en(t),Math.max(b.rig.cuerpo.hombros*.46,q?q[0]:0,ca+.06)+R+brazo+ex,b.rig.cuerpo.pie[0]*.4+k+mu*.5+R+brazo+ex]);
      // Quien todavía va hacia otro sitio ocupa también el sitio al que va: no se camina hacia donde otro está llegando.
      const z=this.centroFin(b);if(Math.hypot(z[0]-p[0],z[1]-p[1])>.10)L.push([z[0],z[1],b.yaw.fin,b.rig.cuerpo.hombros*.46+R,b.rig.cuerpo.pie[0]*.4+R]);}
    return L;
  }
  /** Punto más cercano donde ya se puede girar sin barrer el mueble al que se está pegado. */
  hueco(a,t,ignora){
    const c=this.centroFin(a);let m=null;
    for(const [x,z,g,hx,hz] of this.bultos(a,t,ignora)){const co=Math.cos(g),si=Math.sin(g),u=(c[0]-x)*co-(c[1]-z)*si,w=(c[0]-x)*si+(c[1]-z)*co,du=hx-Math.abs(u),dw=hz-Math.abs(w);if(du<=.02||dw<=.02)continue;
      const k=Math.min(du,dw);if(!m||k>m.k){const U=du<dw?Math.sign(u||1)*hx:u,W=du<dw?w:Math.sign(w||1)*hz;m={k,p:[x+U*co+W*si,z-U*si+W*co]};}}
    return m?.p;
  }
  /** Camino libre entre dos puntos: rodea muebles, objetos del suelo y otras personas. */
  ruta(a,c0,c1,t,ignora=[]){
    const ob=[],sale=[null,null];
    const pon=(x,z,g,hx,hz)=>{
      const co=Math.cos(g),si=Math.sin(g),l=p=>[(p[0]-x)*co-(p[1]-z)*si,(p[0]-x)*si+(p[1]-z)*co];
      // Si se parte o se llega pegado a algo, ese borde cede lo justo.
      const m=(u,w)=>[x+u*co+w*si,z-u*si+w*co];
      [c0,c1].forEach((e,i)=>{const s=l(e),q=s.map(Math.abs);if(!(q[0]<hx&&q[1]<hz))return;const lat=hx-q[0]<hz-q[1];
        if(this.amplio)sale[i]??=lat?m(Math.sign(s[0]||1)*(hx+.015),s[1]):m(s[0],Math.sign(s[1]||1)*(hz+.015));else if(lat)hx=q[0]-.012;else hz=q[1]-.012;});
      if(hx>.02&&hz>.02)ob.push({l,hx,hz,m});
    };
    for(const b of this.bultos(a,t,ignora))pon(...b);
    const choca=(p,q)=>ob.some(o=>{const A=o.l(p),B=o.l(q);let t0=0,t1=1;for(const [x,d,h] of [[A[0],B[0]-A[0],o.hx-.002],[A[1],B[1]-A[1],o.hz-.002]]){if(Math.abs(d)<1e-9){if(Math.abs(x)>=h)return false;continue;}let u=(-h-x)/d,v=(h-x)/d;if(u>v)[u,v]=[v,u];t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>=t1)return false;}return true;});
    const a0=sale[0]??c0,a1=sale[1]??c1,entero=L=>[...(sale[0]?[c0]:[]),...L,...(sale[1]?[c1]:[])];
    if(!choca(a0,a1))return entero([a0,a1]);
    const N=[a0,a1,...ob.flatMap(o=>[[1,1],[1,-1],[-1,1],[-1,-1]].map(([u,w])=>o.m(u*(o.hx+.015),w*(o.hz+.015))))],D=N.map(()=>Infinity),de=[],ya=new Set();D[0]=0;
    for(;;){let i=-1;for(let k=0;k<N.length;k++)if(!ya.has(k)&&D[k]<Infinity&&(i<0||D[k]<D[i]))i=k;if(i<0||i===1)break;ya.add(i);
      for(let k=0;k<N.length;k++)if(!ya.has(k)&&!choca(N[i],N[k])){const d=D[i]+Math.hypot(N[i][0]-N[k][0],N[i][1]-N[k][1])+.06;if(d<D[k]-1e-9){D[k]=d;de[k]=i;}}}
    if(D[1]===Infinity){
      // Sin paso del todo libre (obstáculos que se solapan): el camino que menos se mete en ellos, no la línea recta.
      this.avisos.push({codigo:'sin-paso-libre',t,actor:a.id});
      const dentro=(p,q)=>{const L=Math.hypot(q[0]-p[0],q[1]-p[1]);let s=0;for(const o of ob){const A=o.l(p),B=o.l(q);let t0=0,t1=1,ok=true;for(const [x,d,h] of [[A[0],B[0]-A[0],o.hx],[A[1],B[1]-A[1],o.hz]]){if(Math.abs(d)<1e-9){if(Math.abs(x)>=h){ok=false;break;}continue;}let u=(-h-x)/d,v=(h-x)/d;if(u>v)[u,v]=[v,u];t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>=t1){ok=false;break;}}if(ok)s+=(t1-t0)*L;}return s;};
      const E=N.map(()=>Infinity),de2=[],ya2=new Set();E[0]=0;
      for(;;){let i=-1;for(let k=0;k<N.length;k++)if(!ya2.has(k)&&E[k]<Infinity&&(i<0||E[k]<E[i]))i=k;if(i<0||i===1)break;ya2.add(i);
        for(let k=0;k<N.length;k++)if(!ya2.has(k)){const d=E[i]+Math.hypot(N[i][0]-N[k][0],N[i][1]-N[k][1])+.06+dentro(N[i],N[k])*30;if(d<E[k]-1e-9){E[k]=d;de2[k]=i;}}}
      const P=[1];while(P[0]!==0)P.unshift(de2[P[0]]);return entero(P.map(i=>N[i]));
    }
    const P=[1];while(P[0]!==0)P.unshift(de[P[0]]);return entero(P.map(i=>N[i]));
  }
  /** Cuánto invade un puesto a muebles u objetos del suelo ajenos a la acción (m). */
  invade(a,c,t,ignora=[]){
    const R=a.rig.cuerpo.hombros*.50+.05;let m=0;
    for(const o of Object.values(this.objetos)){if(ignora.includes(o.id)||o.custodio)continue;const p=this.pose(o,t);if(p.p[1]-o.medio[1]>.35||o.medio[1]<.05)continue;
      const l=rot(qInv(p.q),[c[0]-p.p[0],0,c[1]-p.p[2]]),u=o.medio[0]+R-Math.abs(l[0]),v=o.medio[2]+R-Math.abs(l[2]);if(u>0&&v>0)m=Math.max(m,Math.min(u,v));}
    return m;
  }
  /** Cuánto se meten unos pies bajo la huella de un mueble, aunque sea el que sostiene lo que se busca. */
  debajo(pies,t){let m=0;for(const o of Object.values(this.objetos)){if(!MUEBLES.includes(o.tipo))continue;const p=this.pose(o,t),iq=qInv(p.q);for(const f of pies){const l=rot(iq,[f[0]-p.p[0],0,f[1]-p.p[2]]),u=o.medio[0]-Math.abs(l[0]),v=o.medio[2]-Math.abs(l[2]);if(u>0&&v>0)m=Math.max(m,Math.min(u,v));}}return m;}
  libreO(a,c,t,ignora,que){const m=this.invade(a,c,t,ignora);if(m>.17)throw new ErrorPlan('sin-espacio',`«${a.id}» no tiene dónde pararse para ${que}: otro mueble ocupa ${(m*100).toFixed(0)} cm de su sitio`,{invade:m});}
  /** Pasos alternos hasta una posición. Devuelve el instante en que queda estable. */
  caminar(a,t0,c1,yaw1,{zancada=0,ancho=1,ventana=null,avance=Infinity,minimo=.035,ignora=[],directo=false}={}){
    // Pegado a un mueble, primero se separa sin girar.
    if(this.amplio&&!ventana&&!directo){const s=this.hueco(a,t0,ignora);if(s)t0=this.caminar(a,t0,s,a.yaw.fin,{directo:true,ignora,minimo:.02});}
    const c0=this.centroFin(a),y0=a.yaw.fin,r=a.rig,pierna=r.largo.pierna,dy=envolver(yaw1-y0),meta=this.stance(r,c1,yaw1,{ancho,zancada});
    const mov=Math.max(...LADOS.map(l=>Math.hypot(meta[l][0]-a.pies[l].fin.p[0],meta[l][1]-a.pies[l].fin.p[1])));
    if(mov<minimo&&Math.abs(dy)<.07)return t0;
    const R=ventana?[c0,c1]:this.ruta(a,c0,c1,t0,ignora),S=[0];for(let i=1;i<R.length;i++)S.push(S[i-1]+Math.hypot(R[i][0]-R[i-1][0],R[i][1]-R[i-1][1]));
    const D=S.at(-1),en=f=>{const s=f*D;let i=0;while(i<R.length-2&&s>S[i+1])i++;const L=S[i+1]-S[i]||1,u=clamp((s-S[i])/L),v=[R[i+1][0]-R[i][0],0,R[i+1][1]-R[i][1]];return {p:[lerp(R[i][0],R[i+1][0],u),lerp(R[i][1],R[i+1][1],u)],v};};
    const lejos=!ventana&&D>pierna*.85;let N=Math.max(ventana?2:1,Math.ceil(D/(pierna*(ventana?.36:lejos?.66:.60))-.15),Math.min(9,Math.ceil(1.14*D/avance)-1),Math.ceil(Math.abs(dy)/.92-.1)+(lejos?1:0));
    const x=izqDe(y0),v0=en(0).v,l0=len(v0)||1,pie0=(dot(v0,x)/l0*Math.min(1,D/(pierna*.5))+dy*.6)>=0?'izq':'der';
    /** Apoyos para `n` avances, con la mayor separación entre pies al posar. */
    // Empujando se avanza en estocada sin cruzar los pies: primero el de delante y luego el de atrás, la misma distancia.
    // Así, cuando los dos apoyan, el de delante siempre va por delante y el cuerpo inclinado no se sale del apoyo.
    const empuja=ventana&&zancada>0&&dot(norm([c1[0]-c0[0],0,c1[1]-c0[1]]),frenteDe(yaw1))>.5;
    if(ventana&&this.corto)N=Math.max(N,Math.ceil(D/(pierna*.20)));
    // Al andar entre muebles y gente, pasos más cortos: la zancada no se abre hacia lo que hay al lado al girar.
    else if(this.corto)N=Math.max(N,Math.ceil(D/(pierna*.40)));
    const trazar=n=>{
      const K=empuja?2*n:n+1,o=[],pos={izq:a.pies.izq.fin.p,der:a.pies.der.fin.p};let pie=empuja?'izq':pie0,y=y0,sep=0;
      for(let i=0;i<K;i++){
        const f=Math.min(1,(empuja?Math.floor(i/2)+1:i+1)/n),q=en(f),fin=i>=K-2,y1=fin?yaw1:lejos?yawDe(en(Math.min(1,f+.02)).v):y0+dy*f,d=envolver(y1-y);
        // Un pie no gira más de lo que la cadera permite en un solo paso.
        y+=fin?d:clamp(d,-1.25,1.25);const c=this.stance(r,q.p,y,{ancho,...(empuja&&{zancada})}),p=fin?meta[pie]:c[pie],otro=pos[pie==='izq'?'der':'izq'];
        sep=Math.max(sep,Math.hypot(p[0]-otro[0],p[1]-otro[1]));pos[pie]=p;o.push({pie,p,y});pie=pie==='izq'?'der':'izq';
      }
      return {K,o,sep};
    };
    // Piernas cortas o giros grandes piden más pasos: si no, la cadera tendría que bajar para alcanzarlos.
    let T=trazar(N);for(let n=0;!ventana&&n<4&&T.sep>pierna*.92;n++)T=trazar(++N);
    for(const l of r.topologia.brazos)if(Math.abs(a.cuelga[l].fin)>.01)a.cuelga[l].ir(t0+.25,.5,0);
    const K=T.K,paso=ventana?ventana/K:(lejos?.385:.42)*Math.sqrt(pierna/.72);
    // Cede el paso: si el trayecto coincide en el tiempo con otra persona o su carga, espera.
    if(!ventana&&D>.35){
      const T=N*paso,ra=r.cuerpo.hombros*.5,choque=w=>{for(let i=0;i<=16;i++){const u=i/16,t=t0+w+u*T,p=en(u).p;for(const b of Object.values(this.actores)){if(b===a||ignora.includes(b.id))continue;
        const c=this.centro(b,t);if(Math.hypot(p[0]-c[0],p[1]-c[1])<ra+b.rig.cuerpo.hombros*.5+.04)return true;
        for(const q of b.cargas)if(t>q.t0&&t<Math.min(q.t3,q.t2+.3)){const z=this.pose(q.o,t).p;if(Math.hypot(p[0]-z[0],p[1]-z[2])<ra+Math.max(q.o.medio[0],q.o.medio[2])+.05)return true;}}}return false;};
      let w=0;while(w<4&&choque(w))w+=.2;if(w>=4){w=0;this.avisos.push({codigo:'cruce',t:t0,actor:a.id});}t0+=w;
    }
    const ini=t0+(ventana?0:.14);
    T.o.forEach(({pie,p,y},i)=>{
      const s=signo(pie);a.pies[pie].paso(ini+i*paso,paso*.86,p,y+s*.15,r.estatura*(ventana?.020:.034));
      if(Math.abs(envolver(y-a.yaw.fin))>.015&&i<K-1)a.yaw.ir(ini+(i-.30)*paso,paso*1.55,a.yaw.fin+envolver(y-a.yaw.fin));
    });
    if(Math.abs(envolver(yaw1-a.yaw.fin))>1e-6)a.yaw.ir(ini+(K-1.5)*paso,paso*1.5,a.yaw.fin+envolver(yaw1-a.yaw.fin));
    a.giro.pulso(t0,Math.min(.7,K*paso),clamp(lejos?0:dy,-.8,.8)*.16);
    this.eventos.push({t:t0,actor:a.id,tipo:'pasos',n:K});
    return ini+K*paso+.10;
  }
  /** `op`: {hasta, nivel, canal} abre una capa con ventana, solo en los ojos o en la cabeza si se pide. Sin ella es el fondo que persiste. */
  mirar(a,t,f,d=.34,op={}){const m={t,d,f,...op};a.miradas.push(m);a.miradas.sort((p,q)=>p.t-q.t);return m;}
  expresar(a,t,e,d=.26,op={}){if(!EXPRESIONES[e])throw new ErrorPlan('expresion-desconocida',`no existe la expresión «${e}»`,{opciones:Object.keys(EXPRESIONES)});a.expresiones.push({t,d,e,...op});a.expresiones.sort((p,q)=>p.t-q.t);}
  /** Contacto persistente: entre t1 y t2 la mano pertenece al marco del objeto. */
  contacto(a,l,o,g,t0,t1,t2,t3,extra={}){a.contactos[l].push({o,g,t0,t1,t2,t3,previo:a.rig.estatura*.055,...extra});}
  soltar(a,o,t2,d=.5){for(const l of a.rig.topologia.brazos)for(const c of a.contactos[l])if(c.o===o&&c.t2===Infinity){c.t2=t2;c.t3=t2+d;}}
  pies(a){return Object.fromEntries(LADOS.map(l=>[l,{...a.pies[l].fin}]));}
  dosManos(a,que){
    if(a.rig.topologia.brazos.length<2)throw new ErrorPlan('faltan-manos',`«${a.id}» tiene ${a.rig.topologia.brazos.length} brazo(s) y «${que}» necesita un agarre bilateral`);
    const l=LADOS.find(q=>a.mano[q]);if(l)throw new ErrorPlan('manos-ocupadas',`«${a.id}» lleva «${a.mano[l].id}» en una mano y «${que}» necesita las dos`);
  }
  puesto(a,o,pose,hueco,frente=null){
    const c=this.centroFin(a),v=rot(qEje([0,1,0],this.desde??0),frente?mul(frente,-1):norm([c[0]-pose.p[0],0,c[1]-pose.p[2]],[0,0,1])),k=cara(o,pose,v),n=norm([k.n[0],0,k.n[2]]),d=k.medio+hueco;
    return {c:[pose.p[0]+n[0]*d,pose.p[2]+n[2]*d],yaw:yawDe(mul(n,-1)),frente:mul(n,-1)};
  }
  manosEn(a,o,pose,modo,frente){const g=agarres(a.rig,o,pose,frente,modo);return {g,m:Object.fromEntries(Object.entries(g).map(([l,x])=>[l,{...enMundo(x,pose),peso:1}]))};}

  /** Dónde pararse para tomar o dejar algo: distancia y postura se eligen juntas. */
  puestoDeCarga(a,o,pose,{frente=null,alto=false,torre=false,borde=0,carga=0,t=0,ignora=[],muebles=null,gr,valido=null}){
    const r=a.rig,c=r.cuerpo,min=Math.max(c.pie[0]*.72+.012,alto?Math.max(c.cintura[1],c.pecho[1])+.03+c.pie[0]*.18:0,torre?c.cabeza[2]*1.12+.03:0)+borde+(this.lejos??0);let m=null;
    // Sobre una mesa se prefiere flexionar un poco las rodillas antes que doblar la espalda y esconder la cara.
    // También cuenta el camino: al agacharse las rodillas pasan por delante de la postura final.
    const roce=(S,pies,B)=>{let k=0;for(const u of [.3,.5,.7,.85])k=Math.max(k,-holguraPiernas(postura(r,S.yaw,pies,{alto:lerp(.998,B.alto,u),inclina:B.inclina*u}),r,pose,o.medio));return k;};
    // Si el lado natural está ocupado (una silla, otro mueble), prueba a llegar por los otros lados, como haría cualquiera:
    // primero algo girado, luego de lado y por último por detrás. El lado natural no cambia si está libre.
    const desde0=this.desde??0,LADOS_PUESTO=[0,.3,-.3,.5,-.5,.8,-.8,Math.PI/2,-Math.PI/2,2.3,-2.3,Math.PI];
    // Las demás personas: no plantarse donde están (o adonde van) ni estirar el brazo a través de su cuerpo.
    const gente=Object.values(this.actores).filter(k=>k!==a).flatMap(k=>{const rr=k.rig.cuerpo.hombros*.5+.08;return k.silla?[{c:[k.silla.x,k.silla.z],rr}]:[{c:this.centro(k,t),rr},{c:this.centroFin(k),rr}];});
    const estorba=S=>{let m=0;for(const g of gente){m=Math.max(m,g.rr+c.hombros*.5-Math.hypot(S.c[0]-g.c[0],S.c[1]-g.c[1]));const vx=pose.p[0]-S.c[0],vz=pose.p[2]-S.c[1],L=vx*vx+vz*vz||1,u=clamp(((g.c[0]-S.c[0])*vx+(g.c[1]-S.c[1])*vz)/L);m=Math.max(m,g.rr-Math.hypot(g.c[0]-S.c[0]-vx*u,g.c[1]-S.c[1]-vz*u));}return Math.max(0,m);};
    for(const dv of LADOS_PUESTO){
      if(dv&&m&&this.invade(a,m.S.c,t,[o.id,...ignora])<=.17&&estorba(m.S)<.02)break;
      this.desde=desde0+dv;let md=null;
      try{for(const x of [0,.04,.08,.13]){
        const S=this.puesto(a,o,pose,min+x*r.estatura/1.5,frente),st=this.stance(r,S.c,S.yaw,{ancho:1.18}),pies={izq:{p:st.izq,yaw:S.yaw+.15},der:{p:st.der,yaw:S.yaw-.15}},{g,m:manos}=gr(S);
        const B=buscarPostura(r,S.yaw,pies,{manos,mira:pose.p,carga:carga?[{masa:carga,p:pose.p}]:undefined,estirado:.955,cuestaInclinar:alto?1.1:undefined,muebles,objeto:{pose,medio:o.medio}});
        const k=B.c+roce(S,pies,B)*45+x*1.5+this.invade(a,S.c,t,[o.id,...ignora])*14+this.debajo(Object.values(pies).map(f=>f.p),t)*40+estorba(S)*30+Math.abs(dv)*.3;if(!md||k<md.k)md={k,S,g,B};
      }}finally{this.desde=desde0;}
      // Entre lados, solo se cambia a uno libre que llegue.
      // Otro lado solo si está libre, se llega y el agarre es posible desde ahí (`valido`: p. ej., la muñeca con el teléfono).
      if(!m||this.invade(a,md.S.c,t,[o.id,...ignora])<=.17&&md.B.falta<=.008&&(!valido||valido(md))&&(estorba(md.S)<estorba(m.S)-.01||this.invade(a,m.S.c,t,[o.id,...ignora])>.17))m=md;
    }
    this.libreO(a,m.S.c,t,[o.id,...ignora],`usar «${o.id}»`);
    // Si desde donde está alcanza con una postura parecida, no da pasos de más.
    const c0=this.centroFin(a),y0=a.yaw.fin;
    const pisa=LADOS.some(l=>{const f=a.pies[l].fin,k=c.pie[0]*.66,q=rot(qInv(pose.q),sub([f.p[0]+Math.sin(f.yaw)*k,pose.p[1],f.p[1]+Math.cos(f.yaw)*k],pose.p));return pose.p[1]-o.medio[1]<.12&&Math.abs(q[0])<o.medio[0]&&Math.abs(q[2])<o.medio[2];});
    if(!pisa&&Math.hypot(m.S.c[0]-c0[0],m.S.c[1]-c0[1])<r.estatura*.13&&Math.abs(envolver(m.S.yaw-y0))<.22){
      const S={c:c0,yaw:y0,frente:frenteDe(y0)},{g,m:manos}=gr(S),B=buscarPostura(r,y0,this.pies(a),{manos,mira:pose.p,carga:carga?[{masa:carga,p:pose.p}]:undefined,estirado:.955,cuestaInclinar:alto?1.1:undefined,muebles,objeto:{pose,medio:o.medio}});
      if(B.falta<.004&&B.c+roce(S,this.pies(a),B)*45<m.k+.45)return {k:B.c,S:{...S,quieto:true},g,B};
    }
    return m;
  }

  /** Quien solo tiene dibujo frontal no se pone de perfil para atender a alguien: se queda en tres cuartos, abierto a cámara. */
  abierto(a,yaw){return a.rig.limites.vista>3.14?yaw:clamp(envolver(yaw),-ABIERTO,ABIERTO);}

  // ---- Acciones ----
  levantar(a,x,t){
    const o=this.objeto(x.que),r=a.rig;if(UTILERIA[o.tipo])return this.tomar(a,x,t);if(x.mano)throw new ErrorPlan('agarre-desconocido',`«${x.que}» se levanta con las dos manos`);this.dosManos(a,x.que);
    if(o.fijo||MUEBLES.includes(o.tipo))throw new ErrorPlan('objeto-fijo',`«${x.que}» no se puede levantar`);
    if(o.custodio)throw new ErrorPlan('objeto-ocupado',`«${x.que}» ya lo tiene «${o.custodio}»`);
    if(a.sostiene)throw new ErrorPlan('manos-ocupadas',`«${a.id}» ya sostiene «${a.sostiene.id}»`);
    const pose=this.pose(o,t),e=esfuerzoDe(r,o.masa),base=pose.p[1]-o.medio[1],sobre=Object.values(this.objetos).find(q=>q!==o&&MUEBLES.includes(q.tipo)&&Math.abs(this.pose(q,t).p[1]+q.medio[1]-base)<.03);
    const borde=sobre?Math.max(0,sobre.medio[2]-o.medio[2]-.02):0;
    const {S,g,B}=this.puestoDeCarga(a,o,pose,{alto:base>r.alturaPie*.45,torre:base>r.alturaPie+r.largo.torso*.6,borde,t,ignora:sobre?[sobre.id]:[],muebles:sobre?piezas(sobre,this.pose(sobre,t)):null,gr:S=>this.manosEn(a,o,pose,'cargar',S.frente)});
    this.mirar(a,t-.05,s=>this.pose(o,s).p);
    if(!S.quieto)t=this.caminar(a,t,S.c,S.yaw,{ancho:1.18});
    if(B.falta>.008){
      const datos={actor:a.id,objeto:o.id,falta:+B.falta.toFixed(3)};
      if((x.siNoAlcanza??'error')==='error')throw new ErrorPlan('fuera-de-alcance',`«${a.id}» no llega a «${o.id}»: le faltan ${(B.falta*100).toFixed(0)} cm`,datos);
      return this.intento(a,o,g,pose,S,t,datos);
    }
    const dB=.74+.34*e,tc=t+dB,tl=tc+.14+.30*e,dL=.82+.80*e,th=tl+dL;
    a.alto.ir(t,dB,B.alto,{antic:-.02});a.inclina.ir(t-.02,dB*.96,B.inclina);
    // Precarga: el cuerpo toma el peso un instante antes de que la caja se despegue.
    a.alto.pulso(tc-.02,tl-tc+.12,-.012-.016*e);
    a.alto.ir(tl-.04,dL*.94,.994-.016*e,{rebote:.012*e});a.inclina.ir(tl+.04*e+dL*.14,dL*(.98+.1*e),-.035*e,{rebote:.03*e});
    for(const l of r.topologia.brazos)this.contacto(a,l,o,g[l],t+dB*.22,tc,Infinity,Infinity);
    const giro=envolver(2*Math.atan2(pose.q[1],pose.q[3])-S.yaw);
    this.mover(o,tl,dL,this.sosten(a,o,giro),{forma:u=>minjerk(u**(1+.35*e)),arco:0});
    a.cargas.push({o,t0:tl-.10,t1:tl+.12,t2:Infinity,t3:Infinity});a.sostiene={id:o.id,giro};o.custodio=a.id;this.despejar(a,o,tl,th);
    this.expresar(a,tc-.08,e>.22?'esfuerzo':'atencion');this.expresar(a,th+.10,e>.45?'alivio':'neutral',.4);
    this.mirar(a,tl+dL*.55,null,.5);
    this.eventos.push({t:tc,tipo:'contacto',actor:a.id,objeto:o.id},{t:tl,tipo:'despegue',actor:a.id,objeto:o.id,esfuerzo:e});
    return th+.18+.16*e;
  }
  /** Muestra el intento: estira todo lo que su rig permite, no llega y vuelve. El objeto no se mueve. */
  intento(a,o,g,pose,S,t,datos){
    const r=a.rig,m=Object.fromEntries(Object.entries(g).map(([l,x])=>[l,{...enMundo(x,pose),peso:1}])),alto=pose.p[1]>r.alturaPie;
    const B=buscarPostura(r,S.yaw,this.pies(a),{manos:m,mira:pose.p,rangoAlto:[.5,1]});
    const gT=alto?agarres(r,o,pose,S.frente,'tocar'):g,d=.62;a.alto.ir(t,d,alto?1.0:B.alto);a.inclina.ir(t,d,alto?-.06:B.inclina);if(alto){a.puntas.ir(t+.35,.40,1);a.puntas.pulso(t+1.15,.34,-.28);}
    for(const l of r.topologia.brazos)this.contacto(a,l,o,gT[l],t+.08,t+d+.16,t+1.95,t+2.5,{falla:true});
    this.expresar(a,t+.35,'esfuerzo');this.expresar(a,t+1.95,'duda',.3);
    a.puntas.ir(t+1.90,.34,0);a.alto.ir(t+1.95,.5,.998);a.inclina.ir(t+1.95,.5,0);
    this.avisos.push({codigo:'fuera-de-alcance',t,...datos});this.eventos.push({t:t+.8,tipo:'no-alcanza',...datos});
    return t+2.6;
  }
  dejar(a,x,t){
    if(!a.sostiene&&LADOS.some(l=>a.mano[l]))return this.soltarEn(a,x,t);
    if(!a.sostiene)throw new ErrorPlan('sin-objeto',`«${a.id}» no sostiene nada que dejar`);
    const o=this.objeto(a.sostiene.id),r=a.rig,e=esfuerzoDe(r,o.masa);let y=0,en=x.en,muebles=null;
    if(x.sobre){muebles=this.objeto(x.sobre);const p=this.pose(muebles,t);y=p.p[1]+muebles.medio[1];en=en??[p.p[0],p.p[2]];}
    if(!en){const c=this.centroFin(a),f=frenteDe(a.yaw.fin),d=r.cuerpo.pie[0]*.74+.03+o.medio[2];en=[c[0]+f[0]*d,c[1]+f[2]*d];}
    const c=this.centroFin(a),v=norm([en[0]-c[0],0,en[1]-c[1]],frenteDe(a.yaw.fin));let fr=v;
    if(muebles){const k=cara(muebles,this.pose(muebles,t),mul(v,-1));fr=norm([-k.n[0],0,-k.n[2]]);const bd=k.medio-Math.min(k.medio,o.medio[2]+.03);en=[en[0]-fr[0]*bd,en[1]-fr[2]*bd];}
    // Sin sitio pedido, el hueco libre más cercano del mueble (no encima de lo que ya hay).
    if(muebles&&!x.en)en=this.huecoEnMueble(o,muebles,en,t,c);
    const yaw=yawDe(fr),fin={p:[en[0],y+o.medio[1],en[1]],q:qEje([0,1,0],yaw+a.sostiene.giro)};
    const g=Object.fromEntries(r.topologia.brazos.map(l=>[l,a.contactos[l].findLast(k=>k.o===o).g]));
    const {S,B}=this.puestoDeCarga(a,o,fin,{frente:fr,alto:y>r.alturaPie*.45,carga:o.masa,t,ignora:muebles?[muebles.id]:[],muebles:muebles?piezas(muebles,this.pose(muebles,t)):null,gr:()=>({g,m:Object.fromEntries(Object.entries(g).map(([l,k])=>[l,{...enMundo(k,fin),peso:1}]))})});
    this.mirar(a,t-.05,()=>fin.p);
    // Si el mueble queda más alto que la carga, la sube antes de acercarse.
    const sube=y>0?y+o.medio[1]+.035-this.sosten(a,o,a.sostiene.giro)(t).p[1]:0;if(sube>0&&this.sube!==0)a.eleva.ir(t,.55,a.eleva.fin+sube*(this.sube??1));
    if(!S.quieto)t=this.caminar(a,t,S.c,S.yaw,{ancho:1.18});
    if(B.falta>.008)throw new ErrorPlan('fuera-de-alcance',`«${a.id}» no puede dejar «${o.id}» ahí: le faltan ${(B.falta*100).toFixed(0)} cm`,{falta:B.falta});
    const d=.95+.62*e,ta=t+d;
    a.alto.ir(t,d,B.alto);a.inclina.ir(t-d*.10,d*.97,B.inclina);
    this.mover(o,t+.05,d-.05,()=>fin,{forma:minjerk});a.cargas.at(-1).t2=ta-.10;a.cargas.at(-1).t3=ta+.10;this.despejar(a,o,t+.05,ta);
    const ts=ta+.16;this.soltar(a,o,ts,.46);a.alto.ir(ts+.08,.78,.998,{rebote:.008});a.inclina.ir(ts+.02,.82,0);
    this.expresar(a,t,e>.22?'esfuerzo':'atencion');this.expresar(a,ts+.2,e>.3?'alivio':'neutral',.4);this.mirar(a,ts+.35,null,.5);
    o.custodio=null;a.sostiene=null;a.extiende.ir(ts,.3,0);a.eleva.ir(ts,.3,0);
    this.eventos.push({t:ta,tipo:'apoyo',actor:a.id,objeto:o.id},{t:ts,tipo:'suelta',actor:a.id,objeto:o.id});
    return ts+.92;
  }
  desplazar(a,x,t,tira){
    // La instantánea se toma antes de mover nada: un reintento con zancada recortada debe partir del estado
    // y del tiempo originales, sin duplicar fases del primer intento.
    const inicio=t,volverAntes=this.zanCap?null:this.foto();
    const o=this.objeto(x.que),r=a.rig;this.dosManos(a,x.que);const D=x.distancia??.5;
    if(!(D>0&&D<=4))throw new ErrorPlan('distancia-invalida','la distancia debe estar entre 0 y 4 m');
    if(o.fijo)throw new ErrorPlan('objeto-fijo',`«${x.que}» está fijo`);if(o.custodio)throw new ErrorPlan('objeto-ocupado',`«${x.que}» lo tiene «${o.custodio}»`);if(a.sostiene)throw new ErrorPlan('manos-ocupadas',`«${a.id}» lleva «${a.sostiene.id}»`);
    const pose=this.pose(o,t);if(pose.p[1]-o.medio[1]>.02)throw new ErrorPlan('objeto-elevado',`«${x.que}» no está en el suelo`);
    const modo=tira?'tirar':'empujar',fz=o.roce*o.masa*G9,e=clamp(1-Math.exp(-1.2*fz/(r.fuerza*G9*.8)));
    if(fz>r.masa*G9*.75)throw new ErrorPlan('demasiado-pesado',`«${a.id}» no puede vencer el roce de «${x.que}» (${fz.toFixed(0)} N)`,{newtons:fz});
    const fr=x.hacia!==undefined?frenteDe(tira?x.hacia+Math.PI:x.hacia):null;
    // La distancia de los pies también se busca: cambia con brazos, tronco y vientre.
    let mejor=null;
    for(const k of [.30,.40,.50,.60,.72,.84,.96]){
      // Por defecto, la zancada de siempre. Con «zanCap» (alternativa del ensayo para piernas muy largas) se recorta
      // al alcance horizontal real: una pierna larga con rodillas casi rectas no da zancada libre.
      const reachZ=Math.sqrt(Math.max(0,(r.largo.muslo+r.largo.tibia)**2-(r.alturaPie*.975-r.cuerpo.pie[2])**2));
      const zan=this.zanCap?Math.min(r.largo.pierna*(tira?.12:.17),reachZ*.25):r.largo.pierna*(tira?.12:.17),S=this.puesto(a,o,pose,Math.max(r.alcanceBrazo*k+r.cuerpo.pie[0]*.45,zan+r.cuerpo.pie[0]*.76+.03)+(this.lejos??0),fr),st=this.stance(r,S.c,S.yaw,{ancho:1.05,zancada:zan}),{g,m}=this.manosEn(a,o,pose,modo,S.frente);
      const pies={izq:{p:st.izq,yaw:S.yaw+.15},der:{p:st.der,yaw:S.yaw-.15}},hm=Math.min(...Object.values(m).map(q=>q.p[1])),dv=clamp(fz*hm/(r.masa*G9),0,r.largo.pierna*.26)*(tira?-1:1);
      const B=buscarPostura(r,S.yaw,pies,{manos:m,desvio:[S.frente[0]*dv,S.frente[2]*dv],rangoAlto:[.74,.975],rangoInclina:tira?[-.25,.70]:[.10,.85],estirado:.90,cuestaInclinar:.35,estiradoIdeal:tira?.78:.80,objeto:{pose,medio:o.medio},evita:{p:mad(pose.p,S.frente,-o.medio[2]),m:0,h:o.medio[1]}});
      const s=tira?-1:1,fin=[S.c[0]+S.frente[0]*D*s,S.c[1]+S.frente[2]*D*s],c=B.c+(this.invade(a,S.c,t,[o.id])+this.invade(a,fin,t,[o.id]))*14;if(!mejor||c<mejor.c)mejor={c,S,B,g,m,dv,zan,fin};
    }
    const {S,B,g,dv,zan}=mejor;this.libreO(a,S.c,t,[o.id],`${modo} «${o.id}»`);this.libreO(a,mejor.fin,t,[o.id],`terminar de ${modo} «${o.id}»`);
    if(B.falta>.012)throw new ErrorPlan('fuera-de-alcance',`«${a.id}» no logra apoyar las manos en «${x.que}»`,{falta:B.falta});
    this.mirar(a,t-.05,s=>add(this.pose(o,s).p,[0,o.medio[1]*.6,0]));
    t=this.caminar(a,t,S.c,S.yaw,{ancho:1.05,zancada:zan});
    const dB=.62+.2*e,tc=t+dB;a.alto.ir(t,dB,B.alto);a.inclina.ir(t,dB,B.inclina);
    for(const l of r.topologia.brazos)this.contacto(a,l,o,g[l],t+.10,tc,Infinity,Infinity);
    // Carga el cuerpo contra el objeto; solo entonces cede el roce.
    const f=S.frente,s=tira?-1:1,fx=f[0]*dv,fz2=f[2]*dv;
    // Un pie solo puede adelantarse lo que cabe antes del objeto; con pasos cortos se empuja más despacio.
    const hueco=dot(sub(pose.p,[S.c[0],0,S.c[1]]),f)-(Math.abs(dot(rot(pose.q,[1,0,0]),f))*o.medio[0]+Math.abs(dot(rot(pose.q,[0,0,1]),f))*o.medio[2])-zan-r.cuerpo.pie[0]*.76-.02;
    // Con la zancada recortada, cada paso tampoco puede superar el alcance horizontal de las piernas.
    const tope=this.zanCap?Math.max(.025,Math.sqrt(Math.max(.0001,(r.largo.muslo+r.largo.tibia)**2-(B.P.H.pelvis.p[1]-r.cuerpo.pie[2])**2))-dv-zan):Infinity;
    const avance=Math.min(tira?r.alcanceBrazo*.145+r.estatura*.03:Math.max(D*.16,hueco),tope),pasos=Math.max(3,Math.ceil(1.14*D/avance)),pre=.30+.34*e,tm=tc+pre,vel=r.largo.pierna*lerp(.62,.34,e),dM=Math.max(.9,D/vel,pasos*.27*Math.sqrt(r.largo.pierna/.72));
    a.dx.ir(tc-.12,pre+.14,fx);a.dz.ir(tc-.12,pre+.14,fz2);
    const p1=[pose.p[0]+f[0]*D*s,pose.p[1],pose.p[2]+f[2]*D*s];
    const avanza=u=>{const k=.16;return u<k?u*u/(2*k*(1-k)):u>1-k?1-(1-u)*(1-u)/(2*k*(1-k)):(u-k/2)/(1-k);};
    this.mover(o,tm,dM,()=>({p:p1,q:pose.q}),{forma:avanza});
    // El cuerpo avanza con el objeto; los pies lo alcanzan a pasos.
    a.sigue.push({o,dir:mul(f,s),p0:pose.p,c0:S.c,t0:tm,t1:tm+dM+.02});
    const c1=[S.c[0]+f[0]*D*s,S.c[1]+f[2]*D*s];
    this.caminar(a,tm+.04,c1,S.yaw,{ancho:1.05,zancada:zan,ventana:dM*.94,avance,minimo:.01});
    const te=tm+dM;a.dx.ir(te-.18,.42,0);a.dz.ir(te-.18,.42,0);this.soltar(a,o,te+.16,.5);
    a.alto.ir(te+.22,.72,.998,{rebote:.006});a.inclina.ir(te+.18,.74,0);
    const t2=this.caminar(a,te+(tira?.30:.46),c1,S.yaw,{});
    this.expresar(a,tc-.05,e>.2?'esfuerzo':'atencion');this.expresar(a,te+.25,e>.35?'alivio':'neutral',.4);this.mirar(a,te+.3,null,.5);
    this.eventos.push({t:tc,tipo:'contacto',actor:a.id,objeto:o.id},{t:tm,tipo:tira?'arrastra':'empuja',actor:a.id,objeto:o.id,newtons:fz,desvio:dv},{t:te,tipo:'detiene',actor:a.id,objeto:o.id});
    // El hundimiento de la cadera no es un choque y el ensayo no lo ve: si la zancada planeada deja las caderas caídas
    // a lo largo del recorrido, se replantea con la zancada recortada (zanCap) antes de darlo por bueno. Sin nombres
    // ni fixtures: es la misma medida de la auditoría, decidida por el cuerpo y la acción.
    if(!this.zanCap){
      let hund=0;
      for(let u=0;u<=10;u++){const tt=lerp(tc-.15,te+.35,u/10),P=resolverCuerpo(r,this.entrada(a,tt).e);hund=Math.max(hund,(P.entrada.raiz.alto*r.alturaPie-P.H.pelvis.p[1])/r.estatura);}
      if(hund>.06){
        volverAntes();this.zanCap=1;
        try{const fin=this.desplazar(a,x,inicio,tira);
          this.eventos.push({t:inicio,tipo:'corrige',actor:a.id,hace:x.hace,como:'con pasos más cortos y la zancada que alcanzan las piernas'});
          return fin;
        }finally{this.zanCap=0;}
      }
    }
    return Math.max(te+1.0,t2);
  }
  empujar(a,x,t){return this.desplazar(a,x,t,false);}
  arrastrar(a,x,t){return this.desplazar(a,x,t,true);}
  sentarse(a,x,t){
    const o=this.objeto(x.en),r=a.rig;if(o.tipo!=='asiento')throw new ErrorPlan('no-es-asiento',`«${x.en}» no es un asiento`);
    if(a.silla)throw new ErrorPlan('ya-sentado',`«${a.id}» ya está sentado`);
    const p=this.pose(o,t),hs=p.p[1]+o.medio[1],f=rot(p.q,[0,0,1]),yaw=yawDe(f),c=r.cuerpo,yc=hs+c.pierna[0]*.98,rod=c.pie[2]+r.largo.tibia;
    // Plazas: un asiento ancho (sofá, banco largo) admite varias personas. Cada una necesita el ancho de sus hombros con los
    // brazos, o de sus caderas, y se sienta en la plaza libre más cercana a donde viene (o en la que pida el guion).
    const ocu=o.ocupantes??=[],W=o.medio[0]*2,n=Math.max(1,Math.floor(W/.5+1e-9)),ancho=Math.max(c.hombros+c.brazo[0]*2.6,2*Math.max(c.pelvis[0],c.cintura[0]))+.05,X=rot(p.q,[1,0,0]);
    // Huecos libres entre quienes ya están: respecto a los vecinos cuenta el ancho de hombros y codos; respecto al asiento,
    // que las caderas queden encima. En un hueco entre dos personas se sienta centrado; en un extremo, lo más cerca de por
    // donde llega. Un asiento estrecho tiene una sola plaza, en el centro, libre si no hay nadie.
    const c0=this.centroFin(a),lx=(c0[0]-p.p[0])*X[0]+(c0[1]-p.p[2])*X[2],junto=x.junto?ocu.find(q=>q.id===x.junto):null,orden=[...ocu].sort((u,v)=>u.x0-v.x0),cad0=Math.max(c.pelvis[0],c.cintura[0]),huecos=[];
    {let il=null;for(const q of [...orden,null]){const a0=Math.max(il?il.x1+ancho/2:-Infinity,-W/2+cad0),a1=Math.min(q?q.x0-ancho/2:Infinity,W/2-cad0);if(a0<=a1+1e-9)huecos.push({a0,a1,izq:il,der:q});if(q)il=q;}}
    const plazas=n===1?(ocu.length?[]:[0]):huecos.map(g=>{if(junto&&(g.izq===junto||g.der===junto))return g.izq===junto?g.a0:g.a1;return g.izq&&g.der?(g.a0+g.a1)/2:clamp(lx,g.a0,g.a1);});
    if(!plazas.length)throw new ErrorPlan(n===1?'asiento-ocupado':'asiento-lleno',n===1?`«${x.en}» lo ocupa «${ocu[0].id}»`:`«${x.en}» no tiene sitio para «${a.id}»: lo ocupan ${lista(ocu.map(q=>`«${q.id}»`))}`,{ocupantes:ocu.map(q=>q.id)});
    const xi=x.lado==='izquierda'?Math.max(...plazas):x.lado==='derecha'?Math.min(...plazas):[...plazas].sort((u,v)=>(junto?Math.abs(u-(junto.x0+junto.x1)/2)-Math.abs(v-(junto.x0+junto.x1)/2):Math.abs(u-lx)-Math.abs(v-lx))||Math.abs(u)-Math.abs(v))[0];
    if(yc-c.pie[2]>(r.largo.muslo+r.largo.tibia)*.93)throw new ErrorPlan('asiento-alto',`«${x.en}» queda alto para «${a.id}»: no podría sentarse con los pies apoyados`,{cadera:yc,pierna:r.largo.pierna});
    const sube=clamp((yc-rod)/r.largo.muslo,-.95,.95),hor=r.largo.muslo*Math.sqrt(1-sube*sube)*.985,pr=clamp(hor-c.pie[0]*.36-.02,.06,o.medio[2]*2-.05);
    const cad=[p.p[0]+f[0]*(o.medio[2]-pr)+X[0]*xi,p.p[2]+f[2]*(o.medio[2]-pr)+X[2]*xi],pies=[cad[0]+f[0]*hor,cad[1]+f[2]*hor];
    // `porDelante`: llega primero a un punto frente al asiento y desde ahí retrocede hasta él.
    if(x.porDelante){const k=x.porDelante*r.estatura/1.6;t=this.caminar(a,t,[pies[0]+f[0]*k,pies[1]+f[2]*k],yaw,{ancho:1.1});}
    t=this.caminar(a,t,pies,yaw,{ancho:1.1,...(x.porDelante&&{ignora:[o.id]})});
    const d=1.12+.12*(r.masa/70),t1=t+d;
    a.silla={x:cad[0],z:cad[1]};ocu.push({id:a.id,x0:xi-ancho/2,x1:xi+ancho/2});o.ocupa=a.id;a.arrimado=0;(a.sesiones??=[]).push({t0:t,ini:{...a.silla},mov:[],o:o.id});
    // Primero el tronco va delante para que el peso siga sobre los pies; luego baja la cadera.
    a.inclina.ir(t,d*.58,.66);a.inclina.ir(t+d*.60,d*.62,.05,{rebote:.04});
    a.alto.ir(t+d*.10,d*.92,yc/r.alturaPie);a.asiento.ir(t+d*.66,d*.40,1);
    // Manos a los muslos, en el primer punto que el propio tronco deja libre.
    for(const [l,f] of Object.entries(this.sobreMuslos(a,.05,yaw,yc/r.alturaPie)))if(!a.mano[l])a.contactos[l].push({...f,t0:t+d*(x.manos??.60),t1:Math.max(t1+.16,t+d*(x.manos??.60)+.5),t2:Infinity,t3:Infinity,previo:.06,apoyo:true,reposo:true});
    this.expresar(a,t1+.1,'alivio',.4);this.eventos.push({t:t1,tipo:'sentado',actor:a.id,objeto:o.id});
    return t1+.55;
  }
  /** Postura sentada para que lleguen las manos `manos`: inclinación y giro del tronco, la pelvis en su asiento. */
  alcanceSentado(a,manos,{mira=null,muebles=null,objeto=null,hacia=null}={}){
    const r=a.rig,S=a.silla,yaw=a.yaw.fin,o={silla:{x:S.x,z:S.z},alto:a.alto.fin,manos,giroMax:r.limites.columnaGiro*.8};
    if(hacia)o.giroHacia=clamp(envolver(Math.atan2(hacia[0]-S.x,hacia[2]-S.z)-yaw)*.65,-o.giroMax,o.giroMax);
    if(mira)o.mira=mira;if(muebles)o.muebles=muebles;if(objeto)o.objeto=objeto;
    return buscarPostura(r,yaw,this.pies(a),o);
  }
  /** Apoyos de muñeca sobre los muslos para una pose sentada con el tronco inclinado `th`. */
  sobreMuslos(a,th,yaw,alto){
    const r=a.rig,c=r.cuerpo,S=a.silla,P=resolverCuerpo(r,{raiz:{x:S.x,z:S.z,yaw,alto,pitch:th*.46},columna:{flexion:th*.54},pies:this.pies(a),asiento:{peso:1},acompana:false}),V=volumenTronco(r,P.H),o={};
    for(const l of r.topologia.brazos){
      const g=P.piernas[l],s=signo(l),dir=norm(sub(g.rodilla,g.cadera)),n0=norm(mad([0,1,0],dir,-dir[1])),lat=norm(cross(dir,n0)),fuera=mul(lat,dot(lat,izqDe(yaw))*s>=0?1:-1);let m=null;
      // Recorre el muslo hacia la rodilla y, si no basta, hacia su cara externa.
      for(let i=0;i<=24;i++){
        const u=lerp(.46,.92,Math.min(1,i/14)),k=clamp((i-14)/10),n=norm(add(mul(n0,Math.cos(k*1.1)),mul(fuera,Math.sin(k*1.1)))),w=add(mix(g.cadera,g.rodilla,u),mul(n,lerp(c.pierna[0],c.pierna[1],u)*.90+r.largo.mano*.20));
        // El antebrazo completo debe librar la cadera al levantarse o con la pelvis ancha; en el reposo sentado,
        // el cuerpo que ya cabía descansa como siempre, para que al tomar la taza no barra el canto de la mesa.
        const estricta=(r.anatomia?.pelvis??1)>1.02||th>.3;
        const h=Math.min(V.holgura(w,c.brazo[2]*1.2),V.holgura(mad(w,dir,-r.largo.antebrazo*.30),c.brazo[2]),estricta?V.holgura(mad(w,dir,-r.largo.antebrazo*.80),c.brazo[1]*.9):1);m={w,n,h};if(h>=.004)break;
      }
      o[l]={fijo:{p:m.w,q:qBase(norm(cross(m.n,dir)),m.n,dir),normal:m.n},g:{cierre:.16,pulgar:.1}};
    }
    return o;
  }
  pararse(a,x,t){
    if(!a.silla)throw new ErrorPlan('no-sentado',`«${a.id}» no está sentado`);
    if(a.arrimado>.02)t=this.arrimarse(a,x,t,true);
    const d=1.10,ti=t+.16;
    // Antes de inclinarse, las manos se deslizan hasta donde el tronco flexionado no las alcance.
    // La mano que lleva algo no se apoya: sigue sujetándolo mientras se levanta.
    for(const [l,f] of Object.entries(this.sobreMuslos(a,.70,a.yaw.fin,a.alto.fin))){
      for(const c of a.contactos[l])if(c.apoyo&&c.t2===Infinity){c.t2=t+.34;c.t3=t+.35;}if(a.mano[l])continue;
      a.contactos[l].push({...f,t0:t,t1:t+.34,t2:t+d*.44,t3:t+d*.44+.60,previo:.07,apoyo:true});
    }
    a.inclina.ir(ti,d*.42,.70);a.asiento.ir(ti+d*.28,d*.30,0);a.alto.ir(ti+d*.34,d*.74,.998,{rebote:.01});a.inclina.ir(ti+d*.50,d*.62,0,{rebote:.03});
    if(a.sesiones?.length)a.sesiones.at(-1).t1=ti+d;
    {const o=this.asientoDe(a);if(o){o.ocupantes=o.ocupantes.filter(q=>q.id!==a.id);o.ocupa=o.ocupantes[0]?.id??null;}}a.sillaFin=a.silla;a.silla=null;this.expresar(a,t+.1,'atencion');
    this.eventos.push({t:ti+d,tipo:'de-pie',actor:a.id});return ti+d+.22;
  }
  entregar(a,x,t){
    const b=this.actor(x.a);if(b===a)throw new ErrorPlan('destinatario-invalido','nadie se entrega un objeto a sí mismo');
    // Lo que se lleva con una mano se pasa de mano a mano, también a alguien sentado.
    if(!a.sostiene&&LADOS.some(q=>a.mano[q]&&(!x.que||a.mano[q].id===x.que))){if(b.sostiene)throw new ErrorPlan('manos-ocupadas',`«${b.id}» ya lleva «${b.sostiene.id}»`);return this.entregarUnaMano(a,x,t,b);}
    if(!a.sostiene||x.que&&a.sostiene.id!==x.que)throw new ErrorPlan('sin-objeto',`«${a.id}» no sostiene «${x.que??'un objeto'}»`);this.dosManos(b,a.sostiene.id);
    if(b.sostiene)throw new ErrorPlan('manos-ocupadas',`«${b.id}» ya lleva «${b.sostiene.id}»`);if(b.silla)throw new ErrorPlan('sentado',`«${b.id}» está sentado`);
    const o=this.objeto(a.sostiene.id),ea=esfuerzoDe(a.rig,o.masa),eb=esfuerzoDe(b.rig,o.masa),ca=this.centroFin(a),cb=this.centroFin(b),u=norm([cb[0]-ca[0]||.01,0,(cb[1]-ca[1])*.22],[1,0,0]);
    const hz=Math.abs(Math.sin(a.sostiene.giro))*o.medio[0]+Math.abs(Math.cos(a.sostiene.giro))*o.medio[2],sep=(r,k)=>Math.max(r.cuerpo.cintura[1],r.cuerpo.pecho[1],frenteMax(r),r.cuerpo.cabeza[2]*.8)+hz+.03+r.alcanceBrazo*k;
    const M=[(ca[0]+cb[0])/2,(ca[1]+cb[1])/2],yU=yawDe(u),yA=this.abierto(a,yU),yB=this.abierto(b,yawDe(mul(u,-1))),fA=frenteDe(yA),fB=frenteDe(yB),q=qEje([0,1,0],yU+a.sostiene.giro);
    const pisa=(r,c,y)=>{const p=this.stance(r,c,y);return {izq:{p:p.izq,yaw:y+.15},der:{p:p.der,yaw:y-.15}};};
    const gA=Object.fromEntries(a.rig.topologia.brazos.map(l=>[l,a.contactos[l].findLast(k=>k.o===o).g])),gB=agarres(b.rig,o,{p:[0,1,0],q},fB,'cargar',{alto:.34}); // más arriba que quien entrega: las cuatro manos caben
    const hA=this.sosten(a,o,a.sostiene.giro)(t).p[1],hB=this.sosten(b,o,0)(t).p[1];
    // Distancia y altura de encuentro: lo menos costoso para ambos cuerpos, sin invadir cabezas ni pechos.
    let m=null;
    for(const k of [.12,.24,.36,.48])for(let i=0;i<=4;i++){
      const dA=sep(a.rig,k)+(this.lejos??0),dB=sep(b.rig,k)+(this.lejos??0),lejos=dot(fA,u)*dA-dot(fB,u)*dB,E=[M[0]+u[0]*(dot(fA,u)*dA-lejos/2),M[1]+u[2]*(dot(fA,u)*dA-lejos/2)],pA=[E[0]-fA[0]*dA,E[1]-fA[2]*dA],pB=[E[0]-fB[0]*dB,E[1]-fB[2]*dB],h=lerp(Math.min(hA,hB)-.16,Math.max(hA,hB),i/4),P={p:[E[0],h,E[1]],q};
      const prueba=(z,g,c,y)=>buscarPostura(z.rig,y,pisa(z.rig,c,y),{manos:Object.fromEntries(Object.entries(g).map(([l,w])=>[l,{...enMundo(w,P),peso:1}])),carga:[{masa:o.masa*.5,p:P.p}],mira:P.p,rangoAlto:[.55,.998],rangoInclina:[-.12,.9],objeto:{pose:P,medio:o.medio}});
      // Las manos de cada uno tampoco pasan junto a la cabeza del otro: con alguien mucho más bajo, la altura cómoda del alto le queda a la cara.
      const junto=(g,Z,Y)=>{let k=0;const h=Y.P.cabeza.centro,R=Math.max(...elipseCabeza(Y.P.rig).r)+Z.rig.largo.mano*.45;for(const w of Object.values(g)){const p=enMundo(w,P).p;k+=Math.max(0,.03-(Math.hypot(p[0]-h[0],p[1]-h[1],p[2]-h[2])-R))*60;}return k;};
      const A=prueba(a,gA,pA,yA),B=prueba(b,gB,pB,yB),aire=Math.hypot(pA[0]-pB[0],pA[1]-pB[1])-elipseCabeza(a.rig).r[0]-elipseCabeza(b.rig).r[0],c=A.c+B.c+Math.max(0,.15-aire)*36+junto(gA,a,B)+junto(gB,b,A);if(!m||c<m.c)m={c,h,A,B,pA,pB,P};
    }
    if(m.A.falta>.01||m.B.falta>.01)throw new ErrorPlan('fuera-de-alcance',`«${a.id}» y «${b.id}» no encuentran una altura común para «${o.id}»`,{faltaA:m.A.falta,faltaB:m.B.falta});
    this.mirar(a,t-.1,s=>this.ojos(b,s));this.mirar(b,t+.1,s=>this.pose(o,s).p);
    const t0=Math.max(this.caminar(a,t,m.pA,yA,{ignora:[b.id]}),this.caminar(b,t+.12,m.pB,yB,{ignora:[a.id]}));
    const E=m.P,d=.78+.3*ea,ta=t0+d,tb=ta+.10;
    for(const [k,P] of [[a,m.A],[b,m.B]]){k.alto.ir(t0+(k===b?.1:0),d*.95,P.alto);k.inclina.ir(t0+(k===b?.1:0),d*.95,P.inclina);}
    this.mover(o,t0,d,()=>E,{arco:.01});
    for(const l of b.rig.topologia.brazos)this.contacto(b,l,o,gB[l],t0+d*.28,tb,Infinity,Infinity);
    this.mirar(a,t0+d*.4,s=>this.pose(o,s).p);
    // Cuatro manos comparten la carga; la custodia cambia después de que el peso pase.
    const pasa=.34+.22*eb,ts=tb+pasa,k=a.cargas.at(-1);k.t2=tb+.04;k.t3=ts;b.cargas.push({o,t0:tb+.04,t1:ts,t2:Infinity,t3:Infinity});
    b.alto.pulso(tb,pasa+.2,-.018*eb);this.soltar(a,o,ts+.06,.52);
    // Entregada en ángulo, quien recibe la endereza contra su cuerpo: así la llevan los dos brazos por igual.
    const torcida=envolver(yU+a.sostiene.giro-yB),giro=yA===yU&&yB===yawDe(mul(u,-1))?torcida:envolver(Math.round(torcida/(Math.PI/2))*Math.PI/2),dh=.80+.55*eb;
    this.mover(o,ts+.16,dh,this.sosten(b,o,giro),{forma:z=>minjerk(z**(1+.25*eb))});
    b.alto.ir(ts+.14,dh,.992-.016*eb,{rebote:.012*eb});b.inclina.ir(ts+.16,dh,-.035*eb);a.alto.ir(ts+.2,.7,.998);a.inclina.ir(ts+.2,.7,0);
    o.custodio=b.id;b.sostiene={id:o.id,giro};a.sostiene=null;
    this.expresar(b,tb-.05,eb>.3?'esfuerzo':'atencion');this.expresar(a,ts+.2,'alegria',.35);this.expresar(b,ts+dh+.1,eb>.5?'alivio':'alegria',.4);
    this.mirar(b,ts+.5,s=>this.ojos(a,s),.4);this.mirar(a,ts+.3,s=>this.ojos(b,s),.4);
    this.eventos.push({t:tb,tipo:'contacto',actor:b.id,objeto:o.id},{t:ts,tipo:'transferencia',de:a.id,a:b.id,objeto:o.id,altura:m.h});
    const fin=ts+.16+dh+.22;b.libre=Math.max(b.libre,fin);return Math.max(ts+1.0,fin-.4);
  }
  girar(a,x,t){const y=x.hacia!==undefined&&typeof x.hacia==='string'?this.abierto(a,this.rumbo(a,x.hacia,t)):x.hacia??0;if(a.silla)throw new ErrorPlan('sentado',`«${a.id}» está sentado`);this.mirar(a,t-.12,()=>add(this.ojos(a,t),mul(frenteDe(y),3)),.3);const f=this.caminar(a,t+.10,this.amplio&&this.hueco(a,t,[])||this.centroFin(a),y);this.mirar(a,f-.1,null,.4);return f;}
  rumbo(a,id,t){const c=this.centroFin(a),p=this.actores[id]?this.centroFin(this.actores[id]):(()=>{const q=this.pose(this.objeto(id),t).p;return [q[0],q[2]];})();return yawDe([p[0]-c[0],0,p[1]-c[1]]);}
  ir(a,x,t){if(a.silla)throw new ErrorPlan('sentado',`«${a.id}» está sentado`);if(!Array.isArray(x.a)||x.a.length!==2)throw new ErrorPlan('destino-invalido','«ir» necesita a:[x,z]');const c=this.centroFin(a);return this.caminar(a,t,x.a,x.mira??(Math.hypot(x.a[0]-c[0],x.a[1]-c[1])>.2?yawDe([x.a[0]-c[0],0,x.a[1]-c[1]]):a.yaw.fin));}
  /** Se coloca a distancia de conversación o de uso, mirando el destino. */
  /** El asiento que ocupa `a`, o nada. */
  asientoDe(a){return Object.values(this.objetos).find(o=>o.ocupantes?.some(q=>q.id===a.id))??null;}
  /** Dónde está el asiento de `a` en `t`: si se arrimó o se apartó con la silla, sigue ese recorrido. */
  sillaEn(a,t){
    const L=a.sesiones;if(!L?.length)return a.silla??a.sillaFin??null;
    let s=L[0];for(const x of L)if(x.t0<=t)s=x;let p=s.ini;
    for(const m of s.mov){if(t<=m.t0)break;const u=minjerk(clamp((t-m.t0)/(m.t1-m.t0)));p={x:lerp(m.de.x,m.a.x,u),z:lerp(m.de.z,m.a.z,u)};}
    return p;
  }
  /**
   * Sentado, «se acerca a la mesa» desliza la silla con la persona hasta que el frente del tronco (barriga o busto incluidos)
   * queda a un palmo del canto; si las rodillas no caben bajo el tablero, paran ellas antes. Las manos siguen sobre los
   * muslos y los pies acompañan con pasos cortos. Una silla fija no se mueve: lo dice.
   */
  arrimarse(a,x,t,lejos=false){
    const r=a.rig,c=r.cuerpo,silla=this.asientoDe(a);
    if(!silla)throw new ErrorPlan('sin-asiento',`«${a.id}» no ocupa ningún asiento`);
    if(silla.ocupantes.length>1)throw new ErrorPlan('asiento-compartido',`«${silla.id}» lo comparten ${lista(silla.ocupantes.map(q=>`«${q.id}»`))}: no se arrima con todos sentados`);
    if(silla.fijo)throw new ErrorPlan('asiento-fijo',`«${silla.id}» no se mueve: «${a.id}» no puede ${lejos?'apartarse':'acercarse'} sentado`);
    const P0=this.pose(silla,t),f=rot(P0.q,[0,0,1]),S=a.silla;let s;
    if(lejos)s=-(a.arrimado??0);
    else{
      const m=this.objeto(x.a),pm=this.pose(m,t),iq=qInv(pm.q),o=rot(iq,sub([S.x,pm.p[1],S.z],pm.p)),d=rot(iq,f),[hx,,hz]=m.medio;
      // Distancia, a lo largo del frente del asiento, hasta la huella de la mesa (método de las losas).
      let t0=-Infinity,t1=Infinity;for(const [i,h] of [[0,hx],[2,hz]]){if(Math.abs(d[i])<1e-9){if(Math.abs(o[i])>h){t0=Infinity;}continue;}let u=(-h-o[i])/d[i],v=(h-o[i])/d[i];if(u>v)[u,v]=[v,u];t0=Math.max(t0,u);t1=Math.min(t1,v);}
      if(!(t0<t1)||t0<0)throw new ErrorPlan('nada-delante',`«${m.id}» no queda delante de «${a.id}»`);
      const tablero=macizos(m,pm).find(k=>!k.pata),bajo=tablero?tablero.p[1]-tablero.medio[1]:pm.p[1]+m.medio[1]-.05,asiento=P0.p[1]+silla.medio[1];
      const rodilla=asiento+c.pierna[1]*2.1<bajo-.02?Infinity:t0-(r.largo.muslo+c.pierna[1]+.03),tronco=t0-(Math.max(c.pecho[1],c.cintura[1],frenteMax(r))+.12);
      s=clamp(Math.min(rodilla,tronco),0,.45);if(s<.02)return t;
    }
    const d=.85+Math.abs(s)*1.4,t1=t+.12+d,ns={x:S.x+f[0]*s,z:S.z+f[2]*s};
    // Antes de deslizarse, las manos libres se posan en el regazo (colgando, un codo bajo rozaría el asiento).
    const regazo=this.sobreMuslos(a,a.inclina.fin,a.yaw.fin,a.alto.fin);
    for(const l of r.topologia.brazos)if(!a.mano[l]&&!a.sostiene&&!a.contactos[l].some(k=>k.apoyo&&k.t2===Infinity))a.contactos[l].push({...regazo[l],t0:t-.30,t1:t+.10,t2:Infinity,t3:Infinity,previo:.05,apoyo:true,reposo:true});
    // Las manos que descansan sobre los muslos van con la persona: su apoyo se desplaza lo mismo que el asiento.
    // Solo el desplazamiento de este movimiento: otros arrimes ya los sumó su propia envoltura.
    const desde=u=>{const k=minjerk(clamp((u-t-.12)/d))*s;return [f[0]*k,0,f[2]*k];};
    for(const l of r.topologia.brazos)for(const k of a.contactos[l])if(k.apoyo&&k.t2===Infinity&&(k.fijo||k.f)){const prev=k.f??(()=>k.fijo);k.f=u=>{const q=prev(u);return {...q,p:add(q.p,desde(u))};};}
    this.mover(silla,t+.12,d,()=>({p:add(P0.p,mul(f,s)),q:P0.q}),{forma:minjerk});
    a.sesiones.at(-1).mov.push({t0:t+.12,t1,de:{x:S.x,z:S.z},a:ns});a.silla=ns;a.arrimado=lejos?0:(a.arrimado??0)+s;
    // Pies, silla y pelvis se trasladan juntos, en la misma ventana: las piernas no cambian de forma y nada se cruza.
    for(const l of LADOS){const p=a.pies[l].fin,q=[p.p[0]+f[0]*s,p.p[1]+f[2]*s];a.pies[l].paso(t+.12-.04*d/.90,d/.90,q,p.yaw,.006);}
    this.eventos.push({t:t+.12,tipo:lejos?'se-aparta':'se-arrima',actor:a.id,objeto:silla.id,cuanto:+s.toFixed(3)});
    return t1+.10;
  }
  acercarse(a,x,t){
    if(a.silla)return this.arrimarse(a,x,t);const c=this.centroFin(a),b=this.actores[x.a],q=b?this.centroFin(b):(()=>{const p=this.pose(this.objeto(x.a),t).p;return [p[0],p[2]];})();
    const d=Math.hypot(q[0]-c[0],q[1]-c[1]),v=norm([q[0]-c[0],0,(q[1]-c[1])*(b?.45:1)],[0,0,1]),u=[v[0],v[2]],o=b?null:this.objetos[x.a],sep=(b?(a.rig.alcanceBrazo+b.rig.alcanceBrazo)*.62:Math.max(o.medio[0],o.medio[2])+a.rig.alcanceBrazo*.55)+(a.sostiene?.2:0);
    this.mirar(a,t,b?s=>this.ojos(b,s):s=>this.pose(o,s).p);// Alrededor del destino elige el hueco libre más directo.
    // Tampoco donde ya hay alguien ni por donde va a pasar en los próximos segundos (ni adonde va), con el sitio de un brazo
    // para que ninguno de los dos roce al otro al moverse o gesticular; si todo el frente está ocupado, rodea hasta el otro lado.
    const gente=Object.values(this.actores).filter(k=>k!==a&&k!==b).flatMap(k=>{const r=(a.rig.cuerpo.hombros+k.rig.cuerpo.hombros)*.5+Math.max(a.rig.alcanceBrazo,k.rig.alcanceBrazo)*.45;return k.silla?[{c:[k.silla.x,k.silla.z],r}]:[...Array.from({length:21},(_,i)=>({c:this.centro(k,t+i*.25),r})),{c:this.centroFin(k),r}];});
    const ocupa=p=>gente.reduce((s,g)=>Math.max(s,g.r-Math.hypot(p[0]-g.c[0],p[1]-g.c[1])),0);
    let m=null;for(const k of [0,.35,-.35,.7,-.7,1.05,-1.05,1.45,-1.45,1.9,-1.9,2.4,-2.4,Math.PI]){const co=Math.cos(k),si=Math.sin(k),w=[u[0]*co+u[1]*si,-u[0]*si+u[1]*co],p=d>sep?[q[0]-w[0]*sep,q[1]-w[1]*sep]:c,v=this.invade(a,p,t,b?[]:[x.a])*9+ocupa(p)*9+Math.abs(k)*.30;if(!m||v<m.v-1e-9)m={v,p,w};}
    return this.caminar(a,t,m.p,b?this.abierto(a,yawDe([m.w[0],0,m.w[1]])):yawDe([m.w[0],0,m.w[1]]));
  }
  esperar(a,x,t){return t+(x.segundos??.5);}
  ojos(a,t){const c=this.sitio(a,t),r=a.rig;return [c[0],r.alturaPie*a.alto.en(t)+r.largo.torso+r.largo.cuello+r.cuerpo.cabeza[1]*.95,c[1]];}

  // ---- Evaluación por tiempo absoluto ----
  /** `solo` omite manos y cargas: sirve para saber dónde está la cabeza sin depender de lo que sostiene. */
  entrada(a,t,solo=false){
    const r=a.rig,pies={},cs=[],pu=a.puntas.en(t);
    for(const l of LADOS){const p=a.pies[l].en(t);pies[l]={...p,apoyo:p.aire?0:1,talon:p.talon+pu*.62};
      const k=r.cuerpo.pie[0]*(.20+.22*clamp(pu)),c=[p.p[0]+Math.sin(p.yaw)*k,p.p[1]+Math.cos(p.yaw)*k];cs.push(c);}
    // El peso viaja hacia el pie que se queda: cruza el centro mientras ambos apoyan.
    const fs=(a.pies.izq.fase(t)-a.pies.der.fase(t))*.34,meta=[(cs[0][0]+cs[1][0])/2+(cs[1][0]-cs[0][0])*fs,(cs[0][1]+cs[1][1])/2+(cs[1][1]-cs[0][1])*fs];
    const yaw=a.yaw.en(t),th=a.inclina.en(t),as=clamp(a.asiento.en(t)),c=this.centro(a,t),S=this.sillaEn(a,t)??{x:c[0],z:c[1]},manos={},cierres={};
    for(const l of solo?[]:r.topologia.brazos){
      let M=null;
      for(const q of a.contactos[l]){
        if(t<=q.t0||t>=q.t3)continue;
        const u=t<q.t1?minjerk((t-q.t0)/(q.t1-q.t0)):t<=q.t2?1:1-minjerk((t-q.t2)/(q.t3-q.t2)),P=q.f?.(Math.min(t,q.t2))??q.fijo??enMundo(q.g,this.pose(q.o,Math.min(t,q.t2)));
        // Un gesto (señalar, saludar) apunta, no sujeta: no cuenta como agarre que se pierde ni como deriva de contacto.
        const n={p:P.p,q:P.q,normal:P.normal,peso:u,falla:q.falla,previo:q.previo,contacto:!q.falla&&!q.gesto&&t>=q.t1&&t<=q.t2,objeto:q.o?.id,caja:q.o&&q.g.modo==='cargar'?{...this.pose(q.o,Math.min(t,q.t2)),medio:q.o.medio}:null,cierre:q.g.cierre,pulgar:q.g.pulgar,codo:((q.codo??0)+(q.vira?.en(t)??0))*u,rodeo:t>q.t2?q.retira:q.rodeo,polo:q.polo};
        M=M?{...n,p:mix(M.p,n.p,u),q:qSlerp(M.q,n.q,u),normal:norm(mix(M.normal,n.normal,u)),cierre:lerp(M.cierre,n.cierre,u),contacto:M.contacto||n.contacto,codo:M.codo*(1-u)+n.codo,rodeo:n.rodeo??M.rodeo,peso:1-(1-M.peso)*(1-u)}:n;
      }
      if(M){manos[l]=M;const ab=Math.sin(Math.PI*clamp(M.peso*1.02))*.22;cierres[l]={cierre:lerp(.34,M.cierre,suave(M.peso))-ab*(1-M.peso),pulgar:lerp(.3,M.pulgar,suave(M.peso))+a.usos.reduce((n,u)=>u.l===l&&t>u.t0&&t<u.t1?n-.30*Math.max(0,Math.sin((t-u.t0)*7.3))**3*Math.min(1,(u.t1-t)/.2):n,0)};}
    }
    let sx=0,sz=0;for(const q of solo?[]:a.sigue)if(t>q.t0&&t<q.t1){const p=this.pose(q.o,t).p,d=((p[0]-q.p0[0])-(c[0]-q.c0[0]))*q.dir[0]+((p[2]-q.p0[2])-(c[1]-q.c0[1]))*q.dir[2],k=d*.92*Math.min(1,(q.t1-t)/.12);sx+=q.dir[0]*k;sz+=q.dir[2]*k;}
    const carga=[];for(const q of solo?[]:a.cargas){const w=suave((t-q.t0)/(q.t1-q.t0))*(1-(q.t2===Infinity?0:suave((t-q.t2)/(q.t3-q.t2))));if(w>0)carga.push({masa:q.o.masa*w,p:this.pose(q.o,t).p});}
    // Brazos libres: contrapeso de los pasos.
    const f=frenteDe(yaw),av=l=>(pies[l].p[0]-c[0])*f[0]+(pies[l].p[1]-c[1])*f[2],bal={izq:av('der')*.95+a.cuelga.izq.en(t),der:av('izq')*.95+a.cuelga.der.en(t)};
    // Inercia: el tronco se adelanta al arrancar y se echa atrás al frenar; los apoyos no cambian.
    const ta=.28,ca=this.centro(a,t-ta),cb=this.centro(a,t+ta),ac=((cb[0]-2*c[0]+ca[0])*f[0]+(cb[1]-2*c[1]+ca[1])*f[2])/(ta*ta),libre=1-Math.max(0,...Object.values(manos).map(m=>m.peso)),thI=th+clamp(ac*.020,-.07,.11)*libre*(1-as);
    const marcha=clamp(av('izq')-av('der'),-.9,.9)*.30/(r.largo.pierna/.8)*(.25+.75*libre);
    const voz=this.acento(a,t),resp=Math.sin(t*1.9+a.n*1.7)*.0012+voz.aire*.0016,vaiven=(Math.sin(t*.61+a.n*2.1)*.6+Math.sin(t*.37+a.n)*.4)*(1-as);
    const mir=(s,kd,canal)=>{const al=m=>m.f?m.f(s):add(this.ojos(a,s),mul(frenteDe(a.yaw.en(s)),3));let p=al({}),V=null;if(solo)return p;
      for(const m of a.miradas){if(s<m.t)continue;if(m.hasta!==undefined){if((!m.canal||m.canal===canal)&&s<m.hasta+.5*kd)(V??=[]).push(m);continue;}p=mix(p,al(m),minjerk((s-m.t)/(m.d*kd)));}
      // Las capas con ventana van encima, por nivel, y al cerrarse devuelven la mirada de fondo.
      for(const m of V?.sort((x,y)=>(x.nivel??0)-(y.nivel??0)||x.t-y.t)??[])p=mix(p,al(m),minjerk((s-m.t)/(m.d*kd))*(1-minjerk((s-m.hasta)/(.45*kd))));
      return p;};
    const e={raiz:{x:lerp(c[0],S.x,as),z:lerp(c[1],S.z,as),yaw,alto:a.alto.en(t)+resp,pitch:(thI+voz.torso)*.46},columna:{flexion:(thI+voz.torso)*.54-resp*4,giro:a.giro.en(t)+vaiven*.012+marcha*(1-as),lado:a.lado.en(t)+vaiven*.020},pies,manos,carga,
      equilibrio:{meta:mad3(meta,izqDe(yaw),vaiven*r.cuerpo.caderas*.10),desvio:[a.dx.en(t)+sx,a.dz.en(t)+sz]},asiento:{peso:as,area:as>.05?[[S.x-.1,S.z-.1],[S.x+.1,S.z-.1],[S.x+.1,S.z+.1],[S.x-.1,S.z+.1]]:null},balanceo:bal,
      obstaculos:solo?[]:Object.values(this.objetos).filter(o=>MUEBLES.includes(o.tipo)&&o.tipo!=='asiento').flatMap(o=>macizos(o,this.pose(o,t))).filter(o=>Math.hypot(o.p[0]-c[0],o.p[2]-c[1])<Math.hypot(o.medio[0],o.medio[2])+r.alcanceBrazo*1.6),
      cabeza:{objetivo:mir(t-.07,1.5,'cabeza'),peso:.86,pitch:voz.cabeceo,yaw:voz.giro,roll:voz.ladeo}};
    return {e,ojos:mir(t,.55,'ojos'),cierres};
  }
  expresion(a,t){
    let x=EXPRESIONES.neutral;for(const m of this.caras(a))if(t>m.t)x=mezclarExpresion(x,EXPRESIONES[m.e],minjerk((t-m.t)/m.d));
    // Parpadeo determinista: depende del actor y del número de ciclo, no del reloj del sistema.
    const T=3.1+a.n*.37,n=Math.floor((t+a.n*1.3)/T),h=Math.abs(Math.sin((n+1)*127.1+a.n*311.7)*43758.5453)%1,u=(t+a.n*1.3-n*T-.35-h*(T-.9))/.19,p=u>0&&u<1?Math.sin(Math.PI*u)**.7:0;
    const l=this.labiosDe(a,t),o={...x,ap:lerp(x.ap,0,p),parpado:p,cejaY:x.cejaY+this.acento(a,t).cejas};
    // La expresión sigue ahí mientras habla: los labios toman la forma de la voz y las comisuras conservan el ánimo.
    return l?{...o,abre:lerp(x.abre,l.abre,l.w),ancho:lerp(x.ancho??1,l.ancho,l.w),boca:x.boca*(1-.4*l.w),dientes:(x.dientes??0)*(1-l.w),sup:lerp(.3,l.sup,l.w),lengua:lerp(.3,l.lengua,l.w)}:o;
  }
  /** Estado en `t`. `quienes` limita los cuerpos que se resuelven; los objetos van siempre. */
  en(t,quienes=null){
    if(!Number.isFinite(t))throw new TypeError('tiempo debe ser finito');
    const actores={},objetos={};
    for(const [id,a] of Object.entries(this.actores)){if(quienes&&!quienes.includes(id))continue;
      const {e,ojos,cierres}=this.entrada(a,t),P=resolverCuerpo(a.rig,e),d=rot(qInv(P.cabeza.q),norm(sub(ojos,P.cabeza.centro)));
      // Differentiate sparse, absolute tracks, not a previous rendered frame. Seeking stays deterministic.
      if(a.rig.aspecto.perfilMovimiento==='suave'){
        const t1=Math.max(0,t-.09),t2=Math.max(0,t-.235),p0=this.sitio(a,t),p1=this.sitio(a,t1),p2=this.sitio(a,t2);
        const yaw=u=>a.yaw.en(u)+a.giro.en(u)*.55;
        const y=yaw(t),dx=(p0[0]-p1[0])-(p1[0]-p2[0])*(.09/.145),dz=(p0[1]-p1[1])-(p1[1]-p2[1])*(.09/.145);
        P.secundario=secondaryLag(envolver(y-yaw(t1)),envolver(yaw(t1)-yaw(t2)),dx*Math.sin(y)+dz*Math.cos(y));
      }
      const X=this.caras(a),j=X.findLastIndex(m=>t>m.t),m=X[j],de=X[j-1]?.e??'neutral',k=m?clamp((t-m.t)/m.d):1;
      actores[id]={P,nombre:m?k>.5?m.e:de:'neutral',cambio:m&&k<1?{de,a:m.e,k,d:m.d}:null,expresion:this.expresion(a,t),habla:this.labiosDe(a,t),risa:a.risas.reduce((m,R)=>Math.max(m,vaivenRisa(R,t-R.t)),0),mirada:[clamp(Math.atan2(d[0],Math.max(.2,d[2]))*1.5,-1,1),clamp(Math.atan2(d[1],Math.max(.2,d[2]))*1.5,-1,1)],manos:cierres};
    }
    for(const [id,o] of Object.entries(this.objetos))objetos[id]=this.pose(o,t);
    return {t,actores,objetos};
  }
}
/** Llevar un objeto a otro sitio o coger otro (`MANIPULA`) espera a que el anterior termine de llegar a la mano o de salir de
 * ella (`LLEGA`). Beber, usar o mostrar actúan donde ya está y pueden encadenarse con el gesto de cogerlo. */
const MANIPULA=['levantar','tomar','dejar','entregar'],LLEGA=['levantar','tomar','entregar','dejar'];
export const ACCIONES=Object.freeze(['levantar','tomar','beber','usar','dejar','empujar','arrastrar','sentarse','pararse','entregar','girar','ir','acercarse','esperar','decir','apoyar','mostrar','inclinarse','reir','mirar','expresar','volverse','reaccionar','asentir','negar','senalar','saludar','cambiarMano']);
/** Con `durante` (segundos) una mirada o una expresión es una capa: manda mientras dura y devuelve lo que había. */
const capa=(x,t)=>x.durante?{hasta:t+x.durante,nivel:x.prioridad??1,...(x.canal&&{canal:x.canal})}:{};
/** Compila acciones. Cada una empieza al quedar libres sus participantes, salvo `con:'anterior'`. */
export function compilar(escena){
  validateSceneInput(escena);
  const P=new Plan(escena);let ant=0;
  for(let [i,x] of (escena.acciones??[]).entries()){
    if(!ACCIONES.includes(x.hace))throw new ErrorPlan('accion-desconocida',`acción ${i+1}: «${x.hace}» no existe`,{opciones:ACCIONES});
    const a=P.actor(x.actor);
    // Quien va con retraso (ver más abajo) lo arrastra a todo lo que tiene a hora fija: se conserva el espaciado del guion.
    if(x.t!==undefined&&a.desfase)x={...x,t:x.t+a.desfase};
    // Mirada y expresión son capas: no ocupan el cuerpo ni retrasan lo que sigue.
    if(['expresar','mirar','reir','asentir','negar','reaccionar'].includes(x.hace)){
      const t=x.t??(x.con==='anterior'?ant:a.libre)+(x.retraso??0);
      validateTimeline(t,`escena.acciones[${i}].inicio`);validateTimeline(t+Math.max(x.durante??0,x.duracion??0,x.segundos??0),`escena.acciones[${i}].fin`);
      if(['reir','asentir','negar','reaccionar'].includes(x.hace))P.fin=Math.max(P.fin,P[x.hace](a,x,t));
      else if(x.hace==='expresar')P.expresar(a,t,x.cual,x.duracion??.28,capa(x,t));
      else P.mirar(a,t,P.blanco(a,x.a??null),x.duracion??.36,capa(x,t));
      continue;
    }
    // Hablar no ocupa las manos: con «con: 'anterior'» se solapa con lo que esté haciendo. Dos voces no se pisan.
    if(x.hace==='decir'){const t=x.t??Math.max(x.con==='anterior'?ant:a.libre,P.vozFin+(P.vozFin?.14:0))+(x.retraso??0);validateTimeline(t,`escena.acciones[${i}].inicio`);const fin=P.decir(a,x,t);validateTimeline(fin,`escena.acciones[${i}].fin`);if(x.t===undefined&&x.con!=='anterior')a.libre=Math.max(a.libre,fin);ant=t;P.fin=Math.max(P.fin,fin);continue;}
    const otro=x.hace==='entregar'&&typeof x.a==='string'?P.actores[x.a]:null;
    let t=x.t??Math.max(x.con==='anterior'?ant:a.libre,a.libre,otro?otro.libre:-Infinity)+(x.retraso??0);
    // Con un objeto no se empieza nada mientras se está cogiendo, levantando o recibiendo/entregando uno: todavía no está en
    // la mano (o no ha salido de ella). Si el guion lo pide antes, empieza en cuanto termina y el plan lo avisa. Los demás
    // solapes siguen permitidos: girar mientras se saluda, girarse al dejar algo, dejar mientras se cambia de mano.
    const ocupado=k=>k&&LLEGA.includes(k.hechos?.at(-1)?.hace)?k.libre:-Infinity,libre=MANIPULA.includes(x.hace)?Math.max(ocupado(a),ocupado(otro)):-Infinity;
    if(x.t!==undefined&&t<libre-1e-6){P.avisos.push({codigo:'accion-retrasada',t:libre,actor:a.id,hace:x.hace,pedido:+x.t.toFixed(2),retraso:+(libre-t).toFixed(2)});a.desfase=(a.desfase??0)+libre-t;t=libre;}
    validateTimeline(t,`escena.acciones[${i}].inicio`);
    validateTimeline(t+(x.segundos??0),`escena.acciones[${i}].fin`);
    const fin=P.ensayar(a,x,t);validateTimeline(fin,`escena.acciones[${i}].fin`);a.libre=fin;ant=t;P.fin=Math.max(P.fin,fin,otro?.libre??0);(a.hechos??=[]).push({hace:x.hace,t0:t,t1:fin});
  }
  // Los gestos de la voz van al final, sobre la actuación ya hecha.
  P.gesticularPendientes();
  P.duracion=validateTimeline(escena.duracion??P.fin+.4,'escena.duracion');return P;
}
