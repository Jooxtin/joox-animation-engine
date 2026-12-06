import {shoulderSection,fingerCurl} from './perfil-movimiento.mjs';
// Piel, ropa y volumen a partir de la pose. Cada tramo conserva su radio; en la
// flexión el interior se comprime contra el radio de curvatura y el exterior
// cede un poco. No hay dibujos por personaje ni retoques por toma.
import {clamp,lerp,suave,add,sub,mul,mad,dot,cross,len,dist,norm,mix,perp,rot,qMul,qInv,qSlerp,qEje,qEntre,qEuler} from './vec.mjs';
import {signo,LADOS} from './cuerpo.mjs';
import {material} from './raster.mjs';
import {trayecto,espina,perfil,perfilTorso,relieve} from './tronco.mjs';
import {pintarInflado,pintaTextura,pintaTorso,pintaNuca} from './arte.mjs';
import {pintorBoca,entreBocas} from './boca.mjs';
import {pintorOjos} from './ojos.mjs';
import {testa3d} from './cabeza3d.mjs';

/** Muestras más densas en las articulaciones. */
const TRAMOS=[-1,-.66,-.33,0,.33,.66,1],FINOS=Array.from({length:13},(_,i)=>i/6-1);
function muestras(T,esq,a,b,paso,det=1){
  const o=new Set([a,b]);paso/=det;for(let s=a+paso;s<b-paso*.4;s+=paso)o.add(s);
  T.S.forEach((s,i)=>{if(i&&i<T.S.length-1)for(const k of det>1?FINOS:TRAMOS){const x=s+k*(esq[i]??0);if(x>a+.002&&x<b-.002)o.add(x);}});
  const l=[...o].sort((x,y)=>x-y);return l.filter((s,i)=>!i||s-l[i-1]>paso*.12||s===b);
}
const TRIG={};const trig=n=>TRIG[n]??=Array.from({length:n},(_,j)=>[Math.cos(j/n*2*Math.PI),Math.sin(j/n*2*Math.PI)]);

/** Anillos {c,u,v,vb?,n?,rho?,m?}. u×v apunta en el sentido de avance. */
export function tubo(M,R,mat,{seg=14,ini=false,fin=false,exp=2,abulta=.06,uv=false}={}){
  // Con textura la costura se duplica para que no cruce el dibujo.
  const C=uv?[...trig(seg),trig(seg)[0]]:trig(seg),p=2/exp,col=C.length;let antes=-1;const ini0=M.nv;
  for(let i=0;i<R.length;i++){
    const r=R[i],{c,u,v}=r,vb=r.vb??v,b0=M.nv;
    for(let j=0;j<col;j++){
      let [a,s]=C[j];if(exp!==2){a=Math.sign(a)*Math.abs(a)**p;s=Math.sign(s)*Math.abs(s)**p;}
      const w=s>=0?v:vb;let x=u[0]*a+w[0]*s,y=u[1]*a+w[1]*s,z=u[2]*a+w[2]*s;
      // Relieve anatómico (busto, pectorales, glúteos): empuja hacia fuera según el ángulo del anillo.
      if(r.relieve){const d=r.relieve(C[j][0],C[j][1]);if(d){const l=Math.hypot(x,y,z)||1;x+=x/l*d;y+=y/l*d;z+=z/l*d;}}
      if(r.rho){const n=r.n,k=x*n[0]+y*n[1]+z*n[2];let d;
        if(k>0){const l=r.rho*.90,q=k/l,q2=q*q;d=k/Math.sqrt(Math.sqrt(1+q2*q2))-k;}else d=k*abulta*Math.min(1,-k/r.rho*1.4);
        x+=n[0]*d;y+=n[1]*d;z+=n[2]*d;}
      M.v(c[0]+x,c[1]+y,c[2]+z,r.m??0,j/seg);
    }
    if(antes>=0){const m=r.mat??mat;for(let j=0;j<seg;j++){const k=uv?j+1:(j+1)%seg,a=antes+j,b=antes+k,d=b0+j,e=b0+k;M.t(a,b,e,m);M.t(a,e,d,m);}}
    if((i===0&&ini)||(i===R.length-1&&fin)){
      const k=M.v(c[0],c[1],c[2]);for(let j=0;j<seg;j++){const q=(j+1)%seg;i===0?M.t(k,b0+q,b0+j,mat):M.t(k,b0+j,b0+q,r.mat??mat);}
    }
    antes=b0;
  }
  if(uv)for(let i=0,b=ini0*3;i<R.length;i++,b+=col*3)for(let k=0;k<3;k++){const s=M.N[b+k]+M.N[b+seg*3+k];M.N[b+k]=M.N[b+seg*3+k]=s;}
}
function anillos(T,S,ref,radio,ancho=null){
  let u=null,tp=null;
  return S.map(s=>{const p=T.en(s);
    if(!u)u=norm(perp(ref,p.t),[1,0,0]);else u=norm(perp(rot(qEntre(tp,p.t),u),p.t));
    tp=p.t;const r=radio(s),v=cross(p.t,u);
    return {c:p.c,u:mul(u,r*(ancho?ancho(s):1)),v:mul(v,r),n:p.n,rho:p.rho,t:p.t,s,m:s/T.total};});
}
export function elipsoide(M,c,q,r,mat,{la=8,lo=12}={}){
  const X=mul(rot(q,[1,0,0]),r[0]),Y=mul(rot(q,[0,1,0]),r[1]),Z=mul(rot(q,[0,0,1]),r[2]),R=[];
  for(let i=1;i<la;i++){const a=-Math.PI/2+Math.PI*i/la,k=Math.cos(a);R.push({c:mad(c,Y,Math.sin(a)),u:mul(X,k),v:mul(Z,-k)});}
  const b=M.nv;tubo(M,R,mat,{seg:lo});
  const s=M.v(...mad(c,Y,-1)),n=M.v(...mad(c,Y,1)),u=b+(la-2)*lo;
  for(let j=0;j<lo;j++){const k=(j+1)%lo;M.t(s,b+k,b+j,mat);M.t(n,u+j,u+k,mat);}
}

