// De dibujo frontal a 2.5D. Una textura es {W,H,d} en RGBA. No conoce personajes:
// la forma sale del canal alfa y el color, del propio dibujo.
import {clamp,lerp,suave,rot} from './vec.mjs';

export function medir(t,umbral=110){
  const {W,H,d}=t,izq=new Int32Array(H).fill(-1),der=new Int32Array(H).fill(-1);let x0=W,x1=0,y0=H,y1=0;
  for(let y=0;y<H;y++)for(let x=0,o=y*W*4+3;x<W;x++,o+=4)if(d[o]>umbral){if(izq[y]<0)izq[y]=x;der[y]=x;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  return {...t,izq,der,caja:[x0,y0,x1,y1]};
}
const pixel=(t,x,y,c)=>{ // muestreo bilineal con alfa
  const {W,H,d}=t;x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);const i=x|0,j=y|0,u=x-i,v=y-j,a=(j*W+i)*4,w=[(1-u)*(1-v),u*(1-v),(1-u)*v,u*v],o=[a,a+4,a+W*4,a+W*4+4];
  let R=0,G=0,B=0,A=0;for(let k=0;k<4;k++){const q=w[k]*d[o[k]+3];A+=q;R+=q*d[o[k]];G+=q*d[o[k]+1];B+=q*d[o[k]+2];}
  if(A<1)return 0;c[0]=R/A;c[1]=G/A;c[2]=B/A;return A/255;
};
/** Color dominante de una zona, sin contar el trazo de tinta. */
export function tono(t,[x0,y0,x1,y1]){
  const {W,d}=t,n=new Map();for(let y=y0|0;y<y1;y+=3)for(let x=x0|0;x<x1;x+=3){const o=(y*W+x)*4;if(d[o+3]<200)continue;const c=[d[o],d[o+1],d[o+2]],k=c.map(v=>v>>4).join();const e=n.get(k)??{n:0,s:[0,0,0]};e.n++;for(let i=0;i<3;i++)e.s[i]+=c[i];n.set(k,e);}
  const m=[...n.values()].sort((a,b)=>b.n-a.n)[0];return m?'#'+m.s.map(v=>Math.round(v/m.n).toString(16).padStart(2,'0')).join(''):'#2b2226';
}
/** Distancia al contorno del dibujo, en píxeles, con la cresta redondeada. */
export function hondura(t){
  const {W,H,d}=t,[x0,y0,x1,y1]=t.caja,q=4,gw=Math.ceil((x1-x0)/q)+5,gh=Math.ceil((y1-y0)/q)+5,D=new Float32Array(gw*gh);
  const dentro=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&d[((y|0)*W+(x|0))*4+3]>110;
  for(let j=0;j<gh;j++)for(let i=0;i<gw;i++)D[j*gw+i]=dentro(x0+(i-2)*q,y0+(j-2)*q)?1e6:0;
  // Distancia por dos barridos.
  const pa=(i,k,c)=>{if(D[k]+c<D[i])D[i]=D[k]+c;};
  for(let j=1;j<gh-1;j++)for(let i=1;i<gw-1;i++){const k=j*gw+i;pa(k,k-1,q);pa(k,k-gw,q);pa(k,k-gw-1,q*1.414);pa(k,k-gw+1,q*1.414);}
  for(let j=gh-2;j>0;j--)for(let i=gw-2;i>0;i--){const k=j*gw+i;pa(k,k+1,q);pa(k,k+gw,q);pa(k,k+gw+1,q*1.414);pa(k,k+gw-1,q*1.414);}
  // Suaviza la cresta para que el volumen sea redondo y no un tejado.
  for(let n=0;n<14;n++){const E=D.slice();for(let j=1;j<gh-1;j++)for(let i=1;i<gw-1;i++){const k=j*gw+i;if(E[k]>0)D[k]=(E[k]*2+E[k-1]+E[k+1]+E[k-gw]+E[k+gw])/6;}}
  const dist=(x,y)=>{const u=clamp((x-x0)/q+2,0,gw-1.01),v=clamp((y-y0)/q+2,0,gh-1.01),i=u|0,j=v|0,a=u-i,b=v-j,k=j*gw+i;return lerp(lerp(D[k],D[k+1],a),lerp(D[k+gw],D[k+gw+1],a),b);};
  return {dist,dentro};
}
/** Malla inflada: silueta exacta de frente y volumen al girar. */
export function inflar(t,{paso=8,hondo=.46,detras=.92,relieve=[],lisa=5,filo=24,canto=4}={}){
  const [x0,y0,x1,y1]=t.caja,{dist,dentro}=hondura(t);
  const R=Math.min(x1-x0,y1-y0)*.50,alto=(x,y)=>{const e=clamp((dist(x,y)+canto)/R);let z=Math.sqrt(1-(1-e)*(1-e))*R*hondo*2;for(const r of relieve){const k=((x-r.x)/r.rx)**2+((y-r.y)/r.ry)**2;if(k<1)z+=r.h*(1-k)*(1-k);}return z;};
  const canto0=Math.sqrt(1-(1-canto/R)**2)*R*hondo*2,nx=Math.ceil((x1-x0)/paso)+1,ny=Math.ceil((y1-y0)/paso)+1,V=[],I=new Int32Array((nx+1)*(ny+1)).fill(-1),T=[];
  const en=(i,j)=>[x0+(i-.5)*paso,y0+(j-.5)*paso],ok=(i,j)=>i>=0&&j>=0&&i<=nx&&j<=ny&&dentro(...en(i,j));
  const vert=(i,j)=>{const k=j*(nx+1)+i;if(I[k]>=0)return I[k];let [x,y]=en(i,j),borde=false;
    if(!ok(i,j)){ // lleva el vértice exterior hasta el contorno real
      let n=0,a=0,b=0;for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]])if(ok(i+u,j+v)){const p=en(i+u,j+v);a+=p[0];b+=p[1];n++;}
      a/=n;b/=n;if(dentro(a,b))for(let s=0;s<9;s++){const mx=(x+a)/2,my=(y+b)/2;if(dentro(mx,my)){a=mx;b=my;}else{x=mx;y=my;}}x=a;y=b;borde=true;}
    V.push([x,y,borde?canto0:alto(x,y)]);return I[k]=V.length-1;};
  // Toda celda que toca el dibujo entra en la malla: el borde queda cerrado, con un canto de grosor constante. Así el perfil no ondula al girar.
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const C=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]],d=C.map(c=>ok(...c)),n=d.filter(Boolean).length;if(!n)continue;
    if(n===1){const k=d.indexOf(true);T.push([3,0,1].map(q=>vert(...C[(k+q)%4])));continue;}
    const [a,b,c,e]=C.map(q=>vert(...q));T.push([a,b,c],[a,c,e]);}
  const E=new Map();for(const t of T)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],k=a<b?a*1e6+b:b*1e6+a;E.set(k,E.has(k)?null:[a,b]);}
  return {V,T,B:[...E.values()].filter(Boolean),detras,dist,lisa,filo};
}
/** Coloca la malla inflada en un hueso: `o` origen, `q` giro, `k` metros por píxel, `c` píxel del origen. */
export function pintarInflado(M,G,o,q,k,c,frente,dorso){
  const X=rot(q,[k,0,0]),Y=rot(q,[0,-k,0]),Z=rot(q,[0,0,k]),b=M.nv,n=G.V.length,P=G.P?.(c)??null;
  for(const s of [1,-G.detras])for(let i=0;i<n;i++){const [x,y,z]=G.V[i],[u,v,w]=P?P(x,y,z*s):[x-c[0],y-c[1],z*s];M.v(o[0]+X[0]*u+Y[0]*v+Z[0]*w,o[1]+X[1]*u+Y[1]*v+Z[1]*w,o[2]+X[2]*u+Y[2]*v+Z[2]*w,x,y);}
  for(const [i,j,l] of G.T){M.t(b+i,b+l,b+j,frente);M.t(b+n+i,b+n+j,b+n+l,dorso);}
  for(const [i,j] of G.B){M.t(b+i,b+j,b+n+j,frente);M.t(b+i,b+n+j,b+n+i,frente);}
}
/**
 * Pelo y piel sin trazos ni detalle, separados por un límite limpio. Rellena la franja
 * del dibujo frontal que solo se ve al girar, y continúa igual por detrás del cráneo.
 */
