// Fábrica de cuerpos. Una ficha —cuerpo base, estatura, complexión, proporciones y anatomía— se convierte en la
// especificación del contrato, y de ahí salen huesos, malla, relieves, deformaciones, agarres, masas, colisiones y
// alcance. Nada se escala después: cambiar un dato vuelve a calcularlo todo. Medidas en fracciones de la estatura.
import {ANATOMIA,ANATOMIA_NEUTRA} from '../nucleo/contrato.mjs';
const c=(talla,estatura,[cabeza,cuello,torso,pierna],[brazo,mano],cuerpo,extra={})=>({talla,estatura,proporciones:{cabeza,cuello,torso,pierna,brazo,mano},cuerpo,...extra});
// Principios aplicados (Loomis 1943, Bancroft 2006, Blair 1994): el hombro queda fuera de la caja torácica; en la mujer
// la caja es más estrecha, la pelvis más ancha, la cintura marcada y el cuello largo; en el atlético los hombros superan
// a la cadera (forma en V). La cabeza es cartoon pero adulta: de 1/4,9 a 1/5,5 de la estatura (1/3,5 en el niño); lo que
// pierde la cabeza lo ganan el torso y, sobre todo, las piernas, que alargan la figura.
export const CUERPOS=Object.freeze({
  // Bases modulares: cada una fija un reparto de huesos, volúmenes y anatomía; la ficha mueve lo demás.
  delgado:c([1.35,2.05],1.75,[.188,.022,.326,.464],[.325,.086],{hombros:.195,caderas:.100,pecho:[.085,.074,.068],cintura:[.072,.062,.054],pelvis:[.080,.064,.062],brazo:[.032,.025,.017],pierna:[.043,.030,.021],pie:[.138,.033,.036]},{anatomia:{muslos:.95}}),
  atletico:c([1.40,2.10],1.78,[.182,.020,.336,.462],[.330,.088],{hombros:.215,caderas:.104,pecho:[.092,.090,.082],cintura:[.078,.068,.060],pelvis:[.086,.068,.072],brazo:[.037,.031,.0200],pierna:[.054,.0375,.024],pie:[.142,.036,.037]},{vigor:.52,anatomia:{pectorales:.55,musculo:.6,pantorrillas:1.08}}),
  robusto:c([1.35,2.00],1.70,[.205,.010,.375,.410],[.330,.092],{hombros:.235,caderas:.132,pecho:[.098,.105,.095],cintura:[.130,.135,.085],pelvis:[.122,.098,.092],brazo:[.048,.037,.022],pierna:[.058,.042,.027],pie:[.142,.038,.037]},{anatomia:{pectorales:.15}}),
  femenino:c([1.35,1.95],1.65,[.188,.024,.312,.476],[.315,.078],{hombros:.178,caderas:.122,pecho:[.078,.072,.066],cintura:[.066,.058,.050],pelvis:[.105,.080,.084],brazo:[.029,.023,.0145],pierna:[.050,.036,.0205],pie:[.128,.030,.034]},{anatomia:{busto:.45,gluteos:.5,cuello:.82,muslos:1.06}}),
  infantil:c([.88,1.42],1.16,[.285,.010,.322,.383],[.300,.085],{hombros:.200,caderas:.108,pecho:[.088,.080,.074],cintura:[.092,.088,.070],pelvis:[.096,.076,.074],brazo:[.034,.028,.0195],pierna:[.048,.037,.027],pie:[.150,.040,.042]},{cabezas:[2.6,4.8]}),
  mayor:c([1.35,1.90],1.66,[.200,.014,.352,.434],[.320,.088],{hombros:.200,caderas:.114,pecho:[.088,.090,.088],cintura:[.100,.100,.072],pelvis:[.100,.080,.080],brazo:[.033,.026,.018],pierna:[.042,.031,.0225],pie:[.138,.035,.036]},{vigor:.30,anatomia:{cuello:.95},postura:{flexion:24,codos:20},limites:{columnaFlexion:[-12,82],hombroArriba:142}})
});
/** Cuánto puede apartarse una ficha de su cuerpo base. Los multiplicadores valen 1 cuando no cambian nada. */
/** `cabezas`: estatura medida en cabezas, el estilo de la serie (3 chibi, 4 cartoon, 5,5 natural, 7 realista). Cada cuerpo puede acotarlo. */
export const RANGOS=Object.freeze({complexion:[-1,1],cabezas:[3.2,7.5],proporciones:Object.freeze({cabeza:[.84,1.18],torso:[.90,1.12],piernas:[.88,1.14],brazos:[.90,1.12],manos:[.86,1.18],pies:[.86,1.18],hombros:[.74,1.20],caderas:[.84,1.25]}),
  anatomia:Object.freeze({...ANATOMIA,cintura:[.72,1.2]})});