/** Reserva los materiales de un actor. Devuelve índices por nombre. */
export function vestir(mats,rig,actor){
  const a={piel:'#e0a987',camisa:'#8fb0cf',pantalon:'#4c5064',zapato:'#33303a',suela:'#c9c1b4',pelo:'#2b2226',...rig.aspecto.colores},g=actor*40+1,M={};
  const pon=(k,o)=>{M[k]=mats.length;mats.push(material({actor:actor+1,...o}));};
  pon('piel',{color:a.piel,grupo:g});pon('cara',{color:a.piel,grupo:g+1,pinta:()=>{},linea:.7,salto:.02});
  pon('nariz',{color:a.piel,grupo:g+1,linea:.4,salto:.5,corte:-.12});pon('oreja',{color:a.piel,grupo:g+3,linea:.6});
  const salto=rig.aspecto.ropa?.pliegue??.017;pon('camisa',{color:a.camisa,oscuro:a.camisaSombra,grupo:g+4,salto,capa:2});pon('forro',{color:a.camisa,oscuro:a.camisa,grupo:g+4,linea:.4,capa:1.4});
  mats[M.forro].rgb=mats[M.forro].oscuro=mats[M.camisa].oscuro.map(x=>x*.8);
  pon('pantalon',{color:a.pantalon,grupo:g+5,salto:.02,capa:1});pon('zapato',{color:a.zapato,grupo:g+6,brillo:.12});pon('suela',{color:a.suela,grupo:g+7,linea:.4});
  pon('pelo',{color:a.pelo,oscuro:a.peloSombra,grupo:g+8,salto:.02,linea:.8});pon('rizo',{color:a.pelo,grupo:g+8,salto:.011,linea:.8,brillo:.07});
  pon('mano',{color:a.piel,grupo:g+9,salto:.0075,linea:.3});pon('extra',{color:a.extra??a.camisa,grupo:g+10,dosCaras:true,capa:1.5});
  if(rig.aspecto.guantes)pon('guante',{color:rig.aspecto.guantes.color??'#f6f2f6',grupo:g+22,salto:.0075,linea:.5});
  if(rig.aspecto.bolso){pon('bolso',{color:rig.aspecto.bolso.color??'#e58fb4',grupo:g+20,salto:.03});pon('bolsoDetalle',{color:rig.aspecto.bolso.detalle??'#f6d36b',grupo:g+21,brillo:.3,linea:.6});}
  const ar=rig.aspecto.arte;
  if(ar?.torso){pon('tela',{color:a.camisa,grupo:g+4,salto,capa:2,pinta:pintaTorso(ar.torso,{abajo:rig.aspecto.ropa.faldon,arriba:rig.aspecto.ropa.cuello??.95,espalda:ar.espalda})});}
  if(ar?.cabeza){const c=ar.cabeza,o={color:a.pelo,grupo:g+11,salto:.2,linea:.5,dosCaras:true};pon('rostro',{...o,pinta:()=>{}});pon('dorso',{...o,pinta:pintaNuca(c.craneo,c.franja,c.nuca,c.corona)});
    pon('pabellon',{color:a.piel,grupo:g+12,salto:.2,dosCaras:true,pinta:pintaTextura(c.orejas.textura,c.orejas.malla,c.orejas.franja)});
    if(c.trasero)pon('melena',{color:a.pelo,grupo:g+13,salto:.2,dosCaras:true,pinta:pintaTextura(c.trasero.textura,c.trasero.malla,c.trasero.franja)});}
  if(rig.aspecto.cabeza3d){const k=rig.aspecto.cabeza3d,acc=k.accesorios??[],de=t=>acc.map(a=>typeof a==='string'?{tipo:a}:a).find(a=>a.tipo===t)??{};
    pon('montura',{color:de('gafas').color??'#2d3142',grupo:g+14,brillo:.2});pon('joya',{color:de('pendientes').color??'#e9c25c',grupo:g+15,brillo:.35,linea:.6});pon('gorro',{color:de('gorro').color??'#c8553d',grupo:g+16});pon('horquilla',{color:de('horquilla').color??'#2b2733',grupo:g+19,brillo:.25,linea:.7});pon('flor',{color:de('tocado').color??'#f7f3ee',grupo:g+23,salto:.005,linea:.6});pon('hoja',{color:de('tocado').hojas??'#6f9a52',grupo:g+24,linea:.5});pon('velo',{color:de('velo').color??'#f4f0f7',grupo:g+25,dosCaras:true,salto:.05,linea:.45});
    if(k.rostro?.avanzado){const h=c=>Array.isArray(c)?c:[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),pi=h(a.piel),mz=(x,y,t)=>x.map((v,i)=>v+(y[i]-v)*t);
      // Los incisivos salientes no se perfilan sobre la cara (ya lo hace la pintura); sí contra el fondo, en el perfil.
      pon('dientes',{color:k.rostro.dientes.color,grupo:g+17,linea:0,salto:.3});pon('oro',{color:'#e2b64a',grupo:g+17,linea:0,brillo:.4});
      pon('concha',{color:mz(pi,[122,63,58],.32),grupo:g+3,linea:.6});pon('fosa',{color:mz(pi,[70,34,36],.48),grupo:g+1,linea:.2,salto:.5});
      pon('barba',{color:k.rostro.vello.color??a.pelo,grupo:g+8,salto:.02,linea:.8});}
    // Cabello por mechones: los mechones, el cuero cabelludo y la goma de los recogidos.
    if(k.cabello){pon('cabello',{color:k.cabello.color,grupo:g+8,salto:.011,linea:.75});pon('cuero',{color:k.cabello.color,grupo:g+8,salto:.02,linea:.8});pon('goma',{color:k.cabello.goma,grupo:g+18,linea:.6});}}
  if(rig.aspecto.sombreado==='suave')sombreadoSuave(mats,M);
  if(rig.aspecto.sombreado==='cartoon')sombreadoCartoon(mats,M,rig.aspecto.tinta);
  if(rig.aspecto.parches?.length){mats[M.pantalon].uv=true;const L=rig.aspecto.parches;mats[M.pantalon].pinta=(u,v,q,t)=>{for(const p of L){const d=Math.abs(((v-p.a+1.5)%1)-.5),x=Math.abs(u-p.s)/p.h,y=d/p.w;if(x<1&&y<1){const b=x>.80||y>.80?.55:1;for(let i=0;i<3;i++)q[i]=p.rgb[i]*b*(.8+.2*t);}}};}
  return M;
}

