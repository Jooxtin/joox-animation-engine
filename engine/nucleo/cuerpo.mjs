import {supportCorrection} from './perfil-movimiento.mjs';
// Solucionador corporal sin memoria: misma entrada, mismo resultado. Los huesos
// nunca cambian de largo; si un objetivo no se alcanza se informa cuánto falta.
import {volumenTronco} from './tronco.mjs';
import {clamp,lerp,suave,add,sub,mul,mad,dot,cross,len,dist,norm,mix,perp,angulo,QI,qEje,qMul,qInv,rot,qEuler,qEntre,qSlerp,qBase,qMirar,qAngulo,arco,envolvente,aPoligono,hypot2,hypot3} from './vec.mjs';
export const LADOS=['izq','der'];
export const signo=l=>l==='izq'?1:-1; // la izquierda del personaje es +x de su cuerpo
const V0=[0,0,0];

/** Cadena de dos huesos en 3D con polo y rango de flexión. */
export function cadena(O,T,[a,b],polo,[fMin,fMax]=[0,Math.PI]){
  if(![a,b].every(x=>Number.isFinite(x)&&x>0))throw new RangeError('largo de hueso debe ser positivo y finito');
  if(![O,T,polo].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))throw new TypeError('cadena requiere vectores finitos de tres componentes');
  if(!Number.isFinite(fMin)||!Number.isFinite(fMax)||fMin<0||fMax>Math.PI||fMin>fMax)throw new RangeError('flexion fuera de [0, pi]');
  const v=sub(T,O),d=len(v),eje=norm(v,[0,-1,0]);
  const alcance=f=>f===Math.PI?Math.abs(a-b):Math.hypot(a-b,2*Math.sqrt(a*b)*Math.cos(f/2));
  const max=alcance(fMin),min=alcance(fMax),D=clamp(d,min,max);
  let n=perp(polo,eje);if(len(n)<1e-5)n=perp([0,0,1],eje);if(len(n)<1e-5)n=perp([1,0,0],eje);
  n=norm(n);
  const h=D>0?((a-b)*(a+b)+D*D)/(2*D):0,r=Math.sqrt(Math.max(0,a*a-h*h));
  const union=mad(mad(O,eje,h),n,r),fin=mad(O,eje,D);
  return {origen:O,union,fin,flexion:Math.acos(clamp((D*D-a*a-b*b)/(2*a*b),-1,1)),
    falta:Math.max(0,d-max),sobra:Math.max(0,min-d),estirado:d/max,normal:n};
}

/** Suela apoyada en p=[x,z]; `talon` la hace pivotar sobre la bola del pie. */
export function marcoPie(rig,pie){
  const [largo,,alto]=rig.cuerpo.pie,y=pie.y??0,qy=qEje([0,1,0],pie.yaw??0),t=pie.talon??0;
  const q=qMul(qy,qEje([1,0,0],t)),base=[pie.p[0],y,pie.p[1]],eje=t>=0?largo*.48:-largo*.30;
  // Con el talón alto gira sobre la bola; al aterrizar, sobre el talón.
  const bola=add(base,rot(qy,[0,0,eje]));
  const tobillo=add(bola,rot(q,[0,alto,-eje]));
  return {q,qy,base,bola,tobillo,largo};
}
export function suela(rig,pie){
  const [largo,ancho]=rig.cuerpo.pie,q=qEje([0,1,0],pie.yaw??0),c=Math.cos(Math.min(1,(pie.talon??0)*2.2));
  const atras=lerp(largo*.40,-largo*.24,clamp(c));
  return [[-ancho,atras],[ancho,atras],[ancho,largo*.70],[-ancho,largo*.70]].map(([x,z])=>{const r=rot(q,[x,0,z]);return [pie.p[0]+r[0],pie.p[1]+r[2]];});
}