const entre=(v,[a,b],campo)=>{if(!Number.isFinite(v)||v<a||v>b)throw new RangeError(`«${campo}» vale ${v} y debe estar entre ${a} y ${b}`);return v;};
// Cómo reparte el volumen la complexión: mucho en el vientre, casi nada en muñecas, tobillos y huesos.
const CARNE={pecho:[.13,.18,.12],cintura:[.20,.36,.14],pelvis:[.15,.22,.18],brazo:[.24,.18,.08],pierna:[.22,.16,.08]};
const PX=1/395,CRANEO=[122,142,122];// px de la lámina por fracción de cabeza, y radios del cráneo en esa lámina
/** Cuánto hay que abrir los brazos en reposo para que tampoco el codo roce el costado. Es una fracción de la apertura que el motor da a la muñeca. */
function brazosLibres(c,brazo,reparto){
  const muneca=Math.asin(Math.min(.6,Math.max(.02,(Math.max(c.pelvis[0],c.cintura[0])+c.brazo[2]*1.25+.012-c.hombros/2)/(brazo*.96))))+.03,codo=Math.asin(Math.min(.6,Math.max(0,(Math.max(c.cintura[0],c.pecho[0]*.94)+c.brazo[1]*.62-c.hombros/2)/(brazo*reparto))));
  return Math.min(2.6,Math.max(1,codo/muneca));
}
/**
 * Especificación del contrato para una ficha {estatura, complexion, proporciones, anatomia}. También acepta solo la estatura.
 * `px` y `centro` sitúan la lámina de la cabeza dibujada: crece con `proporciones.cabeza`, igual que su hueso.
 */