/**
 * Sombreado suave de un actor: la sombra de la piel más cálida y saturada (no gris), un terminador rojizo donde la luz
 * se apaga (la luz que atraviesa la piel), un tercer tono en lo más iluminado y una luz de borde en los contornos. Sin
 * brillos blancos: nada de superficies plásticas. Lo usa quien lo pide; el resto sigue con dos tonos.
 */
const PIEL_M=new Set(['piel','cara','nariz','oreja','mano','concha','pabellon']),PELO_M=new Set(['pelo','rizo','cabello','cuero','barba']);
function sombreadoSuave(mats,M){
  for(const [k,i] of Object.entries(M)){const x=mats[i],c=x.rgb,p=PIEL_M.has(k),h=PELO_M.has(k);if(k==='fosa'||k==='dientes'||k==='oro')continue;
    if(p)x.oscuro=[c[0]*.80,c[1]*.60,c[2]*.62];else if(h)x.oscuro=[c[0]*.62,c[1]*.58,c[2]*.66];
    x.v2={calido:p?[Math.min(255,c[0]*1.02),c[1]*.70,c[2]*.62]:null,fuerza:.16,claro:[c[0]+(255-c[0])*.30,c[1]+(250-c[1])*.27,c[2]+(238-c[2])*.20],luz:p?.45:h?.20:.30,
      borde:p?.28:h?.22:.20,bordec:[c[0]+(255-c[0])*.55,c[1]+(248-c[1])*.55,c[2]+(240-c[2])*.52]};}
}
/**
 * Acabado cartoon (estilo «Elenco Cartoon V2»): dos tonos nítidos; la piel casi toda en luz con sombra melocotón (no
 * gris); el pelo con más contraste; la ropa con sombras algo violetas; luz de borde fría lavanda en el contorno; y la
 * tinta marrón violácea cálida del propio personaje en lugar del casi negro común. Solo para quien lo pide.
 */
function sombreadoCartoon(mats,M,tinta=[60,34,48]){
  const lav=(c,k)=>[c[0]+(206-c[0])*k,c[1]+(190-c[1])*k,c[2]+(255-c[2])*k];
  for(const [k,i] of Object.entries(M)){const x=mats[i],c=x.rgb,p=PIEL_M.has(k),h=PELO_M.has(k);x.tinta=tinta;if(k==='fosa'||k==='dientes'||k==='oro')continue;
    if(p){x.corte=Math.min(x.corte,-.30);x.oscuro=[c[0]*.95,c[1]*.80,c[2]*.79];x.dib={borde:.26,bordec:lav(c,.45)};if(k==='piel'&&M.cara!==undefined)x.dib.barbilla=M.cara;}
    else if(h){x.corte=.06;x.oscuro=[c[0]*.64,c[1]*.50,c[2]*.56];x.dib={borde:.34,bordec:lav(c,.5)};}
    else{x.oscuro=[c[0]*.80,c[1]*.78,c[2]*.92];x.dib={borde:.20,bordec:lav(c,.4)};}}
}
function anilloTorso(E,K,u,extra=0){
  const p=E.en(u),[x,f,b]=perfil(K,u),X=rot(p.q,[1,0,0]),Z=rot(p.q,[0,0,1]);
  return {c:p.c,u:mul(X,x+extra),v:mul(Z,-(b+extra)),vb:mul(Z,-(f+extra)),n:p.n,rho:p.rho,m:u,relieve:K.relieve&&((a,s)=>K.relieve(u,a,s))};
}

export function mano(M,A,rig,l,mat,{cierre=.3,abre=.12,pulgar=.35,detalle=1}={}){
  const s=signo(l),H=rig.largo.mano,q=A.q,X=rot(q,[1,0,0]),Y=rot(q,[0,1,0]),Z=rot(q,[0,0,1]),w=A.muneca,r0=rig.cuerpo.brazo[2];
  const an=H*.315,gr=H*.17,largo=H*.50,P=(x,y,z)=>add(w,add(add(mul(X,x),mul(Y,y)),mul(Z,z)));
  const ring=(z,a,b)=>({c:P(0,0,z),u:mul(X,a),v:mul(Y,b)});
  // De cerca, la mano nace dentro de la muñeca: así doblada no deja un escalón que parezca una pulsera.
  const fino=detalle>1,raiz=fino?[ring(0,r0*.70,r0*.70),ring(H*.06,r0*.94,r0*.86)]:[ring(-H*.10,r0*.96,r0*.96),ring(H*.02,r0*1.0,r0*.94)],seg=n=>Math.round(n*detalle);
  tubo(M,[...raiz,ring(H*.12,lerp(r0,an,.62),lerp(r0*.92,gr,.7)),ring(largo*.46,an,gr*1.04),ring(largo*.86,an*.99,gr*.92),ring(largo*1.04,an*.82,gr*.66)],mat,{seg:seg(12),ini:true,fin:true,exp:2.5});
  // Tres dedos y pulgar: cada falange gira hacia la palma, nunca hacia el dorso.
  const rd=H*.108,fl=H*.27,dedo=(x,z0,a0,l1,l2,ab,r)=>{
    const d=a=>add(add(mul(Z,Math.cos(a)*Math.cos(ab)),mul(Y,-Math.sin(a))),mul(X,Math.sin(ab)*Math.cos(a)));
    const p0=P(x,gr*.06,z0),a1=.12+a0*1.28,a2=a1+.16+a0*1.42,p1=mad(p0,d(a1),l1),p2=mad(p1,d(a2),l2),T=trayecto([p0,p1,p2],[0,r*1.15,0]),S=[0,l1*.5,l1-r*.8,l1,l1+r*.8,l1+l2*.62,l1+l2*.9,l1+l2];
    tubo(M,anillos(T,S,X,u=>r*(u>l1+l2*.95?.52:u>l1+l2*.85?.84:1)),mat,{seg:seg(8),fin:true});
  };
  for(const [i,x] of [[0,-.64],[1,0],[2,.64]])dedo(an*x,largo*.90,rig.aspecto?.perfilMovimiento==='suave'&&A.contacto==null?fingerCurl(cierre,i,A.peso??0):cierre*(1+.06*i),fl*(i===1?1.08:.98),fl*.78,x*abre,rd);
  // Pulgar: nace en el canto del radio y se opone según el agarre.
  const t=-s,b=P(t*an*.80,-gr*.18,largo*.26),dz=.62-.25*pulgar,dir1=norm(add(add(mul(X,t*(.95-.55*pulgar)),mul(Z,dz)),mul(Y,-.25-.55*pulgar))),dir2=norm(add(add(mul(X,t*(.35-.75*pulgar)),mul(Z,.8)),mul(Y,-.2-.55*pulgar)));
  const p1=mad(b,dir1,H*.22),p2=mad(p1,dir2,H*.20),T=trayecto([b,p1,p2],[0,rd,0]),L=T.total;
  tubo(M,anillos(T,[0,L*.25,L*.45,L*.6,L*.8,L*.93,L],Y,u=>rd*1.12*(u>L*.96?.5:u>L*.88?.84:1)),mat,{seg:seg(8),fin:true});
}
function zapato(M,G,rig,m){
  const [L,an,al]=rig.cuerpo.pie,F=G.pie,o=add(G.tobillo,rot(F.q,[0,-al,0])),X=rot(F.q,[1,0,0]),Y=rot(F.q,[0,1,0]),Z=rot(F.q,[0,0,1]);
  const R=(z,w,h,k=1)=>({c:mad(o,Z,z*L),u:mul(X,w*an),v:mul(Y,h*al),vb:mul(Y,.0005)});
  const K=[[-.325,.30,.62],[-.30,.66,1.02],[-.22,.88,1.22],[-.08,.93,1.30],[.10,.95,1.16],[.28,1.02,.90],[.46,1.06,.72],[.58,.98,.60],[.66,.72,.46],[.70,.34,.28]];
  tubo(M,K.map(k=>R(...k)),m.zapato,{seg:14,ini:true,fin:true,exp:2.3});
  tubo(M,K.map(([z,w])=>({c:mad(o,Z,z*L*1.02),u:mul(X,(w+.05)*an),v:mul(Y,al*.27),vb:mul(Y,.0002)})),m.suela,{seg:12,ini:true,fin:true,exp:5});
}

