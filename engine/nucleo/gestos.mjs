// Gestos de mesa y conversación: apoyar las manos, mostrar una pantalla, inclinarse hacia algo y reír.
// Sirven de pie o sentado y a cualquier rig: las posturas se buscan con el mismo solucionador que dibuja.
import {clamp,lerp,suave,minjerk,add,sub,mul,norm,cross,dot,rot,mix,qMul,qEje,qBase,angulo} from './vec.mjs';
import {signo,resolverCuerpo} from './cuerpo.mjs';
import {volumenTronco} from './tronco.mjs';
import {enMundo,cara,agarreParaMostrar,ErrorPlan} from './objetos.mjs';
const frenteDe=y=>[Math.sin(y),0,Math.cos(y)],izqDe=y=>[Math.cos(y),0,-Math.sin(y)],U=[0,1,0];
export const deGesto={
  /** Dónde está el tronco: sobre los pies o, sentado, sobre el asiento. */
  sitio(a,t){const c=this.centro(a,t),s=clamp(a.asiento.en(t)),S=this.sillaEn(a,t);return s>0&&S?[lerp(c[0],S.x,s),lerp(c[1],S.z,s)]:c;},
  /** Las manos libres descansan sobre un mueble, junto a su borde. */
  apoyar(a,x,t){
    const o=this.objeto(x.en),p=this.pose(o,t),r=a.rig,c=r.cuerpo,y=a.yaw.fin,f=frenteDe(y),lat=izqDe(y),b=this.sitio(a,t),d=.55,borde=dot(sub(p.p,[b[0],p.p[1],b[1]]),f)-cara(o,p,mul(f,-1)).medio;
    const libres=r.topologia.brazos.filter(l=>!a.mano[l]);if(!libres.length)throw new ErrorPlan('manos-ocupadas',`«${a.id}» tiene las dos manos ocupadas`);
    if(borde>r.alcanceBrazo*.75)throw new ErrorPlan('fuera-de-alcance',`«${x.en}» queda lejos para apoyar las manos`,{actor:a.id,objeto:o.id,falta:+(borde-r.alcanceBrazo*.75).toFixed(3)});
    for(const l of libres){
      const s=signo(l),z=norm(add(mul(f,.62),mul(lat,-s*.78))),w=Math.max(borde,0)+r.largo.mano*.85,q=[b[0]+f[0]*w+lat[0]*s*c.hombros*.68,p.p[1]+o.medio[1]+r.largo.mano*.21,b[1]+f[2]*w+lat[2]*s*c.hombros*.68];
      for(const k of a.contactos[l])if(k.apoyo&&k.t2===Infinity){k.t2=t+.05;k.t3=t+.05+d;}
      a.contactos[l].push({fijo:{p:q,q:qBase(norm(cross(U,z)),U,z),normal:U},g:{cierre:.16,pulgar:.15},t0:t,t1:t+d,t2:Infinity,t3:Infinity,previo:.08,apoyo:true,reposo:true});
    }
    this.eventos.push({t:t+d,tipo:'apoya',actor:a.id,objeto:o.id});return t+d+.05;
  },
  /** El objeto rueda en la mano hasta otro agarre, sin soltarse. */
  cambiarAgarre(a,l,o,g,t,d){for(const c of a.contactos[l])if(c.o===o&&c.t2===Infinity){c.t2=t+d;c.t3=t+d+1e-3;}this.contacto(a,l,o,g,t,t+d,Infinity,Infinity);a.mano[l].g=g;},
  /** Gira la pantalla hacia alguien. `camara` (0–1) la abre un poco al público para que también la vea. */
  mostrar(a,x,t){
    const l=this.manoCon(a,x.que,'telefono'),o=this.objeto(a.mano[l].id),r=a.rig,g=agarreParaMostrar(r,o,l),c=r.cuerpo,A=r.alcanceBrazo,otro=x.a==='camara'||x.a===undefined?null:this.actor(x.a),cam=x.camara??(otro?.50:1);
    const pose=(s,k)=>{
      const y=a.yaw.en(s),f=frenteDe(y),b=this.sitio(a,s),v=otro?sub(this.ojos(otro,s),[b[0],0,b[1]]):f,h=norm([v[0],0,v[2]],f),lado=norm(sub(h,mul(f,dot(h,f))),izqDe(y)),alto=r.alturaPie*a.alto.en(s)+r.largo.torso*(.53+.47*c.hombroAlto);
      const p=add([b[0],alto+A*k.y,b[1]],add(mul(f,c.pecho[1]+A*k.z),mul(lado,A*k.x))),n=norm(mix(otro?norm(sub(this.ojos(otro,s),p)):[0,.04,1],[0,.04,1],cam)),X=norm(cross(U,n));
      return {p,q:qMul(qEje(n,k.g),qBase(X,cross(n,X),n))};};
    // De todas las maneras de enseñarla, la que deja la muñeca más recta con el codo libre.
    const e=this.entrada(a,t).e;let m=null;
    for(const z of [.15,.30,.45,.60])for(const X of otro?[.3,.45,.6,.75]:[0,.2])for(const y of [-.02,-.16,-.30])for(const G of [-1.57,-1.3,-.6,-.3,-.12,0,.12,.3,.6,1.3,1.57]){
      const k={x:X,y,z,g:G},s0=pose(t,k),W=enMundo(g,s0),P=resolverCuerpo(r,{...e,manos:{...e.manos,[l]:{...W,peso:1}},acompana:false}),b=P.brazos[l],V=volumenTronco(r,P.H),tuerce=angulo(sub(b.muneca,b.codo),rot(b.q,[0,0,1])),n=rot(s0.q,[0,0,1]),seVe=otro?Math.min(n[2],dot(n,norm(sub(this.ojos(otro,t),s0.p)))):1;
      const cuesta=b.error*300+Math.max(0,tuerce-.45)*5+b.muñecaForzada*8+Math.max(0,b.estirado-.9)*12+Math.min(Math.abs(G),Math.abs(Math.abs(G)-1.57)+.5)*1.5+Math.max(0,.55-seVe)*12+Math.max(0,.01-V.holgura(mix(b.codo,b.muneca,.4),c.brazo[2]))*60
        // Ni delante de la propia cara ni lejos de quien mira: queda entre los dos, y se ve desde ambos lados.
        +Math.max(0,1.42-Math.hypot(s0.p[0]-P.cabeza.centro[0],s0.p[1]-P.cabeza.centro[1])/(r.largo.cabeza*.5))*14+(otro?Math.max(0,.6-X)*20+Math.max(0,X-.6)*4:0)+Math.abs(y+.20)*.8;
      if(!m||cuesta<m.cuesta-1e-9)m={k,cuesta,tuerce,b};}
    if(m.b.error>.01)throw new ErrorPlan('fuera-de-alcance',`«${a.id}» no puede mostrar «${o.id}» desde ahí`,{falta:+m.b.error.toFixed(3)});
    const d=x.segundos??.80;a.miradas=a.miradas.filter(q=>!(q.alDejar&&q.t>t));for(const u of a.usos)u.t1=Math.min(u.t1,t);a.mano[l].leer??=a.mano[l].g;this.cambiarAgarre(a,l,o,g,t+d*.12,d*.66);this.mover(o,t,d,s=>pose(s,m.k),{forma:minjerk});a.mano[l].muestra=true;
    if(otro){this.mirar(a,t+.12,s=>this.ojos(otro,s),.42);this.mirar(otro,t+.28,s=>this.pose(o,s).p,.45);}else this.mirar(a,t+.1,null,.4);
    this.eventos.push({t:t+d,tipo:'muestra',actor:a.id,objeto:o.id,mano:l,a:otro?.id??'camara',muneca:+m.tuerce.toFixed(2)});return t+d+.08;
  },
  /** Inclina el tronco hacia alguien o algo; `cuanto` 0 lo endereza. */
  inclinarse(a,x,t){
    const k=x.cuanto??.24,b=this.sitio(a,t),y=a.yaw.fin,d=x.segundos??.62;let v=frenteDe(y);
    if(k&&x.hacia!==undefined){const q=this.actores[x.hacia]?this.ojos(this.actores[x.hacia],t):this.pose(this.objeto(x.hacia),t).p;v=norm([q[0]-b[0],0,q[2]-b[1]],v);}
    a.inclina.ir(t,d,k*Math.max(0,dot(v,frenteDe(y)))+(k?.05:0),{rebote:.01});a.lado.ir(t,d,-k*.75*dot(v,izqDe(y)));return t+d;
  },
  /** Risa: los hombros y la cabeza botan con el aire. No ocupa las manos. */
  reir(a,x,t){const D=x.segundos??1.7;a.risas.push({t,D,f:x.fuerza??1});this.expresar(a,t,'risa',.24);this.expresar(a,t+D,'alegria',.34);this.eventos.push({t,tipo:'rie',actor:a.id});return t+D;}
};
/** Vaivén de una risa en `s` segundos desde que empieza. */
export const vaivenRisa=(R,s)=>{if(!(R.D>0)||s<=0||s>R.D+.3)return 0;// Integrate a decreasing breath rate: unlike the old quadratic phase, it never stalls or runs backwards.
  const ciclos=1.55*s-1.60*Math.expm1(-.275*s)/.275;
  const ataque=Math.min(.22,R.D*.5),libera=Math.min(.8,R.D*.6+.15);
  const envolvente=suave(s/ataque)*(1-suave((s-R.D-.25+libera)/libera));
  return R.f*envolvente*(.5-.5*Math.cos(2*Math.PI*ciclos));};
