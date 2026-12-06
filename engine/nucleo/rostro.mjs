// Espacio facial paramétrico de la cabeza en volumen. Cada región de la cara tiene sus propios controles, con rango y
// valor por defecto (como los modificadores por región de MakeHuman o los controles simétricos y asimétricos de FaceGen):
// la forma de la cabeza, la frente, los pómulos, las mejillas, la mandíbula y el mentón cambian la geometría; la nariz,
// las orejas, los dientes salientes, la papada y la barba larga son volúmenes propios; ojos, párpados, cejas, labios,
// piel, arrugas, vello y maquillaje se pintan sobre la superficie y siguen a la expresión. Ninguna pieza conoce a un
// personaje. Los rostros que solo usan los campos de la primera versión siguen por su camino, sin cambios.
import {clamp} from './vec.mjs';

const N=(d,a,b)=>({t:'n',d,a,b}),O=(d,o)=>({t:'o',d,o}),C=d=>({t:'c',d}),L=()=>({t:'l',d:[]}),B=d=>({t:'b',d});
/** Controles por grupo. `n`: número con rango; `o`: opción; `c`: color (#rrggbb o null); `l`: lista; `b`: sí o no. */
export const ESPACIO=Object.freeze({
  // Silueta base (primera versión): superelipse con mandíbula, mentón en V, pómulos, frente, nuca y cara.
  forma:{mandibula:N(.90,.68,1.12),menton:N(.25,0,1),pomulos:N(.30,0,1),frente:N(0,-1,1),nuca:N(1,.85,1.15),cara:N(.90,.74,1.12)},
  cabeza:{ancho:N(1,.88,1.12),alto:N(1,.90,1.12),profundidad:N(1,.90,1.10),craneo:N(0,-1,1)},
  frente:{alto:N(0,-1,1),inclinacion:N(0,-.5,1),abombada:N(0,0,1),sienes:N(0,-1,1),arco:N(0,0,1)},
  pomulos:{alto:N(0,-1,1),ancho:N(0,-1,1),marcados:N(0,0,1)},
  mejillas:{volumen:N(0,-1,1),mofletes:N(0,0,1)},
  mandibula:{ancho:N(0,-1,1),angulo:N(0,0,1),largo:N(0,-1,1),papada:N(0,0,1),curva:N(.35,0,1)},
  menton:{ancho:N(0,-1,1),alto:N(0,-1,1),saliente:N(0,-1,1),hoyuelo:N(0,0,1)},
  ojos:{forma:O('almendra',['almendra','redondo','rasgado','caido','felino','salton']),x:N(.40,.30,.50),y:N(.03,-.08,.12),ancho:N(.222,.14,.30),alto:N(.212,.10,.30),
    inclinacion:N(.05,-.30,.35),profundidad:N(0,-1,1),iris:C('#5b3a24'),iris2:C(null),tamIris:N(.80,.40,1),pupila:N(.48,.20,.85),esclera:C(null),
    pestanas:N(0,0,1.5),delineado:N(0,0,1.5),cola:N(.5,0,1.5),parpado:N(.35,0,1),capota:N(0,0,1),bolsas:N(0,0,1),sombra:C(null),apertura:N(.86,.45,1),brillo:N(1,0,2.2)},
  cejas:{forma:O('arqueada',['arqueada','recta','angulada','redondeada','caida']),y:N(.31,.20,.42),ancho:N(.25,.14,.36),grosor:N(.040,.010,.095),arco:N(.5,0,1.2),
    angulo:N(0,-1,1),separacion:N(0,-1,1),pobladas:N(0,0,1),uniceja:N(0,0,1),color:C(null)},
  nariz:{forma:O('boton',['boton','recta','respingada','ancha','aguilena','griega','romana','chata','bulbosa','ganchuda','puntiaguda']),tam:N(1,.6,1.6),y:N(-.16,-.26,-.06),
    largo:N(1,.6,1.6),proyeccion:N(1,.4,1.8),puente:N(.6,0,1.5),anchoPuente:N(1,.6,1.8),giba:N(0,-1,1.5),punta:N(1,.5,2.2),respingo:N(0,-1,1),aletas:N(1,.6,1.8),desvio:N(0,-1,1)},
  boca:{y:N(-.44,-.56,-.32),ancho:N(.31,.18,.46),labios:N(.25,0,1),labioSup:N(.25,0,1),labioInf:N(.25,0,1),arco:N(.5,0,1),comisuras:N(0,-1,1),saliente:N(0,-1,1),color:C(null),brillo:N(0,0,1)},
  dientes:{tam:N(1,.7,1.5),color:C('#f3eee0'),separacion:N(0,0,1),salientes:N(0,0,1),irregulares:N(0,0,1),faltan:L(),oro:L(),colmillos:N(0,0,1),inferiores:N(.5,0,1),brackets:B(false)},
  orejas:{tam:N(1,.6,1.7),alto:N(0,-1,1),separacion:N(.35,0,1),forma:O('ovalada',['ovalada','redonda','puntiaguda','coliflor']),lobulo:N(.5,0,1.5),punta:N(0,0,1)},
  piel:{pecas:N(0,0,1),zonaPecas:O('mejillas',['mejillas','nariz','cara']),colorPecas:C(null),lunares:L(),granos:N(0,0,1),ojeras:N(0,0,1),colorOjeras:C(null),manchas:N(0,0,1),rojez:N(0,0,1),rubor:N(.14,0,1),colorRubor:C(null)},
  arrugas:{frente:N(0,0,1),entrecejo:N(0,0,1),patas:N(0,0,1),nasolabial:N(0,0,1),bolsas:N(0,0,1),marioneta:N(0,0,1),expresivas:N(.35,0,1)},
  vello:{barba:O('ninguna',['ninguna','sombra','completa','candado','perilla','chivo','patillas','collar','vandyke','larga']),bigote:O('ninguno',['ninguno','lapiz','cepillo','chevron','morsa','manubrio','herradura','clasico']),
    densidad:N(1,.15,1),largo:N(.5,0,1),patillas:N(0,0,1),color:C(null)},
  maquillaje:{sombra:C(null),sombraIntensidad:N(.55,0,1),sombraAlto:N(.5,.2,1),labial:C(null),brillo:N(0,0,1),rubor:C(null),contorno:N(0,0,1),iluminador:N(0,0,1),nariz:C(null),pintura:L()},
  // Perfil anatómico (ronda 5): arco de la ceja, raíz de la nariz, labios, surco sobre el mentón y mentón; 0 deja el
  // perfil liso de antes.
  perfil:{definicion:N(.6,0,1),puente:N(.5,0,1),labios:N(.5,0,1),surco:N(.5,0,1)},
  asimetria:{ojo:N(0,-1,1),ojoAlto:N(0,-1,1),ceja:N(0,-1,1),boca:N(0,-1,1),nariz:N(0,-1,1),mandibula:N(0,-1,1),oreja:N(0,-1,1),mejilla:N(0,-1,1)}
});
/** Controles sueltos: exagerar la diferencia con la media, la semilla de pecas y granos, y la lista de cicatrices. */
export const SUELTOS=Object.freeze({caricatura:N(1,0,2),semilla:N(0,0,9999),cicatrices:L(),version:N(2,1,2),edad:N(30,12,95)});
/** Valores de cada forma de nariz: punto de partida que los controles finos modifican. */
export const NARICES=Object.freeze({
  boton:{largo:.85,proyeccion:.80,puente:.20,anchoPuente:.90,giba:-.20,punta:1.25,respingo:.25,aletas:1.00},
  recta:{largo:1.00,proyeccion:1.00,puente:.80,anchoPuente:.90,giba:0,punta:.90,respingo:0,aletas:.95},
  respingada:{largo:.90,proyeccion:.95,puente:.45,anchoPuente:.85,giba:-.50,punta:.95,respingo:.70,aletas:.95},
  ancha:{largo:.95,proyeccion:.85,puente:.40,anchoPuente:1.40,giba:0,punta:1.30,respingo:.10,aletas:1.60},
  aguilena:{largo:1.15,proyeccion:1.25,puente:1.10,anchoPuente:.95,giba:.90,punta:.95,respingo:-.35,aletas:1.00},
  griega:{largo:1.05,proyeccion:1.05,puente:1.35,anchoPuente:.85,giba:0,punta:.85,respingo:0,aletas:.90},
  romana:{largo:1.15,proyeccion:1.20,puente:1.00,anchoPuente:1.00,giba:.60,punta:1.00,respingo:-.15,aletas:1.05},
  chata:{largo:.75,proyeccion:.55,puente:0,anchoPuente:1.50,giba:-.20,punta:1.20,respingo:.20,aletas:1.60},
  bulbosa:{largo:1.00,proyeccion:1.15,puente:.50,anchoPuente:1.00,giba:0,punta:2.00,respingo:0,aletas:1.30},
  ganchuda:{largo:1.35,proyeccion:1.45,puente:.90,anchoPuente:.90,giba:1.20,punta:1.00,respingo:-.90,aletas:.90},
  puntiaguda:{largo:1.30,proyeccion:1.60,puente:.70,anchoPuente:.75,giba:.20,punta:.60,respingo:.20,aletas:.75}
});
/** Formas de ojo: curvatura de los párpados (pu, pl), cambios de alto, inclinación e iris, pliegue y volumen del globo. */
export const OJOS=Object.freeze({
  almendra:{pu:.55,pl:.85,alto:1,incl:0,iris:1,pliegue:1,globo:0},redondo:{pu:.45,pl:.55,alto:1,incl:0,iris:1,pliegue:1,globo:0},
  rasgado:{pu:.75,pl:1.05,alto:.66,incl:.06,iris:1.05,pliegue:0,globo:0},caido:{pu:.50,pl:.70,alto:.95,incl:-.16,iris:1,pliegue:1.2,globo:0},
  felino:{pu:.68,pl:1.00,alto:.82,incl:.16,iris:1,pliegue:.8,globo:0},salton:{pu:.40,pl:.42,alto:1.12,incl:0,iris:.74,pliegue:.6,globo:-.7}
});
const V1={forma:['mandibula','menton','pomulos','frente','nuca','cara'],ojos:['x','y','ancho','alto','forma','inclinacion','iris','tamIris','pestanas','delineado','parpado','sombra'],
  cejas:['y','ancho','grosor','arco','angulo','color'],nariz:['forma','tam','y'],boca:['y','ancho','labios','color']};
