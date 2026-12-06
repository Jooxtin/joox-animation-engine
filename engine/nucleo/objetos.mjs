// Objetos con forma, masa y agarres orientados. Un agarre vive en el espacio del
// objeto: la mano lo sigue; el objeto jamás se corre para que la mano llegue.
import {add,sub,mul,mad,dot,cross,norm,perp,rot,qInv,qMul,qBase,qEje,QI,clamp,lerp} from './vec.mjs';
import {signo} from './cuerpo.mjs';
import {material} from './raster.mjs';
import {tubo,elipsoide} from './piel.mjs';
export class ErrorPlan extends Error{constructor(codigo,msg,datos={}){super(msg);this.name='ErrorPlan';this.codigo=codigo;this.datos=datos;}}

/** Piezas que sostienen otras y no se cargan. */
export const MUEBLES=Object.freeze(['asiento','mesa','estante','mueble']);
/** Utilería de una mano: medidas reales y lo que la mano sujeta de ella. */
export const UTILERIA=Object.freeze({
  taza:{medidas:[.080,.095,.080],masa:.36,color:'#e6d6bf',color2:'#5a3526',asa:{x:.102,r:.0070,alto:.038}},
  telefono:{medidas:[.075,.155,.009],masa:.19,color:'#262b36',color2:'#9fd4e6'}});
/** Ángulo con que un teléfono de pie se apoya hacia atrás, y altura de su centro en ese apoyo. */
export const INCLINA=.30;
export const reposoTelefono=m=>m[1]/2*Math.cos(INCLINA)+m[2]/2*Math.sin(INCLINA);
export function crearObjeto(id,o){
  const U=UTILERIA[o.tipo]??{},m=o.medidas??U.medidas??[.4,.3,.3];
  if(!Array.isArray(m)||m.length!==3||m.some(x=>!Number.isFinite(x)||x<=0))throw new ErrorPlan('objeto-invalido',`«${id}»: medidas debe ser [ancho, alto, fondo] en metros finitos`);
  if(!Number.isFinite(o.masa??U.masa??1)||(o.masa??U.masa??1)<0||!Number.isFinite(o.roce??.42)||(o.roce??.42)<0)throw new ErrorPlan('objeto-invalido',`«${id}»: masa o roce no válido`);
  if(!Number.isFinite(o.giro??0)||(o.en!==undefined&&(!Array.isArray(o.en)||![2,3].includes(o.en.length)||!o.en.every(Number.isFinite))))throw new ErrorPlan('objeto-invalido',`«${id}»: posición y giro deben ser finitos`);
  return {id,tipo:o.tipo??'caja',medio:m.map(x=>x/2),masa:o.masa??U.masa??1,roce:o.roce??.42,fijo:!!o.fijo,pantalla:o.pantalla,veta:!!o.veta,color:o.color??U.color??'#c08a56',color2:o.color2??U.color2??'#e7d3a6',
    // El teléfono descansa de pie, apoyado hacia atrás; lo demás, plano sobre su base.
    inicial:o.tipo==='telefono'?{p:[o.en?.[0]??0,(o.en?.length===3?o.en[1]:0)+reposoTelefono(m),o.en?.length===3?o.en[2]:o.en?.[1]??0],q:qMul(qEje([0,1,0],o.giro??0),qEje([1,0,0],-INCLINA))}
      :{p:[o.en?.[0]??0,(o.en?.length===3?o.en[1]:0)+m[1]/2,o.en?.length===3?o.en[2]:o.en?.[1]??0],q:qEje([0,1,0],o.giro??0)}};
}
/** Cara del objeto cuya normal exterior se parece más a `dir`. */
export function cara(obj,pose,dir){
  let m=null;
  for(const i of [0,2])for(const s of [1,-1]){const e=[0,0,0];e[i]=s;const n=rot(pose.q,e),v=dot(n,dir);if(!m||v>m.v)m={n,eje:i,s,v,medio:obj.medio[i]};}
  return m;
}
/**
 * Agarres para un actor que mira hacia `frente`. Devuelve marcos de muñeca en
 * espacio del objeto: {p,q,normal,cierre,pulgar}.
 */
