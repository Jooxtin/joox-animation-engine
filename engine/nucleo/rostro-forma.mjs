// Geometría del espacio facial: campos de deformación por región sobre la cabeza y volúmenes propios (nariz, orejas,
// incisivos salientes, papada y barba larga). Todo se construye en el espacio local de la cabeza —x hacia la izquierda
// del personaje, y arriba, z adelante— a partir de (az, y): az es el ángulo alrededor de la cabeza (0 delante) y y la
// altura (-1 el mentón, 1 la coronilla), las mismas coordenadas en que se pinta la cara, así que lo pintado sigue a la
// forma. La expresión del instante también mueve la forma: la mandíbula baja al abrir la boca y las mejillas suben al
// sonreír.
import {clamp,lerp,suave,add,sub,mul,norm,cross,rot,qMul,qEje,qSlerp} from './vec.mjs';
import {elipsoide,tubo} from './piel.mjs';
import {bocaDe} from './rostro.mjs';

const g2=(a,y,a0,y0,sa,sy)=>{const p=(a-a0)/sa,q=(y-y0)/sy,e=p*p+q*q;return e>9?0:Math.exp(-e);};
/**
 * Desplazamiento local de la superficie de la cabeza en (az, y), en metros, para la ficha `R` y la expresión `X`.
 * Cada término es un modificador por región con su caída suave; con todos los controles a cero no mueve nada.
 */
