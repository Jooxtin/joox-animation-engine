// Cabeza en volumen para personajes por configuración. Todo es geometría o se pinta sobre la superficie, así que se ve
// coherente de frente, de tres cuartos, de perfil y de espaldas: la nariz sobresale en el perfil, la oreja queda en su
// sitio y el pelo tiene espalda. Rostro, ojos, cejas, nariz, labios, pelo y accesorios son parámetros; ninguna pieza
// conoce a un personaje.
import {clamp,lerp,suave,add,sub,mul,mad,norm,cross,rot,qMul,qEje,qSlerp} from './vec.mjs';
import {elipsoide,tubo} from './piel.mjs';
import {campoCara,muestrasCara,nariz3d,orejas3d,dientes3d,papada3d,barba3d} from './rostro-forma.mjs';
import {pintorRostro2} from './rostro-pintor.mjs';
import {cabello3d} from './cabello.mjs';
const hx=h=>Array.isArray(h)?h:[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mezcla=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const pon=(c,k,a)=>{a=a<0?0:a>1?1:a;c[0]+=(k[0]-c[0])*a;c[1]+=(k[1]-c[1])*a;c[2]+=(k[2]-c[2])*a;};
const azar=(i,j)=>{const s=Math.sin(i*127.1+j*311.7)*43758.5453;return s-Math.floor(s);};
const TINTA=[33,26,29];
/** Valores de cada parte cuando la ficha no dice nada. */
export const ROSTRO=Object.freeze({
  forma:{mandibula:.90,menton:.25,pomulos:.30,frente:0,nuca:1,cara:.90},
  ojos:{x:.40,y:.03,ancho:.222,alto:.212,forma:'almendra',inclinacion:.05,iris:'#5b3a24',tamIris:.80,pestanas:0,delineado:0,parpado:.35,sombra:null},
  cejas:{y:.31,ancho:.25,grosor:.040,arco:.5,angulo:0,color:null},
  nariz:{forma:'boton',tam:1,y:-.16},
  boca:{y:-.44,ancho:.31,labios:.25,color:null},
  orejas:1,rubor:.14,pecas:0,arrugas:0,barba:0,bigote:0,colorBarba:null
});
const NARICES={
  boton:{punta:[.20,.16,.17],y:0,puente:0},recta:{punta:[.15,.13,.19],y:-.03,puente:.85},respingada:{punta:[.17,.13,.17],y:.01,puente:.35,sube:.25},
  ancha:{punta:[.25,.16,.17],y:0,puente:.4},aguilena:{punta:[.15,.16,.21],y:-.04,puente:1.15}};
/** Une la ficha con los valores por defecto, parte por parte. */
export function rostro(r={}){const o={};for(const [k,v] of Object.entries(ROSTRO))o[k]=v&&typeof v==='object'?{...v,...r[k]}:r[k]??v;return o;}

/** Pintor del rostro sobre la cara: u es el ángulo alrededor de la cabeza (0 delante) y v la altura (-1 abajo, 1 arriba). */
export function pintorRostro(R,X,mir=[0,0],soft=.014,piel='#e0a987',pelo='#2b2226'){
  const O=R.ojos,C=R.cejas,B=R.boca,P=hx(piel),IR=hx(O.iris),CE=hx(C.color??pelo),BA=hx(R.colorBarba??pelo),SOM=O.sombra?hx(O.sombra):null;
  const LAB=B.color?hx(B.color):mezcla(P,[176,84,92],.30+.25*B.labios),LUZ=mezcla(LAB,[255,236,232],.35),PLIEGUE=mezcla(P,[120,60,60],.35);
  const almendra=O.forma==='almendra',pu=almendra?.55:.45,pl=almendra?.85:.55,borde=(d,w)=>clamp((w-Math.abs(d))/soft+.5);
  const W=B.ancho*(X.ancho??1)*(1+.12*Math.max(0,X.boca)),ap=X.ap??.80;
  return (u,v,c,t)=>{
    if(u>1.55||u<-1.55)return;
    const s=u<0?-1:1,au=Math.abs(u),lz=.80+.20*t;
    // Rubor, pecas y arrugas: la piel antes que los rasgos.
    {const rx=(au-.62)/.24,ry=(v+.20)/.16,rr=rx*rx+ry*ry;if(rr<1)pon(c,[222,104,92],R.rubor*(1-rr)*1.3);}
    if(R.pecas&&v>-.36&&v<-.02&&au<.82&&au>.08){const i=Math.floor(u*42),j=Math.floor(v*42);if(azar(i,j)>1-.32*R.pecas){const cu=(i+.5)/42,cv=(j+.5)/42;if(Math.hypot(u-cu,v-cv)<.0085)pon(c,mezcla(P,[120,62,44],.45),.85);}}
    if(R.arrugas){const k=R.arrugas;for(const y of [.56,.63])if(au<.42)pon(c,PLIEGUE,k*.55*borde(v-y-.012*Math.cos(u*6),.006)*(1-au/.42));
      const nx=.13+.10*clamp((-.27-v)/.22),ny=v;if(v<-.24&&v>-.47)pon(c,PLIEGUE,k*.5*borde(au-nx-.02*(ny+.36),.006));
      if(au>.58&&au<.70)for(const y of [.0,.06,-.06])pon(c,PLIEGUE,k*.35*borde(v-O.y-y-(au-.58)*(y*2),.005));}
    // Barba: cubre la mandíbula y el mentón, nunca los labios.
    const yb=B.y+(X.boca??0)*((u/W)**2-.42)*.145;
    if(R.barba&&au<1.45){const top=-.13-.22*Math.cos(Math.min(1.45,au)*1.05)**2,k=R.barba*clamp((top-v)/.045),labio=Math.abs(u)<W*1.06&&v>yb-.11&&v<yb+.07;
      if(k>0&&!labio){const ras=R.barba<.4?.55+.25*R.barba/.4+.08*(azar(Math.floor(u*60),Math.floor(v*60))-.5):1;pon(c,BA,k*ras*(.85+.15*t));}}
    if(R.bigote&&Math.abs(u)<W*1.08){const x=u/W,top=yb+.045+.055*(1-x*x);if(v>yb+.035&&v<top)pon(c,BA,R.bigote*clamp((top-v)/.012)*clamp((v-yb-.035)/.01));}
    // Ojos: almendrados o redondos, con iris grande, brillos, sombra del párpado, línea superior, pestañas y delineado.
    {const xe=(au-O.x)/O.ancho,ye=(v-O.y)/O.alto-O.inclinacion*xe,k=1-xe*xe,e=soft/O.alto;
      if(k>-.45){
        const kk=Math.max(0,k),up=lerp(-.30,1,ap)*kk**pu*(1+.10*xe),lo=-.62*kk**pl*Math.min(1,.515+ap);
        if(k>0&&ye<up&&ye>lo){
          pon(c,[250*lz,246*lz,238*lz],Math.min((up-ye)/e,(ye-lo)/e)+.2);
          const dx=(xe*s-mir[0]*.40)*O.ancho*s,dy=(ye-mir[1]*.32-.10)*O.alto,ri=O.tamIris*O.alto*.62,d=Math.hypot(dx,dy);
          pon(c,IR,(ri-d)/soft+.5);pon(c,mezcla(IR,[20,14,16],.45),clamp((ri-d)/soft+.5)*clamp((d-ri*.55)/(ri*.45))*.45);pon(c,[22,16,18],(ri*.48-d)/soft+.5);
          pon(c,[255,255,255],(ri*.24-Math.hypot(dx+ri*.32,dy-ri*.36))/soft+.5);pon(c,[255,255,255],(ri*.11-Math.hypot(dx-ri*.30,dy+ri*.30))/soft+.5);
          pon(c,[60,44,52],clamp((ye-up+.32)/.32)*.30);
        }
        if(k>-.02){
          const g=.020+.014*O.delineado+.008*O.pestanas,gx=g*(.55+.45*suave((xe+1)/1.6));
          pon(c,TINTA,clamp((gx*1.4/O.alto-Math.abs(ye-up-gx*.4/O.alto))*O.alto/soft+.5));
          if(xe>-.25)pon(c,TINTA,borde((ye-lo)*O.alto,.0055)*.65*suave((xe+.25)/.5));
          if(O.parpado&&k>.05)pon(c,mezcla(P,[110,58,62],.45),O.parpado*.55*borde((ye-Math.max(up,0)-.36)*O.alto,.004)*kk);
          if(SOM&&ye>up&&ye<up+.55)pon(c,SOM,.45*kk*(1-(ye-up)/.55));
        }
        // Delineado: una cola fina que sale del ángulo externo hacia arriba.
        if(O.delineado&&xe>.72&&xe<1.32){const f=(xe-.72)/.60,yw=up*(1-f)+.20*f,gw=(.026+.018*O.delineado)*(1-f)/O.alto;pon(c,TINTA,clamp((gw-Math.abs(ye-yw))*O.alto/soft+.5));}
        // Pestañas: tres trazos que se abren hacia fuera.
        if(O.pestanas&&ap>.3)for(const [xb,ang,lg] of [[.50,1.15,.75],[.72,.85,.95],[.90,.55,1]]){
          const yb0=lerp(-.30,1,ap)*(1-xb*xb)**pu*(1+.10*xb),L=.40*O.pestanas*lg,dxl=xe-xb,dyl=ye-yb0,cx=Math.cos(ang),cy=Math.sin(ang),p=clamp((dxl*cx+dyl*cy)/L),px=dxl-cx*L*p,py=dyl-cy*L*p;
          pon(c,TINTA,clamp(((.050*(1-p)+.010)-Math.hypot(px*O.ancho/O.alto,py))*O.alto/soft+.5));}
      }}
    // Cejas: trazo que se afina hacia fuera, con arco y ángulo; la expresión las sube, las junta o las ladea.
    {const xb=(au-O.x*1.02)/C.ancho;if(xb>-1.08&&xb<1.08){const q=1-xb*xb,yc=C.y+(X.cejaY??0)+C.arco*.065*(1-((xb-.25)/1.25)**2)+((X.cejaA??0)*.085+C.angulo*.06)*xb+(X.asim??0)*s,g=C.grosor*(.55+.45*Math.max(0,q)**.4)*(1-.40*Math.max(0,xb));pon(c,CE,(g-Math.abs(v-yc))/soft+.5);}}
    // Boca y labios: arco de Cupido, labio inferior más lleno, color natural o de carmín, y la boca abierta de la expresión.
    {const bx=u/W;if(bx>-1.12&&bx<1.12){
      const q=Math.max(0,1-bx*bx),yc=yb+(X.asim??0)*bx*.4,h=(X.abre??0)*q**.62*.40,a=yc+h*.36,d=yc-h*.64,lab=B.labios;
      const tl=lab*.058*q**.6*(1-.38*Math.exp(-((bx/.13)**2)))+lab*.016*Math.exp(-(((Math.abs(bx)-.20)/.10)**2)),tb=lab*.088*q**.5;
      if(lab>0){if(v>a&&v<a+tl)pon(c,LAB,clamp((a+tl-v)/soft+.5)*.92);if(v<d&&v>d-tb){pon(c,LAB,clamp((v-d+tb)/soft+.5)*.92);pon(c,LUZ,.55*clamp(1-Math.hypot(bx/.35,(v-d+tb*.45)/(tb*.30))));}}
      if(h>.012&&v<a&&v>d){pon(c,[84*lz,26*lz,36*lz],Math.min((a-v)/soft,(v-d)/soft)+.3);const ds=Math.min(h*lerp(.10,.82,X.sup??.28),.075),dl=h*lerp(.04,.62,X.lengua??.45);
        if((X.dientes??0)>.5?Math.abs(v-yc)>0:(a-v)<ds)pon(c,[246*lz,240*lz,226*lz],(X.dientes??0)>.5?1:((ds-(a-v))/soft+.5));else if(v-d<dl)pon(c,[196,92,92],(dl-(v-d))/soft*.7);if((X.dientes??0)>.5)pon(c,TINTA,borde(v-yc,.005)*.7);}
      const g=(.0125-.004*lab)*(.5+.5*q**.3);pon(c,TINTA,Math.max(borde(v-a,g),borde(v-d,g))*(h>.012?1:.9));
      if((X.boca??0)>.3&&Math.abs(Math.abs(bx)-1.02)<.06)pon(c,TINTA,borde(v-yc-.012,.006)*.6);
    }}
  };
}

/** Dibuja la cabeza en volumen en la malla. `x`: expresión, mirada y parpadeo del instante. */
export function testa3d(M,P,m,mats,x){
  if(P.rig.aspecto.cabeza3d.rostro.avanzado)return testaAvanzada(M,P,m,mats,x);
  const {rig,cabeza:C}=P,[rx,ry,rz]=rig.cuerpo.cabeza,o=C.centro,q=C.q,A=rig.aspecto.cabeza3d,R=A.rostro,F=R.forma,col=rig.aspecto.colores??{};
  // Superelipse con mandíbula, mentón en V y pómulos: el contorno del perfil sale de aquí.
  const pt=(az,y,k=1)=>{
    const h=Math.max(0,1-Math.abs(y)**2.35)**(1/2.35),j=lerp(F.mandibula,1,suave((y+1)/.95))*(1-F.menton*.60*(1-suave((y+1)/.72)))*(1+F.pomulos*.07*Math.exp(-(((y+.10)/.24)**2))*Math.abs(Math.sin(az)))*(1+F.frente*.05*suave((y-.2)/.6));
    const d=rot(q,[rx*j*h*Math.sin(az)*k,ry*y*(y<0?F.cara:1)*(k>1?1+(k-1)*Math.abs(y)**2:1),rz*h*Math.cos(az)*k*(Math.cos(az)<0?F.nuca:1)]);return add(o,d);};
  const malla=(Fi,N,G,mat)=>{const b=M.nv;for(let i=0;i<=Fi;i++)for(let j=0;j<=N;j++){const [p,u,v]=G(i/Fi,j/N);M.v(p[0],p[1],p[2],u,v);}
    for(let i=0;i<Fi;i++)for(let j=0;j<N;j++){const a=b+i*(N+1)+j,b2=a+1,d=a+N+1,e=d+1;M.t(a,b2,e,mat);M.t(a,e,d,mat);}};
  const Y=t=>-Math.cos(t*Math.PI);
  malla(22,34,(i,j)=>{const az=(j*2-1)*Math.PI,y=Y(i);return [pt(az,y),az,y];},m.cara);
  mats[m.cara].pinta=pintorRostro(R,x.expresion??{},x.mirada??[0,0],x.suavidad,col.piel,col.pelo);
  // Nariz: punta en volumen y, si la forma lo pide, un puente que en el perfil dibuja la línea de la nariz.
  const N=NARICES[R.nariz.forma]??NARICES.boton,tn=R.nariz.tam,yn=R.nariz.y+N.y,pn=pt(0,yn),fr=rot(q,[0,0,1]);
  elipsoide(M,add(pn,rot(q,[0,ry*(N.sube??0)*.06,rz*N.punta[2]*tn*.20])),qMul(q,qEje([1,0,0],-(N.sube??0))),N.punta.map((v,i)=>v*[rx,ry,rz][i]*tn),m.nariz,{la:10,lo:16});
  if(N.puente){const a=pt(0,yn+.20),b=pn,c=mad(mix3(a,b,.5),fr,rz*.035*N.puente);elipsoide(M,c,q,[rx*.055*tn,ry*.15,rz*.06*N.puente*tn],m.nariz,{la:8,lo:10});}
  for(const s of [1,-1])elipsoide(M,pt(s*1.60,-.13),qMul(q,qEje([0,1,0],s*.35)),[rx*.11*R.orejas,ry*.18*R.orejas,rz*.13*R.orejas],m.oreja,{la:7,lo:10});
  pelo3d(M,P,pt,malla,A.pelo??{},m,mats);
  accesorios3d(M,P,pt,A.accesorios??[],m,R);
}
const mix3=(a,b,k)=>[lerp(a[0],b[0],k),lerp(a[1],b[1],k),lerp(a[2],b[2],k)];
const MUESTRAS=muestrasCara();
/**
 * Cabeza con el espacio facial completo: la misma superelipse, deformada por región y por la expresión del instante, con
 * más muestras en la cara; nariz, orejas, incisivos, papada y barba larga en volumen; y el pintor por capas.
 */
function testaAvanzada(M,P,m,mats,x){
  const {rig,cabeza:C}=P,[rx,ry,rz]=rig.cuerpo.cabeza,o=C.centro,q=C.q,A=rig.aspecto.cabeza3d,R=A.rostro,F=R.forma,K=R.cabeza,col=rig.aspecto.colores??{},X=x.expresion??{};
  const D=campoCara(R,X,rx,ry,rz);
  const ptL=(az,y,k=1)=>{
    const h=Math.max(0,1-Math.abs(y)**2.35)**(1/2.35),j=lerp(F.mandibula,1,suave((y+1)/.95))*(1-F.menton*.60*(1-suave((y+1)/.72)))*(1+F.pomulos*.07*Math.exp(-(((y+.10)/.24)**2))*Math.abs(Math.sin(az)))*(1+F.frente*.05*suave((y-.2)/.6)),d=D(az,y);
    return [rx*K.ancho*j*h*Math.sin(az)*k+d[0],ry*y*(y<0?F.cara:1)*(k>1?1+(k-1)*Math.abs(y)**2:1)+d[1],rz*K.profundidad*h*Math.cos(az)*k*(Math.cos(az)<0?F.nuca:1)+d[2]];};
  const mundo=l=>add(o,rot(q,l)),pt=(az,y,k=1)=>mundo(ptL(az,y,k));
  const malla=(Fi,N,G,mat)=>{const b=M.nv;for(let i=0;i<=Fi;i++)for(let j=0;j<=N;j++){const [p,u,v]=G(i/Fi,j/N);M.v(p[0],p[1],p[2],u,v);}
    for(let i=0;i<Fi;i++)for(let j=0;j<N;j++){const a=b+i*(N+1)+j,b2=a+1,d=a+N+1,e=d+1;M.t(a,b2,e,mat);M.t(a,e,d,mat);}};
  {const {Y,AZ}=MUESTRAS,b=M.nv,n=AZ.length;for(const y of Y)for(const az of AZ){const p=pt(az,y);M.v(p[0],p[1],p[2],az,y);}
    for(let i=0;i<Y.length-1;i++)for(let j=0;j<n-1;j++){const a=b+i*n+j,b2=a+1,d=a+n,e=d+1;M.t(a,b2,e,m.cara);M.t(a,e,d,m.cara);}}
  mats[m.cara].pinta=pintorRostro2(R,X,x.mirada??[0,0],x.suavidad,col.piel,col.pelo);
  // La rojez de la nariz va en su propio material: se calcula desde el color de piel, así que no se acumula entre fotogramas.
  if(col.piel){const hx=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),p=hx(col.piel),Mq=R.maquillaje.nariz,k=Mq?1:.40*R.piel.rojez,o=Mq?hx(Mq):[214,82,76],nm=mats[m.nariz];nm.rgb=p.map((v,i)=>v+(o[i]-v)*k);nm.oscuro=nm.rgb.map((v,i)=>v*[.74,.70,.78][i]);}
  const r3=[rx,ry,rz];
  // Mechones de la barba larga: franjas más oscuras a lo largo, que ondulan un poco.
  if(R.vello.barba==='larga'&&m.barba!==undefined){const mb=mats[m.barba];mb.uv=true;mb.pinta=(u,v,cc)=>{const k=u*15+Math.sin(v*6)*.35,f=k-Math.floor(k);if(f<.24){cc[0]*=.84;cc[1]*=.84;cc[2]*=.84;}};}
  nariz3d(M,R,ptL,mundo,q,r3,m);orejas3d(M,R,ptL,mundo,q,r3,m);dientes3d(M,R,X,ptL,mundo,q,r3,m);papada3d(M,R,ptL,mundo,r3,m.cara);barba3d(M,R,P,ptL,mundo,q,r3,m.barba??m.pelo);
  if(A.cabello)cabello3d(M,A.cabello,ptL,mundo,q,P.H.torax.q,r3,{ancho:K.ancho,profundidad:K.profundidad,nuca:F.nuca},m,mats,col.piel??'#e0a987');
  else pelo3d(M,P,pt,malla,A.pelo??{},m,mats);
  accesorios3d(M,P,pt,A.accesorios??[],m,R);
}