export function agarres(rig,obj,pose,frente,modo='cargar',{alto=-.42}={}){
  const H=rig.largo.mano,gr=H*.175,pal=H*.46,arr=[0,1,0],izq=norm(cross(arr,frente)),o={};
  for(const l of rig.topologia.brazos){
    const s=signo(l),lat=mul(izq,s);let c,n,f,cierre,pulgar=.1;
    if(modo==='cargar'){
      const k=cara(obj,pose,lat),cer=cara(obj,pose,mul(frente,-1));n=k.n;
      // Canto inferior, algo más cerca del propio cuerpo: deja sitio a otras manos en una entrega.
      // Si la caja es más ancha que los hombros, la muñeca queda en la arista cercana y el antebrazo no la cruza.
      const ancha=clamp((k.medio-rig.cuerpo.hombros*.5+.04)/.06),cerca=Math.max(cer.medio*.34,lerp(0,cer.medio-pal*.80,ancha));
      c=add(pose.p,add(mul(n,k.medio),add(mul(arr,obj.medio[1]*alto),mul(cer.n,cerca))));
      f=norm(perp(add(mul(frente,.86),mul(arr,-.46)),n));cierre=.10;
    }else if(modo==='empujar'){
      const k=cara(obj,pose,mul(frente,-1)),w=cara(obj,pose,lat),quiere=rig.alturaPie+rig.largo.torso*.62-pose.p[1];
      // Objeto bajo: la palma bascula sobre el canto superior en vez de obligar a agacharse.
      const b=clamp((quiere-obj.medio[1]+H*.55)/(rig.estatura*.20))*1.02,alto=lerp(clamp(quiere,-obj.medio[1]*.3,obj.medio[1]-H*.62),obj.medio[1]-.004,clamp(b/.5));
      n=norm(add(mul(k.n,Math.cos(b)),mul(arr,Math.sin(b))));
      c=add(pose.p,add(mul(k.n,k.medio-.004),add(mul(arr,alto),mul(w.n,Math.min(w.medio-H*.45,rig.cuerpo.hombros*.46)))));
      f=norm(perp(add(add(mul(arr,Math.cos(b)),mul(k.n,-Math.sin(b))),mul(lat,.16)),n));cierre=.04+.20*clamp(b);pulgar=-.25+.4*clamp(b);
    }else if(modo==='tirar'){
      const k=cara(obj,pose,mul(frente,-1)),w=cara(obj,pose,lat);n=norm(add(mul(arr,.92),mul(k.n,.38)));
      c=add(pose.p,add(mul(k.n,k.medio-H*.10),add(mul(arr,obj.medio[1]),mul(w.n,Math.min(w.medio-H*.45,rig.cuerpo.hombros*.46)))));
      f=norm(perp(mul(k.n,-1),n));cierre=.52;pulgar=.3;
    }else if(modo==='tocar'){
      n=mul(frente,-1);const k=cara(obj,pose,n),w=cara(obj,pose,lat);
      c=add(pose.p,add(mul(k.n,k.medio),add(mul(arr,-obj.medio[1]*.5),mul(w.n,Math.min(w.medio*.6,rig.cuerpo.hombros*.4)))));n=k.n;f=norm(perp(arr,n));cierre=.10;
    }else throw new ErrorPlan('agarre-desconocido',`modo de agarre «${modo}» no registrado`);
    const X=norm(cross(n,f)),q=qBase(X,n,norm(cross(X,n))),w=mad(mad(c,n,gr),f,-pal),iq=qInv(pose.q);
    o[l]={p:rot(iq,sub(w,pose.p)),q:qMul(iq,q),normal:rot(iq,n),toque:rot(iq,sub(c,pose.p)),cierre,pulgar,modo};
  }
  return o;
}
/**
 * Agarre de una sola mano, en el espacio del objeto. La taza se toma por el asa, que los dedos
 * rodean; el teléfono, por el canto: dedos por detrás y pulgar por delante.
 */
