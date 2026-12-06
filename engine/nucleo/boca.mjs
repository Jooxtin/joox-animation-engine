// Boca dibujada que habla. El contorno se guarda por columnas, siempre en el mismo orden:
// así la boca del artista pasa al visema sin saltos. Dientes y lengua son los del dibujo;
// los dientes cuelgan del labio de arriba y la lengua descansa en el de abajo.
import {clamp,lerp} from './vec.mjs';
const K=20,COL=Array.from({length:K+1},(_,i)=>(1-Math.cos(Math.PI*i/K))/2);
export const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),en=(A,u)=>{const k=clamp(Math.acos(clamp(1-2*u,-1,1))/Math.PI*K,0,K-1e-6),i=k|0;return lerp(A[i],A[i+1],k-i);};
/** Contorno por columnas: borde de arriba y de abajo en cada una. */
export function columnas(C,cierra){
  const xs=C.map(p=>p[0]),x0=Math.min(...xs),x1=Math.max(...xs),A=[],B=[];
  for(const u of COL){const x=lerp(x0+.4,x1-.4,u);let a=Infinity,z=-Infinity;
    for(let i=0;i<C.length-(cierra?0:1);i++){const p=C[i],q=C[(i+1)%C.length];if((p[0]-x)*(q[0]-x)>0||p[0]===q[0])continue;const y=lerp(p[1],q[1],(x-p[0])/(q[0]-p[0]));a=Math.min(a,y);z=Math.max(z,y);}
    A.push(a);B.push(z);}
  return {x0,x1,A,B};
}
export function prepararBoca(b){
  const {x0,x1,A,B}=columnas(b.contorno,b.abierta),media=A.reduce((s,a,i)=>s+a+B[i],0)/(2*A.length);
  const piezas=b.piezas.map(q=>{
    // Aristas cortas: al colgar del labio, una larga se doblaría con él.
    const P=q.puntos.flatMap((p,i)=>{const s=q.puntos[(i+1)%q.puntos.length],n=q.linea&&i===q.puntos.length-1?1:Math.ceil(Math.hypot(s[0]-p[0],s[1]-p[1])/5)||1;return Array.from({length:n},(_,k)=>[lerp(p[0],s[0],k/n),lerp(p[1],s[1],k/n)]);});
    const c=hex(q.color),hueco=(L,s)=>Math.min(...P.map(([x,y])=>s*(y-en(L,clamp((x-x0)/(x1-x0)))))),z=hueco(B,-1),abajo=z<1.5&&z<hueco(A,1);// solo descansa en el labio de abajo lo que lo toca
    return {c,abajo,linea:q.linea,lengua:abajo&&c[0]>c[1]*1.3,puntos:P.map(([x,y])=>[x-(x0+x1)/2,y-en(abajo?B:A,clamp((x-x0)/(x1-x0)))])};});
  return {x0,x1,A,B,media,piezas,hueca:b.abierta,relleno:b.relleno?hex(b.relleno):null,tinta:hex(b.tinta),grosor:b.grosor};
}
/** De una boca dibujada a otra, para cambiar de expresión sin salto. */
export function entreBocas(a,b,k){
  if(a===b||k<=0)return a;if(k>=1)return b;const m=(p,q)=>lerp(p,q,k),v=(P,Q)=>P.map((x,i)=>m(x,Q[i])),c=k<.5?a:b;
  return {x0:m(a.x0,b.x0),x1:m(a.x1,b.x1),A:v(a.A,b.A),B:v(a.B,b.B),media:m(a.media,b.media),piezas:c.piezas,relleno:a.relleno&&b.relleno?v(a.relleno,b.relleno):a.relleno??b.relleno,tinta:v(a.tinta,b.tinta),grosor:m(a.grosor,b.grosor)};
}
/** Lo que comparten las bocas de un personaje al hablar: tamaño, interior y piezas. */
export function estiloHabla(bocas,cara){
  const L=Object.values(bocas),H=L.filter(b=>b.hueca),luz=c=>c[0]+c[1]+c[2],abierta=H.find(b=>b.piezas.some(p=>!p.abajo&&!p.linea)),oscuro=H.map(b=>b.relleno).sort((a,b)=>luz(a)-luz(b))[0],anchos=L.map(b=>(b.x1-b.x0)/2).sort((a,b)=>a-b);
  const ancho=clamp(anchos[anchos.length>>1],cara*.122,cara*.19),w=ancho*.8,g=[[-w,-9],[w,-9],[w*.86,ancho*.26],[0,ancho*.32],[-w*.86,ancho*.26]];
  const lapiz=[...H].sort((a,b)=>luz(a.tinta)-luz(b.tinta))[0];
  return {ancho,tinta:lapiz?.tinta??[41,29,39],grosor:lapiz?.grosor??5,relleno:oscuro??[77,45,54],dientes:abierta?.piezas.filter(p=>!p.abajo).length>1?abierta.piezas.filter(p=>!p.abajo):[{c:abierta?.piezas.find(p=>!p.abajo)?.c??[255,240,216],puntos:g}],
    lengua:{c:L.flatMap(b=>b.piezas).find(p=>p.lengua&&!p.linea)?.c??[186,101,113],abajo:true,puntos:Array.from({length:13},(_,i)=>{const a=Math.PI*i/12;return [-Math.cos(a)*ancho*.58,-Math.sin(a)*ancho*.42+2];}).concat([[ancho*.58,12],[-ancho*.58,12]])}};
}
const dentroDe=(P,x,y)=>{let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [a,b]=P[i],[c,d]=P[j];if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)r=!r;}return r;};
/** Pinta la boca en coordenadas del dibujo. `h`: labios(t) o null en silencio. */
export function pintorBoca(b,E,h){
  const w=h?.w??0,cx=(b.x0+b.x1)/2,W=lerp((b.x1-b.x0)/2,E.ancho*(h?.ancho??1),w),X=COL.map(u=>cx+(2*u-1)*W),alto=E.ancho*1.22*(h?.abre??0);
  const par=(i,s)=>{const m=b.media+((b.A[i]+b.B[i])/2-b.media)*.5,q=Math.max(0,1-(2*COL[i]-1)**2)**.6;return lerp(s<0?b.A[i]:b.B[i],m+s*alto*(s<0?.36:.64)*q,w);};
  const A=COL.map((_,i)=>par(i,-1)),B=COL.map((_,i)=>par(i,1)),g=lerp(b.grosor,E.grosor,w)/2,tinta=b.tinta.map((c,i)=>lerp(c,E.tinta[i],w)),y0=Math.min(...A)-g-2,y1=Math.max(...B)+g+2,x0=X[0]-g-2,x1=X[K]+g+2,R=E.relleno.map((c,i)=>lerp(b.relleno?.[i]??c,c,w));
  // En silencio solo están las piezas del dibujo; al hablar asoman las del personaje.
  const habla=w>.02,piezas=habla?[...E.lengua?[{...E.lengua,sube:(1-(h.lengua??.3))*E.ancho*.30}]:[],...E.dientes.map(p=>({...p,sube:-(1-(h.sup??.5))*E.ancho*.30}))]:b.piezas;
  const seg=(x,y,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1));return Math.hypot(x-ax-dx*t,y-ay-dy*t);};
  return (x,y,c)=>{
    if(x<x0||x>x1||y<y0||y>y1)return;
    const u=clamp((x-X[0])/(X[K]-X[0]||1)),a=en(A,u),z=en(B,u),k=Math.acos(clamp(1-2*u,-1,1))/Math.PI*K|0;
    if(x>X[0]&&x<X[K]&&y>a&&y<z){
      let r=R;for(const p of piezas)if(!p.linea&&dentroDe(p.puntos,x-cx,y-(p.abajo?z:a)-(p.sube??0)))r=p.c;
      c[0]=r[0];c[1]=r[1];c[2]=r[2];
    }
    let d=1e9;for(let i=Math.max(0,k-3);i<Math.min(K,k+4);i++)d=Math.min(d,seg(x,y,X[i],A[i],X[i+1],A[i+1]),seg(x,y,X[i],B[i],X[i+1],B[i+1]));
    d=Math.min(d,seg(x,y,X[0],A[0],X[0],B[0]),seg(x,y,X[K],A[K],X[K],B[K]));
    const t=clamp(g-d+.5);if(t>0)for(let i=0;i<3;i++)c[i]=lerp(c[i],tinta[i],t);
    if(w<.5)for(const p of b.piezas)if(p.linea){let m=1e9;for(let i=1;i<p.puntos.length;i++)m=Math.min(m,seg(x-cx,y-(p.abajo?z:a),...p.puntos[i-1],...p.puntos[i]));const k=clamp(p.linea/2-m+.5)*(1-2*w);for(let i=0;i<3;i++)c[i]=lerp(c[i],p.c[i],k);}
  };
}
