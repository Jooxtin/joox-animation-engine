// Utilería con una sola mano: tomar, sostener, beber, usar y dejar. El objeto conserva su postura
// (la taza no se vuelca, la pantalla mira a la cara) y la mano lo sigue, igual que con dos manos.
import {clamp,lerp,minjerk,add,sub,mul,mad,mix,norm,cross,rot,qInv,qMul,qBase,qEje,dot,angulo} from './vec.mjs';
import {signo,LADOS,resolverCuerpo} from './cuerpo.mjs';
import {poseMezcla} from './pistas.mjs';
import {agarreUnaMano,enMundo,ErrorPlan,UTILERIA,MUEBLES,INCLINA,reposoTelefono,cara} from './objetos.mjs';
import {piezas} from './choques.mjs';
import {frenteMax} from './tronco.mjs';
import {buscarPostura} from './plan.mjs'; // el plan mezcla estos métodos: la importación circular solo se usa en tiempo de ejecución
const frenteDe=y=>[Math.sin(y),0,Math.cos(y)],izqDe=y=>[Math.cos(y),0,-Math.sin(y)],U=[0,1,0];
const base=(X,Y,Z)=>qBase(X,Y,Z);
/** El agarre de una mano girado `ang` sobre la normal de la pantalla del teléfono: lo coge por otro canto o por un extremo.
 * `giro` lo recuerda para que, sostenido o al dejarlo, el teléfono gire igual y la mano siga en su sitio. */
const girarAgarre=(g,ang)=>{const k=qEje([0,0,1],ang);return {...g,p:rot(k,g.p),q:qMul(k,g.q),toque:rot(k,g.toque),giro:(g.giro??0)+ang};}; // la mano sigue llegando desde arriba (`normal` sin girar)
// Girar el teléfono al revés que el agarre deja la mano donde estaría con el agarre normal.
const giroDe=g=>g.giro?qEje([0,0,1],-g.giro):[0,0,0,1];
/** Distancia en planta del punto p [x, z] al segmento a–b. */
const distSegmento=(p,a,b)=>{const vx=b[0]-a[0],vz=b[1]-a[1],L=vx*vx+vz*vz||1,u=clamp(((p[0]-a[0])*vx+(p[1]-a[1])*vz)/L);return Math.hypot(p[0]-a[0]-vx*u,p[1]-a[1]-vz*u);};