export function campoCara(R,X,rx,ry,rz){
  const Fr=R.frente,Po=R.pomulos,Me=R.mejillas,Ma=R.mandibula,Mn=R.menton,O=R.ojos,B=R.boca,A=R.asimetria,Ca=R.cabeza;
  const boca=bocaDe(R,X),yc0=boca.yb(0),W=boca.W,sm=Math.max(0,X.boca??0),ab=X.abre??0,y0p=-.08+.09*Po.alto;
  return (az,y)=>{
    const a=Math.abs(az),s=az<0?-1:1,sz=Math.sin(az),cz=Math.cos(az),fr=cz>0?cz:0;let dx=0,dy=0,dz=0,rh=0;
    // Cráneo: más alto y ovoide, o más plano y ancho arriba.
    if(y>.3&&Ca.craneo){const k=suave((y-.35)/.65);dy+=ry*.08*Ca.craneo*k;const e=1-.07*Ca.craneo*suave((y-.5)/.5);dx+=rx*sz*(e-1);dz+=rz*cz*(e-1);}
    if(y>0&&Ca.alto!==1)dy+=ry*y*(Ca.alto-1);
    // Frente: altura, inclinación hacia atrás, abombada, sienes y arco superciliar.
    if(Fr.alto&&y>.25)dy+=ry*.10*Fr.alto*suave((y-.25)/.55);
    if(Fr.inclinacion&&y>.12)dz-=rz*.14*Fr.inclinacion*suave((y-.12)/.75)*fr*fr;
    if(Fr.abombada)dz+=rz*.07*Fr.abombada*g2(a,y,0,.52,.75,.24)*fr;
    if(Fr.sienes)rh+=rx*.055*Fr.sienes*g2(a,y,1.15,.36,.33,.22);
    if(Fr.arco)dz+=rz*.09*Fr.arco*(g2(a,y,.36,.22,.42,.105)+.55*g2(a,y,0,.19,.22,.10))*fr;
    // Ojos hundidos (el globo queda bajo el arco) o saltones.
    if(O.profundidad)dz-=rz*.055*O.profundidad*g2(a,y,O.x,O.y,O.ancho*.85,O.alto*.75)*fr;
    // Pómulos y mejillas: volumen, altura, marcados (con hueco debajo), mofletes; al sonreír la mejilla sube y se redondea.
    if(Po.ancho||Po.marcados)rh+=rx*(.065*Po.ancho+.03*Po.marcados)*g2(a,y,.80,y0p,.34-.10*Po.marcados,.14-.04*Po.marcados);
    if(Po.marcados)rh-=rx*.028*Po.marcados*g2(a,y,.70,y0p-.25,.32,.12);
    const mv=Me.volumen+A.mejilla*s*.5;if(mv)rh+=rx*.075*mv*g2(a,y,.60,-.33,.30,.17);
    if(sm){rh+=rx*.03*sm*g2(a,y,.62,-.20,.26,.12);dy+=ry*.02*sm*g2(a,y,.62,-.30,.30,.15);}
    if(Me.mofletes){rh+=rx*.065*Me.mofletes*g2(a,y,.78,-.70,.32,.15);dy-=ry*.035*Me.mofletes*g2(a,y,.78,-.72,.32,.16);}
    // Mandíbula: anchura del ángulo, ángulo marcado (cuadrada), largo de la cara y desviación.
    if(Ma.ancho)rh+=rx*.075*Ma.ancho*g2(a,y,1.22,-.72,.45,.22);
    if(Ma.angulo){const k=g2(a,y,1.05,-.84,.24,.12);rh+=rx*.065*Ma.angulo*k;dy-=ry*.045*Ma.angulo*k;}
    if(Ma.largo&&y<-.28)dy-=ry*.09*Ma.largo*suave((-.28-y)/.62);
    if(A.mandibula&&y<-.35)dx+=rx*.05*A.mandibula*suave((-.35-y)/.55)*(1-a/Math.PI);
    // Mentón: ancho, alto, saliente (o huidizo) y hoyuelo.
    if(Mn.ancho)dx+=rx*.10*Mn.ancho*g2(a,y,0,-.93,.40,.13)*sz;
    if(Mn.alto)dy-=ry*.07*Mn.alto*g2(a,y,0,-.96,.48,.16);
    if(Mn.saliente)dz+=rz*.10*Mn.saliente*g2(a,y,0,-.88,.32,.15)*fr;
    if(Mn.hoyuelo)dz-=rz*.02*Mn.hoyuelo*Math.exp(-((az/.035)**2))*Math.exp(-(((y+.89)/.07)**2));
    // Boca: hocico y volumen de los labios en el perfil.
    if(B.saliente)dz+=rz*.065*B.saliente*g2(a,y,0,B.y,.38,.17)*fr;
    dz+=rz*(.025*B.labioSup*g2(a,y,0,yc0+.03,W*.85,.035)+.03*B.labioInf*g2(a,y,0,yc0-.05,W*.8,.04))*fr;
    // Perfil anatómico: arco de la ceja en el centro, raíz de la nariz hundida, plano bajo el ojo, labios con volumen,
    // surco sobre el mentón y mentón; los costados de la boca retroceden para que el morro se lea. Siguen a la boca.
    const Pf=R.perfil,df=Pf.definicion;
    if(df>0){dz+=rz*df*(.06*g2(a,y,0,.25,.30,.075)-.13*Pf.puente*g2(a,y,0,.10,.13,.06)-.02*g2(a,y,.42,-.04,.18,.07)
        +.09*Pf.labios*g2(a,y,0,yc0+.075,W*.9,.06)+.075*Pf.labios*g2(a,y,0,yc0-.075,W*.8,.055)-.10*Pf.surco*g2(a,y,0,yc0-.20,W*.9,.055)
        +.07*g2(a,y,0,-.84,.30,.11)-.03*g2(a,y,.45,yc0,.16,.12))*fr;
      rh-=rx*.015*df*g2(a,y,1.15,.32,.30,.18);}
    // Flacidez de la edad: las mejillas bajas y la línea de la mandíbula caen y se ensanchan (las «papadas» laterales).
    const fl=R.flacidez??0;if(fl>0){const k1=g2(a,y,.78,-.62,.30,.16),k2=g2(a,y,1.0,-.86,.30,.12);dy-=ry*.035*fl*(k1+k2);rh+=rx*(.02*k1+.035*k2)*fl;}
    // Mandíbula curva: el contorno entre el pómulo y el mentón se redondea en vez de bajar en línea recta.
    if(Ma.curva)rh+=rx*.05*Ma.curva*g2(a,y,.95,-.62,.38,.17);
    // Mandíbula que baja al hablar: lo que queda bajo la boca desciende y retrocede un poco, menos hacia la oreja.
    if(ab>0&&y<yc0){const k=suave((yc0-y)/.07)*suave((1.55-a)/.75)*ab;dy-=ry*.13*k;dz-=rz*.03*k;}
    if(rh){dx+=rh*sz;dz+=rh*cz;}
    return [dx,dy,dz];
  };
}
/** Muestras de la malla de la cabeza: más densas en la cara (región de rasgos) que en la nuca y la coronilla. */
export function muestrasCara(){
  const Y=[];for(let i=0;i<=34;i++)Y.push(-Math.cos(i*Math.PI/34));for(let y=-.98;y<=.64;y+=.034)Y.push(y);
  const AZ=[];for(let i=0;i<=56;i++)AZ.push(-Math.PI+i*2*Math.PI/56);for(let a=-1.40;a<=1.401;a+=.05)AZ.push(a);
  const limpio=(L,e)=>{L.sort((a,b)=>a-b);const o=[];for(const v of L)if(!o.length||v-o.at(-1)>e)o.push(v);return o;};
  return {Y:limpio(Y,.012),AZ:limpio(AZ,.018)};
}
/** Normal de la superficie en la línea media, para levantar la nariz desde la cara. */
const normalCentro=(ptL,v)=>{const a=ptL(0,v+.01),b=ptL(0,v-.01),t=sub(a,b);return norm(cross([1,0,0],t),[0,0,1]);};
/**
 * Nariz paramétrica: dorso en tubo desde la raíz entre los ojos hasta la punta (puente, giba, proyección, desvío), punta,
 * columela, aletas y fosas. Es geometría, así que el perfil y los tres cuartos la muestran sin dibujo aparte.
 */
