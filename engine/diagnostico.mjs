// Capa técnica opcional. Dibuja lo que el solucionador sabe; no altera la toma.
import {mix} from './nucleo/vec.mjs';
export function pintarDiagnostico(c,V,s,plan){
  const k=V.pxPorMetro,pt=p=>V.pantalla(p),L=(a,b,col,w=.010)=>{a=pt(a);b=pt(b);c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=col;c.lineWidth=k*w;c.lineCap='round';c.stroke();},D=(p,r,col,b)=>{p=pt(p);c.beginPath();c.arc(p[0],p[1],k*r,0,7);c.fillStyle=col;c.fill();if(b){c.strokeStyle=b;c.lineWidth=k*.005;c.stroke();}};
  const filas=[];
  for(const [id,A] of Object.entries(s.actores)){
    const P=A.P,h=P.apoyo.poligono;
    if(h.length>2){c.beginPath();h.forEach((q,i)=>{const r=pt([q[0],.002,q[1]]);i?c.lineTo(r[0],r[1]):c.moveTo(r[0],r[1]);});c.closePath();c.fillStyle='#5fd0ff44';c.fill();c.strokeStyle='#5fd0ff';c.lineWidth=k*.006;c.stroke();}
    const m=P.com.p;L(m,[m[0],0,m[2]],'#ffd24a99',.005);D(m,.022,'#ffd24a','#332');D([m[0],0,m[2]],.016,P.apoyo.margen>0?'#7dff9a':'#ff6b5f','#332');
    L(P.H.pelvis.p,P.H.lumbar.p,'#ff5fb0');L(P.H.lumbar.p,P.H.torax.p,'#ff5fb0');L(P.H.torax.p,P.H.cuello.p,'#ff5fb0');L(P.H.cuello.p,P.cabeza.centro,'#ff5fb0');
    for(const g of Object.values(P.piernas)){L(g.cadera,g.rodilla,'#ff9d5f');L(g.rodilla,g.tobillo,'#ff9d5f');D(g.rodilla,.013,'#fff','#a53');}
    let e=0,f=0,n=0;
    for(const b of Object.values(P.brazos)){L(b.raiz,b.hombro,'#c9a2ff',.008);L(b.hombro,b.codo,'#8fe1ff');L(b.codo,b.muneca,'#8fe1ff');D(b.codo,.013,'#fff','#369');
      if(b.contacto!==null){n++;e=Math.max(e,b.contacto);D(b.muneca,.020,b.contacto<.003?'#4dff88':'#ff5544','#063');}else if(b.falta>.004){f=Math.max(f,b.falta);D(b.muneca,.018,'#ff5544','#600');L(b.muneca,P.entrada.manos[Object.keys(P.brazos).find(l=>P.brazos[l]===b)]?.p??b.muneca,'#ff5544',.006);}}
    filas.push(`${id}: ${n?`contacto ${(e*1e3).toFixed(1)} mm`:f?`fuera de alcance, faltan ${(f*100).toFixed(0)} cm`:'sin contacto'} · apoyo ${(P.apoyo.margen*100).toFixed(0)} cm`);
  }
  const a=V.W*.018;c.font=`600 ${a}px "DejaVu Sans", Arial, sans-serif`;c.textBaseline='top';const w=Math.max(...filas.map(t=>c.measureText(t).width))+a*1.4;
  c.fillStyle='#14101ccc';c.fillRect(a,a,w,filas.length*a*1.5+a);filas.forEach((t,i)=>{c.fillStyle='#e9f5ff';c.fillText(t,a*1.7,a*1.5+i*a*1.5);});
}