/** Dibuja la figura completa en la malla. `x` trae expresión y cierre de manos. */
export function figura(M,P,m,mats,x={}){
  const {rig,H}=P,c=rig.cuerpo,asp=rig.aspecto,E=espina(rig,H),K=Object.assign(perfilTorso(rig),{relieve:relieve(rig)}),an=rig.anatomia??{},mu=an.musculo??0,rop={manga:.45,pantalon:.97,faldon:-.03,...asp.ropa};
  const paso=rig.estatura*.026,tela=rig.estatura*.0052,det=asp.detalle??1,fino=det>1,sg=n=>Math.round(n*det);
  // Pantalón: pelvis y cintura.
  tubo(M,[-.24,-.19,-.13,-.06,0,.08,.16].map(u=>anilloTorso(E,K,u)),m.pantalon,{seg:22,ini:true,fin:true,exp:2.3});
  // Camisa: del faldón al cuello.
  const b=rop.faldon,U=[b,b+.05,b+.10,b+.16,b+.22,.24,.31,.38,.45,.52,.6,.68,.75,.81,.86,.90,.935,.965,.985];
  // Hem drag is a visual layer: no change to the skin or the collision volume.
  const trayRopa=(ring,u)=>{
    if(!P.secundario)return ring;
    const f=(1-suave(clamp((u-b)/.32)))*.52;
    return {...ring,c:add(ring.c,rot(H.pelvis.q,[P.secundario.lateral*f,0,P.secundario.back*f]))};
  };
  tubo(M,[{...trayRopa(anilloTorso(E,K,b+.004,-tela*2),b+.004),mat:m.forro},...U.map(u=>trayRopa(anilloTorso(E,K,u,tela+rig.estatura*.004*(1-suave((u-b)/.22))+(u<0?(perfil(K,0)[0]-perfil(K,u)[0])*.9:0)),u))],m.tela??m.camisa,{seg:26,fin:true,exp:2.3,uv:!!m.tela});
  // Cuello.
  // Con cabeza en volumen, el cuello no pasa de lo que pide el cráneo: un brazo musculado no ensancha el cuello.
  const n=c.brazo[0]*1.06*(an.cuello??1)*(asp.cabeza3d?Math.min(1,c.cabeza[0]*(.55+.06*mu)/(c.brazo[0]*1.06)):1),N=trayecto([mad(H.cuello.p,rot(H.torax.q,[0,1,0]),-c.hombros*.10),H.cuello.p,add(P.cabeza.base,rot(P.cabeza.q,[0,c.cabeza[1]*.28,0]))],[0,n*.5,0]);
  // Acabado cartoon: cuello de dibujo, que se abre hacia los hombros, se estrecha un poco en el centro y se ensancha al
  // meterse bajo la mandíbula; más anillos para que el contorno sea curvo. Los demás conservan el cilindro de siempre.
  if(asp.sombreado==='cartoon'){const U=[0,.12,.25,.4,.55,.7,.85,1].map(f=>f*N.total),pr=u=>{const f=u/N.total;return n*(1+.32*(1-suave(f/.32))-.07*Math.sin(Math.PI*clamp((f-.25)/.55))+.10*suave((f-.78)/.22));};
    tubo(M,anillos(N,U,rot(H.torax.q,[1,0,0]),pr),m.piel,{seg:20});}
  else tubo(M,anillos(N,[0,N.total*.3,N.total*.5,N.total*.7,N.total],rot(H.torax.q,[1,0,0]),()=>n),m.piel,{seg:14});
  for(const l of rig.topologia.brazos){
    const B=P.brazos[l],R=c.brazo,palma=fino?[mad(B.muneca,rot(B.q,[0,0,1]),rig.largo.mano*.40)]:[],e=[0,R[0]*1.55,R[1]*1.7,fino?R[2]*1.4:0,0],T=trayecto([B.raiz,B.hombro,B.codo,B.muneca,...palma],e),[,s1,s2,s3]=T.S,br=s3-s1,cabo=s3+(fino?rig.largo.mano*.18:0);
    // Deltoides, bíceps y antebrazo crecen con la musculatura.
    // El deltoides crece con la musculatura y con su propio control; el trapecio engrosa el arranque junto al cuello.
    const dl=1+(.14+.08*mu)*(an.deltoides??1),r0=.60+.18*((an.trapecios??1)-1),r=s=>s<s1?lerp(R[0]*r0,R[0]*dl,suave(s/s1)):s<s2?(f=>lerp(R[0]*dl,R[1],suave(f*1.05))+R[0]*(.05+.11*mu)*Math.sin(Math.PI*f))((s-s1)/(s2-s1)):(f=>lerp(R[1]*1.0,R[2],suave(f))+R[1]*(.09+.07*mu)*Math.sin(Math.PI*clamp(f*1.7)))((s-s2)/(s3-s2));
    const ref=rot(H.torax.q,[0,0,1]),fin=s1+br*rop.manga;
    const molde=asp.perfilMovimiento==='suave'?L=>L.map(a=>shoulderSection(a,s1,s2-s1,B.eleva)):L=>L;
    if(rop.manga>0){
      const S=muestras(T,e,0,fin,paso,det),A=molde(anillos(T,S,ref,s=>r(s)+tela+(rop.holgura??.004)*suave((s-s1)/(fin-s1+.001))*2));
      const u=A.at(-1),k=r(fin)/len(u.u);
      tubo(M,[...A,...(rop.puno?[{...u,mat:m.forro}]:[]),{...u,u:mul(u.u,k),v:mul(u.v,k),mat:m.forro},{...u,c:mad(u.c,u.t,-.016),u:mul(u.u,k*.9),v:mul(u.v,k*.9),mat:m.forro}],m.camisa,{seg:sg(16),ini:true});
    }
    // Guantes (`ropa.guantes: {color, largo}`): desde `largo` (0 la muñeca, 1 el codo, más de 1 sube por el brazo) hasta la
    // mano, un poco más gruesos que la piel; la mano entera va con el guante.
    const rc=s=>s>s3?r(s)*lerp(1,.60,suave((s-s3)/(cabo-s3))):r(s),gu=asp.guantes&&m.guante!==undefined,g0=gu?Math.max(fin,s3-(s3-s2)*(asp.guantes.largo??1)):cabo;
    tubo(M,molde(anillos(T,muestras(T,e,Math.max(0,fin-.03),gu?g0+.012:cabo,paso,det),ref,rc)),m.mano,{seg:sg(14)});
    if(gu)tubo(M,anillos(T,muestras(T,e,g0,cabo,paso,det),ref,s=>rc(s)*1.05+.002),m.guante,{seg:sg(14),ini:true});
    mano(M,B,rig,l,gu?m.guante:m.mano,{cierre:.34,pulgar:.3,detalle:det,...x.manos?.[l]});
  }
  for(const l of LADOS){
    const G=P.piernas[l],R=c.pierna,s=signo(l),q=H.pelvis.q,in0=add(G.cadera,rot(q,[-s*c.caderas*.24,R[0]*.16,-R[0]*.08]));
    const e=[0,R[0]*1.25,R[1]*1.7,0],T=trayecto([in0,G.cadera,G.rodilla,G.tobillo],e),[,s1,s2,s3]=T.S;
    // Muslo con su volumen a un tercio de la cadera y pantorrilla con su curva: los dos según la ficha y la musculatura.
    const mm=R[0]*(((an.muslos??1)-1)*.9+.06*mu),pc=.11+.20*((an.pantorrillas??1)-1)+.06*mu,r=u=>u<s1?R[0]*lerp(.82,1.02,suave(u/s1)):u<s2?(f=>lerp(R[0]*1.02,R[1],suave(f))+mm*Math.sin(Math.PI*clamp(f*1.35)))((u-s1)/(s2-s1)):(f=>lerp(R[1],R[2],suave(f))+R[1]*pc*Math.sin(Math.PI*clamp(f*1.6)))((u-s2)/(s3-s2));
    // El muslo nace con la profundidad de la cadera y se redondea hacia la rodilla.
    const hondo=Math.max(1,(c.pelvis[1]+c.pelvis[2])*.5/R[0]*.85),ref=rot(q,[0,0,1]),fin=s1+(s3-s1)*rop.pantalon,A=anillos(T,muestras(T,e,0,fin,paso*1.15),ref,u=>r(u)+tela+(rop.campana??.004)*suave((u-s2)/(s3-s2+.001)),u=>lerp(hondo,1,suave((u-s1*.4)/(rig.largo.muslo*.62))));
    // Calcetas altas: la pierna se pinta del color de la calceta desde el tobillo hasta `alto` (fracción de la espinilla).
    if(asp.calcetas&&!mats[m.pantalon].pinta){const k=asp.calcetas,cs=[1,3,5].map(i=>parseInt(k.color.slice(i,i+2),16)),co=[cs[0]*.80,cs[1]*.78,cs[2]*.92],desde=s3-(s3-s2)*(k.alto??.85);
      mats[m.pantalon].uv=true;mats[m.pantalon].pinta=(u,v,q,t)=>{if(u>desde){for(let i=0;i<3;i++)q[i]=co[i]+(cs[i]-co[i])*t;}};}
    tubo(M,A,m.pantalon,{seg:16,ini:true,fin:true,uv:!!mats[m.pantalon].pinta});
    if(rop.pantalon<.93)tubo(M,anillos(T,muestras(T,e,fin-.03,s3,paso*1.2),ref,r),m.piel,{seg:14});
    zapato(M,G,rig,m);
  }
  if(asp.delantal||asp.falda)falda(M,P,m,E,K,asp.falda??asp.delantal,mats);
  if(asp.bolso&&m.bolso!==undefined)bolso(M,P,m,asp.bolso);
  testa(M,P,m,mats,x);
}

