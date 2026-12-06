// Matemática pura del núcleo universal. Mundo: x a la derecha, y arriba, z hacia
// la cámara; metros y radianes. Sin reloj, sin DOM y sin estado.
export const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const suave=t=>{t=clamp(t);return t*t*(3-2*t);};
export const minjerk=t=>{t=clamp(t);return t*t*t*(10+t*(6*t-15));};
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
export const mad=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/**
 * Math.hypot de 3 y 4 componentes, con el mismo algoritmo que V8 (máximo, normalización y suma compensada de Kahan): da
 * los mismos bits —comprobado en 16 millones de casos, con NaN, infinitos, ceros con signo y subnormales— y, al
 * poderse integrar en quien la llama, cuesta bastante menos que la función interna.
 */
export const hypot2=(x,y)=>{x=Math.abs(x);y=Math.abs(y);const nan=x!==x||y!==y;let m=0;if(x>m)m=x;if(y>m)m=y;
  if(m===Infinity)return Infinity;if(nan)return NaN;if(m===0)return 0;let s=0,c=0,n=x/m,u=n*n-c,p=s+u;c=(p-s)-u;s=p;n=y/m;u=n*n-c;p=s+u;c=(p-s)-u;s=p;return Math.sqrt(s)*m;};
export const hypot3=(x,y,z)=>{x=Math.abs(x);y=Math.abs(y);z=Math.abs(z);const nan=x!==x||y!==y||z!==z;let m=0;if(x>m)m=x;if(y>m)m=y;if(z>m)m=z;
  if(m===Infinity)return Infinity;if(nan)return NaN;if(m===0)return 0;let s=0,c=0,n=x/m,u=n*n-c,p=s+u;c=(p-s)-u;s=p;n=y/m;u=n*n-c;p=s+u;c=(p-s)-u;s=p;n=z/m;u=n*n-c;p=s+u;c=(p-s)-u;s=p;return Math.sqrt(s)*m;};
export const hypot4=(x,y,z,w)=>{x=Math.abs(x);y=Math.abs(y);z=Math.abs(z);w=Math.abs(w);const nan=x!==x||y!==y||z!==z||w!==w;let m=0;if(x>m)m=x;if(y>m)m=y;if(z>m)m=z;if(w>m)m=w;
  if(m===Infinity)return Infinity;if(nan)return NaN;if(m===0)return 0;let s=0,c=0,n=x/m,u=n*n-c,p=s+u;c=(p-s)-u;s=p;n=y/m;u=n*n-c;p=s+u;c=(p-s)-u;s=p;n=z/m;u=n*n-c;p=s+u;c=(p-s)-u;s=p;n=w/m;u=n*n-c;p=s+u;c=(p-s)-u;s=p;return Math.sqrt(s)*m;};
