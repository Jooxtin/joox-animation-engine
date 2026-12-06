// Ensayo de acciones. Cada acción se planea, se revisa su trayectoria completa en profundidad real y, si algo se
// atraviesa, se deshace y se prueba otra manera: de la más natural a la que más cambia. Los objetos y los muebles no
// se mueven, los huesos no se estiran y nadie tiene reglas propias. Si ninguna sirve, dice qué choca y qué se probó.
import {clamp} from './vec.mjs';
import {Canal,Pie} from './pistas.mjs';
import {revisar} from './choques.mjs';
import {LADOS,signo} from './cuerpo.mjs';
import {ErrorPlan,UTILERIA} from './objetos.mjs';

/** Lo que se tolera sin corregir, y a partir de cuánto se rechaza si no hay otra manera (metros). */
export const HOLGURA=Object.freeze({corrige:.012,rechaza:.030});
const FIJOS=new Set(['rig','P','g','inicial','medio','fijo','normal']);
/** Guarda el estado de una estructura de pistas y devuelve cómo volver a él, conservando las mismas referencias. */
function guarda(v,visto){
  if(v===null||typeof v!=='object')return()=>v;
  if(visto.has(v))return visto.get(v);
  let f=()=>v;visto.set(v,()=>f());
  if(v instanceof Canal){const fin=v.fin,n=v.pasos.length;f=()=>{v.fin=fin;v.pasos.length=n;return v;};}
  else if(v instanceof Pie){const n=v.pasos.length;f=()=>{v.pasos.length=n;return v;};}
  else if(Array.isArray(v)){const q=v.map(x=>guarda(x,visto));f=()=>{v.splice(0,v.length,...q.map(g=>g()));return v;};}
  else if(v.constructor===Object&&!Object.isFrozen(v)){const q=Object.entries(v).map(([k,x])=>[k,FIJOS.has(k)?()=>x:guarda(x,visto)]);f=()=>{for(const k of Object.keys(v))delete v[k];for(const [k,g] of q)v[k]=g();return v;};}
  visto.set(v,f);return f;
}
export const nombre=r=>`${r.a}/${r.pa}→${r.b}/${r.pb}`,LADO={izq:'izquierda',der:'derecha'};
// Otras maneras de llevar la misma mano al mismo sitio: giro del codo (rad) y rodeo de la muñeca en el marco del tronco (m: hacia fuera, arriba, delante).
const CAMINOS=[{codo:.45},{codo:.9},{codo:-.35},{codo:1.4},{rodeo:[0,.07,0]},{rodeo:[0,.14,0]},{llega:2},{llega:3.2,rodeo:[0,.10,0]},{alto:1},{alto:1,llega:2.2},{alto:1,rodeo:[0,.10,0],llega:1.6},{codo:.6,rodeo:[.07,.06,0]},{rodeo:[-.08,.08,0]},{codo:1.3,rodeo:[.10,.10,-.04]}];
const ALCANCE_SENTADO=['tomar','levantar','dejar','entregar','mostrar'];
const CON_MANO=['tomar','levantar','dejar','mostrar','apoyar','beber','usar'],DE_SITIO=['tomar','levantar','dejar','acercarse'],ANDA=['tomar','levantar','dejar','acercarse','ir','girar','sentarse','empujar','arrastrar','entregar'],EN_PIE=['mostrar','beber','usar','inclinarse','saludar','senalar','volverse'];

