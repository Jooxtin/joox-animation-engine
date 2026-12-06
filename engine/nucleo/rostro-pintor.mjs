// Pintor del espacio facial: todo lo que no es volumen se pinta sobre la superficie en (u, v) —u, ángulo alrededor de la
// cabeza (0 delante, u > 0 el lado izquierdo); v, altura (-1 el mentón)—, por capas: piel (rubor, contorno, pecas,
// lunares, granos, manchas, ojeras), arrugas (fijas y las que salen con la expresión), vello, cejas, boca y dientes,
// pintura facial, cicatrices y, encima de todo, los ojos. Cada capa sale de la ficha y de la expresión del instante, así
// que parpadear, hablar o sonreír cambian lo pintado igual en cualquier rostro.
import {clamp,lerp,suave} from './vec.mjs';
import {bocaDe} from './rostro.mjs';
const hx=h=>Array.isArray(h)?h:[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mezcla=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const pon=(c,k,a)=>{a=a<0?0:a>1?1:a;if(!a)return;c[0]+=(k[0]-c[0])*a;c[1]+=(k[1]-c[1])*a;c[2]+=(k[2]-c[2])*a;};
/** Trazos de pelo: líneas cortas y desordenadas en la dirección `ang` (en el plano u, v), con escala `esc`. */
const pelaje=(u,v,ang,esc,sem)=>{const ca=Math.cos(ang),sa=Math.sin(ang),al=(u*ca+v*sa)*esc*.30,ac=(-u*sa+v*ca)*esc,ci=Math.floor(al),cj=Math.floor(ac),o=azar(ci,cj,sem),f=ac-cj,fl=al-ci;
  return Math.abs(f-.5)<.15+.10*o&&fl>o*.35&&fl<.62+o*.35?1:0;};
const TINTA=[33,26,29];
/** Mezcla hacia un color sombreado como la piel (sh: luz del dibujo, de .74 en sombra a 1 en luz). */
const ponS=(c,k,a,sh)=>{a=a<0?0:a>1?1:a;if(!a)return;c[0]+=(k[0]*sh-c[0])*a;c[1]+=(k[1]*sh-c[1])*a;c[2]+=(k[2]*sh-c[2])*a;};
/** Tiñe por proporción con la piel: funciona igual en la parte iluminada y en la sombreada. */
const tin=(c,f,a)=>{a=a<0?0:a>1?1:a;if(!a)return;c[0]*=1+(f[0]-1)*a;c[1]*=1+(f[1]-1)*a;c[2]*=1+(f[2]-1)*a;};
const osc=(c,a)=>{a=a<0?0:a>1?1:a;if(!a)return;const k=1-.5*a;c[0]*=k;c[1]*=k;c[2]*=k;};
const acl=(c,a)=>{a=a<0?0:a>1?1:a;if(!a)return;c[0]+=(255-c[0])*a;c[1]+=(255-c[1])*a;c[2]+=(255-c[2])*a;};
/** Ruido determinista por celda y semilla. */
const azar=(i,j,s=0)=>{const x=Math.sin(i*127.1+j*311.7+s*74.7)*43758.5453;return x-Math.floor(x);};
/** Distancia de un punto a un segmento. */
const seg=(u,v,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy||1e-9,t=clamp(((u-a[0])*dx+(v-a[1])*dy)/l);return [Math.hypot(u-a[0]-dx*t,v-a[1]-dy*t),t];};
/** Bordes de los dientes de arriba en |x| (x = u / ancho de boca): incisivos, laterales, caninos y premolares. */
const BORDES=[.17,.31,.44,.56,.68,.80,.92];

export function pintorRostro2(R,X,mir=[0,0],soft=.014,piel='#e0a987',pelo='#2b2226'){
  const O=R.ojos,C=R.cejas,B=R.boca,Pi=R.piel,Ar=R.arrugas,Ve=R.vello,Mq=R.maquillaje,A=R.asimetria,D=R.dientes,sem=R.semilla;
  const P=hx(piel),IR=hx(O.iris),IR2=hx(O.iris2??O.iris),ESC=O.esclera?hx(O.esclera):[250,246,238],CE=hx(C.color??pelo),VE=hx(Ve.color??pelo);
  // Labio natural: la piel enrojecida y algo más oscura, relativa a cada tono (en piel oscura no sale un rosa claro).
  const LAB=Mq.labial?hx(Mq.labial):B.color?hx(B.color):(()=>{const k=.55+.35*(B.labioSup+B.labioInf)/2;return [P[0]*(1-.06*k)+18*k,P[1]*(1-.38*k),P[2]*(1-.30*k)];})(),LUZ=mezcla(LAB,[255,236,232],.35+.25*Mq.brillo);
  const PLI=mezcla(P,[120,60,60],.35),OSC=mezcla(P,[60,30,34],.55),RUB=hx(Mq.rubor??Pi.colorRubor??'#de685c'),PEC=Pi.colorPecas?hx(Pi.colorPecas):mezcla(P,[120,62,44],.45);
  const OJE=Pi.colorOjeras?hx(Pi.colorOjeras):mezcla(P,[92,58,90],.45),SOM=Mq.sombra??O.sombra,SO=SOM?hx(SOM):null,DI=hx(D.color),ORO=[226,182,74],CIC=mezcla(P,[252,206,200],.70);
  // Apertura en reposo: con menos de .86 el párpado de arriba cubre la parte alta del iris (mirada tranquila); el parpadeo
  // y las expresiones la escalan igual, así que el ojo sigue cerrando del todo.
  const bo=bocaDe(R,X),W=bo.W,ap=(X.ap??.86)*O.apertura/.86,exp=Ar.expresivas,sonr=Math.max(0,X.boca??0),rel=k=>k.map((v,i)=>Math.min(1.6,v/Math.max(1,P[i])));
  const RUBr=rel(RUB),ROJr=rel([214,82,76]),PECr=rel(PEC),OJEr=rel(OJE),MANr=rel(mezcla(P,[150,96,60],.5)),GRAr=rel([200,70,66]),CICr=rel(CIC);
  // Arrugas del instante: las de la ficha y las que trae la expresión (cejas arriba, ceño, sonrisa, asco).
  const AF=clamp(Ar.frente+exp*Math.max(0,X.cejaY??0)*5),AE=clamp(Ar.entrecejo+exp*Math.max(0,X.cejaA??0)*1.8),AP=clamp(Ar.patas+exp*sonr*.7),AN=clamp(Ar.nasolabial+exp*sonr*.6),AZ=clamp(exp*(X.nariz??0)*1.4);
  const ojo=s=>({x:O.x,y:O.y+.03*A.ojoAlto*s,an:O.ancho*(1+.16*A.ojo*s),al:O.alto*(1+.16*A.ojo*s)});
  const OJ={1:ojo(1),'-1':ojo(-1)},cx0=O.x*1.02+C.separacion*.035;
  const lunares=Pi.lunares,cic=R.cicatrices,pin=Mq.pintura,lab=(u,bx,q)=>B.labioSup*.058*q**.6*(1-.38*(B.arco/.5)*Math.exp(-((bx/.13)**2)))+B.labioSup*.016*(B.arco/.5)*Math.exp(-(((Math.abs(bx)-.20)/.10)**2));
  const borde=(d,w)=>clamp((w-Math.abs(d))/soft+.5);
  return (u,v,c,t)=>{
    if(u>1.6||u<-1.6)return;
    const s=u<0?-1:1,au=Math.abs(u),lz=.80+.20*t,sh=.74+.26*t,E=OJ[s];
    // ---- Piel ----
    {const rx=(au-.62)/.24,ry=(v+.20)/.16,rr=rx*rx+ry*ry;if(rr<1)tin(c,RUBr,Pi.rubor*(1-rr)*1.3);}
    if(Pi.rojez){const rx=(au-.55)/.22,ry=(v+.22)/.14,rr=rx*rx+ry*ry;if(rr<1)tin(c,ROJr,Pi.rojez*.55*(1-rr));}
    // Contorno: bajo el pómulo, y se funde hacia la mandíbula para no dejar una franja clara entre él y la sombra.
    if(Mq.contorno&&au>.5&&au<1.2){const yc=-.24-.22*(au-.55),d=v-yc,k=d>0?1-d/.07:1-(-d)/.30;if(k>0)osc(c,Mq.contorno*.34*k*k*suave((au-.5)/.14));}
    if(Mq.iluminador){const e=1-Math.hypot((au-.70)/.15,(v+.03)/.08),k=Math.max(e>0?e*e:0,.5*clamp(1-au/.045)*clamp(1-Math.abs(v-.02)/.12));if(k>0)acl(c,Mq.iluminador*.22*k*t);}
    if(Pi.manchas&&au<1.2&&v>-.40&&v<.75){const i=Math.floor(u*10+sem),j=Math.floor(v*10);if(azar(i,j,sem+3)>1-.35*Pi.manchas){const cu=(i+.5-sem)/10,cv=(j+.5)/10,r=.025+.02*azar(j,i,sem);tin(c,MANr,.70*clamp((r-Math.hypot(u-cu,v-cv))/.012));}}
    if(Pi.pecas){const z=Pi.zonaPecas,dentro=z==='cara'?(au<1.0&&v>-.75&&v<.55):z==='nariz'?(au<.34&&v>-.30&&v<.06):(v>-.36&&v<-.02&&au<.82&&au>.08);
      if(dentro){const i=Math.floor(u*42+sem*.37),j=Math.floor(v*42);if(azar(i,j,sem)>1-.32*Pi.pecas){const cu=(i+.5-sem*.37)/42,cv=(j+.5)/42;if(Math.hypot(u-cu,v-cv)<.0085)tin(c,PECr,.85);}}}
    if(Pi.ojeras){const rx=(au-E.x)/(E.an*1.05),ry=(v-(E.y-E.al*.72))/(E.al*.42);if(rx*rx+ry*ry<1)tin(c,OJEr,Pi.ojeras*.6*(1-rx*rx-ry*ry));}
    if(R.ojos.profundidad>0||R.frente.arco>0){const e=E,k=(au-e.x)/(e.an*1.25),y=(v-e.y)/e.al;// La sombra del ojo hundido es más honda junto al lagrimal y se aclara hacia fuera (no una franja uniforme).
      if(Math.abs(k)<1&&y>.2)osc(c,(.28*Math.max(0,R.ojos.profundidad)+.13*R.frente.arco)*(1-k*k)**1.5*(.45+.55*clamp(.5-k*.8))*suave((y-.2)/.7)*suave((C.y+.03-v)/.07));}
    for(const m of lunares){const d=Math.hypot(u-m.u,v-m.v);if(d<m.tam*2.2){ponS(c,m.color?hx(m.color):[78,48,40],clamp((m.tam-d)/(soft*.7)+.5),sh);if(m.pelo){const [dd,tt]=seg(u,v,[m.u,m.v],[m.u+m.tam*1.6,m.v+m.tam*2.4]);pon(c,TINTA,clamp((m.tam*.16-dd)/(soft*.4)+.5)*(tt>0&&tt<1?1:0));}}}
    if(Pi.granos){const zona=(au<.50&&v>.38&&v<.72)||(au<.32&&v>-.96&&v<-.62)||(au>.32&&au<.78&&v>-.42&&v<-.04)||(au<.12&&v>-.26&&v<-.06);
      if(zona){const i=Math.floor(u*24+sem*.61),j=Math.floor(v*24);if(azar(i,j,sem+11)>1-.20*Pi.granos){const cu=(i+.5-sem*.61)/24+(azar(j,i,sem+2)-.5)*.02,cv=(j+.5)/24,r=.013+.010*azar(j,i,sem+5),d=Math.hypot(u-cu,v-cv);
        if(d<r*1.8){tin(c,GRAr,.75*clamp((r*1.6-d)/.006));if(azar(i,j,sem+17)>.45)ponS(c,[250,232,200],clamp((r*.45-d)/.004),sh);}}}}
    // ---- Arrugas: frente, entrecejo, patas de gallo, nasolabiales, bolsas, marioneta y las de la nariz al arrugarla ----
    if(AF&&au<.46&&v>.40&&v<.72)for(const y of [.47,.555,.64])osc(c,1.25*AF*.55*borde(v-y-.012*Math.cos(u*6),.0055)*(1-au/.46));
    if(AE&&au<.075&&au>.02&&v>.16&&v<.31)osc(c,1.25*AE*.6*borde(au-.045-.02*(v-.23),.005));
    if(AP&&au>.58&&au<.72)for(const y of [.0,.06,-.06])osc(c,1.25*AP*.38*borde(v-O.y-y-(au-.58)*(y*2),.005));
    if(AN&&v<-.22&&v>-.50){const nx=.13+.10*clamp((-.27-v)/.22)+W-.31;osc(c,1.25*AN*.55*borde(au-nx-.02*(v+.36),.006));}
    if(Ar.bolsas&&Math.abs(au-E.x)<E.an*.9)osc(c,1.25*Ar.bolsas*.45*borde(v-(E.y-E.al*.78)-.10*((au-E.x)/E.an)**2*E.al,.0045));
    if(Ar.marioneta&&v<B.y-.04&&v>-.86){const x=W*1.02+.02*(B.y-v);osc(c,1.25*Ar.marioneta*.45*borde(au-x,.0055));}
    if(AZ&&au>.05&&au<.16&&v>-.04&&v<.10)for(const y of [.0,.04,.08])osc(c,1.25*AZ*.5*borde(v-y,.004));
    // ---- Vello facial: barba según el estilo, bigote, patillas; nunca sobre los labios ni la boca abierta ----
    const cerca=au<W*1.7&&v>B.y-.62&&v<B.y+.26,bx=u/W;let up=0,dn=0,qb=0,tl=0,tb=0;
    if(cerca){up=bo.arriba(u);dn=bo.abajo(u);qb=Math.max(0,1-bx*bx);tl=lab(u,bx,qb);tb=B.labioInf*.088*qb**.5;}
    const enLabios=cerca&&au<W*1.08&&v>dn-tb-.018&&v<up+tl+.010;
    if(Ve.barba!=='ninguna'&&au<1.50&&!enLabios){
      const top=-.13-.22*Math.cos(Math.min(1.45,au)*1.05)**2,quij=-.98+.62*(Math.min(au,1.45)/1.45)**2,bajo=dn-tb-.008;let k=0;
      // Los estilos que se miden desde los labios solo existen cerca de la boca (fuera, los labios no se calculan).
      switch(cerca||!['candado','perilla','chivo','vandyke'].includes(Ve.barba)?Ve.barba:''){
        case 'completa':case 'larga':case 'sombra':k=clamp((top-v)/.045);break;
        case 'candado':k=clamp((W*1.25-au)/.04)*clamp((up+tl+.065-v)/.02)*(v>-1.06?1:0);break;
        case 'perilla':k=clamp((.21-au)/.03)*clamp((bajo-v)/.012);break;
        case 'chivo':k=Math.max(clamp((.065-au)/.015)*(v<bajo&&v>bajo-.075?1:0),clamp((.11-au)/.02)*clamp((-.86-v)/.02));break;
        case 'patillas':k=clamp((top-v)/.045)*clamp((au-.50)/.05)*clamp((v-quij+.05)/.03);break;
        case 'collar':k=clamp((.055-Math.abs(v-quij))/.015);break;
        case 'vandyke':k=clamp((.19*clamp((v+1.06)/.25)-au)/.025)*clamp((bajo-v)/.012);break;
      }
      if(k>0){// Borde roto con ruido (se funde con la mejilla) y trazos que siguen el crecimiento: hacia el mentón en las
        // mejillas, hacia abajo en el mentón. Más denso en el mentón y junto a la boca que arriba en la mejilla.
        const nz=azar(Math.floor(u*55),Math.floor(v*55),sem+3),ke=clamp(k*clamp((1.50-au)/.16)*1.7-.75*nz),zona=.70+.30*clamp((-.35-v)/.45);
        if(Ve.barba==='sombra'){ponS(c,mezcla(P,VE,.55),ke*.30*Ve.densidad,sh);if(azar(Math.floor(u*150),Math.floor(v*150),sem+1)>.52)ponS(c,VE,ke*.55*Ve.densidad*zona,sh);}
        else{ponS(c,VE,ke*Ve.densidad*(.80+.20*zona),sh);const g=pelaje(u,v,-1.5708-.55*Math.sign(u)*clamp((v+.95)/.6)*clamp(au/.5),130,sem+5);
          if(g>0)ponS(c,mezcla(VE,TINTA,.35),ke*.55*g,sh);else if(sh>.86)ponS(c,mezcla(VE,[255,240,225],.25),ke*.35,sh);}}
    }
    if(Ve.bigote!=='ninguno'&&cerca){const x=bx,a=up+tl;let k=0;
      switch(Ve.bigote){
        case 'clasico':if(Math.abs(x)<1.08){const top=a+.012+.055*(1-x*x);if(v>a+.004&&v<top)k=clamp((top-v)/.012)*clamp((v-a-.004)/.01);}break;
        case 'lapiz':if(Math.abs(x)<.95&&v>a+.008&&v<a+.026)k=1;break;
        case 'cepillo':if(au<.085&&v>a+.005&&v<a+.075)k=clamp((.085-au)/.01);break;
        case 'chevron':if(Math.abs(x)<1.05){const top=a+.016+.07*(1-.5*x*x);if(v>a-.004&&v<top)k=clamp((top-v)/.012);}break;
        case 'morsa':if(Math.abs(x)<1.45){const top=a+.10*(1-.25*x*x),bot=a-.085*(1-.45*x*x);if(v<top&&v>bot)k=clamp((top-v)/.014)*clamp((v-bot)/.02)*(.85+.15*azar(Math.floor(u*60),0,sem));}break;
        case 'manubrio':{if(Math.abs(x)<1.15&&v>a+.006&&v<a+.012+.03*(1-.5*x*x))k=1;const dc=Math.hypot(au-W*1.33,v-(a+.07));if(Math.abs(dc-.028)<.009&&!(au<W*1.33&&v<a+.07))k=Math.max(k,1);break;}
        case 'herradura':{const top=a+.016+.07*(1-.5*Math.min(1,x*x));if(Math.abs(x)<1.05&&v>a-.004&&v<top)k=1;if(Math.abs(x)>.95&&Math.abs(x)<1.18&&v>-.98&&v<a+.04)k=1;break;}
      }
      if(k>0){ponS(c,VE,k*Ve.densidad,sh);const g=pelaje(u,v,-1.5708+.9*Math.sign(u)*Math.min(1,Math.abs(x)),150,sem+6);if(g>0)ponS(c,mezcla(VE,TINTA,.35),k*.5*g,sh);}}
    if(Ve.patillas&&au>1.28&&au<1.50&&v<.17&&v>.12-.55*Ve.patillas)ponS(c,VE,Ve.densidad*clamp((v-(.12-.55*Ve.patillas))/.03),sh);
    // ---- Cejas: forma, separación, pobladas y uniceja; la expresión las sube, las junta o las ladea ----
    if(Math.abs(v-C.y)<.20){const xb=(au-cx0)/C.ancho;
      const arco=x=>C.forma==='recta'?C.arco*.02*(1-x*x):C.forma==='angulada'?C.arco*.075*Math.max(0,1-Math.abs(x-.35)*1.1):C.forma==='redondeada'?C.arco*.07*(1-x*x):C.forma==='caida'?C.arco*.05*(1-((x+.2)/1.2)**2)-.045*Math.max(0,x):C.arco*.065*(1-((x-.25)/1.25)**2);
      const ycS=(x,l)=>C.y+(X.cejaY??0)+arco(x)+((X.cejaA??0)*.085+C.angulo*.06)*x+(X.asim??0)*l+A.ceja*.03*l,yc=x=>ycS(x,s);
      if(xb>-1.08&&xb<1.08){const q=1-xb*xb;let g=C.grosor*(.55+.45*Math.max(0,q)**.4)*(1-.40*Math.max(0,xb))*(1+.45*C.pobladas);
        if(C.pobladas){g*=1+C.pobladas*.22*(azar(Math.floor(xb*16),s,sem+7)-.5);const dv=v-yc(xb),e=(Math.abs(dv)-g*.7)/(g*.75);if(e>0&&e<1){const f=xb*34+dv*(dv>0?55:-55)*s,fr=f-Math.floor(f);if(fr<.32&&azar(Math.floor(f),s,sem+9)>.25)ponS(c,CE,C.pobladas*.9*(1-e),sh);}}
        ponS(c,CE,(g-Math.abs(v-yc(xb)))/(soft*(1+C.pobladas))+.5,sh);}
      // El puente de la uniceja pasa de la altura de una ceja a la de la otra, sin escalón aunque estén a distinta altura.
      if(C.uniceja&&au<cx0-C.ancho*.92){const wb=cx0-C.ancho*.92,yi=lerp(ycS(-1,-1),ycS(-1,1),clamp((u/wb+1)/2)),gi=C.grosor*.80*C.uniceja*(1+.3*C.pobladas)*(.75+.25*Math.cos(au/(cx0-C.ancho*.92)*1.4));ponS(c,CE,(gi-Math.abs(v-yi))/(soft*(1+C.pobladas))+.5,sh);}
    }
    // ---- Boca: labios (arriba y abajo por separado, arco de Cupido, comisuras), color o carmín, brillo, boca abierta ----
    if(cerca&&bx>-1.14&&bx<1.14){
      const yc=bo.yb(u),a=up,d=dn,h=a-d,q=qb;
      if(B.labioSup+B.labioInf>0){if(v>a&&v<a+tl)ponS(c,LAB,clamp((a+tl-v)/soft+.5)*.92,sh);
        if(v<d&&v>d-tb){ponS(c,LAB,clamp((v-d+tb)/soft+.5)*.92,sh);pon(c,LUZ,(.55+.35*Mq.brillo)*clamp(1-Math.hypot(bx/.35,(v-d+tb*.45)/(tb*.30))));}
        if(Mq.brillo&&v>a&&v<a+tl)pon(c,[255,250,248],Mq.brillo*.45*clamp(1-Math.hypot((bx-.18)/.10,(v-a-tl*.55)/(tl*.25+1e-4))));}
      if(h>.012&&v<a&&v>d){
        pon(c,[84*lz,26*lz,36*lz],Math.min((a-v)/soft,(v-d)/soft)+.3);
        const ds=Math.min(h*lerp(.10,.82,X.sup??.28),.075)*D.tam,dl=h*lerp(.04,.62,X.lengua??.45),abx=Math.abs(bx);
        let k=0;while(k<BORDES.length&&abx>BORDES[k])k++;const n=s*(k+1),irr=D.irregulares*.018*(azar(k,s,sem+21)-.5);
        const hueco=abx<.012+.05*D.separacion,falta=D.faltan.includes(n)||hueco,canino=k===2&&D.colmillos>0;
        const fondoDiente=a-ds-irr-(canino?(.025+.045*D.colmillos)*clamp(1-Math.abs(abx-(BORDES[1]+BORDES[2])/2)/.065):0);
        if((X.dientes??0)>.5){if(!falta)pon(c,D.oro.includes(n)?ORO:mezcla(DI,[0,0,0],.04*(1-lz)),1);pon(c,TINTA,borde(v-yc,.005)*.7);}
        else if(v>fondoDiente&&abx<.96){if(!falta){pon(c,D.oro.includes(n)?ORO:[DI[0]*lz,DI[1]*lz,DI[2]*lz],(v-fondoDiente)/soft+.5);
            if(k<BORDES.length&&Math.abs(abx-(k?BORDES[k-1]:0))<.008&&k>0)pon(c,[150,140,130],.45);if(D.brackets&&Math.abs(v-(a-ds*.5))<.008&&Math.abs(abx-((k?BORDES[k-1]:0)+BORDES[Math.min(k,6)])/2)<.03)pon(c,[142,153,173],.95);
            if(D.brackets&&Math.abs(v-(a-ds*.5))<.0025)pon(c,[120,128,140],.9);}}
        else if(D.inferiores>0&&v<d+h*.16*D.inferiores&&abx<.80)pon(c,[DI[0]*lz*.95,DI[1]*lz*.95,DI[2]*lz*.95],(d+h*.16*D.inferiores-v)/soft+.5);
        else if(v-d<dl)pon(c,[196,92,92],(dl-(v-d))/soft*.7);
      }
      // Incisivos salientes con la boca cerrada: asoman bajo el labio de arriba, sobre el de abajo.
      if(D.salientes>0&&Math.abs(bx)<.19&&h<.05){const l=.022+.05*D.salientes,n=s;if(v<a&&v>a-l&&!D.faltan.includes(n)){pon(c,D.oro.includes(n)?ORO:DI,clamp((v-(a-l))/soft+.5));pon(c,TINTA,(borde(Math.abs(bx)-(.006+.03*D.separacion),.006)+borde(v-(a-l),.004))*.6);}}
      const gw=(.0125-.004*(B.labioSup+B.labioInf)/2)*(.5+.5*q**.3);pon(c,TINTA,Math.max(borde(v-a,gw),borde(v-d,gw))*(h>.012?1:.9));
      if(Math.max(0,X.boca??0)+B.comisuras*.5>.3&&Math.abs(Math.abs(bx)-1.02)<.06)pon(c,TINTA,borde(v-yc-.012,.006)*.6);
    }
    // Hoyuelo del mentón.
    if(R.menton.hoyuelo&&au<.012&&v>-.97&&v<-.82)osc(c,1.25*R.menton.hoyuelo*.6*clamp(1-au/.012));
    // ---- Pintura facial ----
    for(const p of pin){const l=p.lado===0?0:p.lado,uu=l?u*l:u,k=p.tam,col=hx(p.color);
      if(p.tipo==='estrella'&&(!l||uu>0)){const du=uu-O.x-.13,dv=v-O.y+.20,r=Math.hypot(du,dv),R5=.085*k;if(r<R5){const f=((Math.cos(5*(Math.atan2(dv,du)-Math.PI/2))+1)/2)**3,re=R5*(.42+.58*f);ponS(c,col,clamp((re-r)/soft+.5),sh);}}
      if(p.tipo==='lagrima'&&(!l||uu>0)){const cu=O.x+.05,cv=O.y-.20,du=uu-cu,dv=v-cv,r=.017*k;const den=Math.hypot(du,dv+r*.2)<r||(dv>0&&dv<r*2.4&&Math.abs(du)<r*(1-dv/(r*2.4)));if(den)ponS(c,col,.92,sh);}
      if(p.tipo==='rayas'&&(!l||uu>0))for(const o of [0,-.075]){const [dd]=seg(uu,v,[.42,-.04+o],[.80,-.13+o]);ponS(c,col,clamp((.017*k-dd)/soft+.5)*.9,sh);}
      if(p.tipo==='corazon'&&(!l||uu>0)){const du=(uu-.62)/(.055*k),dv=(v+.24)/(.055*k),x2=du*du,yv=dv+.25*Math.sqrt(Math.abs(du));if(x2+yv*yv*1.4-1<0&&dv<.9)ponS(c,col,.9,sh);}
      if(p.tipo==='antifaz'){const yc=O.y+.01,lim=O.x+O.ancho*1.45;if(au<lim&&Math.abs(v-yc)<.105-.04*(au/lim)**2)ponS(c,col,clamp((lim-au)/.02)*.95,sh);}
      if(p.tipo==='punto'&&Math.hypot(u,v-.40)<.026*k)ponS(c,col,clamp((.026*k-Math.hypot(u,v-.40))/soft+.5),sh);
    }
    // ---- Cicatrices: encima de cejas, vello y labios; debajo de los ojos ----
    for(const z of cic){const [d,tt]=seg(u,v,z.de,z.a);if(d<z.ancho*2){const a0=clamp((z.ancho*.7-d)/(soft*.6)+.5);if(z.color)ponS(c,hx(z.color),a0,sh);else{tin(c,CICr,a0);acl(c,a0*.18*t);}osc(c,1.25*borde(d-z.ancho*.75,.0045)*.75);
      if(z.puntos){const L=Math.hypot(z.a[0]-z.de[0],z.a[1]-z.de[1]),k=Math.abs(((tt*L)/.035)%1-.5);if(k<.12&&d<z.ancho*2.2)osc(c,1.25*.7);}}}
    // ---- Ojos: sombra de ojos, blanco, iris (con heterocromía), pupila, brillos, párpados con pliegue y capota, bolsas,
    // pestañas y delineado con cola. El párpado de arriba baja hasta el de abajo al parpadear en cualquier forma de ojo. ----
    if(Math.abs(v-E.y)<E.al*2.6&&au<E.x+E.an*2){const e=E,xe=(au-e.x)/e.an,ye=(v-e.y)/e.al-O.inclinacion*xe,k=1-xe*xe,es=soft/e.al;
      if(k>-.45){
        const kk=Math.max(0,k),cap=O.capota*.30*kk*(.45+.55*clamp((xe+1)/2)),upO=lerp(-.30,1,ap)*kk**O.pu*(1+.10*xe)-cap*Math.min(1,ap/.6),sube=.20*sonr*kk;
        const lo=-.62*kk**O.pl*Math.min(1,.515+ap)+sube*Math.min(1,ap/.5),upE=Math.max(upO,lo+.002);
        if(SO&&ye>upE&&ye<upE+.30+.90*Mq.sombraAlto&&k>-.15)ponS(c,SO,Mq.sombraIntensidad*.85*Math.max(0,1-xe*xe*.85)*(1-(ye-upE)/(.30+.90*Mq.sombraAlto)),sh);
        if(k>0&&ye<upE&&ye>lo){
          pon(c,[ESC[0]*lz,ESC[1]*lz,ESC[2]*lz],Math.min((upE-ye)/es,(ye-lo)/es)+.2);
          const IRs=s>0?IR2:IR,dx=(xe*s-mir[0]*.40)*e.an*s,dy=(ye-mir[1]*.32-.10)*e.al,ri=O.tamIris*e.al*.62,dd=Math.hypot(dx,dy);
          pon(c,IRs,(ri-dd)/soft+.5);pon(c,mezcla(IRs,[20,14,16],.45),clamp((ri-dd)/soft+.5)*clamp((dd-ri*.55)/(ri*.45))*.45);pon(c,mezcla(IRs,[255,240,222],.28),clamp((ri-dd)/soft+.5)*clamp((-dy-ri*.15)/(ri*.5))*clamp((dd-ri*.38)/(ri*.2))*.75);pon(c,[22,16,18],(ri*O.pupila-dd)/soft+.5);
          // Brillos: `ojos.brillo` los agranda (mirada viva del dibujo animado); 1 es el tamaño de siempre.
          const bk=O.brillo??1;pon(c,[255,255,255],(ri*.24*bk-Math.hypot(dx+ri*.32,dy-ri*.36))/soft+.5);pon(c,[255,255,255],(ri*.11*bk-Math.hypot(dx-ri*.30,dy+ri*.30))/soft+.5);
          pon(c,[60,44,52],clamp((ye-upE+.32)/.32)*.30);
        }
        if(k>-.02){
          const g=.020+.014*O.delineado+.008*O.pestanas,gx=g*(.55+.45*suave((xe+1)/1.6));
          pon(c,TINTA,clamp((gx*1.4/e.al-Math.abs(ye-upE-gx*.4/e.al))*e.al/soft+.5));
          if(xe>-.25)pon(c,TINTA,borde((ye-lo)*e.al,.0055)*.65*suave((xe+.25)/.5));
          if(O.parpado*O.pliegue&&k>.05)pon(c,mezcla(P,[110,58,62],.45),O.parpado*O.pliegue*.55*borde((ye-Math.max(upE,0)-.36+cap*.9)*e.al,.004)*kk);
          if(cap>.01&&k>.05)pon(c,mezcla(P,[96,52,56],.5),.55*borde((ye-upE-.10-cap*.25)*e.al,.004)*kk);
          if(O.bolsas&&k>.05)osc(c,1.25*O.bolsas*.5*borde((ye-lo+.32)*e.al,.004)*kk);
        }
        if(O.delineado&&xe>.72&&xe<.72+.60*(.4+O.cola)){const f=(xe-.72)/(.60*(.4+O.cola)),yw=upE*(1-f)+.20*(.6+O.cola*.6)*f,gw=(.026+.018*O.delineado)*(1-f)/e.al;pon(c,TINTA,clamp((gw-Math.abs(ye-yw))*e.al/soft+.5));}
        if(O.pestanas&&ap>.3)for(const [xb2,ang,lg] of [[.50,1.15,.75],[.72,.85,.95],[.90,.55,1]]){
          const yb0=lerp(-.30,1,ap)*(1-xb2*xb2)**O.pu*(1+.10*xb2),L=.40*O.pestanas*lg,dxl=xe-xb2,dyl=ye-yb0,cx=Math.cos(ang),cy=Math.sin(ang),p=clamp((dxl*cx+dyl*cy)/L),px=dxl-cx*L*p,py=dyl-cy*L*p;
          pon(c,TINTA,clamp(((.050*(1-p)+.010)-Math.hypot(px*e.an/e.al,py))*e.al/soft+.5));}
      }}
  };
}
