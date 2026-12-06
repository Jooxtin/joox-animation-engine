// Escenario neutro en 2.5D: pared, suelo y ventana proyectados con la misma vista
// que los personajes, para que cámara y profundidad coincidan sin capas sueltas.
const P=(c,V,pts,f,s,w=1)=>{c.beginPath();pts.forEach((p,i)=>{const q=V.pantalla(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]);});c.closePath();if(f){c.fillStyle=f;c.fill();}if(s){c.strokeStyle=s;c.lineWidth=w*V.pxPorMetro*.0085;c.lineJoin='round';c.stroke();}};
const L=(c,V,a,b,s,w=1)=>{const p=V.pantalla(a),q=V.pantalla(b);c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.strokeStyle=s;c.lineWidth=w*V.pxPorMetro*.0085;c.stroke();};
export function pintarDecorado(c,V,{fondo=-1.30,ancho=5,alto=4.2,pared=['#e8cfb4','#d9ac98'],suelo=['#a27a6c','#6f5260'],ventana=[-1.15,1.25,1.0,.95],cielo=['#9cc7d6','#f6dca8'],friso='#c08f8066',listones='#8d5f5f',zocalo='#7d5560',respaldo=null,lamparas=[],cuadros=[]}={}){
  const {W,H}=V,z=fondo,cz=V.pantalla([0,0,z]),top=V.pantalla([0,alto,z]),T='#3a2a33';
  c.fillStyle='#2e2633';c.fillRect(0,0,W,H);
  let g=c.createLinearGradient(0,top[1],0,cz[1]);g.addColorStop(0,pared[0]);g.addColorStop(1,pared[1]);
  P(c,V,[[-ancho,0,z],[ancho,0,z],[ancho,alto,z],[-ancho,alto,z]],g);
  // Friso y zócalo.
  P(c,V,[[-ancho,0,z],[ancho,0,z],[ancho,.78,z],[-ancho,.78,z]],friso);L(c,V,[-ancho,.78,z],[ancho,.78,z],listones,1);
  for(let x=-ancho;x<ancho;x+=.42)L(c,V,[x,.12,z],[x,.78,z],listones+'55',.6);
  P(c,V,[[-ancho,0,z],[ancho,0,z],[ancho,.12,z],[-ancho,.12,z]],zocalo,T,.8);
  const f=V.pantalla([0,0,3.4]);g=c.createLinearGradient(0,cz[1],0,f[1]);g.addColorStop(0,suelo[0]);g.addColorStop(1,suelo[1]);
  P(c,V,[[-ancho,0,z],[ancho,0,z],[ancho,0,7.5],[-ancho,0,7.5]],g);
  for(let x=-ancho;x<=ancho;x+=.34)L(c,V,[x,0,z],[x,0,7.5],'#4c384655',.55);
  if(ventana){const [x,y,w,h]=ventana,a=[[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z]],s=V.pantalla([x,y,z]),k=V.pantalla([x,y+h,z]);
    g=c.createLinearGradient(0,k[1],0,s[1]);g.addColorStop(0,cielo[0]);g.addColorStop(1,cielo[1]);P(c,V,a,g,'#6d4653',5);L(c,V,[x,y,z],[x,y+h,z],'#6d4653',3);L(c,V,[x-w/2,y+h*.52,z],[x+w/2,y+h*.52,z],'#6d4653',3);
    P(c,V,[[x-w/2-.06,y-.06,z],[x+w/2+.06,y-.06,z],[x+w/2+.06,y,z],[x-w/2-.06,y,z]],'#8d5f5f',T,1);}
  // Cuadros: [x, y, ancho, alto, color]. Un marco y dos manchas de color, sin texto.
  for(const [x,y,w,h,k] of cuadros){const m=.028;P(c,V,[[x-w/2-m,y-m,z],[x+w/2+m,y-m,z],[x+w/2+m,y+h+m,z],[x-w/2-m,y+h+m,z]],'#5d3a2c',T,1);P(c,V,[[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z]],'#f3dcb4');
    P(c,V,[[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h*.42,z],[x,y+h*.62,z],[x-w/2,y+h*.36,z]],k);const o=V.pantalla([x+w*.2,y+h*.76,z]);c.beginPath();c.arc(o[0],o[1],V.pxPorMetro*h*.11,0,7);c.fillStyle='#e8a03c';c.fill();}
  // Respaldo corrido de un reservado: {alto, z, color}.
  if(respaldo){const {alto:a=1.02,z:q=-.62,color:k='#7a3b2e',ancho:w=ancho}=respaldo;P(c,V,[[-w,0,q],[w,0,q],[w,a,q],[-w,a,q]],k,T,1.1);for(let x=-w;x<=w;x+=.31)L(c,V,[x,.1,q],[x,a-.05,q],'#00000033',1.2);P(c,V,[[-w,a-.05,q],[w,a-.05,q],[w,a+.03,q],[-w,a+.03,q]],'#5d2c24',T,1);}
  // Lámparas colgantes: [x, y de la pantalla, z]. Su luz se suma sobre la pared.
  for(const [x,y,q] of lamparas){const o=V.pantalla([x,y-.05,q]),R=V.pxPorMetro*1.05,h=c.createRadialGradient(o[0],o[1],0,o[0],o[1],R);h.addColorStop(0,'#ffe2a0b0');h.addColorStop(.35,'#ffc56a4d');h.addColorStop(1,'#ffb04a00');c.save();c.globalCompositeOperation='soft-light';c.fillStyle=h;c.fillRect(0,0,W,H);c.globalCompositeOperation='screen';c.globalAlpha=.42;c.fillRect(0,0,W,H);c.restore();
    L(c,V,[x,y+.10,q],[x,alto+1,q],'#3a2a33',1);P(c,V,[[x-.05,y+.12,q],[x+.05,y+.12,q],[x+.15,y-.04,q],[x-.15,y-.04,q]],'#c9542f',T,1);const b=V.pantalla([x,y-.045,q]);c.beginPath();c.ellipse(b[0],b[1],V.pxPorMetro*.085,V.pxPorMetro*.030,0,0,7);c.fillStyle='#fff3c9';c.fill();}
}