// `oscuro`: luminancia por debajo de la cual un píxel cuenta como trazo de tinta. Una prenda muy oscura (azul marino,
// granate) necesita un umbral más bajo; si no, su color se tomaría por tinta y el borde cogería el del cuello o la piel.
export function franja(t,mascara=null,cel=12,oscuro=48){
  const {W,H,d}=t,w=Math.ceil(W/cel)+1,h=Math.ceil(H/cel)+1,N=w*h,S=[0,1].map(()=>new Float32Array(N*8)),F=new Float32Array(N),L=new Float32Array(N);
  for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
    const o=(y*W+x)*4;if(d[o+3]<200)continue;const q=(y/cel|0)*w+(x/cel|0),m=mascara&&mascara.d[o+3]>120?1:0,k=q*8+(d[o]*.3+d[o+1]*.59+d[o+2]*.11<oscuro?4:0),A=S[m];
    for(let i=0;i<3;i++)A[k+i]+=d[o+i];A[k+3]++;F[q]+=m;L[q]++;}
  // El trazo de tinta no cuenta, salvo que el propio pelo sea oscuro.
  const C=S.map((A,m)=>{const E=new Float32Array(N*4);let cl=0,os=0;for(let i=0;i<N;i++){cl+=A[i*8+3];os+=A[i*8+7];}const tinta=m&&os>cl?4:0;for(let i=0;i<N;i++){const k=i*8+tinta,n=A[k+3];if(n>3){for(let j=0;j<3;j++)E[i*4+j]=A[k+j]/n;E[i*4+3]=1;}}return E;});
  const P=new Float32Array(N*4);for(let i=0;i<N;i++)if(L[i]>3){P[i*4]=F[i]/L[i];P[i*4+3]=1;}
  const llena=(E,vueltas,alisa)=>{for(let n=0;n<vueltas;n++){const A=E.slice();for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(A[i+3]&&n<vueltas-alisa)continue;let z=0,r=0,g=0,b=0;
    for(const [a,e,p] of [[0,0,2],[1,0,1],[-1,0,1],[0,1,1],[0,-1,1]]){const u=x+a,v=y+e;if(u<0||v<0||u>=w||v>=h)continue;const k=(v*w+u)*4;if(A[k+3]){r+=A[k]*p;g+=A[k+1]*p;b+=A[k+2]*p;z+=p;}}
    if(z){E[i]=r/z;E[i+1]=g/z;E[i+2]=b/z;E[i+3]=1;}}}return E;};
  llena(C[0],14,3);llena(C[1],14,3);llena(P,8,1);
  const lee=(E,x,y,c,n=3)=>{x=clamp(x/cel-.5,0,w-1.01);y=clamp(y/cel-.5,0,h-1.01);const i=x|0,j=y|0,p=x-i,q=y-j,o=(j*w+i)*4,r=o+w*4;for(let k=0;k<n;k++)c[k]=lerp(lerp(E[o+k],E[o+4+k],p),lerp(E[r+k],E[r+4+k],p),q);return c;};
  const pelo=(x,y)=>mascara?lee(P,x,y,[0],1)[0]:0,color=(m,x,y,c)=>lee(C[m],x,y,c);
  return {pelo,color,en(x,y,c){const f=pelo(x,y),a=clamp((f-.5)*cel*.8+.5),b=[0,0,0];color(0,x,y,c);if(a>0){color(1,x,y,b);for(let i=0;i<3;i++)c[i]=lerp(c[i],b[i],a);}
    const z=clamp(5.2-Math.abs(f-.5)*cel*1.6);if(mascara)for(let i=0;i<3;i++)c[i]=lerp(c[i],TINTA[i],z);return c;}};
}
const TINTA=[33,26,29];
export const pintaTextura=(t,G,F,encima=null)=>{
  const b=[0,0,0],s=[0,0,0];
  return (u,v,c,luz)=>{
    const a=pixel(t,u,v,b),e=suave((G.dist(u,v)-G.lisa)/G.filo)*Math.min(1,a*1.2),k=.84+.16*luz;encima?.(u,v,b);
    if(e<1)F.en(u,v,s);for(let n=0;n<3;n++)c[n]=lerp(s[n],b[n],e)*k;
  };
};
/** Nuca: continúa el color del contorno y baja la línea del pelo desde cada sien. */
export function pintaNuca(t,F,nuca,corona=0){
  const [x0,y0,x1,y1]=t.caja,sien=lado=>{let y=y0;for(let k=y0+(y1-y0)*.25|0;k<y1;k++){const x=lado<0?t.izq[k]+8:t.der[k]-8;if(t.izq[k]>=0&&F.pelo(x,k)>.5)y=k;else if(k>y0+(y1-y0)*.4)break;}return y;};
  const a=sien(-1),b=sien(1),n=lerp(y0,y1,nuca),co=corona?lerp(y0,y1,corona):-Infinity,A=[0,0,0],B=[0,0,0];
  return (u,v,c,luz)=>{
    const f=clamp(v|0,y0,y1),l=t.izq[f]<0?x0:t.izq[f],r=t.der[f]<0?x1:t.der[f],p=clamp((u-l)/Math.max(1,r-l)),li=lerp(a,b,p)+(n-(a+b)/2)*Math.sin(Math.PI*p)**.7,m=v<li&&v>co?1:0,k=.84+.16*luz,z=clamp(5.4-Math.min(Math.abs(v-li),Math.abs(v-co)));
    F.color(m,l+8,v,A);F.color(m,r-8,v,B);for(let i=0;i<3;i++)c[i]=lerp(lerp(A[i],B[i],p),TINTA[i],z)*k;
  };
}
/** Orejas dibujadas: cada una gira sobre la línea donde nace, como una lámina sujeta al cráneo. De frente se ven igual. */
export function bisagras(G,craneo,abre=.62){
  const [x0,,x1]=craneo.caja,m=(x0+x1)/2,co=Math.cos(abre),si=Math.sin(abre),filas=[];
  for(const [x,y] of G.V){const l=x<m?0:1,f=clamp(y|0,0,craneo.H-1);filas[l]=filas[l]??[Infinity,-Infinity];filas[l][0]=Math.min(filas[l][0],f);filas[l][1]=Math.max(filas[l][1],f);}
  const eje=filas.map((f,l)=>{let s=0,n=0;for(let y=f[0];y<=f[1];y++){const v=(l?craneo.der:craneo.izq)[y];if(v>=0){s+=v;n++;}}return s/n+(l?-3:3);});
  G.P=c=>(x,y,z)=>{const l=x<m?0:1,s=l?1:-1,d=(x-eje[l])*s/co;return [eje[l]+s*(d*co)-c[0]+s*z*si,y-c[1],-d*si+z*co];};
  return G;
}
const LADOS_TORSO=new WeakMap();
/** Proyecta un torso dibujado sobre la ropa: centro y anchura los marca cada fila del dibujo. */
export function pintaTorso(t,{abajo,arriba,margen=5,exp=2.3,espalda=null}){
  // Cada cara del tronco con su dibujo: el delantero por delante y, si la prenda lo tiene, el trasero por detrás.
  const lado=(t)=>{const [,y0,,y1]=t.caja,{dist}=hondura(t),F=franja(t,null,12,t.fijo?34:48),[I,D]=[t.izq,t.der].map(A=>Float32Array.from(A,(v,y)=>{let s=0,n=0;for(let k=-9;k<=9;k++)if(A[y+k]>=0){s+=A[y+k];n++;}return v<0?-1:s/n;}));
    // Prenda rectangular (`fijo`): una fila estrecha —solapas o el borde del escote que asoman por arriba— conserva el ancho
    // de la prenda; si no, se estiraría a todo el anillo y dibujaría una franja alrededor del cuello.
    if(t.fijo){const w=Array.from(I,(l,y)=>l<0?0:t.der[y]-t.izq[y]),m=Math.max(...w);let ref=-1;for(let y=w.length-1;y>=0;y--){if(w[y]>=m*.85){ref=y;I[y]=t.izq[y];D[y]=t.der[y];}else if(I[y]>=0&&ref>=0){I[y]=t.izq[ref];D[y]=t.der[ref];}}}
    return {t,y0,y1,dist,F,I,D};};
  // Lo que se deriva de cada dibujo (franja, hondura y bordes) no cambia entre fotogramas: se calcula una vez por dibujo.
  const ladoC=t=>{let v=LADOS_TORSO.get(t);if(!v){v=lado(t);LADOS_TORSO.set(t,v);}return v;};
  const L=[ladoC(t),espalda?ladoC(espalda):null],b=[0,0,0],f=[0,0,0];
  return (u,v,c,luz)=>{
    const a=v*2*Math.PI,s=Math.sin(a),T=s<0?L[0]:L[1];if(!T)return;const x=Math.cos(a)*(s<0?1:-1),X=Math.sign(x)*Math.abs(x)**(2/exp),y=lerp(T.y1-6,T.y0+3,clamp((u-abajo)/(arriba-abajo))),n=y|0,l=T.I[n],r=T.D[n];if(l<0)return;
    const z=lerp(l+margen,r-margen,(X+1)/2),q=pixel(T.t,z,y,b)*suave(Math.abs(s)*5),e=suave((T.dist(z,y)-10)/14),k=.80+.20*luz;T.F.color(0,z,y,f);for(let i=0;i<3;i++)c[i]=lerp(c[i],lerp(f[i],b[i],e)*k,q);
  };
}
