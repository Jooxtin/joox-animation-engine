// Cabello modular por mechones. Un cuero cabelludo pintado da el color de fondo, el nacimiento del pelo, el degradado de
// los lados y la coronilla despejada; encima, mechones en volumen (cintas que se afinan hacia la punta) nacen de puntos
// repartidos por el cuero, se peinan siguiendo un campo de direcciones (la raya, la coronilla y la gravedad) y chocan con
// la cabeza, el cuello y los hombros. Flequillos, recogidos, texturas, largos y degradados son componentes que se
// combinan: ninguno conoce un peinado concreto. Es el método de los editores de personajes y de los sistemas de pelo por
// guías («hair cards» y grooming por campos de dirección), resuelto en geometría para el rasterizador de tinta.
import {clamp,lerp,suave,add,sub,mul,mad,dot,cross,len,norm,rot,qSlerp} from './vec.mjs';
import {tubo} from './piel.mjs';

const N=(d,a,b)=>({t:'n',d,a,b}),O=(d,o)=>({t:'o',d,o}),C=d=>({t:'c',d}),B=d=>({t:'b',d});
/** Controles del cabello: número con rango, opción, color o sí/no. */
export const CABELLO=Object.freeze({
  largo:N(.30,0,2.2),textura:O('liso',['liso','ondulado','rizado','afro']),onda:N(.5,0,1),volumen:N(.35,0,1),densidad:N(.6,.2,1),grosor:N(.5,0,1),desorden:N(.2,0,1),
  linea:O('redonda',['recta','redonda','entradas','pico','alta']),frente:N(.52,.30,.80),entradas:N(0,0,1),coronilla:N(0,0,1),
  raya:O('ninguna',['ninguna','izquierda','derecha','centro']),direccion:O('atras',['atras','lado','arriba','adelante']),
  flequillo:O('ninguno',['ninguno','recto','lateral','cortina','mechones','tupe','corto']),flequilloLargo:N(.5,0,1),
  lados:N(1,0,1),nuca:N(1,0,1),degradado:N(0,0,1),
  recogido:O('ninguno',['ninguno','coleta','moño','moño-bajo','dos-coletas','media-coleta','trenza']),recogidoLargo:N(.8,.2,2),
  delante:B(false),color:C('#2b2226'),puntas:C(null),mechas:C(null),cantidadMechas:N(.2,0,1),canas:N(0,0,1),brillo:N(.5,0,1),goma:C('#2b2b33'),semilla:N(0,0,9999),masas:N(0,0,1)
});
const COLOR=/^#[0-9a-fA-F]{6}$/;
/** Comprueba la ficha y completa los valores por defecto; dice qué campo falla y su rango u opciones. */
export function resolverCabello(c={}){
  if(!c||typeof c!=='object'||Array.isArray(c))throw new RangeError('cabello: debe ser un objeto');
  const o={};
  for(const k of Object.keys(c))if(!CABELLO[k])throw new RangeError(`cabello: no existe «${k}»; hay ${Object.keys(CABELLO).join(', ')}`);
  for(const [k,e] of Object.entries(CABELLO)){const v=c[k]??e.d;
    if(e.t==='n'&&!(typeof v==='number'&&Number.isFinite(v)&&v>=e.a-1e-9&&v<=e.b+1e-9))throw new RangeError(`cabello: «${k}» vale ${v} y debe estar entre ${e.a} y ${e.b}`);
    if(e.t==='o'&&!e.o.includes(v))throw new RangeError(`cabello: no existe ${k} «${v}»; hay ${e.o.join(', ')}`);
    if(e.t==='c'&&v!==null&&!(typeof v==='string'&&COLOR.test(v)))throw new RangeError(`cabello: «${k}» debe ser un color #rrggbb`);
    if(e.t==='b'&&typeof v!=='boolean')throw new RangeError(`cabello: «${k}» debe ser true o false`);
    o[k]=v;}
  return o;
}