/** Falda: cada dirección se abre lo que pidan los muslos; nunca los atraviesa. */
/**
 * Bolso de asa larga: cuerpo de esquinas redondeadas junto a la cadera del lado pedido y el asa hasta el hombro del mismo
 * lado (por delante y por detrás del hombro). Sigue a la pelvis y al hombro, así acompaña cualquier pose.
 */
function bolso(M,P,m,b){
  const {rig,H}=P,c=rig.cuerpo,l=b.lado??'der',s=signo(l),q=H.pelvis.q,X=rot(q,[1,0,0]),Y=rot(q,[0,1,0]),Z=rot(q,[0,0,1]),h=rig.estatura;
  const an=h*.15*(b.tam??1),al=h*.11*(b.tam??1),fo=h*.045*(b.tam??1);
  // Llevado algo adelantado, con la cara plana hacia delante (como se ve en la lámina), junto a la cadera.
  const vu=(rig.aspecto.falda?.vuelo??0)*rig.estatura*.06,cen=add(H.pelvis.p,add(mul(X,s*(c.caderas*.56+an*.42+vu)),add(mul(Y,-al*.20),mul(Z,c.pelvis[2]*.55+fo*.7+vu*.5))));
  const R=[];for(let i=0;i<=6;i++){const t=i/6,y=lerp(-al/2,al/2,t),k=Math.sin(Math.PI*clamp(t*1.08,0,1))**.25;R.push({c:mad(cen,Y,y),u:mul(X,an/2*(.92+.08*k)),v:mul(Z,fo/2*k)});}
  tubo(M,R,m.bolso,{seg:16,ini:true,fin:true,exp:4});
  const cierre=mad(cen,Y,al*.22);elipsoide(M,mad(cierre,Z,fo*.52),q,[an*.10,an*.10,an*.04],m.bolsoDetalle??m.bolso,{la:6,lo:8});
  const S=P.brazos[l].hombro,top=add(S,mul(Y,c.brazo[0]*.9)),gr=h*.007;
  for(const dz of [1,-1]){const a=mad(mad(cen,Y,al/2),X,dz*an*.32),m1=add(mix(a,top,.55),mul(Z,dz*c.pecho[1]*.9)),pts=[a,m1,top];tubo(M,pts.map(p=>({c:p,u:mul(Z,gr),v:mul(X,gr)})),m.bolso,{seg:6});}
}
function falda(M,P,m,E,K,f,mats){
  // `tablas`: falda tableada (pliegues en zigzag que se marcan hacia el bajo); `vuelo`: se abre hacia el bajo.
  const tb=f.tablas??0,vu=f.vuelo??0,{rig,H}=P,c=rig.cuerpo,seg=tb?Math.max(26,tb*6):26,filas=tb||vu?12:9,y0=f.desde??.14,bajo=f.largo??.62,X=rot(H.pelvis.q,[1,0,0]),Z=rot(H.pelvis.q,[0,0,1]);
  const lado=[...trig(seg)].map(([a,s])=>norm(add(mul(X,a),mul(Z,-s))));
  // Tablas dibujadas: paneles alternos en luz y en sombra, con una línea fina en cada pliegue, que se marcan hacia el bajo.
  // Encaje en el bajo (`falda.encaje`: color): una franja festoneada más clara junto al borde.
  if(f.encaje&&!tb&&!mats[m.extra].pinta){const ec=[1,3,5].map(i=>parseInt(f.encaje.slice(i,i+2),16));mats[m.extra].uv=true;mats[m.extra].pinta=(t,v,q,tt)=>{const fe=.86+.035*Math.abs(Math.sin(v*Math.PI*36));
    if(t>fe){const k=.55+.45*tt;for(let i=0;i<3;i++)q[i]=ec[i]*k+(1-k)*q[i]*.9;if(Math.abs(t-fe)<.008)for(let i=0;i<3;i++)q[i]*=.8;}};}
  if(tb&&!mats[m.extra].pinta){mats[m.extra].uv=true;mats[m.extra].pinta=(t,v,q)=>{const z=v*tb,f=z-Math.floor(z),k=suave((t-.10)/.25);if(f<.5)for(let i=0;i<3;i++)q[i]*=1-.13*k;
    const d=Math.min(f,Math.abs(f-.5),1-f);if(d<.035*k)for(let i=0;i<3;i++)q[i]*=.62;};}
  const G=LADOS.map(l=>P.piernas[l]),largo=rig.largo.muslo+rig.largo.tibia,R=[];
  const an=rig.anatomia??{},mm=c.pierna[0]*(((an.muslos??1)-1)*.9+.06*(an.musculo??0));
  const eje=t=>G.map(g=>{const s=t*largo*bajo,f=s/rig.largo.muslo;return s<rig.largo.muslo?{p:mix(g.cadera,g.rodilla,f),r:lerp(c.pierna[0],c.pierna[1],f)+mm*Math.sin(Math.PI*clamp(f*1.35))}:{p:mix(g.rodilla,g.tobillo,(s-rig.largo.muslo)/rig.largo.tibia),r:c.pierna[1]};});
  for(let i=0;i<=filas;i++){
    const t=i/filas,w=suave(t*2.2),A=anilloTorso(E,K,lerp(y0,-.02,Math.min(1,t*3)),rig.estatura*.010),L=eje(Math.max(0,t-.06)),cen=mix(L[0].p,L[1].p,.5),C=mix(A.c,cen,w),b=M.nv;
    for(let j=0;j<seg;j++){
      const d=lado[j],[a,s]=trig(seg)[j],base=len(add(mul(A.u,a),mul(s>=0?A.v:A.vb,s)))+(A.relieve?A.relieve(a,s):0);
      const apoyo=Math.max(...L.map(q=>dot(sub(q.p,C),d)+q.r+.014));let r=lerp(base,Math.max(apoyo,base*(1+.10*t)),w);
      if(vu)r*=1+vu*t**1.3;if(tb){const z=j*tb/seg,tri=Math.abs(z-Math.floor(z)-.5)*2;r+=rig.estatura*.016*suave(t*1.6)*(tri-.5);}
      const p=mad(C,d,r);M.v(p[0],p[1],p[2],t,j/seg);
    }
    if(i)for(let j=0;j<seg;j++){const k=(j+1)%seg,p=b-seg;M.t(b+j,b+k,p+k,m.extra);M.t(b+j,p+k,p+j,m.extra);}
  }
}