export const deRutas={
  foto(){
    const v=new Map(),q=[this.actores,this.objetos].map(x=>guarda(x,v)),n=[this.eventos.length,this.avisos.length,this.voces.length],{vozFin,fin}=this;
    return()=>{q.forEach(f=>f());[this.eventos.length,this.avisos.length,this.voces.length]=n;Object.assign(this,{vozFin,fin,_boca:null});};
  },
  /** Lo peor que ocurre entre dos instantes para quienes actúan. El muestreo se afina cuanto más cerca pasa algo. `basta`: deja de mirar al encontrar algo así de malo. */
  peor(ids,t0,t1,antes=new Map(),basta=-Infinity){
    let m={d:.5,t:t0},t=t0;
    for(;;){
      let cerca=.5;for(const r of revisar(this,t,{quien:ids,tope:.22})){cerca=Math.min(cerca,r.d);const k=antes.get(nombre(r));if(k!==undefined&&r.d>k-.006)continue;if(r.d<m.d)m={...r,t};}
      if(t>=t1||m.d<basta)break;t=Math.min(t1,t+clamp(cerca/2.2,1/18,1/6));
    }
    // Afina alrededor de lo peor: un roce corto puede caer entre dos muestras.
    if(m.d<0)for(const dt of [-1/36,1/36,-1/72,1/72]){const s=m.t+dt;if(s<t0||s>t1)continue;for(const r of revisar(this,s,{quien:ids,tope:.05})){const k=antes.get(nombre(r));if(k!==undefined&&r.d>k-.006)continue;if(r.d<m.d)m={...r,t:s};}}
    return m;
  },
  /** Otras formas de plantear la acción, según qué choca y en qué momento. */
  otras(a,x,m,lleva){
    if(m.pa?.startsWith('lleva')||m.pb==='agarre'||lleva&&x.hace==='dejar'&&m.b===lleva)return [...(x.hace==='dejar'?[['subiéndolo menos',{sube:.55,arco:.08}],['desde más lejos, por encima del borde',{sube:0,lejos:.10,arco:.14}],['desde más lejos, por encima del borde',{sube:0,lejos:.18,arco:.18}],['desde más lejos, por encima del borde',{sube:.4,lejos:.26,arco:.16}]]:[]),...[.06,.12,.2].map(k=>['levantándolo más antes de pasar',{arco:k}])];
    const o=[],h=x.hace,q=m.a===a.id?m.pa:m.pb,brazo=/^(brazo|antebrazo|mano)/.test(q),pasea=LADOS.some(l=>[-.2,0,.2].some(d=>a.pies[l].en(m.t+d).aire)),sentado=a.silla&&h!=='sentarse',libre=!sentado&&x.paso!==false;
    if(libre&&(pasea||h==='girar')&&ANDA.includes(h))o.push(['dejando más espacio al pasar',{amplio:1}],['dejando algo más de espacio al pasar',{amplio:.45}],['con pasos más cortos',{corto:1}],['con más espacio y pasos más cortos',{amplio:1,corto:1}]);
    if((h==='tomar'||h==='levantar'&&UTILERIA[this.objetos[x.que]?.tipo])&&!x.mano)for(const l of a.rig.topologia.brazos)if(!brazo||!q.endsWith(l))o.push([`con la mano ${LADO[l]}`,{mano:l}]);
    if(h==='sentarse'&&x.manos===undefined){for(const amplio of [0,1,.45])o.push([amplio?'con más espacio y las manos antes en los muslos':'llevando antes las manos a los muslos',{manos:.22,amplio}]);for(const amplio of [0,.45,1])for(const k of [.35,.6])o.push(['acercándose por delante del asiento',{porDelante:k,manos:.22,amplio}]);}
    // Empujando o arrastrando: plantarse algo más atrás o avanzar con pasos más cortos, para que pies y muslos no se adelanten al mueble.
    if(libre&&(h==='empujar'||h==='arrastrar'))o.push(['plantándose un poco más atrás',{lejos:.05}],['con pasos más cortos',{corto:1}],['plantándose más atrás y con pasos más cortos',{lejos:.08,corto:1}],['recortando la zancada a lo que alcanzan las piernas',{zanCap:1}],['recortando la zancada y con pasos más cortos',{zanCap:1,corto:1}]);
    // Entregando a alguien mucho más bajo, la caja llega a su cara antes del encuentro: quedar algo más lejos estira los brazos y la aparta.
    if(h==='entregar')o.push(['encontrándose un poco más lejos',{lejos:.08}],['encontrándose más lejos',{lejos:.16}]);
    // De mano a mano: los siguientes mejores encuentros alrededor de quien recibe.
    if(h==='entregar'&&!lleva){for(let i=1;i<=6;i++)o.push(['ofreciéndolo desde otro sitio',{encuentro:i}]);
      // Quien da camina hasta su sitio: como al andar, puede separarse antes de los muebles y pasar con más holgura.
      if(x.paso!==false&&!a.silla)for(let i=0;i<=3;i++)for(const amplio of [1,.45])o.push([i?'ofreciéndolo desde otro sitio, con más espacio al pasar':'dejando más espacio al pasar',{amplio,encuentro:i}]);}
    if(h==='inclinarse'&&x.cuanto!==0)for(const k of [.7,.45])o.push(['inclinándose menos',{cuanto:(x.cuanto??.24)*k}]);
    if(libre&&DE_SITIO.includes(h)){if(h!=='acercarse')for(const k of [.04,.08,.13])o.push(['un poco más lejos',{lejos:k}]);for(const g of [.5,-.5])o.push([`llegando más por su ${g>0?'izquierda':'derecha'}`,{desde:g}]);}
    if(libre&&EN_PIE.includes(h)&&!a.silla)o.push(['dando antes un paso atrás',{aparta:[0,-.14]}],['dando antes un paso atrás',{aparta:[0,-.24]}],...[.16,-.16].map(g=>[`con un paso a su ${g>0?'izquierda':'derecha'}`,{aparta:[g,0]}]));
    return o;
  },
  /**
   * Alcance desde el asiento, como lo haría una persona: si sentado no llega (ya se inclina y gira el tronco), acerca la
   * silla a la mesa y lo vuelve a intentar; si aun así no llega, se levanta, lo hace de pie y vuelve a sentarse. Cada paso
   * es una acción normal, ensayada con sus choques; si ninguna sirve, dice qué se probó. `sentado: 'quieto'` lo desactiva.
   */
  ensayar(a,x,t){
    if(!a.silla||!ALCANCE_SENTADO.includes(x.hace)||x.sentado==='quieto')return this.ensayarUna(a,x,t);
    const volver=this.foto();let falla;
    try{return this.ensayarUna(a,x,t);}catch(e){if(!(e instanceof ErrorPlan)||e.codigo!=='fuera-de-alcance')throw e;falla=e;volver();}
    const silla=this.asientoDe(a),probado=[];
    if(silla&&!silla.fijo&&silla.ocupantes.length<2){
      // La mesa a la que se arrima: sobre la que deja, la que sostiene lo que coge, o la más cercana a la silla.
      const ps=this.pose(silla,t).p,mesas=Object.values(this.objetos).filter(o=>o.tipo==='mesa'),cerca=mesas.sort((m,n)=>{const p=this.pose(m,t).p,q=this.pose(n,t).p;return Math.hypot(p[0]-ps[0],p[2]-ps[2])-Math.hypot(q[0]-ps[0],q[2]-ps[2]);})[0];
      const mesa=x.sobre??cerca?.id;
      try{if(!mesa)throw new ErrorPlan('sin-mesa','no hay mesa a la que acercarse');const t1=this.ensayarUna(a,{hace:'acercarse',a:mesa},t),fin=this.ensayarUna(a,x,t1+.05);
        this.eventos.push({t,tipo:'corrige',actor:a.id,hace:x.hace,como:'acercando la silla para alcanzarlo'});return fin;}
      catch(e){if(!(e instanceof ErrorPlan))throw e;volver();probado.push(`acercar la silla (${e.message})`);}
    }
    if(silla){
      try{const t1=this.ensayarUna(a,{hace:'pararse'},t),t2=this.ensayarUna(a,x,t1+.05),fin=this.ensayarUna(a,{hace:'sentarse',en:silla.id},t2+.05);
        this.eventos.push({t,tipo:'corrige',actor:a.id,hace:x.hace,como:'levantándose para alcanzarlo y volviendo a sentarse'});return fin;}
      catch(e){if(!(e instanceof ErrorPlan))throw e;volver();probado.push(`levantarse para alcanzarlo (${e.message})`);}
    }
    throw new ErrorPlan(falla.codigo,`${falla.message}${probado.length?`. Se probó: ${probado.join(', ')}.`:''}`,{...falla.datos,probado});
  },
  /** Ejecuta la acción y la deja en la primera manera limpia; si ninguna lo es, explica el choque. */
  ensayarUna(a,x,t){
    const hacer=q=>{let t1=t;this.desde=q.desde??0;this.lejos=q.lejos??0;this.arco=q.arco??0;this.sube=q.sube;this.amplio=q.amplio??0;this.corto=q.corto??0;this.zanCap=q.zanCap??0;try{if(q.aparta)t1=this.apartarse(a,t,q.aparta);return this[x.hace](a,q,t1);}finally{this.desde=this.lejos=this.arco=this.corto=this.zanCap=0;this.sube=undefined;this.amplio=0;}};
    if(this.escena.choques===false)return hacer(x);
    const volver=this.foto(),lleva=a.sostiene?.id,ids=[a.id,...(typeof x.a==='string'&&x.hace==='entregar'?[x.a]:[])],antes=new Map(revisar(this,t,{quien:ids,tope:0}).map(r=>[nombre(r),r.d]));
    const manos=()=>ids.flatMap(i=>Object.values(this.actores[i].contactos).flat()),ya=new Map(manos().map(c=>[c,c.t2]));
    // El contacto nuevo elige cómo llega; el que se suelta, cómo se retira; y el que sigue puede girar el codo sin soltarse.
    // `alto`: el codo por encima de la línea hombro-muñeca, para entrar por encima de algo.
    const llevar=(c,v,l)=>{
      if(!ya.has(c)){c.previo0??=c.previo;Object.assign(c,{codo:v.codo??0,rodeo:v.rodeo??null,retira:v.rodeo??null,previo:c.previo0*(v.llega??1),polo:v.alto&&l?[signo(l)*.35,.85,-.3]:undefined});}
      else if(ya.get(c)===Infinity){if(c.t2<Infinity)c.retira=v.rodeo??null;else if(v.rodeo)return false;const z=viras.get(c)??{n:0,fin:0};c.vira??=new Canal(0);c.vira.pasos.length=z.n;c.vira.fin=z.fin;if(v.codo)c.vira.ir(t,.55,z.fin+v.codo);}
      else return false;return true;};
    const viras=new Map(manos().filter(c=>c.vira).map(c=>[c,{n:c.vira.pasos.length,fin:c.vira.fin}]));
    const recoge=(l,k,s,queda)=>{a.cuelga[l].ir(s-.75,.5,k);if(!queda)a.cuelga[l].ir(s+.25,.55,0);};
    let fin=hacer(x);
    // Lo que pasa antes del segundo cero no se ve: ahí solo cuenta cómo queda la postura.
    // Se mira también cómo queda después, ya asentado, por si no hace nada más.
    const medir=basta=>{const z=Math.max(fin,t+.2)+.35,r=this.peor(ids,Math.min(Math.max(t,0),z),z,antes,basta),q=this.peor(ids,z+1,z+1,antes);return q.d<r.d?q:r;};
    const m=medir();if(m.d>=-HOLGURA.corrige)return fin;
    const probado=[];let mejor={m,x};
    // Filtro: el candidato tiene que resolver ese momento antes de revisarle el recorrido entero.
    const vale=(r0,q,c)=>{const r=this.peor(ids,r0.t-.12,r0.t+.12,antes,-HOLGURA.corrige);if(r.d<-HOLGURA.corrige&&r.d<r0.d*.6)return false;const z=medir(mejor.m.d-.002);if(z.d>mejor.m.d+.002)mejor={m:z,x:q,...c};return z.d>=-HOLGURA.corrige;};
    const ajustes=(q,r0)=>{
      // La parte de quien actúa, esté a un lado u otro del choque.
      const pa=r0.a===a.id?r0.pa:r0.b===a.id?r0.pb:null,l=pa?/^(brazo|antebrazo|mano)-(izq|der)$/.exec(pa)?.[2]:null;if(!l)return null;
      if(a.contactos[l].some(c=>c.t0<r0.t&&r0.t<c.t3)){const L=a.contactos[l].filter(c=>c.t3>=r0.t);for(const c of CAMINOS){if(!L.filter(k=>llevar(k,c,l)).length)continue;if(vale(r0,q,{c,l}))return 'llevando el brazo por otro camino';}for(const k of L)llevar(k,{},l);probado.push('otros caminos del brazo');return null;}
      // El brazo que no participa se recoge hacia atrás o hacia delante.
      // Si el estorbo sigue ahí al terminar, el brazo se queda recogido hasta que vuelva a andar.
      for(const queda of [false,true])for(const k of [-.45,-.85,.4]){const v=this.foto();recoge(l,k,r0.t,queda);if(vale(r0,q,{l,k,s:r0.t,queda}))return 'recogiendo el brazo libre';v();}probado.push('recoger el brazo libre');return null;};
    let como=ajustes(x,m);
    if(!como)for(const [n,v] of this.otras(a,x,m,lleva)){
      volver();const q={...x,...v};probado.push(n);try{fin=hacer(q);}catch(e){if(!(e instanceof ErrorPlan))throw e;continue;}
      const r=medir();if(r.d>mejor.m.d+.002)mejor={m:r,x:q};
      if(r.d>=-HOLGURA.corrige||r.d>Math.min(m.d*.5,-.07)&&ajustes(q,r)){como=n;break;}
    }
    if(como){this.eventos.push({t,tipo:'corrige',actor:a.id,hace:x.hace,evita:nombre(m),hondo:+(-m.d).toFixed(3),como});return fin;}
    volver();const r=mejor.m,P=[...new Set(probado)];
    // «Intenta»: se acerca, mira, duda y lo deja; nunca lo atraviesa.
    if(r.d<-HOLGURA.rechaza&&x.siNoAlcanza==='intentar')return this.desistir(a,x,t,r,P);
    if(r.d<-HOLGURA.rechaza&&x.siChoca!=='avisar')throw new ErrorPlan('sin-ruta',`«${a.id}» no puede «${x.hace}${x.que?' '+x.que:''}» ${r.a===r.b?'sin atravesarse':r.pb==='agarre'?'sin soltarse':`sin atravesar «${r.b===a.id?r.a:r.b}»`}: ${r.pa.replace('-',' ')} ${r.pb==='agarre'?`queda a ${(r.d*-100).toFixed(0)} cm de «${r.b}»`:`entra ${(r.d*-100).toFixed(0)} cm en ${r.pb.replace('-',' ')}`}.${P.length?` Se probó: ${P.join(', ')}.`:''}`,{...r,actor:a.id,probado:P});
    fin=hacer(mejor.x);if(mejor.c)for(const k of a.contactos[mejor.l])llevar(k,mejor.c,mejor.l);else if(mejor.l)recoge(mejor.l,mejor.k,mejor.s,mejor.queda);
    this.avisos.push({codigo:'roce',t:r.t,actor:a.id,con:r.b===a.id?r.a:r.b,parte:r.pa,hondo:+(-r.d).toFixed(3)});return fin;
  },
  /** No hay manera natural de hacerlo: lo intenta con la mirada y el cuerpo, se da cuenta y desiste. */
  desistir(a,x,t,r,probado){
    const o=this.objeto(x.que??x.a),q=s=>this.pose(o,s).p,c=this.centroFin(a),p=q(t);let t1=t;
    // Se acerca solo si el acercamiento no le hace atravesar nada; si no, mira desde donde está.
    if(!a.silla&&Math.hypot(p[0]-c[0],p[2]-c[1])>a.rig.alcanceBrazo*1.8){const v=this.foto();try{t1=this.acercarse(a,{a:o.id},t);}catch(e){if(!(e instanceof ErrorPlan))throw e;}if(this.peor([a.id],t,t1+.5).d<-HOLGURA.corrige){v();t1=t;}}
    this.mirar(a,t1-.15,q,.42,{hasta:t1+2.6,nivel:1});
    // Se asoma un poco, solo si al asomarse no toca nada.
    for(const k of [.10,.05]){const v=this.foto();a.inclina.ir(t1+.05,.62,a.inclina.fin+k);a.inclina.ir(t1+1.55,.6,a.inclina.fin-k);if(this.peor([a.id],t1,t1+2.2).d>-HOLGURA.corrige)break;v();}
    this.expresar(a,t1+.35,'duda',.3,{hasta:t1+2.4,nivel:2});a.gestos.push({tipo:'niega',t:t1+1.0,d:1.25,f:.8});
    this.avisos.push({codigo:'sin-ruta',t:t1,actor:a.id,objeto:o.id,con:r.b===a.id?r.a:r.b,hondo:+(-r.d).toFixed(3),probado});this.eventos.push({t:t1+.8,tipo:'desiste',actor:a.id,objeto:o.id});
    return t1+2.6;
  },
  /** Un paso corto [hacia su izquierda, hacia delante], sin girar el cuerpo. */
  apartarse(a,t,[u,w]){const c=this.centroFin(a),y=a.yaw.fin,k=a.rig.estatura/1.6,co=Math.cos(y),si=Math.sin(y);return this.caminar(a,t,[c[0]+(co*u+si*w)*k,c[1]+(co*w-si*u)*k],y,{directo:true});}
};