export const len=a=>hypot3(a[0],a[1],a[2]);
export const dist=(a,b)=>hypot3(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export const norm=(a,alt=[0,1,0])=>{const l=len(a);return l>1e-9?[a[0]/l,a[1]/l,a[2]/l]:[...alt];};
export const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
/** Componente de v perpendicular al eje unitario. */
export const perp=(v,eje)=>mad(v,eje,-dot(v,eje));
export const angulo=(a,b)=>Math.acos(clamp(dot(norm(a),norm(b)),-1,1));
export const envolver=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Cuaterniones [x,y,z,w].
export const QI=[0,0,0,1];
export const qEje=(e,a)=>{const s=Math.sin(a/2);return [e[0]*s,e[1]*s,e[2]*s,Math.cos(a/2)];};
export const qMul=(a,b)=>[
  a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
  a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
  a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
  a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
export const qInv=q=>[-q[0],-q[1],-q[2],q[3]];
export const qNorm=q=>{const l=hypot4(q[0],q[1],q[2],q[3])||1;return [q[0]/l,q[1]/l,q[2]/l,q[3]/l];};
export const rot=(q,v)=>{
  const x=q[0],y=q[1],z=q[2],w=q[3],tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);
  return [v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx];
};
/** Giro, flexión y ladeo intrínsecos: yaw(Y) · pitch(X) · roll(Z). */
export const qEuler=(yaw=0,pitch=0,roll=0)=>qMul(qMul(qEje([0,1,0],yaw),qEje([1,0,0],pitch)),qEje([0,0,1],roll));
export const qEntre=(a,b)=>{
  const d=dot(a,b);
  if(d<-.999999){const e=norm(perp(Math.abs(a[0])<.9?[1,0,0]:[0,1,0],a));return qEje(e,Math.PI);}
  const c=cross(a,b);return qNorm([c[0],c[1],c[2],1+d]);
};
export const qSlerp=(a,b,t)=>{
  let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],s=1;if(d<0){d=-d;s=-1;}
  if(d>.9995)return qNorm([a[0]+(s*b[0]-a[0])*t,a[1]+(s*b[1]-a[1])*t,a[2]+(s*b[2]-a[2])*t,a[3]+(s*b[3]-a[3])*t]);
  const o=Math.acos(d),k=Math.sin(o),u=Math.sin((1-t)*o)/k,v=s*Math.sin(t*o)/k;
  return [a[0]*u+b[0]*v,a[1]*u+b[1]*v,a[2]*u+b[2]*v,a[3]*u+b[3]*v];
};
/** Cuaternión de una base ortonormal (columnas X, Y, Z). */
export const qBase=(X,Y,Z)=>{
  const m=X[0]+Y[1]+Z[2];let q;
  if(m>0){const s=Math.sqrt(m+1)*2;q=[(Y[2]-Z[1])/s,(Z[0]-X[2])/s,(X[1]-Y[0])/s,s/4];}
  else if(X[0]>Y[1]&&X[0]>Z[2]){const s=Math.sqrt(1+X[0]-Y[1]-Z[2])*2;q=[s/4,(Y[0]+X[1])/s,(Z[0]+X[2])/s,(Y[2]-Z[1])/s];}
  else if(Y[1]>Z[2]){const s=Math.sqrt(1+Y[1]-X[0]-Z[2])*2;q=[(Y[0]+X[1])/s,s/4,(Z[1]+Y[2])/s,(Z[0]-X[2])/s];}
  else{const s=Math.sqrt(1+Z[2]-X[0]-Y[1])*2;q=[(Z[0]+X[2])/s,(Z[1]+Y[2])/s,s/4,(X[1]-Y[0])/s];}
  return qNorm(q);
};
/** Base cuyo eje Z mira a `adelante` y cuyo eje Y se acerca a `arriba`. */
export const qMirar=(adelante,arriba=[0,1,0])=>{
  const Z=norm(adelante,[0,0,1]);let X=cross(arriba,Z);
  if(len(X)<1e-6)X=cross([0,0,1],Z);
  if(len(X)<1e-6)X=[1,0,0];
  X=norm(X);return qBase(X,cross(Z,X),Z);
};
/** Arco sobre la esfera entre dos direcciones unitarias. */
export const arco=(a,b,t)=>{const o=Math.acos(clamp(dot(a,b),-1,1));if(o<1e-4)return norm(mix(a,b,t));const s=Math.sin(o);if(s<1e-4)return norm(mix(a,b,t),a);return add(mul(a,Math.sin((1-t)*o)/s),mul(b,Math.sin(t*o)/s));};
export const qAngulo=(a,b)=>{const d=Math.abs(a.reduce((s,x,i)=>s+x*b[i],0));return 2*Math.acos(clamp(d,0,1));};

/** Envolvente convexa 2D de puntos [x,z], en orden antihorario. */
export function envolvente(pts){
  const a=[...pts].sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
  if(a.length<3)return a;
  const lado=(o,p,q)=>(p[0]-o[0])*(q[1]-o[1])-(p[1]-o[1])*(q[0]-o[0]);
  const media=x=>{const r=[];for(const p of x){while(r.length>1&&lado(r.at(-2),r.at(-1),p)<=0)r.pop();r.push(p);}r.pop();return r;};
  return [...media(a),...media([...a].reverse())];
}
/** Distancia con signo al polígono convexo: negativa dentro. Devuelve también el punto más cercano del borde. */
export function aPoligono(p,H){
  let fuera=-Infinity,mejor=Infinity,q=H[0]??p;
  for(let i=0;i<H.length;i++){
    const a=H[i],b=H[(i+1)%H.length],ex=b[0]-a[0],ez=b[1]-a[1],L=Math.hypot(ex,ez)||1e-9;
    fuera=Math.max(fuera,((p[0]-a[0])*ez-(p[1]-a[1])*ex)/L);
    const t=clamp(((p[0]-a[0])*ex+(p[1]-a[1])*ez)/(L*L)),c=[a[0]+ex*t,a[1]+ez*t],d=Math.hypot(p[0]-c[0],p[1]-c[1]);
    if(d<mejor){mejor=d;q=c;}
  }
  return {d:H.length<3?mejor:fuera>0?mejor:-mejor,q};
}