const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
/** Curva Catmull-Rom centrípeta por los puntos `P`, remuestreada en `n` puntos equidistantes en longitud de arco. */
function catmull(P,n){
  const L=P.length,q=i=>P[Math.max(0,Math.min(L-1,i))],dd=(a,b)=>Math.max(1e-6,Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])**.5);
  const pt=(i,t)=>{const p0=q(i-1),p1=q(i),p2=q(i+1),p3=q(i+2),t1=dd(p0,p1),t2=t1+dd(p1,p2),t3=t2+dd(p2,p3),u=t1+(t2-t1)*t;
    const lerp3=(a,b,ta,tb)=>a.map((v,k)=>(tb-u)/(tb-ta)*v+(u-ta)/(tb-ta)*b[k]);
    const A1=lerp3(p0,p1,0,t1),A2=lerp3(p1,p2,t1,t2),A3=lerp3(p2,p3,t2,t3),B1=lerp3(A1,A2,0,t2),B2=lerp3(A2,A3,t1,t3);return lerp3(B1,B2,t1,t2);};
  const den=[];for(let i=0;i<L-1;i++)for(let k=0;k<8;k++)den.push(pt(i,k/8));den.push(P[L-1].slice());
  const S=[0];for(let i=1;i<den.length;i++)S.push(S[i-1]+Math.hypot(den[i][0]-den[i-1][0],den[i][1]-den[i-1][1],den[i][2]-den[i-1][2]));
  const T=S.at(-1),o=[];let j=0;for(let k=0;k<n;k++){const s=T*k/(n-1);while(j<den.length-2&&S[j+1]<s)j++;const f=(s-S[j])/((S[j+1]-S[j])||1);o.push(den[j].map((v,c)=>v+(den[j+1][c]-v)*f));}
  return o;
}
const azar=(i,j=0)=>{const s=Math.sin(i*127.1+j*311.7+.5)*43758.5453;return s-Math.floor(s);};
const E=2.35;
/**
 * Pinta los mechones: raíz algo más oscura, cada mechón con su tono, puntas y mechas de color, canas y un reflejo
 * anisótropo que cruza el mechón (como el brillo del pelo de animación), que solo aparece en el lado iluminado.
 * En la malla, u = índice del mechón + recorrido (0 raíz, 1 punta) y v = vuelta alrededor de la cinta.
 */
export function pintorCabello(H){
  const base=hx(H.color),pu=H.puntas?hx(H.puntas):null,me=H.mechas?hx(H.mechas):null,gris=[196,194,192],luz=base.map(v=>v+(255-v)*.55),br=H.brillo;
  // Los valores al azar de cada mechón se calculan una vez (la pintura se llama por cada subpíxel).
  const T=new Float32Array(3*4096).fill(-1),val=(i,j,n)=>{if(i<0||i>=4096)return azar(i,n);const o=i*3+j;let x=T[o];if(x<0)x=T[o]=azar(i,n);return x;};
  return (u,v,c,t,l=t)=>{
    // Con masas, color plano de dibujo animado: casi sin variación entre mechones ni raíz oscura.
    const MS=H.masas,i=Math.floor(u),s=u-i,h=val(i,0,0),k=1+(.10*h-.06)*(1-.85*MS);
    let r=c[0]*k,g=c[1]*k,b=c[2]*k;
    if(me&&val(i,1,3)<H.cantidadMechas*.5){const f=.65*(c[0]/Math.max(1,base[0])*.5+.5);r+=(me[0]*f-r)*.75;g+=(me[1]*f-g)*.75;b+=(me[2]*f-b)*.75;}
    // Canas: sal y pimienta fina a lo largo de cada mechón (no mechones enteros grises), más cuanto más canoso.
    if(H.canas>0){const f=.62+.38*t,fino=.82+.18*Math.sin(v*18.8+h*9+s*4),w=Math.min(1,H.canas*(.80+.30*h))*fino;r+=(gris[0]*f-r)*w;g+=(gris[1]*f-g)*w;b+=(gris[2]*f-b)*w;}
    if(pu){const a=s*s*.85,f=.70+.30*t;r+=(pu[0]*f-r)*a;g+=(pu[1]*f-g)*a;b+=(pu[2]*f-b)*a;}
    const raiz=1-(.14-.14*suave(s/.18))*(1-.8*MS);r*=raiz;g*=raiz;b*=raiz;
    // Reflejo: el anillo de luz del pelo de animación. Sale donde la luz llega con un ángulo concreto (una franja
    // continua alrededor de la cabeza), roto en dientes por cada mechón, solo en la cara de la cinta que mira afuera.
    if(br>0&&l>.30){const fuera=Math.max(0,Math.sin(v*6.2832)),d=(l-.68)/(.085*(1-.35*MS)),dientes=lerp(.35+.65*Math.max(0,Math.sin(s*11+h*6.3)),1,MS),q=lerp(Math.min(1,Math.exp(-d*d)),Math.abs(d)<.55&&s>.06&&s<.42?1:0,MS)*fuera*br*lerp(.50,.62,MS)*dientes;
      if(q>.01){r+=(luz[0]-r)*q;g+=(luz[1]-g)*q;b+=(luz[2]-b)*q;}}
    // Con masas: una línea fina de tinta a lo largo de algunos mechones (dibuja la onda dentro del bloque) y la banda de
    // brillo con el borde nítido de la animación, no difuminada.
    if(MS>0){const ln=val(i,2,7)<.55?Math.exp(-(((Math.abs(((v*2+.5)%1)-.5))/.035)**2))*suave((s-.08)/.12)*(1-suave((s-.85)/.15)):0;
      if(ln>.05){const k=1-.55*ln*MS;r*=k;g*=k*.92;b*=k*.95;}}
    c[0]=r;c[1]=g;c[2]=b;
  };
}
/** Pinta el cuero cabelludo: el color de fondo más oscuro, el rapado o degradado de los lados y la coronilla con piel. */
export function pintorCuero(H,piel,linea){
  // El fondo encanece igual que los mechones, para que la raya no deje ver el color de antes.
  const P=hx(piel),base=hx(H.color).map((v,i)=>(v+([196,194,192][i]-v)*Math.min(1,H.canas*.9))*.90),corona=H.coronilla;
  return (u,v,c,t)=>{
    const k=Math.abs(u)/Math.PI,lado=Math.exp(-(((k-.52)/.20)**2))*(v<.50?1:Math.max(0,1-(v-.50)/.15)),nucaW=suave((k-.62)/.25)*(v<.25?1:0);
    const a=clamp(lado*(1-H.lados)+nucaW*(1-H.nuca)*.8);
    const sh=.70+.30*t,cr=base[0]*sh,cg=base[1]*sh,cb=base[2]*sh;
    let r=c[0]+(cr-c[0])*.9,g=c[1]+(cg-c[1])*.9,b=c[2]+(cb-c[2])*.9;
    // Rapado: piel tiñida por la sombra del pelo corto, con puntos; con degradado, la sombra crece hacia arriba
    // hasta fundirse con el pelo, como un «fade» de barbería.
    if(a>0){const f=H.degradado>0?suave((v+.30)/.75)*H.degradado:0,tin=.16+.45*f,x=Math.floor(u*95),y=Math.floor(v*75),pt=azar(x,y)<.35+.4*f?.55:0;
      const sr=(P[0]+(base[0]/.8-P[0])*tin)*sh,sg=(P[1]+(base[1]/.8-P[1])*tin)*sh,sb=(P[2]+(base[2]/.8-P[2])*tin)*sh,m=a*(1-pt)*(1-.55*f*suave((v-.18)/.25));
      r+=(sr-r)*m;g+=(sg-g)*m;b+=(sb-b)*m;}
    if(corona>0){const d=Math.hypot((k-1)*2.2,(v-.86)/.5)/(corona*.75);if(d<1.15){const m=clamp((1.15-d)/.3)*.95,pr=P[0]*sh,pg=P[1]*sh,pb=P[2]*sh;r+=(pr-r)*m;g+=(pg-g)*m;b+=(pb-b)*m;}}
    // Nacimiento del pelo: se aclara hacia la piel en la última franja para no dibujar un borde de casco.
    const l=linea(u),bd=(v-l)/.06;if(bd<1){const m=(1-clamp(bd))*.5;r+=(P[0]*sh-r)*m;g+=(P[1]*sh-g)*m;b+=(P[2]*sh-b)*m;}
    c[0]=r;c[1]=g;c[2]=b;
  };
}