export function agarreUnaMano(rig,obj,l){
  const H=rig.largo.mano,s=signo(l);let X,Y,Z,w,cierre,pulgar,toque;
  if(obj.tipo==='taza'){
    const {asa}=UTILERIA.taza;X=[0,-s,0];Y=[1,0,0];Z=[0,0,s];toque=[asa.x,0,0];cierre=.62;pulgar=.62;
    w=add(toque,add(mul(Z,-H*.47),mul(Y,H*.265)));
  }else if(obj.tipo==='telefono'){
    // Pellizco por el canto: la mano entra en diagonal, los dedos se curvan hasta la espalda y el pulgar
    // apoya en el borde de la pantalla. Así sirve igual para recogerlo que para leerlo, sin soltar.
    const be=.75,ro=.25,den=[s,0,0],Z0=[s*Math.cos(be),0,-Math.sin(be)];Y=[-s*Math.sin(be),0,-Math.cos(be)];
    Z=add(mul(Z0,Math.cos(ro)),[0,Math.sin(ro),0]);X=cross(Y,Z);toque=mad([0,-obj.medio[1]*.30,0],den,-obj.medio[0]);cierre=.37;pulgar=1;
    w=add(toque,add(mul(Z,-H*.30),mul(Y,H*.10)));
  }else throw new ErrorPlan('agarre-desconocido',`«${obj.id}» no se toma con una mano`);
  // Llega desde fuera, desde atrás y desde arriba: nunca a ras de la superficie donde descansa.
  return {p:w,q:qBase(X,Y,Z),normal:norm(add(sub(mul(Y,.45),mul(Z,.40)),[0,.80,0])),toque,cierre,pulgar,modo:'mano'};
}
/** Para enseñar la pantalla: la palma queda detrás, los dedos hacia arriba y el pulgar abraza el mismo canto que al leer. */
export function agarreParaMostrar(rig,obj,l){
  const H=rig.largo.mano,s=signo(l),ti=.30,Y=[0,0,-1],Z=[s*Math.sin(ti),Math.cos(ti),0],X=cross(Y,Z),toque=[-s*obj.medio[0]*.30,-obj.medio[1]*.45,-obj.medio[2]];
  return {p:add(toque,add(mul(Z,-H*.42),mul(Y,H*.19))),q:qBase(X,Y,Z),normal:[0,-.5,-.8],toque,cierre:.06,pulgar:.95,modo:'mano'};
}
export const enMundo=(g,pose)=>({p:add(pose.p,rot(pose.q,g.p)),q:qMul(pose.q,g.q),normal:rot(pose.q,g.normal),toque:add(pose.p,rot(pose.q,g.toque))});

/** Volúmenes macizos de un objeto: una mesa es su tablero, no el hueco de debajo. */
export function macizos(o,pose){
  if(o.tipo==='mesa'||o.tipo==='asiento'){const g=o.tipo==='asiento'?.026:.022;return [{p:add(pose.p,rot(pose.q,[0,o.medio[1]-g,0])),q:pose.q,medio:[o.medio[0],g,o.medio[2]]}];}
  return [{p:pose.p,q:pose.q,medio:o.medio}];
}
/** Pantalla encendida del teléfono: marco, barra superior y tres mensajes. */
const pantalla=(u,v,c)=>{
  const a=Math.abs(u-.5),b=Math.abs(v-.5);if(a>.455||b>.475)return;
  const k=(u>.18&&u<.82&&((v>.66&&v<.72)||(v>.52&&v<.58)||(v>.38&&v<.44)))?.72:v>.90?.60:1,q=[168,222,240];
  for(let j=0;j<3;j++)c[j]=q[j]*k;};
/** Un gato sorprendido: algo que enseñar. Como en un teléfono real, la imagen gira según cómo se sujeta. */
const gato=obj=>(u,v,c)=>{
  const X=(u-.5)*2,Y=(v-.5)*4.1;if(Math.abs(X)>.91||Math.abs(Y)>1.94)return;
  const [a1,b1]=obj.arriba??[0,1],x=X*b1-Y*a1,y=X*a1+Y*b1;const pon=k=>{c[0]=k[0];c[1]=k[1];c[2]=k[2];},en=(a,b,r,s=r)=>((x-a)/r)**2+((y-b)/s)**2<1;pon(y<(a1?-.60:-.9)?[120,190,170]:[255,226,150]);
  const oreja=s=>{const a=x*s-.30,b=y-.42;return a>0&&a<.34&&b>0&&b<.46-Math.abs(a-.17)*1.6;},T=[58,42,48];
  if(oreja(1)||oreja(-1)||en(0,0,.66,.62))pon([236,146,74]);if(en(0,-.28,.34,.24))pon([255,238,214]);
  for(const s of [1,-1]){if(en(s*.27,.12,.17,.20))pon([255,255,250]);if(en(s*.27,.12,.085,.12))pon(T);}
  if(en(0,-.16,.07,.05))pon([214,96,104]);if(en(0,-.36,.12,.11))pon([120,44,56]);};
