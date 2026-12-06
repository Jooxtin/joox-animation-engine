// Volumen del tronco: una sola definición para resolver, dibujar y auditar.
import {clamp,lerp,suave,add,sub,mul,mad,dot,cross,len,dist,norm,perp,rot,qSlerp,hypot2} from './vec.mjs';

/** Polilínea con esquinas redondeadas, evaluable por distancia de material. */
export function trayecto(pts,esquinas){
  const n=pts.length,L=[],S=[0],E=[];
  for(let i=0;i<n-1;i++){L.push(dist(pts[i],pts[i+1]));S.push(S[i]+L[i]);E.push(norm(sub(pts[i+1],pts[i])));}
  const r=pts.map((_,i)=>i===0||i===n-1?0:Math.min(esquinas[i]??0,L[i-1]*.47,L[i]*.47));
  return {S,total:S[n-1],en(s){
    s=clamp(s,0,S[n-1]);
    for(let i=1;i<n-1;i++)if(Math.abs(s-S[i])<r[i]){
      const l=r[i],u=(s-S[i]+l)/(2*l),v=1-u,e1=E[i-1],e2=E[i],K=pts[i],A=mad(K,e1,-l),B=mad(K,e2,l);
      const t=add(mul(e1,v),mul(e2,u)),m=len(t)||1e-6,k=len(cross(e1,e2))/(2*l*m*m*m),T=mul(t,1/m);
      return {c:add(add(mul(A,v*v),mul(K,2*u*v)),mul(B,u*u)),t:T,n:norm(perp(sub(e2,e1),T)),rho:k>1e-4?1/k:0};
    }
    let i=0;while(i<n-2&&s>S[i+1])i++;
    return {c:mad(pts[i],E[i],s-S[i]),t:E[i],rho:0};
  }};
}
/** Espina continua: centro y orientación a cualquier altura del torso. */
export function espina(rig,H){
  const [e0,e1,e2]=rig.largo.espina,T=e0+e1+e2;
  const pts=[mad(H.pelvis.p,rot(H.pelvis.q,[0,1,0]),-e0),H.pelvis.p,H.lumbar.p,H.torax.p,H.cuello.p];
  const R=trayecto(pts,[0,0,Math.min(e0,e1)*.46,Math.min(e1,e2)*.46,0]);
  const q=s=>{const a=e0*.5,b=e0+e1*.5,c=e0+e1+e2*.45;return s<a?H.pelvis.q:s<b?qSlerp(H.pelvis.q,H.lumbar.q,(s-a)/(b-a)):s<c?qSlerp(H.lumbar.q,H.torax.q,(s-b)/(c-b)):H.torax.q;};
  return {T,en(u){const s=u*T,p=R.en(s+e0);return {...p,q:q(s)};}};
}
export const perfil=(K,u)=>{ // claves [u, lateral, delante, detrás]
  let i=0;while(i<K.length-2&&u>K[i+1][0])i++;
  const a=K[i],b=K[i+1],t=suave((u-a[0])/(b[0]-a[0]));return [1,2,3].map(k=>lerp(a[k],b[k],t));
};
export function perfilTorso(rig){
  // Talle: la cintura sube o baja por el tronco; trapecios: la parte alta, hacia el cuello, más o menos ancha.
  const c=rig.cuerpo,n=c.brazo[0]*1.12,P=c.pelvis,W=c.cintura,X=c.pecho,A=rig.anatomia??{},ut=.36+.07*(A.talle??0),tk=1+.30*((A.trapecios??1)-1);
  if(ut!==.36||tk!==1)return [[-.24,P[0]*.30,P[1]*.42,P[2]*.46],[-.13,P[0]*.80,P[1]*.84,P[2]*.92],[.0,...P],[ut,...W],[.62,(W[0]+X[0])*.5,lerp(W[1],X[1],.6),lerp(W[2],X[2],.6)],[.78,...X],[.865,X[0]*.88,X[1]*.88,X[2]*.92],[.935,lerp(X[0],n,.52)*tk,lerp(X[1],n,.55),lerp(X[2],n,.5)*tk],[.985,n*1.22*tk,n*1.06,n*1.14*tk],[1.02,n*1.10,n*.98,n*1.02]];
  return [[-.24,P[0]*.30,P[1]*.42,P[2]*.46],[-.13,P[0]*.80,P[1]*.84,P[2]*.92],[.0,...P],[.36,...W],[.62,(W[0]+X[0])*.5,lerp(W[1],X[1],.6),lerp(W[2],X[2],.6)],[.78,...X],[.865,X[0]*.88,X[1]*.88,X[2]*.92],[.935,lerp(X[0],n,.52),lerp(X[1],n,.55),lerp(X[2],n,.5)],[.985,n*1.22,n*1.06,n*1.14],[1.02,n*1.10,n*.98,n*1.02]];
}
// Relieves anatómicos, en metros, sobre el anillo del tronco a la altura `u` (0 pelvis, 1 cuello). `a,s`: coseno y seno del
// ángulo del anillo; el frente es s=-1. Bajo la ropa se dibujan como un volumen continuo, con un leve hueco en el centro.
const tramo=(u,u0,ua,u1,sube)=>u<=u0||u>=u1?0:u<ua?suave((u-u0)/(ua-u0))**sube:1-suave((u-ua)/(u1-ua));
const abanico=(th,ancho,cae,hueco)=>{const k=Math.abs(th);const g=k<ancho?1:k<ancho+cae?.5+.5*Math.cos(Math.PI*(k-ancho)/cae):0;return hueco?g*(1-hueco*Math.exp(-((th/.2)**2))):g;};
const RELIEVES=new WeakMap();
/** Función (u,a,s)→desplazamiento hacia fuera, o null si el cuerpo no tiene relieves. */
export function relieve(rig){
  if(RELIEVES.has(rig))return RELIEVES.get(rig);
  const A=rig.anatomia??{},H=rig.estatura,b=(A.busto??0)*.036*H,p=(A.pectorales??0)*.016*H,g=(A.gluteos??0)*.030*H,v=(A.vientre??0)*.055*H,cl=(A.claviculas??0)*.008*H;
  const f=b||p||g||v||cl?(u,a,s)=>{let d=0;const fr=Math.atan2(a,-s);
    // Vientre: volumen delantero bajo el pecho; clavículas: un reborde a lo ancho del pecho alto, con el hueco del esternón.
    if(v)d+=v*tramo(u,.0,.24,.56,.6)*abanico(fr,.75,.95,0);if(cl)d+=cl*tramo(u,.895,.935,.97,.5)*abanico(fr,.95,.45,.55);
    if(b)d+=b*tramo(u,.615,.735,.885,.65)*abanico(fr,.48,.78,.10);if(p)d+=p*tramo(u,.665,.80,.905,.45)*abanico(fr,.62,.62,.06);
    if(g)d+=g*tramo(u,-.25,-.09,.11,.55)*abanico(Math.atan2(a,s),.55,.80,.12);return d;}:null;
  RELIEVES.set(rig,f);return f;
}
/** Perfil [lateral, delante, detrás] a la altura `u` con los relieves en su punto más saliente. */
export const pico=(rig,u)=>{const R=relieve(rig);return R?[R(u,0,-1)/.9,R(u,0,1)/.88]:[0,0];};
export function perfilAnat(rig,K,u){const [x,f,b]=perfil(K,u),[df,db]=pico(rig,u);return [x,f+df,b+db];}
const FRENTES=new WeakMap();
/** Lo más que sale el tronco por delante, con vientre, busto o pectorales: hasta ahí no puede llegar lo que se sostiene. */
export const frenteMax=rig=>{let m=FRENTES.get(rig);if(m===undefined){const K=perfilTorso(rig);m=0;for(let u=-.1;u<=.95;u+=.025)m=Math.max(m,perfilAnat(rig,K,u)[1]);FRENTES.set(rig,m);}return m;};
const CLAVES=new WeakMap(),claves=rig=>{let k=CLAVES.get(rig);if(!k){const K=perfilTorso(rig);CLAVES.set(rig,k=Array.from({length:13},(_,i)=>{const u=-.10+i*.083;return [u,...perfilAnat(rig,K,u)];}));}return k;};
/** Volumen de una pose. `holgura` es negativa dentro; `fuera` devuelve el punto expulsado hacia un lado. */
export function volumenTronco(rig,H){
  // Los ejes X y Z de cada tramo solo se calculan para los tramos que se usan: son los mismos valores, con menos trabajo.
  const E=espina(rig,H),A=claves(rig).map(([u,x,f,b])=>{const p=E.en(u);return {c:p.c,q:p.q,X:null,Y:rot(p.q,[0,1,0]),Z:null,x,f,b};}),ejes=k=>{if(!k.X){k.X=rot(k.q,[1,0,0]);k.Z=rot(k.q,[0,0,1]);}return k;};
  const local=(p,cb)=>{let m=Infinity,y0=null;for(let i=0;i<A.length;i++){const c=A[i].c,Y=A[i].Y,y=(p[0]-c[0])*Y[0]+(p[1]-c[1])*Y[1]+(p[2]-c[2])*Y[2];if(i&&y0>=0&&y<0){const t=y0/(y0-y||1e-9);m=Math.min(m,cb(A[i-1],A[i],t));}y0=y;}return m;};
  return {
    holgura(p,r=0){return local(p,(a,b,t)=>{
      ejes(a);ejes(b);const d=sub(p,a.c),e=sub(p,b.c),x=lerp(dot(d,a.X),dot(e,b.X),t),z=lerp(dot(d,a.Z),dot(e,b.Z),t),rx=lerp(a.x,b.x,t)+r,rz=(z>=0?lerp(a.f,b.f,t):lerp(a.b,b.b,t))+r;
      return (hypot2(x/rx,z/rz)-1)*Math.min(rx,rz);});},
    /** Aparta el punto hacia el costado `s` (±1) lo justo para dejar `r` libres. */
    fuera(p,s,r,tapa=0){
      if(this.holgura(p,r)>=0)return p;
      let a=null;for(const k of A){const y=Math.abs(dot(sub(p,k.c),k.Y));if(!a||y<a.y)a={y,k};}ejes(a.k);
      const {X,Z,c,x,f,b}=a.k,d=sub(p,c),lx=dot(d,X)/(x+r),lz=dot(d,Z)/((dot(d,Z)>=0?f:b)+r),dir=norm(add(mul(X,lx+s*.75),mul(Z,Math.max(lz,0)*.55*(1-tapa))),mul(X,s));
      let lo=0,hi=.06;while(hi<.8&&this.holgura(mad(p,dir,hi),r)<0){lo=hi;hi*=1.6;}
      for(let i=0;i<8;i++){const m=(lo+hi)/2;if(this.holgura(mad(p,dir,m),r)<0)lo=m;else hi=m;}
      return mad(p,dir,hi);
    }
  };
}