function tronco(rig,e,P){
  const R=e.raiz,C=e.columna??{},L=rig.limites,[e0,e1,e2]=rig.largo.espina;
  const fx=clamp((C.flexion??0)+rig.postura.flexion*.35,...L.columnaFlexion),ld=clamp(C.lado??0,-L.columnaLado,L.columnaLado),gi=clamp(C.giro??0,-L.columnaGiro,L.columnaGiro);
  const qP=qEuler(R.yaw??0,R.pitch??0,R.roll??0);
  const J1=add(P,rot(qP,[0,e0,0])),qL=qMul(qP,qEuler(gi*.4,fx*.5,ld*.5));
  const J2=add(J1,rot(qL,[0,e1,0])),qC=qMul(qL,qEuler(gi*.6,fx*.5,ld*.5));
  const N=add(J2,rot(qC,[0,e2,0]));
  return {pelvis:{p:P,q:qP},lumbar:{p:J1,q:qL},torax:{p:J2,q:qC},cuello:{p:N,q:qC}};
}
function cabeza(rig,e,H){
  const h=e.cabeza??{},L=rig.limites,w=clamp(h.peso??(h.objetivo?1:0));
  // La cabeza tiende a conservar la vertical: compensa parte de la flexión del tronco.
  const qT=H.torax.q,frente=rot(qT,[0,0,1]),yaw=Math.atan2(frente[0],frente[2]);
  let q=qSlerp(qT,qEje([0,1,0],yaw),h.nivelar??.72);
  const base0=add(H.cuello.p,rot(qSlerp(qT,q,.5),[0,rig.largo.cuello,0]));
  let giro=0,baja=0;
  if(h.objetivo&&w>0){
    const centro=add(base0,rot(q,[0,rig.cuerpo.cabeza[1]*.95,0])),d=rot(qInv(q),norm(sub(h.objetivo,centro),[0,0,1]));
    giro=Math.atan2(d[0],Math.max(d[2],-.35*Math.abs(d[0])));baja=-Math.atan2(d[1],hypot2(d[0],d[2]));
  }
  // Con dibujo frontal la cara no pasa de donde ese dibujo aguanta; los ojos ponen el resto. Si el cuerpo ya está más girado, manda él.
  const tope=L.vista>3.14?Infinity:Math.max(L.vista,Math.abs(yaw)),gy=clamp(clamp(giro*w+(h.yaw??0),-L.cuelloGiro,L.cuelloGiro),-tope-yaw,tope-yaw),gp=clamp(clamp(baja*w*.86,...L.cuelloFlexion)+(h.pitch??0),...L.cuelloFlexion),gr=clamp(h.roll??0,-L.cuelloLado,L.cuelloLado);
  q=qMul(q,qEuler(gy,gp,gr));
  const qN=qSlerp(qT,q,.45),base=add(H.cuello.p,rot(qN,[0,rig.largo.cuello,0]));
  return {base,q,qN,centro:add(base,rot(q,[0,rig.cuerpo.cabeza[1]*.93,rig.cuerpo.cabeza[2]*.06])),resto:[giro*w-gy,baja*w-gp]};
}