export function nariz3d(M,R,ptL,mundo,q,[rx,ry,rz],m){
  const N=R.nariz,T=N.tam,dev=N.desvio+R.asimetria.nariz,O=R.ojos;
  const vr=Math.min(O.y+.02,N.y+.20*N.largo*T),vt=N.y+.025*N.respingo*T,vb=N.y-.045*T;
  // Con el puente alto el dorso sale recto (nariz griega o recta); con el puente bajo, cóncavo.
  const ep=1.6-.5*clamp(N.puente-.5,0,1),prof=t=>lerp(rz*.030*N.puente,rz*.20*N.proyeccion*T,t**ep)+rz*.05*N.giba*T*Math.sin(Math.PI*t)**1.5;
  // El dorso se estrecha en el puente y se abre hacia la punta; de frente no queda una caja de lados paralelos.
  const ancho=t=>rx*T*(.030*N.anchoPuente*(1-t)**1.4+.085*N.punta*t**2.4)+rx*.008*(1-t)+rx*.004;
  const X=[1,0,0],R0=[];
  for(let i=0;i<=9;i++){const t=i/9,v=lerp(vr,vt,t),S=ptL(0,v),n=normalCentro(ptL,v),d=prof(t),dx=rx*.035*dev*t**1.3;
    const c=add(add(S,mul(n,d*.5-rz*.012)),[dx,0,0]);R0.push({c:mundo(c),u:rot(q,mul(X,ancho(t))),v:rot(q,mul(n,d*.5+rz*.012)),m:t});}
  tubo(M,R0,m.nariz,{seg:12,fin:true});
  // Punta: un poco por dentro del final del dorso, inclinada con el respingo.
  const pt=Math.max(.5,N.punta),St=ptL(0,vt),nt=normalCentro(ptL,vt),rt=[rx*.072*pt*T,ry*.060*pt*T,rz*.070*pt*T],dxt=rx*.035*dev;
  const ct=add(add(St,mul(nt,prof(1)-rt[2]*.85)),[dxt,0,0]);
  elipsoide(M,mundo(ct),qMul(q,qEje([1,0,0],-.35*N.respingo)),rt,m.nariz,{la:9,lo:14});
  // Columela y base: de la punta a la cara, bajo la punta.
  const Sb=ptL(0,vb),nb=normalCentro(ptL,vb),R1=[];
  for(let i=0;i<=3;i++){const k=i/3,c=add(lerp3(ct,add(Sb,mul(nb,rz*.012)),k),[dxt*(1-k),-ry*.02*Math.sin(Math.PI*k),0]),w=lerp(rt[0]*.70,rx*.03,k);R1.push({c:mundo(c),u:rot(q,mul(X,w)),v:rot(q,mul(nb,lerp(rt[2]*.6,rz*.02,k)))});}
  tubo(M,R1,m.nariz,{seg:10});
  // Aletas y fosas nasales.
  const Sa=ptL(0,vb+.025*T),na=normalCentro(ptL,vb+.025*T);
  for(const s of [1,-1]){const ca=add(add(Sa,mul(na,rz*.045*T*Math.max(.6,N.proyeccion))),[s*rx*.072*N.aletas*T+dxt*.6,0,0]);
    elipsoide(M,mundo(ca),qMul(q,qEje([0,1,0],s*.35)),[rx*.048*N.aletas*T,ry*.044*T,rz*.050*T],m.nariz,{la:7,lo:10});
    // Las fosas miran hacia abajo: solo asoman de frente cuando la punta sube.
    const vf=clamp((N.respingo+.15)/.6);if(m.fosa!==undefined&&vf>0){const cf=add(add(Sb,mul(nb,rz*.055*T*Math.max(.6,N.proyeccion))),[s*rx*.034*N.aletas*T+dxt*.8,ry*.012,0]);
      elipsoide(M,mundo(cf),q,[rx*.020*N.aletas*T*vf,ry*.006*T,rz*.024*T*vf],m.fosa,{la:5,lo:8});}}
}
const lerp3=(a,b,k)=>[lerp(a[0],b[0],k),lerp(a[1],b[1],k),lerp(a[2],b[2],k)];
/** Orejas: tamaño, altura, separación de la cabeza, forma (ovalada, redonda, puntiaguda, de coliflor), lóbulo y concha. */
export function orejas3d(M,R,ptL,mundo,q,[rx,ry,rz],m){
  const E=R.orejas,A=R.asimetria.oreja,T=E.tam,F={ovalada:[.10,.185,.13],redonda:[.115,.155,.14],puntiaguda:[.095,.19,.12],coliflor:[.12,.18,.15]}[E.forma];
  for(const s of [1,-1]){
    const k=T*(1+.15*A*s),sep=clamp(E.separacion+.25*A*s),y=-.13+.10*E.alto,base=ptL(s*1.60,y),out=[s,0,0],ang=s*(.30+1.05*sep);
    const qe=qMul(q,qEje([0,1,0],ang)),loc=v=>mundo(add(base,add(mul(out,rx*.035*sep),v))),eje=v=>rot(qEje([0,1,0],ang),v);
    elipsoide(M,loc([0,0,0]),qe,F.map((f,i)=>f*[rx,ry,rz][i]*k),m.oreja,{la:8,lo:11});
    // Concha: más oscura, hacia fuera de la oreja.
    if(m.concha!==undefined)elipsoide(M,loc(eje([s*rx*.074*k,-ry*.012*k,rz*.006*k])),qe,[rx*.030*k,ry*.112*k,rz*.074*k],m.concha,{la:7,lo:10});
    if(E.lobulo>0)elipsoide(M,loc(eje([s*rx*.008,-ry*.165*k,rz*.012])),qe,[rx*.05*k,ry*.065*E.lobulo*k,rz*.06*k],m.oreja,{la:6,lo:8});
    const punta=E.forma==='puntiaguda'?Math.max(.6,E.punta):E.punta;
    // Punta élfica: arranca del borde de arriba y sale hacia fuera, más allá del casco del pelo, así que una melena no la
    // reduce a una isla: asoma entera, como en los diseños de elfos con el pelo suelto.
    if(punta>0){const base2=[s*rx*.06*k,ry*.16*k,-rz*.04*k],dir=norm([s*.55,.80,-.25]),L=ry*(.20+.14*punta)*k;
      elipsoide(M,loc(eje(add(base2,mul(dir,L*.5)))),qMul(qe,qMul(qEje([1,0,0],.30),qEje([0,0,1],-s*.62))),[rx*.045*k,L*.62,rz*.05*k],m.oreja,{la:7,lo:9});}
    if(E.forma==='coliflor')for(const [a,b] of [[.05,.08],[-.04,.04],[.03,-.05],[-.02,-.10],[.0,.13]])elipsoide(M,loc(eje([s*rx*.078*k,ry*b*k,rz*a*k])),qe,[rx*.05*k,ry*.06*k,rz*.06*k],m.oreja,{la:6,lo:8});
  }
}
/** Incisivos salientes: arrancan del labio de arriba del instante, así que siguen a la sonrisa y a la boca abierta. */
export function dientes3d(M,R,X,ptL,mundo,q,[rx,ry,rz],m){
  const D=R.dientes;if(!(D.salientes>0)||m.dientes===undefined)return;
  const b=bocaDe(R,X),a0=b.arriba(0),len=.035+.06*D.salientes,n=normalCentro(ptL,a0-len*.5);
  for(const s of [1,-1]){if(D.faltan.includes(s))continue;const u=s*b.W*(.085+.02*D.separacion),S=ptL(u,a0-len*.45);
    elipsoide(M,mundo(add(S,mul(n,rz*(.012+.032*D.salientes)))),qMul(q,qEje([1,0,0],-.25*D.salientes)),[rx*Math.min(.046,.036*D.tam*b.W/.31),ry*len*.55*Math.min(1.2,D.tam),rz*.016],D.oro.includes(s)&&m.oro!==undefined?m.oro:m.dientes,{la:6,lo:8});}
}
/** Papada: cuelga bajo la mandíbula hasta el cuello. Lleva las mismas coordenadas de pintura que la cara (la barba sigue). */
export function papada3d(M,R,ptL,mundo,[rx,ry,rz],mat){
  const pd=R.mandibula.papada;if(!(pd>0))return;
  const F=12,Nn=24,b=M.nv;
  for(let i=0;i<=F;i++)for(let j=0;j<=Nn;j++){
    const az=lerp(-1.35,1.35,j/Nn),fr=Math.cos(az*1.1)**2,t=i/F,top=ptL(az,-.84),bot=[rx*.42*Math.sin(az)*.85,-ry*1.10,rz*(.18+.10*Math.cos(az))];
    const mid=add(lerp3(top,bot,.5),[0,-ry*.12*pd*fr,rz*.16*pd*fr]),p=lerp3(lerp3(top,mid,t),lerp3(mid,bot,t),t),w=fr*suave(t*3)*(1-suave((t-.85)/.15));
    const pp=lerp3(lerp3(top,bot,t),p,w);M.v(...mundo(pp),az,-1-.30*t);
  }
  for(let i=0;i<F;i++)for(let j=0;j<Nn;j++){const a=b+i*(Nn+1)+j,b2=a+1,d=a+Nn+1,e=d+1;M.t(a,b2,e,mat);M.t(a,e,d,mat);}
}
/**
 * Barba larga: un volumen cerrado que nace en el contorno de la mandíbula (bajo los labios, que quedan libres), cuelga
 * con una panza hacia delante, se estrecha hacia la punta y vuelve por debajo hasta el cuello. Lo que cuelga sigue al
 * tronco, como la melena.
 */