export const deMano={
  /**
   * El hueco libre de un mueble más cercano a `en` [x, z] donde cabe `o`: dentro del tablero y lejos de lo que ya hay
   * apoyado encima (con margen para la mano que lo deja). Entre los huecos válidos prefiere el más cercano al sitio pedido
   * y, a igualdad, el más cercano a `cerca` (quien lo deja). Si `en` ya está libre lo devuelve tal cual.
   */
  huecoEnMueble(o,mueble,en,t,cerca=null){
    const k=this.pose(mueble,t),iq=qInv(k.q),tope=k.p[1]+mueble.medio[1],loc=w=>rot(iq,sub([w[0],k.p[1],w[1]],k.p)),mundo=l=>{const w=add(k.p,rot(k.q,[l[0],0,l[2]]));return [w[0],w[2]];};
    // Radio en planta: la mayor medida, porque un objeto tumbado (un teléfono) apoya su largo, no su alto. Entre objetos
    // queda sitio para meter la mano y el antebrazo: luego se coge cualquiera sin rozar el de al lado.
    const ro=Math.max(...o.medio),mano=.12,mx=mueble.medio[0]-ro-.02,mz=mueble.medio[2]-ro-.02;
    const otros=Object.values(this.objetos).filter(q=>q!==o&&q!==mueble&&q.tipo!=='mesa'&&q.tipo!=='asiento'&&q.tipo!=='sofa').map(q=>({q,p:this.pose(q,t).p})).filter(({q,p})=>{const l=loc([p[0],p[2]]);return p[1]>tope-.01&&p[1]<tope+Math.max(...q.medio)+.04&&Math.abs(l[0])<=mueble.medio[0]+.02&&Math.abs(l[2])<=mueble.medio[2]+.02;});
    if(!otros.length||mx<=0||mz<=0)return en;
    // Tampoco en el pasillo entre quien lo deja y lo que ya hay: luego el antebrazo pasaría por encima al ir a cogerlo.
    // El brazo sale del hombro, a un lado u otro del cuerpo: se mira el pasillo desde los dos.
    const lc=cerca?loc(cerca):null,pasillo=(l,m)=>{if(!lc||Math.hypot(m[0]-lc[0],m[2]-lc[2])<=Math.hypot(l[0]-lc[0],l[2]-lc[2]))return true;
      const dx=m[0]-lc[0],dz=m[2]-lc[2],L=Math.hypot(dx,dz)||1,h=.20,px=-dz/L*h,pz=dx/L*h;
      return [[lc[0],lc[2]],[lc[0]+px,lc[2]+pz],[lc[0]-px,lc[2]-pz]].every(c=>distSegmento([l[0],l[2]],c,[m[0],m[2]])>=ro+.09);};
    const libre=l=>Math.abs(l[0])<=mx&&Math.abs(l[2])<=mz&&otros.every(({q,p})=>{const m=loc([p[0],p[2]]);return Math.hypot(l[0]-m[0],l[2]-m[2])>=ro+Math.max(...q.medio)+mano&&pasillo(l,m);});
    const l0=loc(en);if(libre(l0))return en;
    let mejor=null;for(let rr=.03;rr<=Math.hypot(mueble.medio[0],mueble.medio[2])*2;rr+=.03)for(let i=0;i<24;i++){const ang=i/24*2*Math.PI,l=[l0[0]+Math.cos(ang)*rr,0,l0[2]+Math.sin(ang)*rr];
      if(!libre(l))continue;const c=rr+(lc?.35*Math.hypot(l[0]-lc[0],l[2]-lc[2]):0);if(!mejor||c<mejor.c)mejor={c,l};}
    return mejor?mundo(mejor.l):en;
  },
  /** Mano ocupada por un objeto de utilería, o null. */
  ocupada(a,l){return a.mano[l]?.id??null;},
  /** Cómo se sostiene cada objeto, en función del tiempo. */
  sostenMano(a,o,l,g){
    const r=a.rig,c=r.cuerpo,s=signo(l),altoCodo=r.alturaPie+r.largo.torso*(.53+.47*c.hombroAlto)-r.largo.humero,A=r.alcanceBrazo;
    if(o.tipo==='telefono')return t=>{
      // A la altura del pecho, por debajo de la barbilla: se lee bajando la vista y no tapa la cara.
      const f=frenteDe(a.yaw.en(t)),lat=mul(izqDe(a.yaw.en(t)),s),ojo=this.ojos(a,t),cara=add(ojo,mul(f,c.cabeza[2])),p=add(ojo,add(mul(f,c.pecho[1]+A*.56),add(mul(U,-c.cabeza[1]*1.02-o.medio[1]*1.15),mul(lat,A*.16)))),n=norm(sub(cara,p)),X=norm(cross(U,n)),q=qMul(base(X,cross(n,X),n),giroDe(g));
      // Con el tronco inclinado (al levantarse, al sentarse) el teléfono acompaña al pecho: gira con él sobre la cadera.
      const inc=a.inclina.en(t);if(Math.abs(inc)<1e-4)return {p,q};
      const S=this.sitio(a,t),cad=[S[0],r.alturaPie*a.alto.en(t),S[1]],k=qEje(izqDe(a.yaw.en(t)),inc),pi=add(cad,rot(k,sub(p,cad)));
      // Como la taza, sobre una mesa se sostiene por encima del tablero, no a través de él.
      for(const m of Object.values(this.objetos))if(m.tipo==='mesa'){const kk=this.pose(m,t),v=rot(qInv(kk.q),sub(pi,kk.p)),tope=kk.p[1]+m.medio[1],R=Math.max(...o.medio);if(Math.abs(v[0])<m.medio[0]+R&&Math.abs(v[2])<m.medio[2]+R&&pi[1]-R<tope+.015)pi[1]=tope+R+.015;}
      return {p:pi,q:qMul(k,q)};};
    // Taza: antebrazo al frente y un poco arriba, muñeca recta; el asa queda del lado de la mano.
    const mesas=Object.values(this.objetos).filter(m=>m.tipo==='mesa');
    return t=>{
      const y=a.yaw.en(t),f=frenteDe(y),lat=mul(izqDe(y),s),p=this.sitio(a,t),alto=a.alto.en(t),h=lerp(altoCodo*(.55+.45*alto/.998),altoCodo-r.alturaPie*(.998-alto),clamp(a.asiento.en(t)))+A*.04,d=norm(add(mul(f,Math.cos(.28)),mul(U,Math.sin(.28))));
      const w=add(add(add([p[0],h,p[1]],mul(lat,Math.max(c.hombros*.40,c.cintura[0]+c.brazo[1]*1.1-.01))),mul(d,r.largo.antebrazo*.98)),mul(f,Math.max(0,c.cintura[1]+.112-r.largo.antebrazo*.94))),be=.16,hacia=add(mul(f,Math.cos(be)),mul(lat,-Math.sin(be))),q=qMul(base(mul(U,-s),add(mul(lat,Math.cos(be)),mul(f,Math.sin(be))),hacia),qInv(g.q));
      // Sobre una mesa la taza se sostiene por encima del tablero, no a través de él.
      let pc=add(sub(w,rot(q,g.p)),[0,this.acento(a,t).mano,0]);for(const m of mesas){const k=this.pose(m,t),v=rot(qInv(k.q),sub(pc,k.p)),tope=k.p[1]+m.medio[1];if(Math.abs(v[0])<m.medio[0]+o.medio[0]&&Math.abs(v[2])<m.medio[2]+o.medio[0]&&pc[1]-o.medio[1]<tope+.015)pc[1]=tope+o.medio[1]+.015;}
      // Sentado a una mesa, si la taza quedaría por debajo del tablero (cuerpo pequeño o mesa alta) descansa en él, junto al
      // canto que tiene delante: sostenida más abajo quedaría escondida detrás del borde.
      const as=clamp((a.asiento.en(t)-.5)/.4);
      if(as>0)for(const m of mesas){const k=this.pose(m,t),tope=k.p[1]+m.medio[1];if(pc[1]-o.medio[1]>=tope)continue;
        const S=this.sitio(a,t),vS=rot(qInv(k.q),sub([S[0],tope,S[1]],k.p)),ax=Math.abs(vS[0])/m.medio[0]>Math.abs(vS[2])/m.medio[2]?0:2,lat=2-ax,sg=Math.sign(vS[ax])||1,dist=Math.abs(vS[ax])-m.medio[ax],v=rot(qInv(k.q),sub(pc,k.p)),lim=m.medio[ax]-o.medio[0]-.03;
        if(dist>.60||Math.abs(v[lat])>m.medio[lat]-o.medio[0]-.02||sg*v[ax]<=lim)continue;
        const v2=[...v];v2[ax]=sg*lim;const w2=add(k.p,rot(k.q,v2));pc=mix(pc,[w2[0],tope+o.medio[1]+.012,w2[2]],as*clamp((.60-dist)/.15));break;}
      return {p:pc,q};};
  },
  /** Toma con la mano que mejor llega. `mano` exige una; si no hay postura posible, lo dice. */
  tomar(a,x,t){
    const o=this.objeto(x.que),r=a.rig;
    if(!UTILERIA[o.tipo])throw new ErrorPlan('agarre-desconocido',`«${x.que}» no se toma con una mano; «levanta» usa las dos`);
    if(o.custodio)throw new ErrorPlan('objeto-ocupado',`«${x.que}» lo tiene «${o.custodio}»`);
    if(a.sostiene)throw new ErrorPlan('manos-ocupadas',`«${a.id}» lleva «${a.sostiene.id}» con las dos manos`);
    const libres=r.topologia.brazos.filter(l=>!a.mano[l]),pide=x.mano?[x.mano]:libres;
    if(x.mano&&!libres.includes(x.mano))throw new ErrorPlan('manos-ocupadas',`la mano ${x.mano==='izq'?'izquierda':'derecha'} de «${a.id}» ya lleva algo`);
    if(!pide.length)throw new ErrorPlan('manos-ocupadas',`«${a.id}» tiene las dos manos ocupadas`);
    const pose=this.pose(o,t),suelo=pose.p[1]-o.medio[1],sobre=Object.values(this.objetos).find(q=>q!==o&&MUEBLES.includes(q.tipo)&&Math.abs(this.pose(q,t).p[1]+q.medio[1]-suelo)<.03);
    if(a.silla)return this.tomarSentado(a,x,t,o,pide,pose,sobre);
    const borde=sobre?Math.max(0,sobre.medio[2]-o.medio[2]-.02):0;let m=null,sinSitio=null;
    for(const l of pide){
      const g=agarreUnaMano(r,o,l),W=enMundo(g,pose),Z=rot(W.q,[0,0,1]),recto=norm([Z[0],0,Z[2]]),c=this.centroFin(a),va=norm([pose.p[0]-c[0],0,pose.p[2]-c[1]]);
      // Al teléfono se llega de cara a la pantalla o, si ese lado no sirve, por el contrario con el agarre girado media
      // vuelta (un teléfono tumbado se coge desde cualquier lado); a la taza, con el antebrazo hacia el asa.
      // Cada giro del agarre sobre la normal de la pantalla gira igual el lado por el que se llega.
      const n=rot(pose.q,[0,0,-1]),nf=norm([n[0],0,n[2]]),zW=rot(pose.q,[0,0,1]);
      const caras=o.tipo==='telefono'?[0,Math.PI,Math.PI/2,-Math.PI/2].map(ang=>{const gg=ang?girarAgarre(g,ang):g,f=rot(qEje(norm(zW),ang),nf);return {f:norm([f[0],0,f[2]],nf),g:gg,W:enMundo(gg,pose)};}):[{f:null,g,W},{f:recto,g,W}];
      for(const cf of caras){const frente=cf.f,g=cf.g,W=cf.W;
        // Si con esta mano o desde este lado no hay sitio, se prueba la otra antes de rendirse. Al teléfono se llega por el lado
        // de su agarre aunque haya que rodear: desde otro, la muñeca no puede.
        const fr=o.tipo==='telefono'?frente:frente&&dot(frente,va)>-.2?frente:frente?va:null;
        // Separación del mueble medida hasta el canto por el que se llega (nunca menos que la de un objeto en el centro).
        const bordeF=sobre?(k=>Math.max(borde,k.medio-dot(sub(pose.p,this.pose(sobre,t).p),k.n)-o.medio[2]-.02))(cara(sobre,this.pose(sobre,t),fr?mul(fr,-1):mul(va,-1))):0;
        let s;try{s=this.puestoDeCarga(a,o,pose,{frente:fr,alto:suelo>r.alturaPie*.45,borde:bordeF,t,ignora:sobre?[sobre.id]:[],muebles:sobre?piezas(sobre,this.pose(sobre,t)):null,gr:()=>({g:{[l]:g},m:{[l]:{...W,peso:1}}}),
          valido:q=>{const b=q.B.P.brazos[l];return angulo(sub(b.muneca,b.codo),rot(W.q,[0,0,1]))<=1.30;}});}catch(e){if(!(e instanceof ErrorPlan))throw e;sinSitio??=e;continue;}
        // Cuanto más se tuerce la muñeca respecto al antebrazo, peor opción.
        // Primero lo viable (llega y la muñeca puede); entre lo viable, el agarre girado solo si el normal no sirve.
        const b=s.B.P.brazos[l],muneca=angulo(sub(b.muneca,b.codo),rot(W.q,[0,0,1])),viable=s.B.falta<=.008&&muneca<=1.30,cuesta=s.k+Math.max(0,muneca-.85)*7+Math.abs(g.giro??0)*20;
        if(!m||viable&&!m.viable||viable===m.viable&&cuesta<m.cuesta)m={...s,l,g:g,cuesta,muneca,viable};
      }
    }
    if(!m)throw sinSitio;
    const {S,B,l,g}=m;
    if(B.falta>.008||m.muneca>1.30){
      const datos={actor:a.id,objeto:o.id,falta:+B.falta.toFixed(3)};
      throw new ErrorPlan('fuera-de-alcance',B.falta>.008?`«${a.id}» no llega a «${o.id}»: le faltan ${(B.falta*100).toFixed(0)} cm`:`«${a.id}» no puede sujetar «${o.id}» desde ahí${x.mano?' con esa mano':''}: su lado de agarre queda del otro lado`,datos);
    }
    this.mirar(a,t-.05,q=>this.pose(o,q).p);
    if(!S.quieto)t=this.caminar(a,t,S.c,S.yaw,{ancho:1.1});
    const dB=.60,tc=t+dB,tl=tc+.10,dL=.78;
    a.alto.ir(t,dB,B.alto);a.inclina.ir(t-.02,dB*.96,B.inclina);
    this.contacto(a,l,o,g,t+dB*.22,tc,Infinity,Infinity);
    this.mover(o,tl,dL,this.sostenMano(a,o,l,g),{forma:minjerk});
    a.alto.ir(tl-.04,dL,.995);a.inclina.ir(tl+.04,dL,0);
    a.cargas.push({o,t0:tl-.06,t1:tl+.10,t2:Infinity,t3:Infinity,mano:l});a.mano[l]={id:o.id,g};o.custodio=a.id;
    this.expresar(a,tc-.05,'atencion');this.expresar(a,tl+dL*.7,'neutral',.4);this.mirar(a,tl+dL*.5,null,.5);
    this.eventos.push({t:tc,tipo:'contacto',actor:a.id,objeto:o.id,mano:l},{t:tl,tipo:'despegue',actor:a.id,objeto:o.id,mano:l});
    return tl+dL+.10;
  },
  /** Sentado no se levanta ni da pasos: inclina y gira el tronco lo justo. Si no llega, dice cuánto le falta desde el asiento. */
  tomarSentado(a,x,t,o,pide,pose,sobre){
    const r=a.rig,muebles=sobre?piezas(sobre,this.pose(sobre,t)):null;let m=null;
    for(const l of pide){
      // Sobre una mesa, el codo se abre hacia fuera y algo arriba: así ni él ni el antebrazo bajan al canto ni cruzan el pecho.
      const g=agarreUnaMano(r,o,l),W=enMundo(g,pose),polo=sobre?[signo(l)*.85,.25,-.35]:undefined,B=this.alcanceSentado(a,{[l]:{...W,peso:1,...(polo&&{polo})}},{mira:pose.p,muebles,objeto:{pose,medio:o.medio},hacia:pose.p});
      const b=B.P.brazos[l],muneca=angulo(sub(b.muneca,b.codo),rot(W.q,[0,0,1])),cuesta=B.c+Math.max(0,muneca-.85)*7;if(!m||cuesta<m.cuesta)m={B,l,g,cuesta,muneca,polo};
    }
    const {B,l,g,polo}=m;
    if(B.falta>.008||m.muneca>1.30)throw new ErrorPlan('fuera-de-alcance',B.falta>.008?`«${a.id}» no llega a «${o.id}» desde su asiento: le faltan ${(B.falta*100).toFixed(0)} cm`:`«${a.id}» no puede sujetar «${o.id}» desde su asiento${x.mano?' con esa mano':''}: su lado de agarre queda del otro lado`,{actor:a.id,objeto:o.id,falta:+B.falta.toFixed(3),sentado:true});
    this.mirar(a,t-.05,q=>this.pose(o,q).p);
    const dB=.64,tc=t+dB,tl=tc+.10,dL=.80,i0=a.inclina.fin,g0=a.giro.fin,sosten=this.sostenMano(a,o,l,g);
    // Desde el regazo la mano queda por debajo del tablero: primero sube por encima del canto y desde ahí baja a la taza.
    const tope=sobre?this.pose(sobre,t).p[1]+sobre.medio[1]:-Infinity,W=enMundo(g,pose),h0=resolverCuerpo(r,this.entrada(a,t).e).brazos[l].muneca[1];
    a.inclina.ir(t-.02,dB*.96,B.inclina);a.giro.ir(t,dB,B.giro??0);
    const sobreCanto=sobre&&h0<tope+.03;if(sobreCanto)this.pasoSobre(a,l,W,sobre,[t+dB*.04,t+dB*.42,tc-.08,tc],{...(polo&&{polo})});
    this.contacto(a,l,o,g,t+dB*(sobreCanto?.34:.22),tc,Infinity,Infinity,{...(polo&&{polo})});
    this.mover(o,tl,dL,sosten,{forma:minjerk,arco:Math.max(0,tope+o.medio[1]+.025-(pose.p[1]+sosten(tl+dL).p[1])/2)});
    a.inclina.ir(tl+.04,dL,i0);a.giro.ir(tl+.04,dL,g0);
    a.cargas.push({o,t0:tl-.06,t1:tl+.10,t2:Infinity,t3:Infinity,mano:l});a.mano[l]={id:o.id,g};o.custodio=a.id;
    this.expresar(a,tc-.05,'atencion');this.expresar(a,tl+dL*.7,'neutral',.4);this.mirar(a,tl+dL*.5,null,.5);
    this.eventos.push({t:tc,tipo:'contacto',actor:a.id,objeto:o.id,mano:l},{t:tl,tipo:'despegue',actor:a.id,objeto:o.id,mano:l});
    return tl+dL+.10;
  },
  /**
   * Punto de paso por encima de un canto: la mano sube sobre el borde antes de avanzar o de volver al regazo. Es un apoyo
   * breve que se funde con lo que venga detrás, así el camino rodea el tablero en lugar de atravesarlo.
   */
  pasoSobre(a,l,W,mueble,[t0,t1,t2,t3],extra={},{atras=.03,alto=.10}={}){
    // Encima del canto del lado de quien está sentado: subir queda entero antes del borde y bajar, entero sobre el tablero.
    const k=this.pose(mueble,t0),S=this.sillaEn(a,t0)??{x:W.p[0],z:W.p[2]},n0=norm([S.x-k.p[0],0,S.z-k.p[2]]),f=cara(mueble,k,n0),tope=k.p[1]+mueble.medio[1],e=f.medio-dot(sub(W.p,k.p),f.n)+atras;
    const p=[W.p[0]+f.n[0]*e,tope+alto,W.p[2]+f.n[2]*e];a.contactos[l].push({fijo:{p,q:W.q,normal:[0,1,0]},g:{cierre:.25,pulgar:.2},t0,t1,t2,t3,previo:0,gesto:true,...extra});
  },
  /**
   * Entrega de mano a mano de algo que se lleva con una mano (un teléfono, una taza), a alguien de pie o sentado. El
   * encuentro queda delante del pecho de quien recibe, a una distancia y altura que ambos alcanzan. Quien da se acerca
   * de cara (por otro lado si el suyo está ocupado) y lo ofrece; quien recibe estira la mano libre (sentado, inclinando y
   * girando el tronco), lo toma y lo lleva a su sujeción; la primera mano suelta solo cuando la otra ya lo tiene.
   */
  entregarUnaMano(a,x,t,b){
    const l=this.manoCon(a,x.que),o=this.objeto(a.mano[l].id),gA=a.mano[l].g,ra=a.rig,rb=b.rig;
    const libres=rb.topologia.brazos.filter(k=>!b.mano[k]);if(!libres.length)throw new ErrorPlan('manos-ocupadas',`«${b.id}» tiene las dos manos ocupadas`);
    const cb=b.silla?[b.silla.x,b.silla.z]:this.centroFin(b),ca=a.silla?[a.silla.x,a.silla.z]:this.centroFin(a),u=norm([ca[0]-cb[0],0,ca[1]-cb[1]],frenteDe(b.yaw.fin)),ojo=this.ojos(b,t)[1],q0=this.pose(o,t).q;
    const fr=Math.max(rb.cuerpo.pecho[1],rb.cuerpo.cintura[1],frenteMax(rb))+o.medio[0]+.06;
    const mesas=Object.values(this.objetos).filter(k=>k.tipo==='mesa'),encima=E=>{for(const me of mesas){const kk=this.pose(me,t),v=rot(qInv(kk.q),sub(E,kk.p)),tope=kk.p[1]+me.medio[1];if(Math.abs(v[0])<me.medio[0]+.08&&Math.abs(v[2])<me.medio[2]+.08&&E[1]-o.medio[1]<tope+.04)E[1]=tope+o.medio[1]+.04;}return E;};
    // Quien recibe usa la mano del lado por donde llega quien da (así los brazos no se cruzan); la otra, solo si esa no llega.
    const izqB=izqDe(b.yaw.fin),fB=frenteDe(b.yaw.fin);
    // Quien recibe agarra por otro canto o extremo que quien da (con el teléfono, girando su agarre): las dos manos no se pisan.
    const giros=o.tipo==='telefono'?[0,Math.PI,Math.PI/2,-Math.PI/2]:[0];
    const recibe=(E,P,orden)=>{let m=null;const mA=enMundo(gA,P).p;for(const k of orden)for(const ang of giros){const g0=agarreUnaMano(rb,o,k),g=ang?girarAgarre(g0,ang):g0,W={...enMundo(g,P),peso:1};
        if(Math.hypot(W.p[0]-mA[0],W.p[1]-mA[1],W.p[2]-mA[2])<rb.largo.mano*.75)continue;
        const B=b.silla?this.alcanceSentado(b,{[k]:W},{mira:E,hacia:E}):buscarPostura(rb,b.yaw.fin,this.pies(b),{manos:{[k]:W},mira:E,estirado:.955,objeto:{pose:P,medio:o.medio}});
        if(!m||m.B.falta>.008&&B.falta<m.B.falta)m={k,g,B};}return m??{B:{falta:Infinity}};};
    // Encuentro: varias distancias a quien recibe y alturas desde el pecho hacia abajo; se queda el menos costoso que ambos alcanzan.
    const cand=[];
    // Alrededor de quien recibe, hacia quien da y girando a ambos lados: los muebles pueden ocupar la línea recta.
    for(const gi of [0,.45,-.45,.9,-.9,1.35,-1.35]){const w=rot(qEje([0,1,0],gi),u);if(dot(w,fB)<-.35)continue;
    // Quien recibe usa la mano del lado por donde llega quien da (así los brazos no se cruzan); la otra, solo si esa no llega.
    const lado=dot(w,izqB)>=0?'izq':'der',orden=[...libres].sort((p,q)=>(q===lado)-(p===lado));
    for(const dd of [.10,.18,.04,.26])for(const dh of [.30,.40,.22]){
      // Algo desplazado hacia la mano que recibe; `lejos` (las alternativas del ensayo) separa más el encuentro.
      const D=fr+dd+(this.lejos??0),sl=signo(orden[0])*.07,E=encima([cb[0]+w[0]*D+izqB[0]*sl,ojo-dh,cb[1]+w[2]*D+izqB[2]*sl]),P={p:E,q:q0},R=recibe(E,P,orden);if(R.B.falta>.008)continue;
      let G;if(a.silla){const B=this.alcanceSentado(a,{[l]:{...enMundo(gA,P),peso:1}},{mira:E,hacia:E});if(B.falta>.008)continue;G={B,S:null};}
      // Quien da lo ofrece con el brazo a medio extender: más separado del objeto que al cogerlo de una mesa.
      else{try{G=this.puestoDeCarga(a,o,P,{frente:mul(w,-1),borde:ra.alcanceBrazo*.30,t,ignora:[],gr:()=>({g:{[l]:gA},m:{[l]:{...enMundo(gA,P),peso:1}}})});}catch(e){if(!(e instanceof ErrorPlan))throw e;continue;}if(G.B.falta>.008)continue;}
      // Entre los que ambos alcanzan, el que deja a quien da más lejos de los muebles (sus muslos no rozan patas ni cantos).
      // Quien da no se planta encima de quien recibe: el brazo que se estira hacia el objeto le entraría en el cuerpo.
      // Tampoco con el torso sobre el recorrido de ese brazo, del hombro de quien recibe hasta el objeto (en planta).
      const sep=G.S?Math.hypot(G.S.c[0]-cb[0],G.S.c[1]-cb[1]):Infinity,linea=G.S?distSegmento(G.S.c,cb,[E[0],E[2]]):Infinity;
      const cerca=Math.max(0,(ra.cuerpo.hombros+rb.cuerpo.hombros)*.5+rb.largo.antebrazo*.6-sep)+Math.max(0,ra.cuerpo.hombros*.5+rb.cuerpo.brazo[1]+.06-linea)*3;
      const k=R.B.c+(G.k??G.B.c)+Math.abs(gi)*.4+cerca*40+(G.S?this.invade(a,G.S.c,t,[o.id])*60+this.debajo(Object.values(this.stance(ra,G.S.c,G.S.yaw)),t)*40+Math.hypot(G.S.c[0]-ca[0],G.S.c[1]-ca[1])*.5:0);
      cand.push({E,P,R,G,k});
    }}
    // El ensayo de choques puede pedir el siguiente mejor encuentro (`encuentro`), si el primero roza algo.
    cand.sort((p,q)=>p.k-q.k);const mejor=cand[x.encuentro??0];
    if(!mejor)throw new ErrorPlan('fuera-de-alcance',cand.length?`«${a.id}» no tiene otro sitio desde donde pasar «${o.id}» a «${b.id}»`:`«${a.id}» y «${b.id}» no encuentran dónde pasarse «${o.id}» de mano a mano`);
    const {P,R,G}=mejor,m=R.k,gB=R.g;
    this.mirar(a,t-.1,s=>this.ojos(b,s));this.mirar(b,t,s=>this.pose(o,s).p);
    const ia=a.inclina.fin,ga=a.giro.fin,ib=b.inclina.fin,gb=b.giro.fin;
    // Pegado a un mueble (donde cogió el objeto), primero se separa un paso sin girar, y desde ahí va.
    if(!a.silla&&G.S&&!G.S.quieto){const h=this.hueco(a,t,[b.id]);if(h)t=this.caminar(a,t,h,a.yaw.fin,{directo:true,minimo:.02,ignora:[b.id]});t=this.caminar(a,t,G.S.c,G.S.yaw,{ancho:1.1});}
    const d1=.78,tc=t+d1+.04,tl=tc+.16,d2=.80;
    if(a.silla){a.inclina.ir(t,d1,G.B.inclina);a.giro.ir(t,d1,G.B.giro??0);}else{a.alto.ir(t,d1,G.B.alto);a.inclina.ir(t-.02,d1*.96,G.B.inclina);}
    this.mover(o,t,d1,()=>P,{forma:minjerk});
    // Quien recibe empieza a estirarse cuando ve venir el objeto.
    const tr=t+d1*.30;if(b.silla){b.inclina.ir(tr,d1*.75,R.B.inclina);b.giro.ir(tr,d1*.75,R.B.giro??0);}else{b.alto.ir(tr,d1*.75,R.B.alto);b.inclina.ir(tr,d1*.75,R.B.inclina);}
    this.contacto(b,m,o,gB,t+d1*.40,tc,Infinity,Infinity);
    // Quien da se endereza al soltar y la mano baja después, más despacio: inclinado, dejarla caer la mete en lo que haya delante.
    const k=a.cargas.findLast(z=>z.o===o);k.t2=tl-.06;k.t3=tl+.10;this.soltarMano(a,o,l,tl+.12,.62);a.mano[l]=null;
    b.cargas.push({o,t0:tl-.06,t1:tl+.10,t2:Infinity,t3:Infinity,mano:m});b.mano[m]={id:o.id,g:gB};o.custodio=b.id;
    this.mover(o,tl,d2,this.sostenMano(b,o,m,gB),{forma:minjerk});
    if(b.silla){b.inclina.ir(tl+.06,d2,ib);b.giro.ir(tl+.06,d2,gb);}else{b.alto.ir(tl+.04,d2,.995);b.inclina.ir(tl+.06,d2,0);}
    if(a.silla){a.inclina.ir(tl+.04,.60,ia);a.giro.ir(tl+.06,.70,ga);}else{a.alto.ir(tl+.02,.56,.998);a.inclina.ir(tl,.52,0);}
    this.expresar(b,tc-.1,'atencion');this.mirar(b,tl+d2*.6,null,.5);this.mirar(a,tl+.3,s=>this.ojos(b,s));
    this.eventos.push({t:tc,tipo:'contacto',actor:b.id,objeto:o.id,mano:m},{t:tl,tipo:'suelta',actor:a.id,objeto:o.id,mano:l});
    // Como en la entrega a dos manos: el turno del receptor empieza cuando ya tiene el objeto, no durante el traspaso.
    const fin=tl+d2+.10;b.libre=Math.max(b.libre,fin);return fin;
  },
  /** Deja lo que lleva en una mano sobre una superficie. La mano no suelta hasta que el objeto apoya. */
  soltarEn(a,x,t){
    const r=a.rig,quien=r.topologia.brazos.filter(l=>a.mano[l]&&(!x.que||a.mano[l].id===x.que)&&(!x.mano||x.mano===l));
    if(!quien.length)throw new ErrorPlan('sin-objeto',`«${a.id}» no sostiene ${x.que?`«${x.que}»`:'nada'} con una mano`);
    const l=quien[0],o=this.objeto(a.mano[l].id),g=a.mano[l].g;let en=x.en,mueble=null,h=0;
    if(x.sobre){mueble=this.objeto(x.sobre);const p=this.pose(mueble,t);h=p.p[1]+mueble.medio[1];
      // Sin sitio explícito queda cerca del borde de quien lo deja: no hay que inclinarse sobre el mueble.
      if(!en&&a.silla){ // sentado: delante de sí, cerca del borde, del lado de la mano que lo lleva
        const S=a.silla,iq=qInv(p.q),loc=rot(iq,sub([S.x+frenteDe(a.yaw.fin)[0]*.25+izqDe(a.yaw.fin)[0]*signo(l)*.12,p.p[1],S.z+frenteDe(a.yaw.fin)[2]*.25+izqDe(a.yaw.fin)[2]*signo(l)*.12],p.p)),mx=Math.max(0,mueble.medio[0]-o.medio[0]-.05),mz=Math.max(0,mueble.medio[2]-o.medio[2]-.05);
        en=(w=>[w[0],w[2]])(add(p.p,rot(p.q,[clamp(loc[0],-mx,mx),0,clamp(loc[2],-mz,mz)])));}
      if(!en){const c=this.centroFin(a),v=norm([p.p[0]-c[0],0,p.p[2]-c[1]],frenteDe(a.yaw.fin)),k=cara(mueble,p,mul(v,-1)),d=Math.max(0,k.medio-.13);en=[p.p[0]+k.n[0]*d,p.p[2]+k.n[2]*d];}
      // Sin sitio pedido, el hueco libre más cercano: no encima de lo que ya hay en el mueble.
      if(!x.en)en=this.huecoEnMueble(o,mueble,en,t,a.silla?[a.silla.x,a.silla.z]:this.centroFin(a));}
    if(!en){const c=this.centroFin(a),f=frenteDe(a.yaw.fin);en=[c[0]+f[0]*.35,c[1]+f[2]*.35];}
    // La pose final conserva la orientación con que la mano la lleva, girada hacia quien deja.
    const c0=this.centroFin(a),v=norm([en[0]-c0[0],0,en[1]-c0[1]],frenteDe(a.yaw.fin));let fr=v;
    if(mueble){const k=this.pose(mueble,t),n=norm([k.p[0]-c0[0],0,k.p[2]-c0[1]],v);fr=n;}
    const yaw=Math.atan2(fr[0],fr[2]),gi=qInv(g.q),muestra=o.tipo==='telefono'?null:qMul(base(mul(U,-signo(l)),mul(izqDe(yaw),signo(l)),fr),gi);
    const q=o.tipo==='telefono'?qMul(qMul(qEje([0,1,0],yaw+Math.PI),qEje([1,0,0],-INCLINA)),giroDe(g)):muestra,fin={p:[en[0],h+(o.tipo==='telefono'?reposoTelefono(o.medio.map(v=>v*2)):o.medio[1]),en[1]],q};
    const muebles=mueble?piezas(mueble,this.pose(mueble,t)):null;let B,i0,g0,arcoSentado=0;
    if(a.silla){ // sentado: inclina y gira el tronco; no se levanta
      const polo=a.contactos[l].findLast(c=>c.o===o)?.polo;B=this.alcanceSentado(a,{[l]:{...enMundo(g,fin),peso:1,...(polo&&{polo})}},{mira:fin.p,muebles,objeto:{pose:fin,medio:o.medio},hacia:fin.p});
      if(B.falta>.008)throw new ErrorPlan('fuera-de-alcance',`«${a.id}» no puede dejar «${o.id}» ahí desde su asiento: le faltan ${(B.falta*100).toFixed(0)} cm`,{falta:B.falta,sentado:true});
      this.mirar(a,t-.05,()=>fin.p);i0=a.inclina.fin;g0=a.giro.fin;a.inclina.ir(t-.06,.76,B.inclina);a.giro.ir(t,.76,B.giro??0);
      // Por encima del canto: la taza en arco y, al soltarla, la mano vuelve al regazo rodeando el borde.
      if(mueble)arcoSentado=Math.max(0,h+o.medio[1]+.025-(this.pose(o,t).p[1]+fin.p[1])/2);
    }else{
      // Como al coger de un mueble, se planta fuera de su canto: el objeto puede quedar lejos del borde, y pegado al canto
      // la mano acabaría delante del vientre con el antebrazo cruzado sobre el cuerpo.
      const borde=mueble?(k=>Math.max(0,k.medio-dot(sub(fin.p,this.pose(mueble,t).p),k.n)-o.medio[2]))(cara(mueble,this.pose(mueble,t),mul(fr,-1))):0;
      const s=this.puestoDeCarga(a,o,fin,{frente:fr,alto:h>r.alturaPie*.45,borde,t,ignora:mueble?[mueble.id]:[],muebles,gr:()=>({g:{[l]:g},m:{[l]:{...enMundo(g,fin),peso:1}}})});B=s.B;
      if(B.falta>.008)throw new ErrorPlan('fuera-de-alcance',`«${a.id}» no puede dejar «${o.id}» ahí: le faltan ${(B.falta*100).toFixed(0)} cm`,{falta:B.falta});
      this.mirar(a,t-.05,()=>fin.p);if(!s.S.quieto)t=this.caminar(a,t,s.S.c,s.S.yaw,{ancho:1.1});
    }
    const d=.78,ta=t+d;if(!a.silla){a.alto.ir(t,d,B.alto);a.inclina.ir(t-d*.08,d*.97,B.inclina);}
    this.mover(o,t+.05,d-.05,()=>fin,{forma:minjerk,arco:arcoSentado});
    const k=a.cargas.findLast(q=>q.o===o);k.t2=ta-.06;k.t3=ta+.10;
    const ts=ta+.18;this.soltarMano(a,o,l,ts,.46);if(a.silla){if(mueble)this.pasoSobre(a,l,enMundo(g,fin),mueble,[ts-.02,ts+.24,ts+.50,ts+.86]);a.inclina.ir(ts+.02,.74,i0);a.giro.ir(ts+.02,.74,g0);}else{a.alto.ir(ts+.06,.72,.998);a.inclina.ir(ts+.02,.74,0);}
    this.mirar(a,ts+.3,null,.5);o.custodio=null;a.mano[l]=null;this.eventos.push({t:ta,tipo:'apoyo',actor:a.id,objeto:o.id,mano:l},{t:ts,tipo:'suelta',actor:a.id,objeto:o.id,mano:l});
    return ts+.80;
  },
  /**
   * Pasa lo que lleva en una mano a la otra: el objeto va al centro, delante del pecho, girando para ofrecer el agarre de la
   * mano que lo recibe; esa mano lo toma, la primera lo suelta y el objeto pasa a la postura de la nueva. De pie o sentado.
   */
  cambiarMano(a,x,t){
    const l=this.manoCon(a,x.que),m=l==='izq'?'der':'izq',r=a.rig;
    if(!r.topologia.brazos.includes(m))throw new ErrorPlan('sin-mano',`«${a.id}» no tiene otra mano`);
    if(a.mano[m])throw new ErrorPlan('manos-ocupadas',`la otra mano de «${a.id}» ya lleva «${a.mano[m].id}»`);
    const o=this.objeto(a.mano[l].id),g=agarreUnaMano(r,o,m),de=this.sostenMano(a,o,l,a.mano[l].g),a1h=this.sostenMano(a,o,m,g),asa=o.tipo==='taza';
    // Punto de encuentro: a medio camino entre las dos posturas de sujeción y por delante del pecho (con brazos cortos el
    // punto medio queda pegado al tronco). El teléfono ya gira hacia la mano que lo recibe; la taza no gira todavía: el asa
    // la sigue llevando la primera mano y la otra la abraza por el cuerpo.
    const fr=Math.max(r.cuerpo.pecho[1],r.cuerpo.cintura[1],frenteMax(r))+o.medio[0]+r.cuerpo.brazo[1]+.05;
    const centro=s=>{const p=de(s).p,q=a1h(s),c=this.sitio(a,s),F=frenteDe(a.yaw.en(s)),m0=[(p[0]+q.p[0])/2,Math.max(p[1],q.p[1])+.03,(p[2]+q.p[2])/2],k=Math.max(0,fr-((m0[0]-c[0])*F[0]+(m0[2]-c[1])*F[2])),pe=[m0[0]+F[0]*k,m0[1],m0[2]+F[2]*k];
      // Sobre una mesa, el encuentro queda por encima del tablero; sentado a ella, justo encima: la taza se desliza de una
      // mano a la otra en lugar de subir hacia la cara.
      for(const me of Object.values(this.objetos))if(me.tipo==='mesa'){const kk=this.pose(me,s),v=rot(qInv(kk.q),sub(pe,kk.p)),tope=kk.p[1]+me.medio[1];if(Math.abs(v[0])<me.medio[0]+.10&&Math.abs(v[2])<me.medio[2]+.10&&(a.asiento.en(s)>.5||pe[1]-o.medio[1]<tope+.025))pe[1]=tope+o.medio[1]+.025;}
      return {p:pe,q:asa?de(s).q:q.q};};
    const d1=.52,tc=t+d1,tl=tc+.16,d2=.62;
    // Abrazo por el cuerpo desde el lado de quien la sostiene: palma hacia el centro, dedos rodeándola en horizontal; el
    // antebrazo vuelve hacia el cuerpo sin cruzar la taza. (Z: hacia las yemas; la palma mira a -Y; X = -s·arriba, como en
    // el agarre por el asa, para que la taza quede derecha.)
    let abraza=g;if(asa){const qm=centro(tc).q,yo=rot(qInv(qm),mul(frenteDe(a.yaw.fin),-1)),Y=norm([yo[0],0,yo[2]]),s=signo(m),Z=norm(mul(cross([0,1,0],Y),-s)),X=cross(Y,Z),H=r.largo.mano,tp=mul(Y,o.medio[0]);
      abraza={p:add(tp,add(mul(Z,-H*.30),mul(Y,H*.22))),q:qBase(X,Y,Z),normal:norm(add(mul(Y,.6),[0,.8,0])),toque:tp,cierre:.80,pulgar:.55,modo:'mano'};}
    // La taza se queda abrazada por el cuerpo: buscar el asa obligaría a la mano a rodearla atravesándola.
    const a1=asa?this.sostenMano(a,o,m,abraza):a1h;
    this.mirar(a,t-.05,s=>this.pose(o,s).p,.3);
    this.mover(o,t,d1,centro,{forma:minjerk});
    this.contacto(a,m,o,abraza,t+d1*.35,tc,Infinity,Infinity);
    this.soltarMano(a,o,l,tl,.42);a.mano[m]={id:o.id,g:abraza};a.mano[l]=null;
    // Sentado a una mesa, la mano que suelta se aparta hacia su lado, lejos de la taza, y vuelve al regazo por encima del
    // canto, rozando el tablero en lugar de subir hacia la cara.
    if(a.silla){const pe=centro(tc),me=Object.values(this.objetos).find(k=>k.tipo==='mesa'&&(v=>Math.abs(v[0])<k.medio[0]+.15&&Math.abs(v[2])<k.medio[2]+.15)(rot(qInv(this.pose(k,tc).q),sub(pe.p,this.pose(k,tc).p))));
      // El paso va por debajo del agarre: ya está entero cuando la mano suelta, así no se mezcla con el regazo (bajo el
      // tablero) y baja de la taza al canto, y solo después al regazo.
      // Sobre el canto la mano va plana, palma abajo y dedos hacia delante, como al apoyarla.
      if(me){const y=a.yaw.en(tc),Ld=mul(izqDe(y),signo(l)),fuera=add(pe.p,mul(Ld,o.medio[0]+r.largo.mano*.9)),z=norm(add(mul(frenteDe(y),.85),mul(Ld,-.35))),X=norm(cross(U,z));
        this.pasoSobre(a,l,{p:fuera,q:qBase(X,cross(z,X),z)},me,[tl-.40,tl-.10,tl+.45,tl+.85],{},{atras:.05,alto:.045});
        const L=a.contactos[l],w=L.pop(),i=L.findIndex(c=>c.o===o&&c.t2===tl);L.splice(i<0?L.length:i,0,w);}}
    this.mover(o,tl+.04,d2,a1,{forma:minjerk});
    for(const k of a.cargas)if(k.o===o&&k.mano===l)k.mano=m;
    this.mirar(a,tl+d2*.6,null,.45);
    this.eventos.push({t:tc,tipo:'cambia-mano',actor:a.id,objeto:o.id,de:l,a:m});
    return tl+d2+.06;
  },
  /** Con qué mano lleva `que` (o lo único que lleve). */
  manoCon(a,que,tipo){const l=LADOS.find(q=>a.mano[q]&&(!que||a.mano[q].id===que)&&(!tipo||this.objetos[a.mano[q].id].tipo===tipo));if(!l)throw new ErrorPlan('sin-objeto',`«${a.id}» no lleva ${que?`«${que}»`:`ninguna ${tipo}`} en la mano`);return l;},
  /** Labios: el borde de la taza toca la boca y ella gira sobre ese borde. */
  labios(a,o,l,t){
    if(this._boca?.t!==t||this._boca.a!==a){
      const r=a.rig,c=r.cuerpo,K=resolverCuerpo(r,{...this.entrada(a,t,true).e,acompana:false}).cabeza;
      // Delante de los dientes, a la altura de la boca dibujada.
      const b=r.aspecto.arte?.cabeza?.labios;this._boca={t,a,boca:add(K.centro,rot(K.q,b?[b[0],b[1],b[2]+.006]:[0,-c.cabeza[1]*.48,c.cabeza[2]*1.02])),f:rot(K.q,[0,0,1]),lat:rot(K.q,[1,0,0])};}
    return this._boca;
  },
  beber(a,x,t){
    const l=this.manoCon(a,x.que,'taza'),o=this.objeto(a.mano[l].id),g=a.mano[l].g,sube=.82,trago=x.segundos??.95,baja=.74;
    // No se bebe y se habla a la vez: espera a que calle.
    for(const h of [...a.hablas].sort((p,q)=>p.t-q.t))if(t+sube+trago+baja*.5>h.t&&t<h.t+h.P.fin+.12)t=h.t+h.P.fin+.12;
    const reposo=this.sostenMano(a,o,l,g),R=o.medio[0]*.96,alto=o.medio[1];
    // El borde cercano se apoya en los labios; el fondo se levanta para beber.
    const enBoca=s=>{
      const {boca,f,lat}=this.labios(a,o,l,s),q0=reposo(s).q,th=.62+.10*Math.sin((s-t)*2.1),q=qMul(qEje(lat,-th),q0),local=rot(qInv(q0),mul(f,-1)),borde=[local[0]*R,alto,local[2]*R];
      return {q,p:sub(boca,rot(q,borde))};};
    this.mover(o,t,sube,enBoca,{forma:minjerk});this.mover(o,t+sube+trago,baja,reposo,{forma:minjerk});
    this.mirar(a,t+.05,null,.45);this.expresar(a,t+sube+trago*.5,'alivio',.4);
    a.sorbos.push({t0:t+sube*.6,t1:t+sube+trago+baja*.3});this.eventos.push({t:t+sube,tipo:'bebe',actor:a.id,objeto:o.id,mano:l});
    return t+sube+trago+baja+.05;
  },
  /** Lee y toca la pantalla. La mirada va al teléfono y el pulgar se mueve; el agarre no se suelta. */
  usar(a,x,t){
    const l=this.manoCon(a,x.que,'telefono'),o=this.objeto(a.mano[l].id),d=x.segundos??2.2;
    if(a.mano[l].muestra){this.cambiarAgarre(a,l,o,a.mano[l].leer,t+.06,.46);this.mover(o,t,.62,this.sostenMano(a,o,l,a.mano[l].g),{forma:minjerk});a.mano[l].muestra=false;}
    this.mirar(a,t-.05,s=>this.pose(o,s).p);a.usos.push({l,t0:t+.15,t1:t+d});
    this.mirar(a,t+d,null,.45).alDejar=true;this.eventos.push({t,tipo:'usa',actor:a.id,objeto:o.id,mano:l});return t+d;
  },
  soltarMano(a,o,l,t2,d=.5){for(const c of a.contactos[l])if(c.o===o&&c.t2===Infinity){c.t2=t2;c.t3=t2+d;}},
};