/** Mano en reposo: cuelga con la gravedad, aparta la cadera y conserva algo del tronco. */
function reposo(rig,H,S,l,e){
  const s=signo(l),L=rig.alcanceBrazo,c=rig.cuerpo,q=H.torax.q;
  const libre=Math.max(c.pelvis[0],c.cintura[0])+c.brazo[2]*1.25+.012-(c.hombros/2);
  const fuera=clamp(Math.asin(clamp(libre/(L*.96),-.2,.6))+.03,.05,.62)*rig.postura.apertura;
  const abajo=norm(mix([0,-1,0],rot(q,[0,-1,0]),.30)),lado=rot(H.pelvis.q,[s,0,0]),del=rot(H.pelvis.q,[0,0,1]);
  const b=e.balanceo?.[l]??0;
  const dir=norm(add(add(mul(abajo,Math.cos(fuera)),mul(lado,Math.sin(fuera))),mul(del,.10+b)));
  return mad(S,dir,L*Math.cos(rig.postura.codos*.5));
}
const sdCaja=(o,p)=>{const v=rot(qInv(o.q),sub(p,o.p)),l0=Math.abs(v[0])-o.medio[0],l1=Math.abs(v[1])-o.medio[1],l2=Math.abs(v[2])-o.medio[2];return hypot3(Math.max(l0,0),Math.max(l1,0),Math.max(l2,0))+Math.min(0,Math.max(l0,l1,l2));};
const aCaja=(o,p)=>{const l=rot(qInv(o.q),sub(p,o.p)).map((x,i)=>Math.max(0,Math.abs(x)-o.medio[i]));return len(l);};
/** Recorrido de la muñeca desde el costado `R` hasta un punto `M` sobre el tablero `o`. Fuera de ese caso no cambia nada. */
function porEncima(o,R,M,W,w,r){
  const q=qInv(o.q),a=rot(q,sub(R,o.p)),b=rot(q,sub(M,o.p)),h=o.medio,dentro=j=>suave((h[j]+.04-Math.abs(b[j]))/.08);
  const k=suave((h[1]-a[1]+.03)/.06)*suave((b[1]-h[1]+.01)/.04)*dentro(0)*dentro(2);if(k<=0)return W;
  const sube=suave(w/.58),entra=suave((w-.34)/.66),y=lerp(lerp(a[1],Math.max(b[1],h[1]+r*1.35),sube),b[1],suave((w-.66)/.34));
  return mix(W,add(o.p,rot(o.q,[lerp(a[0],b[0],entra),y,lerp(a[2],b[2],entra)])),k);
}
function esquivar(o,p,S,r,k){
  if(k<=0)return p;const q=qInv(o.q),a=rot(q,sub(p,o.p)),b=rot(q,sub(S,o.p)),h=o.medio,m=[0,0,0];
  const g=suave((Math.abs(b[0])-h[0]-Math.abs(b[2])+h[2]+.09)/.18),y=suave((h[1]+r*.9-Math.abs(a[1])+.05)/.09),dentro=j=>suave((h[j]+r-Math.abs(a[j]))/(r*.8));
  // Por debajo del tablero sale por las caras que miran al hombro; al doblar una esquina ambas se reparten, sin saltos.
  // Por encima no se aparta: se eleva lo justo para no rozarlo.
  const alta=b[1]>h[1]?suave((a[1]-h[1]+.012)/(r*.95)):0;
  for(const [i,u] of [[0,g],[2,1-g]]){if(u<=0)continue;const s=Math.sign(b[i])||1,j=2-i,d=h[i]+r-s*a[i];if(d>0)m[i]=s*d*u*k*y*(1-alta)*dentro(j);}
  if(alta>0)m[1]=Math.max(0,h[1]+r*.72-a[1])*alta*k*dentro(0)*dentro(2);
  return m[0]||m[1]||m[2]?add(p,rot(o.q,m)):p;
}
/** Los dedos tampoco atraviesan un tablero: se levantan lo justo mientras la muñeca pasa por encima. */
function dedosFuera(o,q,m,H,k){
  if(k<=0)return q;const iq=qInv(o.q),a=rot(iq,sub(m,o.p)),Z=rot(q,[0,0,1]),z=rot(iq,Z),h=o.medio,r=H*.15,b=mad(a,z,H*.86);
  if(a[1]<h[1]||b[1]>=h[1]+r)return q;
  const dentro=suave((h[0]+.03-Math.abs(b[0]))/.06)*suave((h[2]+.03-Math.abs(b[2]))/.06)*suave((a[1]-h[1])/.03)*k,pide=clamp((h[1]+r-a[1])/(H*.86),-1,1);
  return dentro<=0||pide<=z[1]?q:qMul(qEje(norm(cross(Z,rot(o.q,[0,1,0])),[1,0,0]),(Math.asin(pide)-Math.asin(clamp(z[1],-1,1)))*dentro),q);
}
function brazo(rig,H,l,e,V){
  const s=signo(l),c=rig.cuerpo,M=e.manos?.[l],w=clamp(M?.peso??0),T=H.torax,[, ,e2]=rig.largo.espina,A=rig.alcanceBrazo;
  // Hombros caídos: baja la articulación y la raíz del brazo se queda junto al cuello; trapecios grandes suben la raíz.
  const An=rig.anatomia??{},cd=An.caidaHombros??0,tr=(An.trapecios??1)-1;
  const raizL=[s*c.hombros*(.12-.02*tr),e2*(c.hombroAlto+.17+.08*cd+.04*tr),-c.pecho[2]*.06],S0=[s*c.hombros*.5,e2*c.hombroAlto,-c.pecho[2]*.08];
  // Clavícula: sube y avanza en función de dónde está la mano respecto al tórax.
  const ref=w>0?mix([s*c.hombros*.6,-A,0],rot(qInv(T.q),sub(M.p,add(T.p,rot(T.q,S0)))),w):[0,-A,0];
  const sube=suave((ref[1]/A+.30)/1.15)*rig.limites.claviculaSube;
  const adel=clamp(suave((ref[2]/A-.15)/.9)*.75+suave((-s*ref[0]/A)/.55)*.7)*rig.limites.claviculaAdelanta;
  const qK=qMul(qEje([0,0,1],s*sube),qEje([0,1,0],-s*adel)),Sl=add(raizL,rot(qK,sub(S0,raizL)));
  const raiz=add(T.p,rot(T.q,raizL)),S=add(T.p,rot(T.q,Sl)),R=reposo(rig,H,S,l,e);
  // Aproximación orientada: la mano llega por la normal del agarre, no a través del objeto.
  let W=R,tapado=0;
  if(w>0){
    // Viaja en arco alrededor del hombro para no cruzar la articulación.
    const v=1-w,meta=M.normal?mad(M.p,M.normal,(M.previo??.10)*6.6*w*v*(1-.35*w)):M.p,a=sub(R,S),b=sub(meta,S),da=norm(a),db=norm(b),op=(1-dot(da,db))*.5;
    // Si hay algo justo delante del pecho, el arco baja por el costado.
    const fr=rot(H.pelvis.q,[0,0,1]);let tapa=0;if(e.obstaculos)for(const o of e.obstaculos)for(const k of [.35,.75])tapa=Math.max(tapa,1-suave(aCaja(o,mad(S,fr,A*k))/(A*.22)));tapado=tapa;
    const m=norm(add(add(da,db),rot(H.pelvis.q,[s*(.18+.5*op+tapa*(.5+1.5*op)),.10*op,(.30+1.1*op)*(1-tapa)])));
    W=mad(S,arco(arco(da,m,w),arco(m,db,w),w),lerp(len(a),len(b),w));
  }
  // Rodeo elegido al planear la acción: aparta la muñeca a mitad de camino; en el contacto no cambia nada.
  if(M?.rodeo&&w>0&&w<1)W=mad(W,rot(T.q,[s*M.rodeo[0],M.rodeo[1],M.rodeo[2]]),4*w*(1-w));
  // Hacia lo alto de un tablero: primero sube junto al cuerpo y luego entra por encima del borde.
  if(e.obstaculos&&w>0&&w<1)for(const o of e.obstaculos)W=porEncima(o,R,M.p,W,w,rig.largo.mano*.62);
  // Los muebles también cuentan, incluso con el brazo suelto: la mano sale por la cara que mira al hombro.
  if(e.obstaculos&&(w<1||M.falla))for(const o of e.obstaculos)W=esquivar(o,W,S,rig.largo.mano*.62,M?.falla?1:1-suave((w-.86)/.14));
  // En tránsito la muñeca rodea el tronco por su costado. En el contacto manda el agarre.
  if(V&&w<1&&W!==R){const f=V.fuera(W,s,c.brazo[2]*1.15+.006,tapado);W=mix(W,f,1-suave((w-.80)/.20));}
  // Polo del codo en el marco del tórax: abajo, atrás y afuera; más afuera con la mano pegada al cuerpo.
  const Wl=rot(qInv(T.q),sub(W,S)),cerca=1-suave(hypot2(Wl[0]+s*c.hombros*.25,Wl[2])/(A*.75));
  const alto=suave((Wl[1]/A+.25)/1.0);
  const polo=norm(M?.polo?mix([s*(.45+.55*cerca),-1,-.55],M.polo,w):[s*(.42+.75*cerca+.5*alto),-1+.35*alto,-.62+.25*alto]);
  const LB=[rig.largo.humero,rig.largo.antebrazo],c0=M?.codo??0,gira=x=>{const b=x+c0;return cadena(S,W,LB,rot(T.q,norm([polo[0]+s*b,polo[1]+.30*b,polo[2]+.10*b])),rig.limites.codo);};
  const libre=k=>Math.min(V.holgura(k.union,c.brazo[1]*.80),V.holgura(mix(S,k.union,.72),c.brazo[1]*.55),V.holgura(mix(k.union,k.fin,.34),c.brazo[2]*.85),V.holgura(mix(k.union,k.fin,.68),c.brazo[2]*.85),...(M?.caja&&w>.15?[sdCaja(M.caja,k.union)-c.brazo[1]*.8,sdCaja(M.caja,mix(k.union,k.fin,.30))-c.brazo[1]*.72,sdCaja(M.caja,mix(k.union,k.fin,.62))-c.brazo[2]*.55]:[]));
  // El codo sale hacia afuera solo lo necesario para no atravesar el tronco.
  let k=gira(0);
  if(V&&libre(k)<0){let a=0,b=.4;while(b<3.2&&libre(gira(b))<0){a=b;b*=1.7;}for(let i=0;i<7;i++){const m=(a+b)/2;if(libre(gira(m))<0)a=m;else b=m;}k=gira(b);}
  // Mano: eje Z hacia los dedos, eje Y saliendo del dorso.
  const ante=norm(sub(k.fin,k.union)),dorso=norm(perp(rot(T.q,[s,.12,.25]),ante),[s,0,0]);
  const libreQ=qMirar(norm(mad(ante,[0,-1,0],.25)),dorso);
  let q=M?.q&&w>0?qSlerp(libreQ,M.q,suave((w-.35)/.6)):libreQ,exceso=0;
  const desv=angulo(rot(q,[0,0,1]),ante),max=rig.limites.muneca[0]*1.12;
  if(desv>max){exceso=desv-max;q=qSlerp(q,libreQ,clamp(exceso/desv));}
  if(e.obstaculos&&w<1)for(const o of e.obstaculos)q=dedosFuera(o,q,k.fin,rig.largo.mano,1-suave((w-.86)/.14));
  const eleva=angulo(sub(k.union,S),rot(T.q,[0,-1,0]));
  return {raiz,hombro:S,codo:k.union,muneca:k.fin,q,flexion:k.flexion,falta:k.falta,sobra:k.sobra,estirado:k.estirado,
    objetivo:w>0?W:null,error:w>0?dist(k.fin,W):0,contacto:w>.999&&M?.contacto?dist(k.fin,M.p):null,muñecaForzada:exceso,
    eleva,clavicula:{sube,adelanta:adel},peso:w};
}
function pierna(rig,H,l,e,F){
  const s=signo(l),c=rig.cuerpo,cad=add(H.pelvis.p,rot(H.pelvis.q,[s*c.caderas*.5,0,0]));
  const fp=rot(F.qy,[0,0,1]),fc=rot(H.pelvis.q,[0,0,1]),abre=.16+(e.pies[l].abre??0);
  const polo=norm(add(add(mul(fp,.75),mul([fc[0],0,fc[2]],.35)),mul(rot(H.pelvis.q,[s,0,0]),abre)));
  const k=cadena(cad,F.tobillo,[rig.largo.muslo,rig.largo.tibia],polo,rig.limites.rodilla);
  return {cadera:cad,rodilla:k.union,tobillo:k.fin,q:F.q,pie:F,flexion:k.flexion,falta:k.falta,error:dist(k.fin,F.tobillo),estirado:k.estirado};
}
function centroMasa(rig,H,K,B,Pn,carga){
  const m=rig.masas;let M=0,x=V0;
  const pon=(p,k)=>{M+=k;x=mad(x,p,k);};
  pon(mix(H.pelvis.p,H.lumbar.p,.4),m.pelvis);pon(mix(H.lumbar.p,H.torax.p,.5),m.lumbar);pon(mix(H.torax.p,H.cuello.p,.48),m.torax);pon(K.centro,m.cabeza);
  for(const b of Object.values(B)){pon(mix(b.hombro,b.codo,.45),m.humero);pon(mix(b.codo,b.muneca,.43),m.antebrazo);pon(b.muneca,m.mano);}
  for(const p of Object.values(Pn)){pon(mix(p.cadera,p.rodilla,.43),m.muslo);pon(mix(p.rodilla,p.tobillo,.43),m.tibia);pon(p.tobillo,m.pie);}
  const propio=mul(x,1/M);
  for(const c of carga??[])if(c.masa>0)pon(c.p,c.masa);
  return {p:mul(x,1/M),propio,masa:M};
}