/** Peinados en volumen. `linea(az)`: altura del nacimiento del pelo; el casco cubre desde ahí hasta la coronilla. */
const PEINADOS={
  corto:{frente:.50,lado:.04,nuca:-.52,volumen:.10,lados:.40,sienes:.10},raya:{frente:.54,lado:.06,nuca:-.50,volumen:.12,raya:.42,lados:.35,sienes:.12},rapado:{frente:.50,lado:.08,nuca:-.50,volumen:.025},
  flequillo:{frente:.24,lado:.02,nuca:-.50,volumen:.10,recto:true},bob:{frente:.30,lado:.02,nuca:-.50,volumen:.11,cae:.72,abre:.80},
  larga:{frente:.44,lado:.02,nuca:-.50,volumen:.10,cae:2.6,abre:.62,raya:0,centro:true},coleta:{frente:.48,lado:.03,nuca:-.40,volumen:.07,coleta:true},
  mono:{frente:.48,lado:.03,nuca:-.40,volumen:.07,mono:true},rizos:{frente:.42,lado:.0,nuca:-.50,volumen:.12,rizos:.17},afro:{frente:.40,lado:-.05,nuca:-.55,volumen:.30,rizos:.24},
  calvo:{calvo:true},coronilla:{frente:.02,lado:-.06,nuca:-.52,volumen:.035,corona:.52}
};
function pelo3d(M,P,pt,malla,pe0,m,mats){
  const pe={...PEINADOS[pe0.tipo??'corto'],...pe0},{rig,cabeza:C}=P,[rx,ry,rz]=rig.cuerpo.cabeza,o=C.centro,q=C.q;if(pe.calvo)return;
  const ond=pe.onda??0,linea=az=>{const k=Math.abs(az)/Math.PI;let y=k<.5?lerp(pe.frente+ond*Math.sin(az*5+.6),pe.lado,suave((k-(pe.recto?.20:.14))/.30)):lerp(pe.lado,pe.nuca,suave((k-.5)/.22));
    if((pe.raya||pe.centro)&&k<.30)y+=.07*Math.exp(-(((az-(pe.raya??0)*.6)/.12)**2));if(pe.sienes&&k<.42)y+=pe.sienes*Math.exp(-(((k-.20)/.07)**2));return y;};
  // Brillo del pelo: una banda clara que sigue la forma de la cabeza, y la raya si la hay.
  const mat=mats[m.pelo];mat.uv=true;mat.pinta=(u,v,c,t)=>{const b=Math.exp(-(((v-.62-.06*Math.cos(u*2))/.07)**2))*clamp(1-Math.abs(u)/2.6);if(b>.02){c[0]+=(255-c[0])*b*.16;c[1]+=(240-c[1])*b*.16;c[2]+=(230-c[2])*b*.16;}
    if((pe.raya||pe.centro)&&v>.5&&Math.abs(u-(pe.raya??0)*.6)<.025)for(let i=0;i<3;i++)c[i]*=.62;};
  if(pe.corona){ // herradura: de sien a sien por la nuca; la frente y la coronilla quedan despejadas
    const a0=Math.PI*.40;
    malla(8,40,(i,j)=>{const a=lerp(a0,2*Math.PI-a0,j),az=a>Math.PI?a-2*Math.PI:a,k=Math.abs(az)/Math.PI,l=linea(az),top=lerp(l,lerp(.20,pe.corona,suave((k-.50)/.50)),suave((k-.40)/.13)),y=lerp(l,top,i);return [pt(az,y,1+pe.volumen*(.4+.6*suave((k-.40)/.13))),az,y];},m.pelo);return;}
  malla(14,44,(i,j)=>{const az=(j*2-1)*Math.PI,l=linea(az),y=Math.sin(lerp(Math.asin(clamp(l,-.98,.98)),Math.PI/2,i)),vol=pe.volumen*suave(i*5)*lerp(pe.lados??1,1,suave((y-.30)/.45));return [pt(az,Math.min(1,y),1+vol+.004),az,y];},m.pelo);
  // Melena: cae por detrás y, si es larga, enmarca la cara por delante; sigue al tronco al bajar.
  if(pe.cae){const ab=pe.abre,cae=pe.cae;
    malla(10,30,(i,j)=>{const az=lerp(ab,2*Math.PI-ab,j),y=lerp(.12,-cae,i),k=1+pe.volumen+.02+.05*suave(-y/1.2);const p=pt(az,Math.max(-.30,y),k),b=add(p,rot(qSlerp(q,P.H.torax.q,suave(i*1.15)*.85),[0,Math.min(0,y+.30)*ry,0]));
      return [add(b,rot(q,[0,0,-rz*.04*suave(-y)])),az,y];},m.pelo);}
  if(pe.rizos){const N2=pe.n??(pe.volumen>.2?120:80),g=Math.PI*(3-Math.sqrt(5));
    for(let i=0;i<N2;i++){const y=1-2*(i+.5)/N2,az=((i*g+Math.PI)%(2*Math.PI))-Math.PI;if(y<linea(az)+.03)continue;const r=ry*pe.rizos*(.86+.28*((i*7919%97)/97));elipsoide(M,pt(az,Math.min(.97,y),1+pe.volumen),q,[r,r,r],m.rizo,{la:6,lo:8});}}
  if(pe.mono)elipsoide(M,add(o,rot(q,[0,ry*.98,-rz*.50])),q,[rx*.32,ry*.28,rz*.32],m.pelo,{la:8,lo:12});
  if(pe.coleta){const a=add(o,rot(q,[0,ry*.45,-rz*1.02])),T=[a,add(a,rot(q,[0,-ry*.15,-rz*.25])),add(a,rot(qSlerp(q,P.H.torax.q,.6),[0,-ry*1.05,-rz*.30]))];
    const R=[rx*.24,rx*.20,rx*.10];elipsoide(M,a,q,[rx*.16,ry*.13,rz*.12],m.extra??m.pelo,{la:6,lo:8});
    tubo(M,T.map((p,i)=>{const d=norm(sub(T[Math.min(2,i+1)],T[Math.max(0,i-1)])),u=norm(cross(d,[1,0,0]),[0,0,1]),v=cross(d,u);return {c:p,u:mul(u,R[i]),v:mul(v,R[i])};}),m.pelo,{seg:12,fin:true});}
}
/** Accesorios con volumen: gafas con montura y patillas, pendientes y gorro. Barba, bigote, pecas y arrugas se pintan. */
function accesorios3d(M,P,pt,L,m,R){
  const {rig,cabeza:C}=P,[rx,ry,rz]=rig.cuerpo.cabeza,q=C.q,O=R.ojos;
  for(const a0 of L){const a=typeof a0==='string'?{tipo:a0}:a0;
    if(a.tipo==='gafas'){const r=O.ancho*1.35*rx,g=rx*.014;for(const s of [1,-1]){const cn=pt(s*O.x,O.y,1.07),ft=rot(q,[0,0,1]),X=rot(q,[1,0,0]),Yv=rot(q,[0,1,0]),R2=[];
      for(let i=0;i<=24;i++){const t=i/24*2*Math.PI,p=add(cn,add(mul(X,Math.cos(t)*r*(a.ancho??1)),mul(Yv,Math.sin(t)*r*.80)));R2.push({c:p,u:mul(ft,g),v:mul(norm(add(mul(X,Math.cos(t)),mul(Yv,Math.sin(t)))),g)});}
      tubo(M,R2,m.montura??m.extra,{seg:6});
      // En el espacio facial nuevo la patilla sale de la parte alta de la montura, como en unas gafas de verdad (a la altura
      // del ojo tapaba el ojo de perfil); la primera versión conserva la suya.
      const sube=R.avanzado?r*.55:0,e=pt(s*1.50,O.y+sube/rig.cuerpo.cabeza[1],1.04),f=add(add(cn,mul(X,s*r*(R.avanzado?.96:1))),mul(Yv,sube));tubo(M,[f,mix3(f,e,.5),e].map(p=>({c:p,u:mul(Yv,g*.8),v:mul(ft,g*.8)})),m.montura??m.extra,{seg:6});}
      const b0=pt(.16,O.y,1.09),b1=pt(-.16,O.y,1.09);tubo(M,[b0,b1].map(p=>({c:p,u:mul(rot(q,[0,1,0]),g*.8),v:mul(rot(q,[0,0,1]),g*.8)})),m.montura??m.extra,{seg:6});}
    // Horquilla: una pinza alargada sobre el pelo, en la sien del lado pedido, inclinada hacia atrás.
    if(a.tipo==='horquilla'){const s=a.lado==='der'?-1:1,c=pt(s*(a.x??1.05),a.y??.62,a.z??1.45),k=qMul(q,qEje([0,0,1],s*(a.giro??.55)));elipsoide(M,c,k,[rx*.16,rx*.032,rx*.035],m.horquilla??m.montura??m.extra,{la:6,lo:10});}
    // Tocado: corona de rosas (blancas, una mayor al lado) con hojas entre ellas, sobre el pelo.
    if(a.tipo==='tocado'){const k=a.k??1.42,y=a.y??.60;for(let i=0;i<9;i++){const az=lerp(-1.75,1.75,i/8)*(a.lado==='der'?-1:1),c=pt(az,y+.06*Math.cos(az),k),gr=(i===1?.30:i%2?.20:.15)*(a.tam??1);
        elipsoide(M,c,q,[rx*gr,rx*gr*.85,rx*gr],m.flor??m.extra,{la:6,lo:9});if(i<8){const c2=pt(lerp(-1.75,1.75,(i+.5)/8)*(a.lado==='der'?-1:1),y+.02,k-.02);elipsoide(M,c2,qMul(q,qEje([0,0,1],.6)),[rx*.15,rx*.06,rx*.09],m.hoja??m.extra,{la:5,lo:7});}}}
    // Velo: una tela que nace detrás de la corona y cae por la espalda, abriéndose hacia abajo (se ve por las dos caras).
    if(a.tipo==='velo'){const F=14,N=16,b0=M.nv,Lg=ry*(a.largo??8),abajo=[0,-1,0],an=a.ancho??1.25,y0=a.y??.68;
      // Cae por detrás bajo la corona, se abre hacia abajo y hace pliegues ondulados (opaco: los renderizadores no mezclan).
      for(let i=0;i<=F;i++)for(let j=0;j<=N;j++){const f=i/F,u=j/N,az=Math.PI+lerp(-an,an,u)*(1+.35*f),top=pt(az,y0-.15*f,(a.k??1.38)+1.15*f),cen=pt(Math.PI,y0,.3),out=norm(sub(top,cen));
        const pl=Math.sin(u*Math.PI*7)*ry*.14*f,p=add(add(top,mul(abajo,Lg*f*(1-.06*Math.cos(u*Math.PI*7)*f))),mul(out,ry*.65*f*f+pl));M.v(p[0],p[1],p[2],f,u);}
      for(let i=0;i<F;i++)for(let j=0;j<N;j++){const A=b0+i*(N+1)+j,B=A+1,D=A+N+1,E=D+1;M.t(A,B,E,m.velo??m.extra);M.t(A,E,D,m.velo??m.extra);}}
    if(a.tipo==='pendientes')for(const s of [1,-1])elipsoide(M,pt(s*1.58,-.34,1.02),q,[rx*.045,rx*.045,rx*.045],m.joya??m.extra,{la:6,lo:8});
    if(a.tipo==='gorro'){const malla=(F,N,G,mat)=>{const b=M.nv;for(let i=0;i<=F;i++)for(let j=0;j<=N;j++){const p=G(i/F,j/N);M.v(p[0],p[1],p[2],0,0);}for(let i=0;i<F;i++)for(let j=0;j<N;j++){const A=b+i*(N+1)+j,B=A+1,D=A+N+1,E=D+1;M.t(A,B,E,mat);M.t(A,E,D,mat);}};
      malla(8,36,(i,j)=>{const az=(j*2-1)*Math.PI,y=lerp(.28,1,i);return pt(az,Math.sin(lerp(Math.asin(.28),Math.PI/2,i)),1.17+.04*(1-i));},m.gorro??m.extra);}
  }
}
