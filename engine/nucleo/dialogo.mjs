// Decir: la voz mueve labios, mirada, cabeza, cejas y torso, y con `gestos` también las manos libres. Quien sostiene algo lo
// sigue sosteniendo. Todo sale de los tiempos de la voz y se evalúa en cualquier t.
import {clamp,suave,lerp,add,sub,mul,mix,norm,cross,qBase,rot,qInv} from './vec.mjs';
import {signo,resolverCuerpo} from './cuerpo.mjs';
import {revisar} from './choques.mjs';
import {nombre,HOLGURA} from './rutas.mjs';
import {brazoEnMuebles} from './auditoria.mjs';
import {frenteMax} from './tronco.mjs';
import {pistaLabial,labios} from './habla.mjs';
import {ErrorPlan} from './objetos.mjs';
import {vaivenRisa} from './gestos.mjs';
/** Golpe de acento: sube rápido y se asienta despacio. */
const golpe=u=>u<-1||u>2.2?0:u<0?suave(u+1):1-suave(u/2.2);
/** Acciones durante las que se puede seguir gesticulando al hablar. */
const GESTO_CON=['ir','girar','esperar','volverse'];
export const deVoz={
  /** x: {palabras|fonemas|visemas, a?, texto?, audio?}. Devuelve cuándo termina. */
  decir(a,x,t){
    let P;try{P=pistaLabial(x);}catch(e){throw new ErrorPlan('voz-invalida',`«${a.id}»: ${e.message}`);}
    if(!P.claves.length)throw new ErrorPlan('voz-invalida',`«${a.id}» no dice nada: faltan palabras, fonemas o visemas con tiempos`);
    const otro=x.a===undefined?null:x.a==='camara'?'camara':this.actor(x.a),fin=t+P.fin;
    if(a.hablas.some(h=>t<h.t+h.P.fin&&fin>h.t))throw new ErrorPlan('voz-encimada',`«${a.id}» ya está hablando en ${t.toFixed(2)} s`);
    a.hablas.push({t,P});
    // Mira a quien le habla un poco antes de empezar, y quien escucha le devuelve la mirada si no atiende otra cosa.
    if(otro==='camara')this.mirar(a,t-.28,s=>{const o=this.ojos(a,s);return [o[0],o[1],o[2]+4];},.36);
    else if(otro)this.mirar(a,t-.28,s=>this.ojos(otro,s),.36);
    if(otro&&otro!=='camara'&&x.escucha!==false){otro.escuchas.push({t:t+Math.min(.45,P.fin*.4),fin,P,t0:t});this.mirar(otro,t+Math.min(.45,P.fin*.4),s=>this.ojos(a,s),.40);}
    this.voces.push({actor:a.id,t,fin,audio:x.audio??null,texto:x.texto??(x.palabras??[]).map(p=>p.texto).join(' ')});
    if(x.gestos)(this.gestosPend??=[]).push({a,P,t,modo:x.gestos});
    this.vozFin=Math.max(this.vozFin,fin);this.eventos.push({t,tipo:'habla',actor:a.id,fin});return fin+.12;
  },
  /**
   * Los gestos de la voz se planifican al terminar de compilar, sobre la actuación ya hecha: así saben qué manos quedan
   * libres, dónde está cada cual y qué tiene delante, en cualquier orden en que se hayan escrito las acciones.
   */
  gesticularPendientes(){const L=(this.gestosPend??[]).sort((x,y)=>x.t-y.t);this.gestosPend=[];for(const g of L)this.gesticular(g.a,g.P,g.t,g.modo);},
  /**
   * Gestos al hablar, por frases (preparación, golpes, mantener, retirar): antes de cada frase una mano libre sube al
   * espacio de gesto delante del tronco; en cada acento da un golpe corto hacia abajo; si la pausa siguiente es corta se
   * mantiene y si es larga vuelve. Los acentos fuertes usan las dos manos si están libres y nadie está muy cerca a un lado.
   * El espacio se mide desde los hombros y la barbilla reales del cuerpo ya actuado, así que sirve de pie, caminando o
   * sentado y con cualquier proporción. La mano no tapa la cara; sobre una mesa queda por encima del tablero y, si entre el
   * tablero y la barbilla no hay sitio, se apoya en él y marca los acentos con la muñeca. Agarres, señalar, saludar o
   * levantarse no se interrumpen; el reposo (regazo, manos apoyadas) sí cede. Cada gesto se ensaya: si atraviesa algo
   * prueba otro más recogido, la otra mano o, si nada vale, se omite y lo dice el evento.
   */
  gesticular(a,P,t,modo){
    const r=a.rig,c=r.cuerpo,A=r.alcanceBrazo,H=r.largo.mano,brazos=r.topologia.brazos;if(!brazos.length)return;
    const izqDe=y=>[Math.cos(y),0,-Math.sin(y)],fr=Math.max(c.pecho[1],c.cintura[1],frenteMax(r))+H*.55+.05;
    const mesas=Object.values(this.objetos).filter(m=>m.tipo==='mesa');
    // Unidades de gesto: frases cuya pausa intermedia es corta se funden en una sola.
    const U2=[];for(const f of P.frases){const u=U2.at(-1);if(u&&f.ini-u.fin<.7){u.fin=f.fin;u.acentos.push(...P.acentos.filter(k=>k.t>=f.ini-.05&&k.t<=f.fin));}else U2.push({ini:f.ini,fin:f.fin,acentos:P.acentos.filter(k=>k.t>=f.ini-.05&&k.t<=f.fin)});}
    // Lo que ocupa una mano no se cruza con un gesto, y mientras el cuerpo coge, deja, bebe, se sienta, se levanta o se
    // arrima tampoco gesticula la otra: se busca el tramo libre más largo dentro de la unidad. Caminar o girarse no lo impiden.
    const quieto=(a.hechos??[]).filter(h=>!GESTO_CON.includes(h.hace)).map(h=>[h.t0-.10,h.t1+.10]);
    const ventana=(l,t0,t3)=>{
      const B=[...a.contactos[l].filter(k=>!k.voz&&!k.reposo).map(k=>[k.t0-.10,k.t3+.10]),...quieto].filter(([b0,b1])=>b1>t0&&b0<t3).sort((x,y)=>x[0]-y[0]);
      let m=null,c=t0;for(const [b0,b1] of [...B,[t3,t3]]){if(b0-c>(m?m[1]-m[0]:0))m=[c,b0];c=Math.max(c,b1);}
      return m&&m[1]-m[0]>=1.3?m:null;};
    let hechas=0;const omitidas=[];
    for(const [i,g] of U2.entries()){
      const t0=t+g.ini-.38,t3=t+g.fin+.70,tm=(t0+t3)/2,c0=this.sitio(a,tm),iz=izqDe(a.yaw.en(tm));
      // Con alguien muy cerca a un lado (caminando o sentados juntos) se gesticula con la mano del otro lado, y con una.
      const vec=Object.values(this.actores).filter(b=>b!==a).map(b=>{const q=this.sitio(b,tm),dx=q[0]-c0[0],dz=q[1]-c0[1];return {d:Math.hypot(dx,dz),lado:dx*iz[0]+dz*iz[2]};}).filter(v=>v.d<1.2).sort((u,v)=>u.d-v.d)[0];
      const lejos=vec?(vec.lado>0?'der':'izq'):'der',orden=[...brazos].sort((x,y)=>(x===lejos?0:1)-(y===lejos?0:1));
      const fuerte=g.acentos.some(k=>k.fuerza>.9),dos=!vec&&(modo==='dos'||(modo!=='una'&&fuerte)),usadas=[],M=this.muestrasGesto(a,t0,t3);
      for(const l of orden){if(usadas.length>=(dos?2:1))break;const w=ventana(l,t0,t3);if(w&&this.gestoMano(a,l,g,i,t,w,M,mesas,{lado:dos?.10:-.06,fr,A,H}))usadas.push(l);}
      if(usadas.length)hechas++;else omitidas.push(+(t+g.ini).toFixed(2));
    }
    this.eventos.push({t,tipo:'gesticula',actor:a.id,unidades:U2.length,hechas,...(omitidas.length&&{omitidas})});
  },
  /** La mano y el antebrazo del gesto no entran en los muebles, fotograma a fotograma, con la misma medida que la auditoría. */
  gestoSinMueble(a,l,w0,w1){for(let u=Math.ceil(w0*30)/30;u<=w1;u+=1/30){const s=this.en(u,[a.id]),P=s.actores[a.id].P;if(brazoEnMuebles(this,P,P.brazos[l],s)>.004)return false;}return true;},
  /** Hombros y barbilla del cuerpo ya actuado (sin manos), cada décima de segundo de la unidad. */
  muestrasGesto(a,t0,t3){
    const r=a.rig,n=Math.max(1,Math.ceil((t3-t0)/.1)),S=[];
    for(let j=0;j<=n;j++){const B=resolverCuerpo(r,this.entrada(a,t0+(t3-t0)*j/n,true).e);S.push({hombro:Object.fromEntries(r.topologia.brazos.map(l=>[l,B.brazos[l].hombro])),menton:B.cabeza.centro[1]-r.cuerpo.cabeza[1]});}
    return {en:u=>{const x=clamp((u-t0)/(t3-t0))*n,j=Math.min(n-1,Math.floor(x)),k=x-j,p=S[j],q=S[j+1];return {hombro:Object.fromEntries(Object.keys(p.hombro).map(l=>[l,mix(p.hombro[l],q.hombro[l],k)])),menton:lerp(p.menton,q.menton,k)};}};
  },
  /** Un gesto de una mano en el tramo [w0, w1], ensayado. Devuelve si quedó. */
  gestoMano(a,l,g,i,t,[w0,w1],M,mesas,{lado,fr,A,H}){
    const s=signo(l),U=[0,1,0],frenteDe=y=>[Math.sin(y),0,Math.cos(y)],izqDe=y=>[Math.cos(y),0,-Math.sin(y)];
    const golpes=u=>{let b=0;for(const k of g.acentos)b+=golpe((u-t-k.t)/.15)*k.fuerza;return Math.min(1.2,b);};
    const forma=({ad,lat,baja,sube=0})=>u=>{
      const y=a.yaw.en(u)+a.giro.en(u)*.8,F=frenteDe(y),L=mul(izqDe(y),s),m=M.en(u),b=golpes(u),techo=m.menton-H*.55-.02;
      // Espacio de gesto (McNeill): delante del pecho, a la altura del codo doblado y dentro de la línea de los hombros.
      let p=add(m.hombro[l],add(mul(F,Math.max(A*ad,fr)),add(mul(U,-A*(.32+(i%2)*.04+baja)-b*.05),mul(L,A*lat))));
      let mesa=null;for(const me of mesas){const k=this.pose(me,u),v=rot(qInv(k.q),sub(p,k.p));if(Math.abs(v[0])<me.medio[0]+.08&&Math.abs(v[2])<me.medio[2]+.08){mesa={me,k,v,tope:k.p[1]+me.medio[1]};break;}}
      if(mesa&&techo<mesa.tope+.07+H*.6){
        // Entre el tablero y la barbilla no queda espacio para gesticular (alguien pequeño en una mesa alta): la mano se apoya
        // en el tablero y marca los acentos con la muñeca.
        const {me,k,v}=mesa,x0=me.medio[0]-H*.6,z0=me.medio[2]-H*.6,w=add(k.p,rot(k.q,[clamp(v[0],-x0,x0),0,clamp(v[2],-z0,z0)])),z=norm(add(add(mul(F,.62),mul(L,-.78)),mul(U,b*.45))),X=norm(cross(U,z));
        // El golpe de muñeca no sube por encima de la barbilla.
        return {p:[w[0],Math.min(mesa.tope+H*.21+b*.035,Math.max(mesa.tope+H*.21,m.menton-.01)),w[2]],q:qBase(X,cross(z,X),z),normal:U};}
      if(mesa&&p[1]<mesa.tope+.07+sube)p[1]=mesa.tope+.07+sube;
      // La mano no tapa la cara: queda por debajo de la barbilla.
      if(p[1]>techo)p[1]=techo;
      const z=norm(add(mul(F,Math.cos(.35)),add(mul(U,-Math.sin(.35)),mul(L,.18)))),Y=norm(cross(z,norm(cross(add(L,mul(U,.55)),z)))),X=norm(cross(Y,z));
      return {p,q:qBase(X,Y,z),normal:mul(z,-1)};};
    // Lo que ya rozaba en ese tramo no se le achaca al gesto.
    const ensaya=this.escena?.choques!==false,antes=new Map();
    if(ensaya)for(let u=w0;u<=w1+1e-9;u+=.1)for(const q of revisar(this,u,{quien:[a.id],tope:0})){const k=nombre(q);antes.set(k,Math.min(antes.get(k)??0,q.d));}
    // Del gesto pleno al más recogido. Sentado a una mesa: el codo algo más abierto para que el antebrazo pase por encima
    // del canto, la mano algo más arriba, y subir y bajar por encima del canto en lugar de atravesarlo.
    const V=[{ad:.50,lat:lado,baja:0},{ad:.50,lat:lado,baja:0,codo:.45},{ad:.56,lat:lado,baja:0,codo:.45,sube:.05},{ad:.50,lat:lado,baja:0,paso:true},{ad:.50,lat:lado,baja:0,paso:true,codo:.45},{ad:.42,lat:lado-.04,baja:.04,paso:true},{ad:.34,lat:-.08,baja:.10,paso:true}],cerca=mesas.length>0&&a.asiento.en((w0+w1)/2)>.5;
    const L0=a.contactos[l].length;
    for(const v of V){
      if((v.codo||v.paso)&&!cerca)continue;
      const f=forma(v),paso=v.paso?mesas.find(me=>{const k=this.pose(me,w0),p=rot(qInv(k.q),sub(f(w0+.56).p,k.p));return Math.abs(p[0])<me.medio[0]+.30&&Math.abs(p[2])<me.medio[2]+.30;}):null;
      if(v.paso&&!paso)continue;
      // Por encima del canto, algo por detrás de él: el paso sigue entero mientras el gesto sube o baja, así la mano no corta
      // el tablero camino del regazo, que queda debajo.
      const k=Math.min(1,(w1-w0)/1.94);if(paso&&k<.72)continue;
      if(paso){this.pasoSobre(a,l,f(w0+.62*k),paso,[w0,w0+.30*k,w0+.62*k,w0+.92*k],{voz:true},{atras:.12,alto:.04});this.pasoSobre(a,l,f(w1-.72*k),paso,[w1-1.02*k,w1-.72*k,w1-.42*k,w1],{voz:true},{atras:.12,alto:.04});}
      const [g0,g1,g2,g3]=paso?[w0+.30*k,w0+.62*k,w1-.72*k,w1-.42*k]:[w0,w0+.42,w1-.52,w1];
      a.contactos[l].push({f,g:{cierre:.12,pulgar:.25},t0:g0,t1:g1,t2:g2,t3:g3,previo:0,gesto:true,voz:true,...(v.codo&&{codo:v.codo})});
      if(!ensaya||this.peor([a.id],w0,w1,antes,-HOLGURA.corrige).d>-HOLGURA.corrige&&this.gestoSinMueble(a,l,w0,w1))return true;
      a.contactos[l].length=L0;
    }
    return false;
  },
  labiosDe(a,t){for(const h of a.hablas){if(t<h.t-.2||t>h.t+h.P.fin+.3)continue;const l=labios(h.P,t-h.t);if(l)return l;}
    // Al beber, los labios se juntan sobre el borde.
    for(const b of a.sorbos){const w=suave((t-b.t0)/.18)*(1-suave((t-b.t1)/.25));if(w>0)return {w,abre:.07,ancho:.66,sup:0,lengua:0};}
    return null;},
  /** Acompañamiento del cuerpo a la voz, en radianes y metros pequeños. */
  acento(a,t){
    const o={cabeceo:0,ladeo:0,giro:0,torso:0,cejas:0,mano:0,aire:0};
    for(const h of a.hablas){
      const s=t-h.t;if(s<-.5||s>h.P.fin+.8)continue;
      for(const c of h.P.acentos){const k=golpe((s-c.t)/.17)*c.fuerza;if(!k)continue;o.cabeceo+=(c.pregunta?-.045:.062)*k;o.cejas+=(c.pregunta?.10:.045)*k;o.torso+=.014*k;o.mano+=.007*k;}
      // Cada frase ladea un poco la cabeza hacia un lado distinto y toma aire antes de empezar.
      h.P.frases.forEach((f,i)=>{const w=suave((s-f.ini+.2)/.4)*(1-suave((s-f.fin)/.5)),d=(i+a.n)%2?1:-1;o.ladeo+=.038*d*w;o.giro+=.030*d*w*Math.sin((s-f.ini)*2.3);o.aire+=golpe((s-f.ini+.12)/.16);});
    }
    // Reír: el tronco y la cabeza botan con cada golpe de aire y la cabeza se va un poco atrás.
    for(const R of a.risas){const s=t-R.t,k=vaivenRisa(R,s),e=s>0&&s<R.D+.3?R.f*suave(s/.3)*(1-suave((s-R.D+.4)/.7)):0;o.torso+=.050*k-.02*e;o.cabeceo+=.11*k-.13*e;o.ladeo+=.045*e*Math.sin(s*2.6);}
    this.cabezadas(a,t,o);
    // Quien escucha asiente apenas al cerrarse cada frase.
    for(const e of a.escuchas)for(const f of e.P.frases){const k=golpe((t-e.t0-f.fin-.05)/.2);o.cabeceo+=.045*k;}
    return o;
  }
};