const V1_ESCALARES=['orejas','rubor','pecas','arrugas','barba','bigote','colorBarba'],V1_NARIZ=['boton','recta','respingada','ancha','aguilena'],V1_OJOS=['almendra','redondo'];
/** ¿Usa la ficha algo que solo existe en el espacio facial nuevo? Si no, el rostro sigue por el camino de la primera versión. */
export function avanzado(r){
  if(!r||typeof r!=='object')return false;if(r.version===2)return true;
  for(const [k,v] of Object.entries(r)){
    if(V1_ESCALARES.includes(k)){if(v!==null&&typeof v==='object')return true;continue;}
    if(!V1[k])return true;if(v===null||typeof v!=='object')continue;
    for(const s of Object.keys(v))if(!V1[k].includes(s))return true;
  }
  if(r.nariz?.forma&&!V1_NARIZ.includes(r.nariz.forma))return true;if(r.ojos?.forma&&!V1_OJOS.includes(r.ojos.forma))return true;
  return false;
}
const COLOR=/^#[0-9a-fA-F]{6}$/;
function valor(ruta,e,v){
  if(e.t==='n'){if(typeof v!=='number'||!Number.isFinite(v))throw new RangeError(`rostro: «${ruta}» debe ser un número`);if(v<e.a-1e-9||v>e.b+1e-9)throw new RangeError(`rostro: «${ruta}» vale ${v} y debe estar entre ${e.a} y ${e.b}`);return v;}
  if(e.t==='o'){if(!e.o.includes(v))throw new RangeError(`rostro: no existe ${ruta} «${v}»; hay ${e.o.join(', ')}`);return v;}
  if(e.t==='c'){if(v!==null&&!(typeof v==='string'&&COLOR.test(v)))throw new RangeError(`rostro: «${ruta}» debe ser un color #rrggbb`);return v;}
  if(e.t==='b'){if(typeof v!=='boolean')throw new RangeError(`rostro: «${ruta}» debe ser true o false`);return v;}
  if(!Array.isArray(v))throw new RangeError(`rostro: «${ruta}» debe ser una lista`);return v;
}
/** Comprueba la ficha entera y dice qué campo falla, con su rango u opciones. */
export function validarRostro(r){
  if(r===undefined)return r;if(!r||typeof r!=='object')throw new RangeError('rostro: debe ser un objeto');
  for(const [k,v] of Object.entries(r)){
    if(SUELTOS[k]){valor(k,SUELTOS[k],v);continue;}
    if(V1_ESCALARES.includes(k)&&(typeof v!=='object'||v===null)){
      if(k==='colorBarba'){valor(k,C(null),v);continue;}
      valor(k,{orejas:N(1,.6,1.7),rubor:N(.14,0,1),pecas:N(0,0,1),arrugas:N(0,0,1),barba:N(0,0,1),bigote:N(0,0,1)}[k],v);continue;}
    const G=ESPACIO[k];if(!G)throw new RangeError(`rostro: no existe el grupo «${k}»; hay ${[...Object.keys(ESPACIO),...Object.keys(SUELTOS)].join(', ')}`);
    if(!v||typeof v!=='object'||Array.isArray(v))throw new RangeError(`rostro: «${k}» debe ser un objeto con ${Object.keys(G).join(', ')}`);
    for(const [s,x] of Object.entries(v)){const e=G[s];if(!e)throw new RangeError(`rostro: no existe «${k}.${s}»; en «${k}» hay ${Object.keys(G).join(', ')}`);valor(`${k}.${s}`,e,x);}
  }
  for(const [i,c] of (r.cicatrices??[]).entries()){if(!c||typeof c!=='object')throw new RangeError(`rostro: la cicatriz ${i+1} debe ser un objeto`);
    if(c.sitio!==undefined&&!SITIOS_CICATRIZ[c.sitio])throw new RangeError(`rostro: no existe el sitio de cicatriz «${c.sitio}»; hay ${Object.keys(SITIOS_CICATRIZ).join(', ')}`);
    if(c.sitio===undefined&&!(Array.isArray(c.de)&&Array.isArray(c.a)))throw new RangeError(`rostro: la cicatriz ${i+1} necesita «sitio» o los puntos «de» y «a»`);}
  for(const [i,m] of (r.piel?.lunares??[]).entries())if(!m||typeof m!=='object'||(m.sitio!==undefined&&!SITIOS_LUNAR[m.sitio])||(m.sitio===undefined&&!(Number.isFinite(m.u)&&Number.isFinite(m.v))))
    throw new RangeError(`rostro: el lunar ${i+1} necesita «sitio» (${Object.keys(SITIOS_LUNAR).join(', ')}) o «u» y «v»`);
  for(const [i,p] of (r.maquillaje?.pintura??[]).entries())if(!p||!PINTURAS.includes(p.tipo))throw new RangeError(`rostro: la pintura ${i+1} debe tener «tipo»: ${PINTURAS.join(', ')}`);
  for(const k of ['faltan','oro'])for(const d of r.dientes?.[k]??[])if(!Number.isInteger(d)||d===0||Math.abs(d)>6)throw new RangeError(`rostro: «dientes.${k}» usa dientes de -6 a 6 sin el 0 (1 y -1 son los incisivos centrales)`);
  return r;
}
/** Sitios con nombre para cicatrices y lunares: (u, v) en la superficie de la cara; u > 0 es el lado izquierdo. */
export const SITIOS_CICATRIZ=Object.freeze({ceja:{de:[.30,.42],a:[.47,.16]},ojo:{de:[.28,.20],a:[.50,-.16]},mejilla:{de:[.48,-.06],a:[.72,-.40]},nariz:{de:[-.07,-.02],a:[.08,-.20]},
  labio:{de:[.06,-.33],a:[.10,-.54]},frente:{de:[.05,.68],a:[.36,.48]},menton:{de:[-.10,-.78],a:[.12,-.90]}});