export function cuerpoBase(id,ficha={}){
  const b=CUERPOS[id];if(!b)throw new RangeError(`no existe el cuerpo base «${id}»; hay ${Object.keys(CUERPOS).join(', ')}`);
  const f=typeof ficha==='number'?{estatura:ficha}:ficha,H=f.estatura??b.estatura,k=entre(f.complexion??0,RANGOS.complexion,'complexion'),q=Object.fromEntries(Object.keys(RANGOS.proporciones).map(n=>[n,1]));
  if(b.talla)entre(H,b.talla,`estatura de «${id}»`);
  for(const [n,v] of Object.entries(f.proporciones??{})){if(!(n in q))throw new RangeError(`no existe la proporción «${n}»; hay ${Object.keys(q).join(', ')}`);q[n]=entre(v,RANGOS.proporciones[n],'proporciones.'+n);}
  const an={...ANATOMIA_NEUTRA,cintura:1,...b.anatomia};
  for(const [n,v] of Object.entries(f.anatomia??{})){if(!(n in RANGOS.anatomia))throw new RangeError(`no existe el rasgo de anatomía «${n}»; hay ${Object.keys(RANGOS.anatomia).join(', ')}`);an[n]=entre(v,RANGOS.anatomia[n],'anatomia.'+n);}
  // Piernas más largas a la misma estatura acortan lo demás: la suma de los tramos no cambia.
  const P=b.proporciones;let t={cabeza:P.cabeza*q.cabeza,cuello:P.cuello,torso:P.torso*q.torso,pierna:P.pierna*q.piernas},S=(t.cabeza+t.cuello+t.torso+t.pierna)/(P.cabeza+P.cuello+P.torso+P.pierna),u=q.cabeza/S,kc=1;
  // Con `cabezas`, la cabeza mide exactamente 1/cabezas de la estatura y el cuerpo que queda debajo se reparte como en la
  // base: con una cabeza más grande el cuerpo es más corto, y los brazos también (si no, colgarían hasta las rodillas).
  // Manos, pies y anchos siguen más suavemente: un chibi conserva manos y pies redondos.
  if(f.cabezas!==undefined){
    if(f.proporciones?.cabeza!==undefined)throw new RangeError('usa «cabezas» o «proporciones.cabeza», no las dos');
    const hc=1/entre(f.cabezas,b.cabezas??RANGOS.cabezas,`cabezas`),resto=P.cuello+P.torso*q.torso+P.pierna*q.piernas,kb=(1-hc)/resto;
    t={cabeza:hc,cuello:P.cuello*kb,torso:P.torso*q.torso*kb,pierna:P.pierna*q.piernas*kb};S=1;u=hc/P.cabeza;kc=(1-hc)/(1-P.cabeza);
  }
  // Cuello más largo o más corto: lo que gana el cuello lo pierde el torso, así la estatura y las piernas no cambian.
  if(an.cuelloLargo!==1){const d=t.cuello*(an.cuelloLargo-1);t.cuello+=d;t.torso-=d;}
  const ancho={hombros:q.hombros*(1+.14*k),caderas:q.caderas*(1+.04*k)},lado={pecho:.45+.55*q.hombros,cintura:.5+.25*(q.hombros+q.caderas),pelvis:.2+.8*q.caderas,brazo:1,pierna:.6+.4*q.caderas};
  const px=(b.px??P.cabeza*PX)*u,cuerpo={};
  const kw=kc**.5;for(const [n,v] of Object.entries(b.cuerpo))cuerpo[n]=n in ancho?v*ancho[n]*H*kw:n==='pie'?v.map(x=>x*q.pies*H*kw):n==='cabeza'?v.map(x=>x*u*H):v.map((x,i)=>x*(1+CARNE[n][i]*k)*(i===0||n==='pierna'?lado[n]:1)*H*kw);
  cuerpo.cabeza??=CRANEO.map(r=>r*px*H);
  // Cintura marcada o ancha, y musculatura que engrosa brazos, piernas y la fuerza.
  if(an.cintura!==1)cuerpo.cintura=[cuerpo.cintura[0]*an.cintura,cuerpo.cintura[1]*an.cintura,cuerpo.cintura[2]*(.5+.5*an.cintura)];
  if(an.musculo){const m=an.musculo;cuerpo.brazo=cuerpo.brazo.map((x,i)=>x*(1+[.16,.12,.05][i]*m));cuerpo.pierna=cuerpo.pierna.map((x,i)=>x*(1+[.08,.10,.03][i]*m));}
  // Caja torácica, pelvis y brazos con su propio control: cambian la silueta, no solo la escala. La pelvis ancha separa
  // también las caderas (la articulación), los brazos finos afinan del hombro a la muñeca, y la caída baja el hombro.
  if(an.torax!==1)cuerpo.pecho=cuerpo.pecho.map((x,i)=>x*(i?.45+.55*an.torax:an.torax));
  if(an.pelvis!==1){cuerpo.pelvis=cuerpo.pelvis.map((x,i)=>x*(i?.6+.4*an.pelvis:an.pelvis));cuerpo.caderas*=1+.55*(an.pelvis-1);}
  if(an.brazos!==1)cuerpo.brazo=cuerpo.brazo.map((x,i)=>x*(1+(an.brazos-1)*[1,.95,.75][i]));
  if(an.caidaHombros)cuerpo.hombroAlto=.715-.085*an.caidaHombros;
  // El hombro está fuera de la caja torácica: si no, el brazo nace dentro del tronco y lo roza al moverse. El déficit se
  // reparte: hombros algo más anchos y costillas algo más estrechas, para que la silueta apenas cambie.
  if(b.talla){const falta=cuerpo.pecho[0]+.35*cuerpo.brazo[0]-cuerpo.hombros/2;if(falta>0){cuerpo.hombros+=falta;cuerpo.pecho=[cuerpo.pecho[0]-falta/2,...cuerpo.pecho.slice(1)];}}
  const reparto=b.reparto??.53,apertura=b.talla?brazosLibres(cuerpo,P.brazo*q.brazos*kc*H,reparto):undefined,postura=b.postura||apertura?{...b.postura,...(apertura&&{apertura})}:null;
  const {cintura:_c,...anat}=an,neutra=Object.entries(ANATOMIA_NEUTRA).every(([n,v])=>anat[n]===v),vigor=b.vigor||an.musculo?(b.vigor??.42)+.14*an.musculo:undefined;
  return {estatura:H,px:px*H,centro:b.centro??[542,403],proporciones:{cabeza:t.cabeza/S,cuello:Math.max(.005,t.cuello/S),torso:t.torso/S,pierna:t.pierna/S,brazo:P.brazo*q.brazos*kc,mano:P.mano*q.manos*kc**.5},
    cuerpo:{...cuerpo,repartoBrazo:reparto,densidadCabeza:.30},...(postura&&{postura}),...(b.limites&&{limites:b.limites}),...(vigor&&{vigor}),...(!neutra&&{anatomia:anat})};
}