/** Veta a lo largo del tablero. */
const veta=(u,v,c)=>{const k=Math.sin(v*34+Math.sin(u*5.3)*1.6+Math.sin(u*1.9+v*9)*2.2),m=k>.80?.80:k>.45?.92:1;for(let j=0;j<3;j++)c[j]*=m;};
export function vestirObjeto(mats,obj,i){
  const b=mats.length,g=20000+i*20;
  // Una identidad por cara: así las aristas reciben línea sin dibujarlas aparte.
  const cinta=obj.tipo==='caja'?(u,v,c)=>{const t=Math.abs(u-.5)<.085?1:0;if(t){const k=[231,211,166];for(let j=0;j<3;j++)c[j]+=(k[j]-c[j])*.75;}}:
    obj.tipo==='telefono'?null:obj.veta?veta:obj.tipo==='cajon'||obj.tipo==='mueble'?(u,v,c)=>{const t=(v*4)%1;if(t<.045)for(let j=0;j<3;j++)c[j]*=.62;}:null;
  for(let k=0;k<6;k++)mats.push(material({color:obj.color,actor:900+i,grupo:g+k,linea:1,pinta:obj.tipo==='telefono'&&k===4?(obj.pantalla==='gato'?gato(obj):pantalla):cinta,corte:.22}));
  mats.push(material({color:obj.color2,actor:900+i,grupo:g+6}));
  return b;
}
function prisma(M,p,q,h,b,uno=false){
  const E=[rot(q,[h[0],0,0]),rot(q,[0,h[1],0]),rot(q,[0,0,h[2]])];
  let k=0;
  for(let i=0;i<3;i++)for(const s of [1,-1]){
    const a=E[(i+1)%3],d=E[(i+2)%3],c=mad(p,E[i],s),N=6,v0=M.nv;
    // Caras subdivididas para que la proyección y la sombra no se comben.
    for(let y=0;y<=N;y++)for(let x=0;x<=N;x++){const u=x/N*2-1,w=y/N*2-1,r=add(c,add(mul(a,u*s),mul(d,w)));const U=i===1?[(w+1)/2,(u+1)/2]:i===2?[(u*s*s+1)/2,(w+1)/2]:[(w+1)/2,(u+1)/2];M.v(r[0],r[1],r[2],U[0],U[1]);}
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const A=v0+y*(N+1)+x,B=A+1,D=A+N+1,F=D+1;M.t(A,B,F,b+k);M.t(A,F,D,b+k);}
    if(!uno)k++;
  }
}
export function pintarObjeto(M,obj,pose,b){
  const [x,y,z]=obj.medio,{p,q}=pose,en=(a,c,d)=>add(p,rot(q,[a,c,d]));
  if(obj.tipo==='asiento'||obj.tipo==='mesa'||obj.tipo==='estante'){
    const g=obj.tipo==='asiento'?.026:.022;prisma(M,en(0,y-g,0),q,[x,g,z],b);
    const t=.022;if(obj.tipo!=='estante')for(const a of [1,-1])for(const c of [1,-1])prisma(M,en(a*(x-t*1.8),-g,c*(z-t*1.8)),q,[t,y-g,t],b);
    return;
  }
  if(obj.tipo==='taza'){
    // Un solo perfil de torno: sube por fuera, vuelve por el borde y baja por dentro.
    const R=x,aro=(h,k,m)=>({c:en(0,h,0),u:rot(q,[R*k,0,0]),v:rot(q,[0,0,-R*k]),mat:m}),g=y*2,{asa}=UTILERIA.taza;
    tubo(M,[aro(-y,.80,b),aro(-y+g*.06,.94,b),aro(y*.90,1,b),aro(y,1,b),aro(y-.004,.88,b+1),aro(y*.50,.84,b+6),aro(y*.48,.02,b+6)],b,{seg:26,ini:true,fin:true});
    // Asa: una C plana que sale y vuelve a la pared.
    const A=[[R*.90,asa.alto],[asa.x-.016,asa.alto],[asa.x,asa.alto-.016],[asa.x,0],[asa.x,-asa.alto+.016],[asa.x-.016,-asa.alto],[R*.90,-asa.alto]],n=[];
    for(let i=0;i<A.length-1;i++)for(let k=0;k<5;k++){const t=k/5,P=A[Math.max(0,i-1)],B=A[i],C=A[i+1],D=A[Math.min(A.length-1,i+2)],f=(h)=>.5*(2*B[h]+(C[h]-P[h])*t+(2*P[h]-5*B[h]+4*C[h]-D[h])*t*t+(-P[h]+3*B[h]-3*C[h]+D[h])*t*t*t);n.push([f(0),f(1)]);}n.push(A.at(-1));
    tubo(M,n.map((k,i)=>{const a=n[Math.max(0,i-1)],d=n[Math.min(n.length-1,i+1)],t=Math.hypot(d[0]-a[0],d[1]-a[1])||1,e=[-(d[1]-a[1])/t,(d[0]-a[0])/t];return {c:en(k[0],k[1],0),u:rot(q,[e[0]*asa.r,e[1]*asa.r,0]),v:rot(q,[0,0,asa.r])};}),b,{seg:10});
    return;
  }
  if(obj.tipo==='pelota'){elipsoide(M,p,q,[x,y,z],b,{la:12,lo:18});return;}
  if(obj.tipo==='telefono'){const a=rot(q,[1,0,0])[1],d=rot(q,[0,1,0])[1];obj.arriba=Math.abs(a)>Math.abs(d)?[Math.sign(a),0]:[0,Math.sign(d)||1];}
  prisma(M,p,q,[x,y,z],b);
}
