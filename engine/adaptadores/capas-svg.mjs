// Separa las capas de un rostro dibujado trabajando sobre el texto del SVG: sin DOM,
// igual en Node y en el navegador, y sin modificar los archivos del elenco.
const ETIQUETA=/<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;
const attr=(a,k)=>new RegExp(`(?:^|\\s)${k}\\s*=\\s*"([^"]*)"`).exec(a)?.[1];
const num=s=>s.trim().split(/[\s,]+/).map(Number);
/** Solo traslación y escala uniforme, que es lo que usan estas láminas. */
function componer([s,x,y],t){
  for(const [,f,a] of (t??'').matchAll(/(\w+)\s*\(([^)]*)\)/g)){const [p,q]=num(a);
    if(f==='translate'){x+=s*p;y+=s*(q??0);}else if(f==='scale'&&(q===undefined||q===p))s*=p;else return null;}
  return [s,x,y];
}
export function leerCapas(svg){
  const raiz={id:'',hijos:[],T:[1,0,0]},pila=[raiz];
  for(const m of svg.matchAll(ETIQUETA)){
    const [todo,cierra,tag,a,solo]=m;if(cierra){pila.pop().fin=m.index+todo.length;continue;}
    const p=pila.at(-1),n={tag,id:attr(a,'id'),attr:k=>attr(a,k),ini:m.index,fin:m.index+todo.length,hijos:[],T:p.T&&componer(p.T,attr(a,'transform'))};
    p.hijos.push(n);if(!solo)pila.push(n);
  }
  return raiz;
}
const buscar=(n,id)=>{if(n.id===id)return n;for(const h of n.hijos){const r=buscar(h,id);if(r)return r;}return null;};
const sin=(svg,ns)=>[...ns].sort((a,b)=>b.ini-a.ini).reduce((s,n)=>s.slice(0,n.ini)+s.slice(n.fin),svg);
/** Orejas (con sus pendientes), pelo, pupilas y boca son nodos propios en todas las láminas del elenco. */
export function separar(svg){
  const R=leerCapas(svg),cab=buscar(R,'cabeza'),pelo=buscar(R,'rizos'),k=cab.hijos.findIndex(n=>n.id==='silueta-rostro'),boca=buscar(cab,'boca');
  if(k<3||!pelo||!boca)throw new TypeError('la lámina no tiene la estructura de rostro del elenco');
  const orejas=[...cab.hijos.slice(k-3,k),...cab.hijos.filter(n=>n.id==='pendiente'||n.tag==='ellipse'||n.tag==='circle')];
  const pupilas=LADOS.map(l=>buscar(cab,'pupila-'+l));
  return {cara:()=>sin(svg,[...orejas,...pupilas,boca]),orejas:()=>sin(svg,[pelo,...cab.hijos.filter(n=>!orejas.includes(n))]),pelo:()=>sin(svg,[cab]),boca:()=>leerBoca(boca),ojos:()=>LADOS.map(l=>leerOjo(cab,l))};
}
const LADOS=['derecho','izquierdo'];
function leerOjo(cab,l){
  const b=buscar(cab,'blanco-'+l),p=buscar(cab,'parpado-'+l),pupila=[],ver=n=>{if(n.tag==='ellipse'||n.tag==='circle'){const [s,x,y]=n.T,a=k=>+n.attr(k);pupila.push({x:a('cx')*s+x,y:a('cy')*s+y,rx:(a('rx')||a('r'))*s,ry:(a('ry')||a('r'))*s,color:n.attr('fill')});}n.hijos.forEach(ver);};
  ver(buscar(cab,'pupila-'+l));return {blanco:puntos(b.attr('d'),b.T),pupila,piel:p.attr('fill'),tinta:p.attr('stroke'),grosor:+p.attr('stroke-width')*p.T[0]};
}
/** Aplana un trazo M/L/H/V/Q/C/S/Z, absoluto o relativo. */
function puntos(d,[s,tx,ty],n=10){
  const P=[],o=(x,y)=>P.push([x*s+tx,y*s+ty]),curva=(b,w)=>{for(let k=1;k<=n;k++){const t=k/n;o(...w(t,b));}};let x=0,y=0,ult=null;
  for(const [,c,a] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)){
    const v=(a.match(/-?(?:\d*\.\d+|\d+\.?)(?:e-?\d+)?/g)??[]).map(Number),C=c.toUpperCase(),r=c!==C,paso={M:2,L:2,H:1,V:1,Q:4,C:6,S:4,Z:0}[C];
    if(paso===undefined)throw new TypeError(`trazo de boca no soportado: ${c}`);
    for(let i=0;i<v.length;i+=paso){
      const q=v.slice(i,i+paso).map((k,j)=>r?k+(C==='V'||C!=='H'&&j%2?y:x):k),a0=x,b0=y;
      if(C==='M'||C==='L')[x,y]=q;else if(C==='H')x=q[0];else if(C==='V')y=q[0];
      else{const [a1,b1,a2,b2]=C==='S'?[ult?2*x-ult[0]:x,ult?2*y-ult[1]:y,q[0],q[1]]:q,f=q.slice(-2);
        curva(null,t=>{const u=1-t;return C==='Q'?[0,1].map(k=>u*u*[a0,b0][k]+2*u*t*[a1,b1][k]+t*t*f[k]):[0,1].map(k=>u*u*u*[a0,b0][k]+3*u*u*t*[a1,b1][k]+3*u*t*t*[a2,b2][k]+t*t*t*f[k]);});
        ult=C==='Q'?null:[a2,b2];[x,y]=f;continue;}
      ult=null;o(x,y);
    }
  }
  return P;
}
function leerBoca(g){
  const b={piezas:[]},ver=n=>{
    if(n.attr?.('display')==='none'||n.tag==='clipPath')return;
    if(n.tag==='path'){const q=puntos(n.attr('d'),n.T),f=n.attr('fill');
      if(!b.contorno)Object.assign(b,{contorno:q,abierta:f!=='none',relleno:f==='none'?null:f,tinta:n.attr('stroke'),grosor:+n.attr('stroke-width')*n.T[0]});
      else if(f!=='none')b.piezas.push({color:f,puntos:q});else b.piezas.push({color:n.attr('stroke'),puntos:q,linea:+n.attr('stroke-width')*n.T[0]});}
    n.hijos.forEach(ver);};
  ver(g);return b;
}