/**
 * Geometría del cabello. `ptL(az,y,k)`: punto local de la superficie de la cabeza; `mundo(p)`: a coordenadas de escena.
 * `qT`: giro del tórax, para que lo largo siga al cuerpo. `m`: materiales (cabello, cuero, goma).
 */
export function cabello3d(M,H,ptL,mundo,q,qT,r3,K,m,mats,piel){
  const [rx,ry,rz]=r3,a=rx*K.ancho,c0=rz*K.profundidad,sem=H.semilla,az0=(i,j)=>azar(i+sem*13.7,j);
  // Nacimiento del pelo: frente, sienes, laterales y nuca, con entradas, pico y frente alta.
  const fr=H.frente+(H.linea==='alta'?.12:0)+(H.linea==='recta'?-.03:0);
  const linea=az=>{const k=Math.abs(az)/Math.PI;let y=k<.5?lerp(fr,.05,suave((k-(H.linea==='recta'?.22:.15))/.30)):lerp(.05,-.50,suave((k-.5)/.22));
    const ent=H.entradas+(H.linea==='entradas'?.55:0);if(ent>0)y+=ent*.24*Math.exp(-(((Math.abs(az)-.55)/.20)**2));
    if(H.linea==='pico')y-=.10*Math.exp(-((az/.13)**2));
    // Arco sobre la oreja: el nacimiento rodea la oreja por arriba y baja detrás de ella hacia la nuca.
    y+=.11*Math.exp(-(((Math.abs(az)-1.62)/.30)**2));if(H.linea==='redonda')y+=.03*(1-Math.cos(az*2.2))*(k<.3);return y;};
  // Cuero cabelludo.
  // Bastante denso y algo separado de la cabeza: así no se cruza con la piel (salían motas de tinta en los rapados).
  {const b=M.nv,Fi=18,Nn=60;for(let i=0;i<=Fi;i++)for(let j=0;j<=Nn;j++){const az=(j/Nn*2-1)*Math.PI,l=linea(az),y=Math.sin(lerp(Math.asin(clamp(l,-.98,.98)),Math.PI/2,i/Fi)),p=mundo(ptL(az,Math.min(1,y),1.014));M.v(p[0],p[1],p[2],az,y);}
    for(let i=0;i<Fi;i++)for(let j=0;j<Nn;j++){const p=b+i*(Nn+1)+j,b2=p+1,d=p+Nn+1,e=d+1;M.t(p,b2,e,m.cuero);M.t(p,e,d,m.cuero);}
    const mc=mats[m.cuero];mc.uv=true;mc.pinta=pintorCuero(H,piel,linea);}
  const mc=mats[m.cabello];mc.uv=true;mc.pinta=pintorCabello(H);
  // Con masas, las cintas que se solapan no se perfilan entre sí salvo en saltos grandes: menos líneas, bloques limpios.
  if(H.masas>0)mc.salto=lerp(mc.salto,.032,H.masas);
  if(H.largo<.05&&H.recogido==='ninguno')return;
  // Forma de la cabeza para los choques: la misma superelipse (sin los campos de la cara), un poco hinchada por el volumen.
  const F=p=>{const z=p[2]/(p[2]<0?c0*K.nuca:c0),x=p[0]/a,y=p[1]/ry;return Math.hypot(x,z)**E+Math.abs(y)**E;};
  const fuera=(p,cap)=>{const f=F(p),t=cap**E;if(f<t&&f>1e-9){const s=(t/f)**(1/E);p[0]*=s;p[1]*=s;p[2]*=s;}};
  const normal=p=>norm([p[0]/(a*a),p[1]/(ry*ry),p[2]/(c0*c0)]);
  // El grosor del pelo sobre el cráneo crece con el largo: un corte corto va pegado a la cabeza.
  const vol=H.volumen,rizo=H.textura==='rizado'||H.textura==='afro',sc=H.largo<.35?.30+.70*H.largo/.35:1,cap=1.012+(.10*vol+(rizo?.05:0)+.01)*sc;
  // Frente y cara: la superficie real (con frente abombada y pómulos) también cuenta delante.
  const cara=(p,k)=>{if(p[2]<=0||p[1]<-.95*ry)return;const az=Math.atan2(p[0]/a,p[2]/c0),y=clamp(p[1]/ry,-.99,.99),s=ptL(az,y,k);const hp=Math.hypot(p[0],p[2]),hs=Math.hypot(s[0],s[2]);if(hp<hs&&hp>1e-6){p[0]*=hs/hp;p[2]*=hs/hp;}};
  // Cuello y hombros: lo largo baja por detrás (o por delante si la ficha lo pide) y no atraviesa el cuello.
  const cuerpo=(p,del)=>{if(p[1]>-.55*ry)return;const h=Math.hypot(p[0]/(a*.66),p[2]/(c0*.70));if(h<1){p[0]/=h||1;p[2]/=h||1;}
    if(p[1]<-1.15*ry&&Math.abs(p[0])<a*2.1){const z=del?c0*.80:-c0*.78;if(del?p[2]<z:p[2]>z)p[2]=lerp(p[2],z,clamp((-1.15*ry-p[1])/(.25*ry)));}};
  const despeja=(p,es)=>{if(es||p[2]<.15*c0||p[1]>.42*ry||p[1]<-1.0*ry)return;const m=a*.90;if(Math.abs(p[0])<m)p[0]=Math.sign(p[0]||1)*m;};
  const lado=H.raya==='izquierda'?.42:H.raya==='derecha'?-.42:0,whorl=[0,ry*.72,-c0*.70];
  /** Dirección de peinado en la raíz, antes de proyectarla sobre la superficie. */
  const flujo=(p,az,y)=>{const k=Math.abs(az)/Math.PI,frente=(1-suave((k-.25)/.20))*suave((y-.15)/.25),atras=suave((k-.55)/.25);
    let f=[0,-1,-.3];
    if(frente>0){let g;if(H.raya!=='ninguna'){const s=Math.sign(az-lado)||1;g=[s,-.35,-.25];}
      else g=H.direccion==='atras'?[0,.25,-1]:H.direccion==='arriba'?[0,1.2,-.25]:H.direccion==='adelante'?[0,-.35,1]:[1,-.2,-.3];
      f=f.map((v,i)=>lerp(v,g[i],frente));}
    if(atras>0){const d=norm(sub(p,whorl));f=f.map((v,i)=>lerp(v,d[i]+(i===1?-.8:0),atras*(1-frente)));}
    const sien=Math.exp(-(((k-.45)/.22)**2))*suave((y-.30)/.2)*(1-H.lados);if(sien>0)f=f.map((v,i)=>lerp(v,[0,.35,-1][i],sien));
    return f;};
  const mundoLargo=(p)=>{const y0=-.30*ry;if(p[1]>=y0)return mundo(p);const w=suave((y0-p[1])/(1.2*ry))*.85,qb=qSlerp(q,qT,w);return add(mundo([p[0],y0,p[2]]),rot(qb,[0,p[1]-y0,0]));};
  /** Una bola de rizos: anillos con el índice del mechón para que la pintura la trate como uno. */
  const bola=(p,r)=>{const b0=M.nv,Rr=[];for(let i=1;i<6;i++){const t=-Math.PI/2+Math.PI*i/6,kk=Math.cos(t);Rr.push({c:mundo(mad(p,[0,1,0],r*Math.sin(t))),u:rot(q,[r*kk,0,0]),v:rot(q,[0,0,-r*kk]),m:idx+i/6});}
    tubo(M,Rr,m.cabello,{seg:7});const s0=M.v(...mundo(mad(p,[0,1,0],-r)),idx,0),s1=M.v(...mundo(mad(p,[0,1,0],r)),idx+.99,0);
    for(let j=0;j<7;j++){const k=(j+1)%7;M.t(s0,b0+k,b0+j,m.cabello);M.t(s1,b0+4*7+j,b0+4*7+k,m.cabello);}idx++;};
  // `masas` (dibujo animado): pocas cintas anchas y gruesas que forman bloques, ondas amplias acompasadas entre vecinos,
  // volumen que se abre bajo la cabeza y puntas afiladas. Con 0 todo queda exactamente como antes.
  // En el pelo corto los bloques apenas se ensanchan: inflarían el corte como una burbuja.
  const MS=H.masas,MSa=MS*clamp((H.largo-.2)/.6,0,1);let idx=0;const anchoBase=ry*(.17+.12*H.grosor)*(1.30-.45*H.densidad)*(1+1.4*MSa);
  /** Un mechón: recorrido simulado (dirección, gravedad, choques) y la cinta que lo viste. */
  const mechon=(raiz,dir,L,{grav=1,tope=null,cap2=cap,ancho=anchoBase,es=false,del=false,atraer=null,afina=.85,pega=.035+.12*vol}={})=>{
    const S=Math.max(4,Math.min(14,Math.round(4+L/ry*5))),h=L/S,pts=[raiz.slice()];let p=raiz.slice(),d=norm(dir);
    const G=grav*clamp(L/(1.1*ry),.12,1.6);
    for(let i=1;i<=S;i++){
      if(atraer){const v=sub(atraer,p),l=len(v);if(l<.09*ry)break;d=norm(add(mul(d,.45),mul(v,.55/l)));}
      else d=norm(add(d,[0,-G*h/ry*.9,0]));
      const pr=p.slice();p=mad(p,d,h);
      fuera(p,cap2);if(!atraer)cara(p,es?1.035:1.02);
      // Adherencia: sobre el cráneo el mechón no se despega más que lo que pide el volumen; lo largo cuelga libre debajo.
      if((p[1]>-.35*ry||H.largo<.35)&&cap2>0){const rr=F(p)**(1/E),mx=cap2+pega*sc*(1+i/S)*(p[1]<0&&H.largo<.35?Math.max(.2,1+p[1]/ry*1.2):1);if(rr>mx){const k=mx/rr;p[0]*=k;p[1]*=k;p[2]*=k;}}
      cuerpo(p,del);despeja(p,es);
      d=norm(sub(p,pr),d);
      // La punta se recorta justo donde cruza la línea de corte (el paso entero la pasaría de largo).
      if(tope&&tope(p)){let lo=0,hi=1;for(let it=0;it<5;it++){const mid=(lo+hi)/2;tope(add(pr,mul(sub(p,pr),mid)))?hi=mid:lo=mid;}if(lo>.05)pts.push(add(pr,mul(sub(p,pr),lo)));break;}
      pts.push(p.slice());
    }
    if(pts.length<2)return;
    // Con masas, el recorrido se vuelve una curva suave (Catmull-Rom centrípeta) remuestreada por longitud de arco:
    // sin quiebros entre pasos de la simulación y con muchos más anillos para una silueta curva.
    if(MS>0&&pts.length>2){const sp=catmull(pts,Math.max(10,Math.min(44,pts.length*4)));pts.length=0;pts.push(...sp);}
    // Ondas y rizos: desplazamientos que crecen desde la raíz, a lo largo de la cinta.
    const n=pts.length,on=(H.textura==='ondulado'?H.onda*ry*.07:H.textura==='rizado'?H.onda*ry*.10:0)*(1+.5*MS),lam=(H.textura==='rizado'?ry*.28:ry*.62)*(1+1.8*MS);
    // Con masas, la fase sale de dónde nace el mechón (los vecinos ondulan juntos), no del azar.
    const az1=Math.atan2(raiz[0],raiz[2]),fase=lerp(az0(idx,5)*6.28,az1*1.3+raiz[1]/ry*.8,MS),des=H.desorden*(1-.6*MS);
    const R=[];let acc=0;
    for(let i=0;i<n;i++){const P0=pts[i],dd=norm(sub(pts[Math.min(n-1,i+1)],pts[Math.max(0,i-1)])),out=norm(sub(P0,mul(dd,dot(P0,dd))),[0,0,-1]),bi=norm(cross(out,dd));
      if(i)acc+=len(sub(P0,pts[i-1]));const s=i/(n-1),ph=acc/lam*6.28+fase,cre=suave(s*3);
      let P=P0;if(on){P=mad(P,bi,on*Math.sin(ph)*cre);if(H.textura==='rizado')P=mad(P,out,on*.7*Math.cos(ph)*cre);}
      if(des>0)P=mad(P,bi,des*ry*.05*(az0(idx,11+i)-.5)*cre);
      // Volumen de melena: lo que cae bajo la cabeza se abre hacia fuera, más en el centro del largo que en la punta.
      if(MS>0&&P0[1]<-.6*ry){const ab=[P0[0],0,P0[2]],l=len(ab)||1;P=mad(P,mul(ab,1/l),MS*vol*ry*.22*Math.sin(Math.PI*Math.min(1,s*1.15))*suave((-.6*ry-P0[1])/(.5*ry)));}
      // Puntas en gancho: el último tramo se curva hacia fuera y vuelve, como un mechón dibujado.
      if(MS>0){const k=suave((s-.74)/.26);if(k>0){const g=(az0(idx,13)>.5?1:-1);P=mad(P,out,MS*ry*.10*k*k);P=mad(P,bi,g*MS*ry*.07*Math.sin(Math.PI*k));}
        // Las puntas se abren en abanico (cada mechón hacia su lado) para que se lean sueltas, no como un casco.
        const ab=suave((s-.55)/.45);if(ab>0)P=mad(P,bi,(az0(idx,17)-.5)*MS*ry*.22*ab);}
      // Perfil de grosor de dibujo: raíz algo estrecha, cuerpo ancho y punta afilada.
      const perfil=lerp(1-afina*s**1.25,(.62+.48*Math.sin(Math.PI*Math.min(1,s**.8*1.05)))*(1-s**2.2),MS),w=ancho*perfil*(.85+.3*az0(idx,2));
      R.push({c:mundoLargo(P),u:rot(q,mul(cross(out,dd),w)),v:rot(q,mul(out,w*lerp(.30,.55,MS))),m:idx+Math.min(.999,s)});}
    const b0=M.nv;tubo(M,R,m.cabello,{seg:MS>0?10:6,fin:true,uv:true});if(MS>0)envolvente(b0);idx++;};
  // Con masas, la luz sigue el volumen de la melena entera (esfera arriba, cilindro hacia abajo) y no cada cinta: así el
  // sombreado queda en dos tonos limpios y el brillo forma una banda continua, como en el dibujo animado.
  const hc=mundo([0,0,0]),eje=rot(q,[0,1,0]);
  function envolvente(b0){const P=M.P,Nn=M.N;for(let i=b0;i<M.nv;i++){const k=i*3,d=[P[k]-hc[0],P[k+1]-hc[1],P[k+2]-hc[2]],t=dot(d,eje),rad=norm(t>0?d:sub(d,mul(eje,t)),eje);
    const l=Math.hypot(Nn[k],Nn[k+1],Nn[k+2])||1,w=.8*MS;Nn[k]=lerp(Nn[k]/l,rad[0],w);Nn[k+1]=lerp(Nn[k+1]/l,rad[1],w);Nn[k+2]=lerp(Nn[k+2]/l,rad[2],w);}}
  // Raíces repartidas por igual sobre el cuero (puntos de Fibonacci), solo por encima del nacimiento.
  const total=Math.round((H.textura==='afro'?150:42+60*H.densidad)*(H.largo<.35?.9:1)*(1-.5*MS)),gold=Math.PI*(3-Math.sqrt(5));
  const raices=[];for(let i=0;i<total*2.2;i++){const y=1-2*(i+.5)/(total*2.2),az=((i*gold+Math.PI)%(2*Math.PI))-Math.PI;if(y<linea(az)+.02||y<-.62)continue;
    const k=Math.abs(az)/Math.PI;if(H.coronilla>0&&Math.hypot((k-1)*2.2,(y-.86)/.5)<H.coronilla*.72)continue;raices.push([az,y]);}
  const flq=H.flequillo!=='ninguno',enFleq=(az,y)=>flq&&Math.abs(az)<1.05&&y<linea(az)+.30&&Math.abs(az)/Math.PI<.34;
  const largoEn=(az,y)=>{const k=Math.abs(az)/Math.PI,ws=Math.exp(-(((k-.52)/.20)**2))*(y<.45?1:Math.max(0,1-(y-.45)/.2)),wn=suave((k-.62)/.25)*(y<.2?1:0);
    // Largo: lo que cae el pelo bajo el nacimiento. ,05 muy corto · ,12 corto · ,25 orejas · ,45 mandíbula · ,7 hombros · 1,2 media espalda · 2 cintura.
    const Lr=H.largo*1.6+Math.max(0,H.largo-.5)*1.6;return (Lr*lerp(1,H.lados,ws)*lerp(1,H.nuca,wn)+.04)*ry;};
  const reco=H.recogido;
  const punto={coleta:[0,ry*.36,-c0*1.04],trenza:[0,ry*.30,-c0*1.04],'moño':[0,ry*1.06,-c0*.55],'moño-bajo':[0,-ry*.22,-c0*1.0],'media-coleta':[0,ry*.46,-c0*1.0]}[reco];
  // Afro: el volumen lo forman bolas de rizos sobre una cáscara amplia; la silueta queda ondulada, no lisa.
  if(H.textura==='afro'&&reco==='ninguno'){const cap3=1.03+.42*vol+.18*H.largo;
    for(const [az,y] of raices){let p=ptL(az,y,1);const r=ry*(.10+.07*H.onda)*(.8+.4*az0(idx,1));p=mul(p,cap3*(1+.04*(az0(idx,4)-.5)));cuerpo(p,false);despeja(p,false);
      bola(p,r);}
    return;}
  // Zona rapada de los lados (y de la nuca): ahí no nace pelo largo y los mechones de arriba no entran.
  const rapado=(az,y)=>{const k=Math.abs(az)/Math.PI,ws=Math.exp(-(((k-.52)/.22)**2)),wn=suave((k-.62)/.25);return Math.max(ws*(1-H.lados)*(y<.40?1:clamp(1-(y-.40)/.12)),wn*(1-H.nuca)*(y<.10?1:clamp(1-(y-.10)/.12)));};
  for(const [az,y] of raices){
    if(enFleq(az,y)||rapado(az,y)>.5)continue;
    const p0=ptL(az,y,1.004),n=normal(p0),lift=mad(p0,n,ry*.02*vol);
    let f=flujo(p0,az,y);f=sub(f,mul(n,dot(f,n)));
    const media=reco==='media-coleta'&&y>.30;
    if(punto&&(reco!=='media-coleta'||media)){const G=reco==='dos-coletas'?null:punto;mechon(lift,f,ry*3,{atraer:G,cap2:1.012+.03*vol,ancho:anchoBase*.9,afina:.15,pega:.02});continue;}
    if(reco==='dos-coletas'){const s=Math.sign(az)||1;mechon(lift,f,ry*3,{atraer:[s*a*1.02,ry*.22,-c0*.52],cap2:1.012+.03*vol,ancho:anchoBase*.9,afina:.15,pega:.02});continue;}
    // Línea de corte: cada mechón crece hasta ella, así las puntas solo asoman en el borde del corte, como en un corte
    // de verdad, y no en filas por toda la cabeza.
    // La línea se mide donde está la punta: justo bajo el nacimiento en las sienes, en la nuca detrás, y lo que pida el largo.
    const D=largoEn(az,y)/ry;if(D<.035)continue;const jit=1+H.desorden*.35*(azar(az*31,y*17)-.5)+MS*.24*(azar(az*13,y*7)-.5);// con masas, largos escalonados: las puntas no acaban en una línea
    const hem=p=>{const z=Math.atan2(p[0]/a,p[2]/c0);return linea(z)-largoEn(z,-.2)/ry*jit;};
    const kf=(1-suave((Math.abs(az)/Math.PI-.25)/.20))*suave((y-.15)/.25),arr=H.direccion==='arriba'&&H.raya==='ninguna'?kf:0;
    // Con masas, los mechones del borde de la frente no se ensanchan: un bloque ancho ahí caería sobre la cara.
    mechon(lift,f,ry*(D+2.0),{ancho:anchoBase*(1-.6*MS*(1-suave((Math.abs(az)/Math.PI-.22)/.14))),grav:H.largo<.35?.25*(1-arr):1,del:H.delante&&Math.abs(az)<1.3,afina:H.largo<.35?.55+.3*H.desorden:.80,pega:.035+.12*vol+.18*arr,
      // Fuera de los flequillos, ningún mechón baja por la frente: se para en el nacimiento.
      tope:p=>{const z=Math.atan2(p[0]/a,p[2]/c0),yy=p[1]/ry;return yy<hem(p)||(H.lados<.6||H.nuca<.6)&&rapado(z,yy)>.55||Math.abs(z)<1.15&&p[2]>0&&yy<linea(z)-.03&&yy>-.2;}});
  }
  // Flequillo: mechones que nacen en la frente y caen sobre ella hasta su línea de corte.
  if(flq){const st=H.flequillo,nb=st==='mechones'?9:st==='tupe'?16:20,lim=(.62-.36*H.flequilloLargo);
    for(let i=0;i<nb;i++){const az=lerp(-.95,.95,(i+.5)/nb)+.05*(az0(i,21)-.5),y=linea(az)+.02+.12*az0(i,22),p0=ptL(az,y,1.01),n=normal(p0);
      let f,tope,L=ry*.9,grav=.6,ancho=anchoBase*1.05,afina=.85;const x=Math.sin(az);
      if(st==='recto'||st==='corto'){f=[0,-1,.25];const yt=st==='corto'?.58:lim;tope=p=>p[1]<yt*ry;afina=.45;ancho=anchoBase*1.2;}
      else if(st==='lateral'){f=[-.9,-1,.2];tope=p=>p[1]<(lim+.12+.22*(p[0]/a))*ry;}
      else if(st==='cortina'){const s=Math.sign(az)||1;f=[s*1.1,-1,.15];tope=p=>p[1]<(lim-.08-.10*Math.abs(p[0]/a))*ry;L=ry*1.2;}
      else if(st==='mechones'){f=[.35*(az0(i,23)-.5),-1,.25];const yt=lim-.10*az0(i,24);tope=p=>p[1]<yt*ry;ancho=anchoBase*1.5;afina=.97;}
      else {f=add([0,1.3,-.35],mul(n,1.2));L=ry*(.55+.35*H.flequilloLargo);grav=.08;tope=null;}
      f=sub(f,mul(n,dot(f,n)*(st==='tupe'?0:1)));
      mechon(mad(p0,n,ry*.01),f,L,{grav,tope,cap2:st==='tupe'?cap+.10:cap,ancho,es:true,afina});void x;}}
  // Coleta, trenza, moños: la cola o el moño en el punto donde se recoge, con su goma.
  const goma=(P,r)=>{const Rg=[0,1,2].map(i=>({c:mundo(add(P,[0,0,(i-1)*ry*.04])),u:rot(q,[r,0,0]),v:rot(q,[0,r,0])}));tubo(M,Rg,m.goma,{seg:10,ini:true,fin:true});};
  const cola=(P,largo,n0,tr=false)=>{const n=tr?3:n0;for(let i=0;i<n;i++){const ang=i/n*6.2832,off=[Math.cos(ang)*ry*.05,Math.sin(ang)*ry*.04,-ry*.03];
      const raiz=add(P,off);let dir=norm([off[0]*.3,-1,-.55]);
      if(tr){// trenza: tres cabos entrelazados que se cruzan a lo largo
        const S=12,L=largo*ry,pts=[];for(let s=0;s<=S;s++){const t=s/S,ph=t*L/(ry*.22)*3.1416+ang;pts.push(add(add(P,[0,-t*L*.92,-ry*.06-t*L*.25]),[Math.sin(ph)*ry*.075,0,Math.cos(ph)*ry*.04]));}
        const R=pts.map((p,s)=>{const t=s/S,w=ry*.12*(1-.45*t);return {c:mundoLargo(p),u:rot(q,[w,0,0]),v:rot(q,[0,0,w*.7]),m:idx+Math.min(.999,t)};});tubo(M,R,m.cabello,{seg:6,fin:true,uv:true});idx++;continue;}
      mechon(raiz,dir,largo*ry*(.8+.4*az0(i,31)),{grav:1.4,cap2:0,ancho:anchoBase*.8});}
    // El cuerpo de la cola: un volumen que se afina y cuelga, pintado como un mechón ancho.
    if(!tr){const S=12,L=largo*ry,pts=[];let p=add(P,[0,0,-ry*.04]),d=norm([0,-.35,-1]);for(let s=0;s<=S;s++){pts.push(p.slice());d=norm(add(d,[0,-.55,0]));p=mad(p,d,L/S);cuerpo(p,false);}
      const R=pts.map((p,s)=>{const t=s/S,w=ry*.15*(1-.78*t**1.2)*(1+.25*Math.sin(t*3.1)),dd=norm(sub(pts[Math.min(S,s+1)],pts[Math.max(0,s-1)])),uu=norm(sub([1,0,0],mul(dd,dd[0]))),vv=cross(dd,uu);
        return {c:mundoLargo(p),u:rot(q,mul(uu,w)),v:rot(q,mul(vv,w*.8)),m:idx+Math.min(.999,t)};});tubo(M,R,m.cabello,{seg:8,fin:true,uv:true});idx++;}};
  if(reco==='coleta'||reco==='media-coleta'){cola(punto,H.recogidoLargo*2.2,reco==='coleta'?12:9);goma(punto,ry*.075);}
  if(reco==='trenza'){cola(punto,H.recogidoLargo*2.4,3,true);goma(punto,ry*.08);}
  if(reco==='dos-coletas')for(const s of [1,-1]){const P=[s*a*1.06,ry*.20,-c0*.55];cola(P,H.recogidoLargo*1.6,8);goma(P,ry*.065);}
  if(reco==='moño'||reco==='moño-bajo'){// moño: una cinta en espiral que se enrolla y se cierra
    const P=punto,r0=ry*.36,S=36,R=[];for(let s=0;s<=S;s++){const t=s/S,ang=t*2.6*6.2832,r=r0*(1-.75*t),hgt=(t-.5)*ry*.30;
      const c=add(P,[Math.cos(ang)*r,hgt*(reco==='moño'?1:.6)+(reco==='moño'?0:0),Math.sin(ang)*r*(reco==='moño'?1:.55)]),w=ry*.17*(1-.4*t);R.push({c:mundo(c),u:rot(q,[0,w,0]),v:rot(q,[Math.cos(ang)*w*.45,0,Math.sin(ang)*w*.45]),m:idx+Math.min(.999,t)});}
    tubo(M,R,m.cabello,{seg:6,ini:true,fin:true,uv:true});idx++;}
  return idx;
}