export function barba3d(M,R,P,ptL,mundo,q,[rx,ry,rz],mat){
  const V=R.vello;if(V.barba!=='larga'||!(V.largo>0))return;
  const F=18,Nn=24,b=M.nv,L=ry*(.35+1.25*V.largo);
  for(let i=0;i<=F;i++)for(let j=0;j<=Nn;j++){
    const az=lerp(-1.25,1.25,j/Nn),a=Math.abs(az)/1.25,t=i/F,vJ=-.90+.40*a*a,J=ptL(az,vJ,1.03),largo=L*(1-.55*a*a),ad=(1-.5*a*a)*rz,nk=[J[0]*.30,-ry*1.05,rz*.05];let p;
    const caida=k=>[0,-largo*k,ad*(.30*k+.16*Math.sin(Math.PI*Math.min(1,k*1.15)))],ancho=k=>1-.68*k**1.7;
    if(t<=.08)p=ptL(az,vJ+.10*(1-t/.08),1.03);
    else if(t<=.70){const k=(t-.08)/.62,h=rot(qInvRel(q,P.H.torax.q,k),caida(k));p=[J[0]*ancho(k)+h[0],J[1]+h[1],J[2]+h[2]];}
    else{const k=(t-.70)/.30,h=rot(qInvRel(q,P.H.torax.q,1),caida(1)),B=[J[0]*ancho(1)+h[0],J[1]+h[1],J[2]+h[2]];p=lerp3(B,nk,k);p[1]-=ry*.06*(1-a*a)*Math.sin(Math.PI*k);}
    M.v(...mundo(p),az,-1.2-t);
  }
  for(let i=0;i<F;i++)for(let j=0;j<Nn;j++){const a=b+i*(Nn+1)+j,b2=a+1,d=a+Nn+1,e=d+1;M.t(a,e,b2,mat);M.t(a,d,e,mat);}
}
/** Giro local que lleva de la cabeza al tronco en la parte que cuelga: la barba cae hacia el pecho aunque la cabeza gire. */
function qInvRel(qc,qt,k){const qi=[-qc[0],-qc[1],-qc[2],qc[3]],rel=qMul(qi,qSlerp(qc,qt,Math.min(1,k)*.8));return rel;}