const TINTA=[33,26,29];
export const EXPRESIONES=Object.freeze({
  neutral:{ap:.86,cejaA:0,cejaY:0,boca:.12,abre:0},alegria:{ap:.80,cejaA:-.05,cejaY:.05,boca:1,abre:.42},esfuerzo:{ap:.48,cejaA:.42,cejaY:-.10,boca:-.55,abre:.16,dientes:1},
  sorpresa:{ap:1.14,cejaA:-.12,cejaY:.16,boca:-.1,abre:.62,ancho:.62},duda:{ap:.74,cejaA:.06,cejaY:.02,boca:-.35,abre:0,asim:.12},enfado:{ap:.64,cejaA:.5,cejaY:-.08,boca:-.75,abre:0},
  tristeza:{ap:.62,cejaA:-.42,cejaY:.06,boca:-.8,abre:0},miedo:{ap:1.15,cejaA:-.38,cejaY:.13,boca:-.35,abre:.30,ancho:1.10,estira:.8},asco:{ap:.60,cejaA:.38,cejaY:-.07,boca:-.45,abre:.05,labioSup:.85,nariz:1,asim:.08},risa:{ap:.08,cejaA:-.10,cejaY:.10,boca:1,abre:.74,sup:.6},alivio:{ap:.5,cejaA:-.18,cejaY:.08,boca:.55,abre:.12},atencion:{ap:.98,cejaA:-.02,cejaY:.07,boca:.05,abre:.05}
});
export const mezclarExpresion=(a,b,t)=>{const o={};for(const k of new Set([...Object.keys(a),...Object.keys(b)]))o[k]=lerp(a[k]??(k==='ancho'?1:0),b[k]??(k==='ancho'?1:0),t);return o;};
export function pintorCara(rig,X,mir=[0,0],soft=.014){
  const f={ojoX:.39,ojoY:.06,ojoW:.205,ojoH:.185,iris:.105,cejaY:.335,cejaW:.25,ceja:.042,bocaY:-.50,bocaW:.34,rubor:.14,...rig.aspecto.cara},col=rig.aspecto.colores??{};
  const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),IR=hx(col.iris??'#5b3a24'),CE=hx(col.ceja??col.pelo??'#2b2226'),r=rig.cuerpo.cabeza,pr=r[1]/r[0];
  const pon=(c,k,a)=>{a=clamp(a);c[0]+=(k[0]-c[0])*a;c[1]+=(k[1]-c[1])*a;c[2]+=(k[2]-c[2])*a;};
  const borde=(d,w)=>clamp((w-Math.abs(d))/soft+.5);
  return (u,v,c,t)=>{
    if(u>1.3||u<-1.3)return;
    const s=u<0?-1:1,lz=.80+.20*t;
    // Rubor y párpado.
    const rx=(Math.abs(u)-.66)/.24,ry=(v+.22)/.17,rr=rx*rx+ry*ry;if(rr<1)pon(c,[222,104,92],f.rubor*(1-rr)*1.3);
    const x=(u-s*f.ojoX)/f.ojoW,k=1-x*x;
    if(k>-.35){
      const kk=Math.max(0,k),ap=X.ap,up=lerp(-.34,1,ap)*kk**.52,lo=-.66*kk**.6*Math.min(1,.515+ap),y=(v-f.ojoY)/f.ojoH,e=soft/f.ojoH;
      if(k>0&&y<up&&y>lo){
        pon(c,[250*lz,246*lz,238*lz],Math.min((up-y)/e,(y-lo)/e)+.2);
        const ix=(u-s*f.ojoX-mir[0]*f.ojoW*.50)/pr,iy=v-f.ojoY-mir[1]*f.ojoH*.46-.004,d=Math.hypot(ix*pr*pr*.98,iy);
        pon(c,IR,(f.iris-d)/soft+.5);pon(c,[22,16,18],(f.iris*.52-d)/soft+.5);
        pon(c,[255,255,255],(f.iris*.22-Math.hypot(ix*pr*pr+f.iris*.34,iy-f.iris*.38))/soft+.5);
        pon(c,[60,44,52],clamp((y-up+.30)/.3)*.34);
      }
      if(k>-.02){pon(c,TINTA,borde((y-up)*f.ojoH,.0185+.008*Math.abs(x)));pon(c,TINTA,borde((y-lo)*f.ojoH,.0065)*.8);}
      if(f.ojera&&k>0)pon(c,[92,58,84],clamp(1-Math.abs(y-lo+.28)/.3)*f.ojera*kk);
    }
    const z=(u-s*f.ojoX*1.02)/f.cejaW;
    if(z>-1&&z<1){const w=z*s,q=1-z*z,yc=f.cejaY+X.cejaY+X.cejaA*w*.17+.055*q+(X.asim??0)*s;pon(c,CE,(f.ceja*(.55+.45*q**.4)*(1-.25*Math.max(0,w))-Math.abs(v-yc))/soft+.5);}
    const W=f.bocaW*(X.ancho??1)*(1+.12*Math.max(0,X.boca)),b=u/W;
    if(b>-1.04&&b<1.04){
      const q=Math.max(0,1-b*b),yc=f.bocaY+X.boca*(b*b-.42)*.145+(X.asim??0)*b*.4,h=X.abre*q**.62*.40,a=yc+h*.36,d=yc-h*.64,ds=Math.min(h*lerp(.10,.82,X.sup??.28),.075),dl=h*lerp(.04,.62,X.lengua??.45);
      if(h>.012&&v<a&&v>d){pon(c,[84*lz,26*lz,36*lz],Math.min((a-v)/soft,(v-d)/soft)+.3);
        if((X.dientes??0)>.5?Math.abs(v-yc)>.0:(a-v)<ds)pon(c,[246*lz,240*lz,226*lz],(X.dientes??0)>.5?1:((ds-(a-v))/soft+.5));
        else if(v-d<dl)pon(c,[196,92,92],(dl-(v-d))/soft*.7);
        if((X.dientes??0)>.5)pon(c,TINTA,borde(v-yc,.005)*.7);}
      const g=.0125*(.5+.5*q**.3);pon(c,TINTA,Math.max(borde(v-a,g),borde(v-d,g)));
    }
  };
}
function testa(M,P,m,mats,x){
  if(P.rig.aspecto.cabeza3d)return testa3d(M,P,m,mats,x);
  const {rig,cabeza:C}=P,[rx,ry,rz]=rig.cuerpo.cabeza,o=C.centro,q=C.q,ar=rig.aspecto.arte?.cabeza;
  if(ar){ // rostro dibujado: una lámina por expresión, y sobre ella los ojos y la boca de ese dibujo
    // Al cambiar de expresión, la lámina cambia dentro de un parpadeo y la boca pasa de una forma a la otra.
    const hay=n=>ar.caras[n]?n:n==='risa'&&ar.caras.alegria?'alegria':'neutral',e=hay(x.nombre),c=x.cambio,de=c&&hay(c.de)!==hay(c.a)?c:null,cierra=Math.max(x.expresion?.parpado??0,de?suave((.13-Math.abs(de.k-.5)*de.d)/.075):0);
    const ojos=pintorOjos(ar.ojos[e],x.mirada??[0,0],cierra,ar.franja),bo=de?entreBocas(ar.bocas[hay(de.de)],ar.bocas[hay(de.a)],de.k):ar.bocas[e];
    // Con cada golpe de risa la boca se cierra un poco: «ja, ja, ja».
    const boca=pintorBoca(x.risa&&e!=='neutral'?{...bo,B:bo.B.map((v,i)=>v-(v-bo.A[i])*.34*x.risa)}:bo,ar.habla,x.habla);
    mats[m.rostro].pinta=pintaTextura(ar.caras[e],ar.malla,ar.franja,(u,v,c)=>{ojos(u,v,c);boca(u,v,c);});pintarInflado(M,ar.malla,o,q,ar.px,ar.centro,m.rostro,m.dorso);
    pintarInflado(M,ar.orejas.malla,o,q,ar.px,ar.centro,m.pabellon,m.pabellon);
    if(ar.trasero)pintarInflado(M,ar.trasero.malla,o,qSlerp(P.H.torax.q,q,ar.trasero.sigue),ar.px,ar.centro,m.melena,m.melena);return;
  }
  const a={mandibula:.94,nuca:1,...rig.aspecto.craneo};
  const pt=(az,y,k=1)=>{const h=Math.max(0,1-Math.abs(y)**2.35)**(1/2.35),j=lerp(a.mandibula,1,suave((y+1)/.95)),d=rot(q,[rx*j*h*Math.sin(az)*k,ry*y*(k>1?1+(k-1)*Math.abs(y)**2:1),rz*h*Math.cos(az)*k*(Math.cos(az)<0?a.nuca:1)]);return add(o,d);};
  const malla=(F,N,G,mat,uv)=>{const b=M.nv;for(let i=0;i<=F;i++)for(let j=0;j<=N;j++){const [p,u,v]=G(i/F,j/N);M.v(p[0],p[1],p[2],u,v);}
    for(let i=0;i<F;i++)for(let j=0;j<N;j++){const A=b+i*(N+1)+j,B=A+1,D=A+N+1,E=D+1;M.t(A,B,E,mat);M.t(A,E,D,mat);}};
  const Y=t=>-Math.cos(t*Math.PI);
  malla(18,28,(i,j)=>{const az=(j*2-1)*Math.PI,y=Y(i);return [pt(az,y),az,y];},m.cara);
  mats[m.cara].pinta=pintorCara(rig,x.expresion??EXPRESIONES.neutral,x.mirada??[0,0],x.suavidad);
  const nz=[.20,.17,.17,...(rig.aspecto.nariz??[])].slice(-3),yn=rig.aspecto.cara?.narizY??-.17,pn=pt(0,yn);
  elipsoide(M,add(pn,rot(q,[0,0,rz*nz[2]*.18])),q,[rx*nz[0],ry*nz[1],rz*nz[2]],m.nariz,{la:10,lo:16});
  for(const s of [1,-1])elipsoide(M,add(pt(s*1.62,-.10),rot(q,[0,0,0])),qMul(q,qEje([0,1,0],s*.35)),[rx*.13,ry*.21,rz*.15],m.oreja,{la:7,lo:10});
  const pe={tipo:'corto',frente:.46,lado:.02,nuca:-.55,volumen:.09,...rig.aspecto.pelo};
  if(pe.tipo==='calvo')return;
  const linea=az=>{const k=Math.abs(az)/Math.PI;return k<.5?lerp(pe.frente+(pe.onda??0)*Math.sin(az*5+.6),pe.lado,suave((k-.14)/.30)):lerp(pe.lado,pe.nuca,suave((k-.5)/.22));};
  malla(13,40,(i,j)=>{const az=(j*2-1)*Math.PI,l=linea(az),y=Math.sin(lerp(Math.asin(clamp(l,-.98,.98)),Math.PI/2,i));return [pt(az,Math.min(1,y),1+pe.volumen*suave(i*5)+.004),az,y];},m.pelo);
  if(pe.tipo==='rizos'){
    const N=pe.n??74,g=Math.PI*(3-Math.sqrt(5));
    for(let i=0;i<N;i++){const y=1-2*(i+.5)/N,az=((i*g+Math.PI)%(2*Math.PI))-Math.PI;if(y<linea(az)+.03)continue;
      const r=ry*(pe.rizo??.175)*(.86+.28*((i*7919%97)/97));elipsoide(M,pt(az,Math.min(.97,y),1+pe.volumen),q,[r,r,r],m.rizo,{la:6,lo:8});}
  }
  if(pe.tipo==='mono'||pe.mono)elipsoide(M,add(o,rot(q,[rx*(pe.mono?.[0]??.0),ry*(pe.mono?.[1]??.98),-rz*(pe.mono?.[2]??.55)])),q,[rx*.46,ry*.40,rz*.46],m.pelo,{la:8,lo:12});
  if(pe.tipo==='melena'){
    const cae=pe.largo??1.7;
    malla(8,22,(i,j)=>{const az=lerp(1.18,2*Math.PI-1.18,j),l=.15,y=lerp(l,-cae,i),k=1+pe.volumen+.02;const p=pt(az,Math.max(-.05,y),k),b=add(p,rot(qSlerp(q,P.H.torax.q,suave(i*1.1)*.8),[0,Math.min(0,y+.05)*ry,0]));const lag=P.secundario,tip=suave(i);return [lag?add(b,rot(P.H.torax.q,[lag.lateral*tip,0,lag.back*tip])):b,az,y];},m.extraPelo??m.pelo);
  }
}