function pose(rig,e,F,meta,baja,inc){
  const R=e.raiz,eq=e.equilibrio??{},we=clamp(eq.peso??1),c=rig.cuerpo,asiento=clamp(e.asiento?.peso??0);
  const Lmax=(rig.largo.muslo+rig.largo.tibia)*.9965,C=e.columna??{};
  const ep=inc?{...e,raiz:{...R,pitch:(R.pitch??0)+inc*.46},columna:{...C,flexion:(C.flexion??0)+inc*.54}}:e;
  let ox=0,oz=0,H,K,B,Pn,com;
  const yPedida=(R.y??rig.alturaPie*(R.alto??1))-baja,VUELTAS=we*(1-asiento)<1e-4?0:6;
  const giro=qEuler(R.yaw??0,ep.raiz.pitch??0,R.roll??0);
  for(let n=0;n<=VUELTAS;n++){
    // Última vuelta: el asiento releva al equilibrio sobre los pies sin cambiar de pose de golpe.
    const g=n===VUELTAS?we*(1-asiento):1,x=R.x+ox*g,z=R.z+oz*g;
    // Altura máxima que ambas piernas permiten sin estirarse; mínimo suave para no dar un tirón.
    let y=yPedida;
    if(!R.sinTope)for(const l of LADOS){
      if((e.pies[l].cuelga??0)>.5)continue;
      const h=rot(giro,[signo(l)*c.caderas*.5,0,0]),t=F[l].tobillo;
      const d=hypot2(x+h[0]-t[0],z+h[2]-t[2]),b=t[1]+Math.sqrt(Math.max(.0004,Lmax*Lmax-d*d))-h[1],k=.010,u=clamp(.5+.5*(b-y)/k);
      y=lerp(b,y,u)-k*u*(1-u);
    }
    H=tronco(rig,ep,[x,y,z]);K=cabeza(rig,e,H);
    const V=n===VUELTAS?volumenTronco(rig,H):null;
    B=Object.fromEntries(rig.topologia.brazos.map(l=>[l,brazo(rig,H,l,e,V)]));
    Pn=Object.fromEntries(LADOS.map(l=>[l,pierna(rig,H,l,e,F[l])]));
    com=centroMasa(rig,H,K,B,Pn,e.carga);
    if(n===VUELTAS)break;
    const max=rig.estatura*.30,nx=ox+(meta[0]-com.p[0])*1.15,nz=oz+(meta[1]-com.p[2])*1.15,q=hypot2(nx,nz),r=q>max?max/q:1;ox=nx*r;oz=nz*r;
  }
  return {H,K,B,Pn,com};
}
/** entrada: {raiz,columna,cabeza,pies,manos,carga,equilibrio,asiento,balanceo,acompana} */
/** Cuántas veces se ha resuelto un cuerpo: medida del trabajo que no depende de la máquina ni de su carga. */
export const CUENTA={cuerpo:0};
export function resolverCuerpo(rig,e){
  const validar=(v)=>{if(typeof v==='number'&&!Number.isFinite(v))throw new TypeError('pose requiere números finitos');if(v&&typeof v==='object')for(const x of Object.values(v))validar(x);};
  validar(e);
  if(!e?.raiz||!Number.isFinite(e.raiz.x)||!Number.isFinite(e.raiz.z)||!LADOS.every(l=>Array.isArray(e.pies?.[l]?.p)&&e.pies[l].p.length===2&&e.pies[l].p.every(Number.isFinite)))throw new TypeError('raiz y pies requieren coordenadas finitas');
  CUENTA.cuerpo++;
  const F=Object.fromEntries(LADOS.map(l=>[l,marcoPie(rig,e.pies[l])])),eq=e.equilibrio??{},asiento=clamp(e.asiento?.peso??0);
  // Centro de apoyo pretendido: pies según su carga, más el desvío que pida una fuerza externa.
  let sx=0,sz=0,sw=0;
  for(const l of LADOS){const a=Math.max(1e-4,e.pies[l].apoyo??1),f=rot(F[l].qy,[0,0,rig.cuerpo.pie[0]*.20]);sx+=a*(e.pies[l].p[0]+f[0]);sz+=a*(e.pies[l].p[1]+f[2]);sw+=a;}
  const original=[sx/sw,sz/sw];
  const support=rig.aspecto?.perfilMovimiento==='suave'&&asiento<.05?supportCorrection(LADOS.map(l=>{
    const foot=e.pies[l], f=rot(F[l].qy,[0,0,rig.cuerpo.pie[0]*.20]);
    return {point:[foot.p[0]+f[0],foot.p[1]+f[2]],load:foot.apoyo??1,lift:foot.y??0};
  }),original):original;
  const meta=[(eq.meta?.[0]??support[0])+(eq.desvio?.[0]??0),(eq.meta?.[1]??support[1])+(eq.desvio?.[1]??0)];
  let baja=0,inc=0,S=pose(rig,e,F,meta,0,0);
  // Un contacto sostenido manda sobre la postura: el cuerpo lo acompaña con cadera y tronco, sin estirar huesos.
  const tope=rig.alcanceBrazo*.972,T=rig.largo.torso;
  if(e.acompana!==false)for(let n=0;n<5;n++){
    let dy=0,df=0,k=0;const fr=rot(qEje([0,1,0],e.raiz.yaw??0),[0,0,1]);
    for(const [l,b] of Object.entries(S.B)){
      const M=e.manos?.[l];if(!M||M.falla||!(b.peso>.5))continue;
      const v=sub(b.objetivo,b.hombro),d=len(v)-tope;if(d<=0)continue;
      const w=suave((b.peso-.5)/.5)*d/len(v);dy+=v[1]*w;df+=dot(v,fr)*w;k++;
    }
    if(!k)break;
    dy/=k;df/=k;baja=clamp(baja-dy*.80,-rig.alturaPie*.5,rig.alturaPie*.5);inc=clamp(inc+(df*.95-Math.max(0,dy)*.35-Math.min(0,dy)*.25)/T,-.9,.9)*(1-asiento*.5);
    S=pose(rig,e,F,meta,baja,inc);
  }
  const {H,K,B,Pn,com}=S;
  // Apoyo real: suelas cargadas y, si lo hay, asiento.
  const pts=[];for(const l of LADOS)if((e.pies[l].apoyo??1)>.04&&(e.pies[l].y??0)<.012)pts.push(...suela(rig,e.pies[l]));
  if(asiento>.05&&e.asiento.area)pts.push(...e.asiento.area);
  const poli=envolvente(pts),margen=poli.length>2?-aPoligono([com.p[0],com.p[2]],poli).d:-Infinity;
  return {rig,acompana:{baja,inclina:inc},H,cabeza:K,brazos:B,piernas:Pn,com,apoyo:{poligono:poli,margen,meta},entrada:e,
    avisos:[...Object.entries(B).filter(([,b])=>b.falta>.002).map(([l,b])=>({codigo:'mano-fuera-de-alcance',lado:l,falta:b.falta})),
      ...Object.entries(Pn).filter(([,p])=>p.error>.003).map(([l,p])=>({codigo:'pie-sin-apoyo',lado:l,error:p.error}))]};
}
/** Largos medidos en la pose: deben coincidir siempre con el contrato. */
export const largosMedidos=P=>({
  ...Object.fromEntries(Object.entries(P.brazos).flatMap(([l,b])=>[['humero-'+l,dist(b.hombro,b.codo)-P.rig.largo.humero],['antebrazo-'+l,dist(b.codo,b.muneca)-P.rig.largo.antebrazo]])),
  ...Object.fromEntries(Object.entries(P.piernas).flatMap(([l,p])=>[['muslo-'+l,dist(p.cadera,p.rodilla)-P.rig.largo.muslo],['tibia-'+l,dist(p.rodilla,p.tobillo)-P.rig.largo.tibia]]))});