export const SITIOS_LUNAR=Object.freeze({belleza:[.24,-.36],mejilla:[.60,-.22],menton:[.12,-.82],nariz:[.07,-.12],frente:[.20,.58],labio:[.20,-.48],sien:[.92,.20]});
export const PINTURAS=Object.freeze(['estrella','lagrima','rayas','corazon','antifaz','punto']);

/** Ficha completa del espacio nuevo, con los valores de cada forma y la caricatura aplicada. */
export function resolverRostro(r0={}){
  const r=validarRostro(r0)??{},o={avanzado:true},car=r.caricatura??1;
  const nariz=r.nariz?.forma??'boton',ojo=r.ojos?.forma??'almendra';
  for(const [g,G] of Object.entries(ESPACIO)){
    const u=r[g]&&typeof r[g]==='object'?r[g]:{},x={};
    for(const [k,e] of Object.entries(G)){
      let d=e.d;if(g==='nariz'&&NARICES[nariz][k]!==undefined)d=NARICES[nariz][k];
      if(g==='boca'&&(k==='labioSup'||k==='labioInf'))d=u.labios??d;
      if(g==='ojos'&&k==='profundidad')d=OJOS[ojo].globo;
      // La caricatura exagera la distancia a la media de cada control (la de la ficha o la de su forma), dentro del rango.
      let v=u[k]??d;if(e.t==='n'&&car!==1)v=clamp(e.d+(v-e.d)*car,e.a,e.b);
      x[k]=e.t==='l'?[...(v??[])]:v;
    }
    o[g]=x;
  }
  // Campos sueltos de la primera versión.
  if(typeof r.orejas==='number')o.orejas.tam=r.orejas;if(r.rubor!==undefined)o.piel.rubor=r.rubor;if(r.pecas!==undefined)o.piel.pecas=r.pecas;
  if(typeof r.arrugas==='number')for(const k of ['frente','patas','nasolabial'])o.arrugas[k]=Math.max(o.arrugas[k],r.arrugas);
  if(typeof r.barba==='number'&&r.barba>0&&!r.vello?.barba){o.vello.barba=r.barba<.4?'sombra':'completa';o.vello.densidad=Math.max(.15,r.barba<.4?.55+.25*r.barba/.4:r.barba);}
  if(typeof r.bigote==='number'&&r.bigote>0&&!r.vello?.bigote)o.vello.bigote='clasico';
  if(r.colorBarba&&!r.vello?.color)o.vello.color=r.colorBarba;
  o.cicatrices=(r.cicatrices??[]).map(c=>{const s=c.sitio?SITIOS_CICATRIZ[c.sitio]:null,l=c.lado==='der'?-1:1,k=c.largo??1;
    const de=s?[s.de[0]*l,s.de[1]]:c.de,a0=s?[s.a[0]*l,s.a[1]]:c.a,a=[de[0]+(a0[0]-de[0])*k,de[1]+(a0[1]-de[1])*k];return {de,a,ancho:c.ancho??.022,color:c.color??null,puntos:!!c.puntos};});
  o.piel.lunares=o.piel.lunares.map(m=>{const s=m.sitio?SITIOS_LUNAR[m.sitio]:null,l=m.lado==='der'?-1:1;return {u:s?s[0]*l:m.u,v:s?s[1]:m.v,tam:m.tam??.02,pelo:!!m.pelo,color:m.color??null};});
  o.maquillaje.pintura=o.maquillaje.pintura.map(p=>({tipo:p.tipo,lado:p.lado==='der'?-1:p.lado==='centro'?0:1,color:p.color??'#2f4fa8',tam:p.tam??1}));
  const F=OJOS[ojo];o.ojos.pu=F.pu;o.ojos.pl=F.pl;o.ojos.alto*=F.alto;o.ojos.inclinacion+=F.incl;o.ojos.tamIris*=F.iris;o.ojos.pliegue=F.pliegue;
  o.caricatura=car;o.semilla=r.semilla??0;o.edad=r.edad??null;
  if(r.edad!==undefined)envejecer(o,r);
  // Lo que leen los accesorios (gafas) y la primera versión: ojos, nariz y boca con los mismos nombres.
  return o;
}
/**
 * La edad cambia la estructura, no solo las líneas: con los años bajan los párpados y salen bolsas, los labios adelgazan
 * y las comisuras caen, la nariz y las orejas crecen, las mejillas y la mandíbula se descuelgan (con papada) y aparecen
 * arrugas, manchas y ojeras; en la adolescencia, mejillas llenas, ojos algo mayores, nariz pequeña y piel lisa. Lo que la
 * ficha fija a mano no se rebaja: la edad solo suma (o resta, en los jóvenes) sobre los valores que la ficha no dio.
 */
function envejecer(o,r){
  const e=r.edad,a=clamp((e-35)/45),m=clamp((e-55)/30),j=clamp((20-e)/8),dado=(g,k)=>r[g]?.[k]!==undefined,mx=(g,k,v)=>{if(!dado(g,k))o[g][k]=Math.max(o[g][k],v);};
  const lim=(g,k,v)=>{const E=ESPACIO[g][k];o[g][k]=clamp(v,E.a,E.b);};
  if(a>0){mx('arrugas','frente',.75*a);mx('arrugas','entrecejo',.5*a);mx('arrugas','patas',.85*a);mx('arrugas','nasolabial',.85*a);mx('arrugas','bolsas',.7*a);mx('arrugas','marioneta',.75*a);
    if(!dado('arrugas','expresivas'))lim('arrugas','expresivas',o.arrugas.expresivas+.45*a);mx('ojos','capota',.32*a);mx('ojos','bolsas',.55*a);mx('piel','manchas',.6*m);mx('piel','ojeras',.25*a);mx('mandibula','papada',.45*a);
    if(!dado('boca','labioSup'))lim('boca','labioSup',o.boca.labioSup*(1-.45*a));if(!dado('boca','labioInf'))lim('boca','labioInf',o.boca.labioInf*(1-.35*a));if(!dado('boca','comisuras'))lim('boca','comisuras',o.boca.comisuras-.25*a);
    if(!dado('nariz','largo'))lim('nariz','largo',o.nariz.largo*(1+.10*a));if(!dado('nariz','tam'))lim('nariz','tam',o.nariz.tam*(1+.05*a));if(!dado('orejas','tam'))lim('orejas','tam',o.orejas.tam*(1+.12*a));if(!dado('orejas','lobulo'))lim('orejas','lobulo',o.orejas.lobulo+.4*a);
    if(!dado('perfil','labios'))lim('perfil','labios',o.perfil.labios*(1-.35*a));}
  if(j>0){for(const k of Object.keys(o.arrugas))if(k!=='expresivas'&&!dado('arrugas',k))o.arrugas[k]=0;if(!dado('mejillas','volumen'))lim('mejillas','volumen',o.mejillas.volumen+.30*j);
    if(!dado('ojos','ancho'))lim('ojos','ancho',o.ojos.ancho*(1+.08*j));if(!dado('nariz','tam'))lim('nariz','tam',o.nariz.tam*(1-.12*j));if(!dado('mandibula','angulo'))o.mandibula.angulo*=1-j;
    if(!dado('perfil','definicion'))o.perfil.definicion*=1-.5*j;}
  o.flacidez=a;
}
/**
 * Línea de la boca del instante, la misma para la pintura y para la geometría: centro, labio de arriba y de abajo.
 * `X`: expresión (sonrisa, apertura, ancho, estirar, asimetría).
 */
export function bocaDe(R,X={}){
  const B=R.boca,A=R.asimetria,W=B.ancho*(X.ancho??1)*(1+.12*Math.max(0,X.boca??0))*(1+.10*(X.estira??0)),sonrisa=(X.boca??0)+B.comisuras*.45-(X.estira??0)*.25;
  const yb=u=>B.y+sonrisa*((u/W)**2-.42)*.145+((X.asim??0)+A.boca*.10)*(u/W)*.4;
  const h=u=>{const bx=u/W,q=Math.max(0,1-bx*bx);return (X.abre??0)*q**.62*.40;};
  const sube=u=>{const bx=u/W;return (X.labioSup??0)*.045*Math.max(0,1-(bx/.75)**2);};
  return {W,yb,arriba:u=>yb(u)+h(u)*.36+sube(u),abajo:u=>yb(u)-h(u)*.64,h};
}
