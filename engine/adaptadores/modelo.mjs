// Personajes por configuración, en el mismo lenguaje gráfico del elenco. Genera las láminas como texto SVG con sus
// mismas capas (orejas, pelo, ojos, boca): no usa fotos ni archivos, y hereda parpadeo, mirada, labios y perfil limpio.
import {crearRig} from '../nucleo/contrato.mjs';
import {medir} from '../nucleo/arte.mjs';
import {separar} from './capas-svg.mjs';
import {cabezaDibujada,LIMITES_FRONTAL} from './cabeza.mjs';
import {cuerpoBase,CUERPOS} from './cuerpos.mjs';
import {rostro,ROSTRO} from '../nucleo/cabeza3d.mjs';
import {avanzado,resolverRostro,validarRostro} from '../nucleo/rostro.mjs';
import {resolverCabello} from '../nucleo/cabello.mjs';
import {TINTA,CABEZA,lienzo,p,relleno,linea,n,mezcla,ROSTROS,PELOS,ROPAS,ACCESORIOS,ESPALDAS} from './modulos.mjs';
const OREJAS=['M-109 120C-132 101-148 121-140 148Q-135 174-113 178L-100 151Z','M101 115C132 100 140 124 133 146Q125 165 106 171L96 147Z','M-131 131q10-8 17 6l-1 13m235-21q-7-6-12 4v10'];

function ojos(m,e){
  const o={x:53,y:140,ancho:27,alto:[22,14],sesgo:0,iris:'#5a3a28',radio:12.6,...m.ojos},ink=m.ojos?.tinta??'#2f2226',L=mezcla(m.piel,'#7a3f3a',.28);
  return [['derecho',-1],['izquierdo',1]].map(([id,s])=>{
    const c=s*o.x,fuera=[c+s*o.ancho,o.y-o.sesgo],dentro=[c-s*o.ancho,o.y+o.sesgo*.4],A=s<0?fuera:dentro,B=s<0?dentro:fuera;
    // Reír cierra los ojos en arco; serio los entorna.
    const arco=e.ojos==='risa',k=e.ojos==='entornados'?.72:e.ojos==='abiertos'?1.13:1,y0=arco?o.y-30:o.y-o.alto[0]*2*k,y1=arco?o.y-27:o.y+o.alto[1]*2*k-o.alto[1]*.4,h=arco?6:0,r=o.radio;
    const ojo=`M${n(A[0])} ${n(A[1]+h)}Q${n(c)} ${n(y0+h)} ${n(B[0])} ${n(B[1]+h)}Q${n(c)} ${n(y1+h)} ${n(A[0])} ${n(A[1]+h)}Z`;
    const pup=arco?'':`<circle cx="${c}" cy="${o.y}" r="${r}" fill="${o.iris}" stroke="none" /><circle cx="${c+1}" cy="${o.y}" r="${n(r*.53)}" fill="#29212a" stroke="none" /><circle cx="${n(c-r*.28)}" cy="${n(o.y-r*.40)}" r="${n(r*.26)}" fill="#fff3d9" stroke="none" /><circle cx="${n(c+r*.36)}" cy="${n(o.y+r*.34)}" r="${n(r*.12)}" fill="#fff1d4" stroke="none" />`;
    return p(ojo,`id="blanco-${id}" fill="${arco?ink:'#fff2dd'}" stroke="${ink}" stroke-width="2.6"`)+`<g id="pupila-${id}">${pup}</g>`+
      p(`M${n(A[0])} ${n(A[1]+h)}Q${n(c)} ${n(y0+h)} ${n(B[0])} ${n(B[1]+h)}Q${n(c)} ${n(y0+h-(arco?2:8))} ${n(A[0])} ${n(A[1]+h-2)}Z`,`id="parpado-${id}" fill="${L}" stroke="${ink}" stroke-width="${arco?4.6:3.8}"`)+(arco?p(`M${n(c-18)} ${o.y+14}q18 9 36 0`,linea(L,3)):'');
  }).join('');
}
function cejas(m,e){
  const g={grosor:8,y:104,largo:30,arco:13,caida:0,...m.cejas},baja=g.caida+(e.ceno??0);
  return [['derecho',-1],['izquierdo',1]].map(([id,s])=>{const X=k=>n(s*(53+g.largo*k)),t=g.grosor,y=g.y-(e.cejas??0)-(s>0?e.una??0:0);
    return p(`M${X(1)} ${n(y+5-baja*.3)}Q${X(.1)} ${n(y-g.arco)} ${X(-1)} ${n(y+baja)}Q${X(-1.12)} ${n(y+baja+t*.55)} ${X(-1)} ${n(y+baja+t)}Q${X(.1)} ${n(y-g.arco+t*1.35)} ${X(.94)} ${n(y+9-baja*.3)}Z`,`id="ceja-${id}" ${relleno(m.cejas?.color??m.pelo.color)}`);}).join('');
}
/** Aparato dental: un soporte por diente y el arco que los une. `curva`: y de la fila en función de x. */
const aparato=(xs,curva,t=3.1)=>xs.map(x=>{const y=curva(x);return p(`M${n(x-t)} ${n(y-t)}L${n(x+t)} ${n(y-t)}L${n(x+t)} ${n(y+t)}L${n(x-t)} ${n(y+t)}Z`,relleno('#8e99ad'));}).join('')+p(`M${n(xs[0]-4)} ${n(curva(xs[0]-4))}Q0 ${n(2*curva(0)-(curva(xs[0])+curva(xs.at(-1)))/2)} ${n(xs.at(-1)+4)} ${n(curva(xs.at(-1)+4))}`,linea('#6f7a90',1.9));
const BOCAS={
  oh:()=>abierta('M-17 216Q-17 200 3 200Q23 200 23 216Q23 241 3 241Q-17 241-17 216Z',['#ba6571','M-9 233Q3 225 15 233Q10 240 3 240Q-5 240-9 233Z']),
  ladeada:()=>p('M-28 229Q-6 233 10 225Q22 217 35 219',linea('#43272b',3.8)),
  apretada:()=>p('M-29 227Q-10 215 5 216Q22 216 34 226',linea('#43272b',4.4)),
  seria:()=>p('M-27 226Q-10 222 4 223Q18 223 29 228',linea('#43272b',3.8)),
  media:()=>p('M-30 219Q-8 231 10 229Q26 227 36 217',linea('#43272b',3.8)),
  sonrisa:b=>abierta('M-50 203Q-22 212 2 212Q28 211 52 200Q49 226 27 238Q3 249-23 240Q-45 228-50 203Z',['#fff6e6','M-50 200Q2 214 52 198Q50 220 34 229Q3 239-30 230Q-47 220-50 200Z'],b&&aparato([-36,-24,-12,0,12,24,36],x=>221.5-x*x*.0062)),
  risa:b=>abierta('M-52 196Q-24 204 2 204Q29 203 54 193Q56 222 35 242Q5 259-27 245Q-50 226-52 196Z',['#ba6571','M-30 246Q2 222 36 242Q6 258-30 246Z'],p('M-51 193Q2 206 54 190Q52 209 41 214Q3 224-37 215Q-49 208-51 193Z',relleno('#fff6e6'))+(b?aparato([-37,-25,-12.5,0,12.5,25,37],x=>209.5-x*x*.0056):''))};
const abierta=(c,[color,d],extra='')=>p(c,'fill="#4d2d36" stroke="#291d27" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"')+p(d,relleno(color))+(extra||'');

/** Expresiones de un modelo. Cada una combina ojos, cejas y boca; `gesto` de la configuración puede cambiarlas. */
const GESTOS={neutral:{boca:'media'},alegria:{boca:'sonrisa',cejas:5},risa:{boca:'risa',ojos:'risa',cejas:10},atencion:{boca:'media',cejas:6},sorpresa:{boca:'oh',ojos:'abiertos',cejas:13},duda:{boca:'ladeada',cejas:1,una:11,ceno:2},esfuerzo:{boca:'apretada',ojos:'entornados',ceno:8}};
export const EXPRESIONES_MODELO=Object.freeze(Object.keys(GESTOS));
export function rostroSvg(m,expresion='neutral'){
  const e={...GESTOS[expresion],...m.gestos?.[expresion]},R=ROSTROS[m.forma],H=PELOS[m.pelo.tipo],osc=mezcla(m.piel,'#8a4436',.34),claro=mezcla(m.piel,'#fff0dc',.5),luz=mezcla(m.pelo.color,'#c79a86',.38);
  if(!R||!H||!BOCAS[e.boca])throw new RangeError(`modelo: forma «${m.forma}», pelo «${m.pelo.tipo}» o boca «${e.boca}» no existe`);
  const pon=sitio=>accesorios(m).map(a=>ACCESORIOS[a.tipo][sitio]?.(m,a)??'').join('');
  const id='recorte-volumen';
  return lienzo(`<g stroke="${TINTA}" stroke-width="5.8" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(540 176) scale(1.68)"><g id="cabeza">`+
    p(OREJAS[0],`fill="${m.piel}"`)+p(OREJAS[1],`fill="${m.piel}"`)+p(OREJAS[2],`fill="none" stroke="${osc}" stroke-width="3"`)+p(R.c,`id="silueta-rostro" fill="${m.piel}" stroke="${m.piel}"`)+(H.calva?p(H.calva,`fill="${m.piel}" stroke="${m.piel}"`):'')+pon('oreja')+
    `<g id="volumen" clip-path="url(#${id})"><clipPath id="${id}">${p(R.c,relleno('#fff'))}</clipPath>${p(R.s,relleno(osc))}${p('M-112 112Q-98 88-78 82Q-102 122-97 178L-112 190Q-124 148-112 112Z',`fill="${claro}" stroke="none" opacity="0.2"`)}${pon('bajo')}</g>`+
    `<g id="mejillas">${[-70,74].map(x=>`<circle cx="${x}" cy="184" r="${m.mejillas??17}" fill="#e2776a" stroke="none" opacity="0.20" />`).join('')}</g>`+
    `<g id="ojos">${ojos(m,e)}</g><g id="cejas">${cejas(m,e)}</g>`+
    `<g id="nariz">${p(m.nariz??'M0 146Q-4 164-14 175Q-18 187-2 190Q16 191 22 181',linea(mezcla(osc,'#4a2420',.4),3.6))}${p('M-5 180q8 4 16 2',linea(claro,3))}</g>${pon('cara')}`+
    `<g id="boca">${BOCAS[e.boca](m.brackets)}</g></g><g id="rizos">${p(H.d,`fill="${m.pelo.color}"`)}${p(H.luz[0],linea(luz,H.luz[1])+' opacity="0.8"')}${pon('pelo')}</g></g></g>`,CABEZA);
}
const accesorios=m=>(m.accesorios??[]).map(a=>typeof a==='string'?{tipo:a}:a);
/** Pelo largo que cae por detrás de los hombros. */
const detrasSvg=m=>lienzo(`<g stroke="${TINTA}" stroke-width="5.8" stroke-linejoin="round"><g transform="translate(540 176) scale(1.68)">${p(PELOS[m.pelo.tipo].detras.d,`fill="${mezcla(m.pelo.color,'#000000',.12)}"`)}</g></g>`,CABEZA);
/** Dice qué pieza no existe y cuáles hay, antes de dibujar nada. */
/** Piezas de la cabeza en volumen: formas de nariz y ojos, peinados y accesorios con volumen. */
export const VOLUMEN=Object.freeze({nariz:['boton','recta','respingada','ancha','aguilena'],ojos:['almendra','redondo'],pelo:['corto','raya','rapado','flequillo','bob','larga','coleta','mono','rizos','afro','calvo','coronilla'],accesorios:['gafas','pendientes','gorro','horquilla','tocado','velo']});
export function validarModelo(m){
  const pide=(v,T,campo)=>{if(!(Array.isArray(T)?T.includes(v):v in T))throw new RangeError(`modelo: no existe ${campo} «${v}»; hay ${(Array.isArray(T)?T:Object.keys(T)).join(', ')}`);};
  if(m.cabeza==='volumen'){pide(m.cuerpo,CUERPOS,'el cuerpo');pide(m.ropa?.tipo,ROPAS,'la ropa');pide(m.pelo?.tipo??'corto',VOLUMEN.pelo,'el peinado');if(m.cabello)resolverCabello(m.cabello);if(m.sombreado!==undefined&&!['plano','suave','cartoon'].includes(m.sombreado))throw new RangeError(`modelo: no existe el sombreado «${m.sombreado}»; hay plano, suave, cartoon`);if(m.tinta!==undefined&&!/^#[0-9a-f]{6}$/i.test(m.tinta))throw new RangeError(`modelo: la tinta «${m.tinta}» no es un color #rrggbb`);if(avanzado(m.rostro)||m.cabello)validarRostro(m.rostro);else{pide(m.rostro?.nariz?.forma??'boton',VOLUMEN.nariz,'la nariz');pide(m.rostro?.ojos?.forma??'almendra',VOLUMEN.ojos,'la forma de ojos');}for(const a of accesorios(m))pide(a.tipo,VOLUMEN.accesorios,'el accesorio');if(!avanzado(m.rostro))for(const k of Object.keys(m.rostro??{}))pide(k,ROSTRO,'la parte del rostro');return m;}
  pide(m.cuerpo,CUERPOS,'el cuerpo');pide(m.forma,ROSTROS,'la cara');pide(m.pelo?.tipo,PELOS,'el pelo');pide(m.ropa?.tipo,ROPAS,'la ropa');for(const a of accesorios(m))pide(a.tipo,ACCESORIOS,'el accesorio');return m;
}

export const espaldaSvg=m=>lienzo(`<g stroke="${TINTA}" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round">${ESPALDAS[m.ropa.tipo]({piel:mezcla(m.piel,'#8a4436',.16),...m.ropa})}</g>`);
export const torsoSvg=m=>{const f=ROPAS[m.ropa.tipo];return lienzo(`<g stroke="${TINTA}" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round">${f({piel:mezcla(m.piel,'#8a4436',.16),pielReal:m.piel,...m.ropa})}</g>`);};

/** Láminas que hay que rasterizar: nombre → texto SVG. */
export function laminasModelo(m){
  validarModelo(m);if(m.cabeza==='volumen')return {torso:torsoSvg(m),...(ESPALDAS[m.ropa.tipo]&&{espalda:espaldaSvg(m)})};const L={torso:torsoSvg(m)},b=separar(rostroSvg(m));if(PELOS[m.pelo.tipo].detras)L.trasero=detrasSvg(m);Object.assign(L,{craneo:b.cara(),orejas:b.orejas(),pelo:b.pelo()});
  for(const e of EXPRESIONES_MODELO)L['cara:'+e]=separar(rostroSvg(m,e)).cara();return L;
}
/** Las mangas son de la prenda de encima; con peto, de la camisa. */
const manga=r=>r.tipo==='peto'?r.camisa:r.color;
/** T: texturas por nombre de lámina. */
export function armarModelo(id,m,T){
  if(m.cabeza==='volumen')return armarVolumen(id,m,T);
  const b=cuerpoBase(m.cuerpo,m),H=PELOS[m.pelo.tipo],r=m.ropa,de=f=>Object.fromEntries(EXPRESIONES_MODELO.map(e=>[e,f(e)]));
  const cabeza=cabezaDibujada({...T,caras:de(e=>T['cara:'+e]),rasgos:de(e=>{const s=separar(rostroSvg(m,e));return {boca:s.boca(),ojos:s.ojos().map(o=>({...o,piel:m.piel,pliegue:14}))};})},{px:b.px,centro:b.centro,nuca:H.nuca,corona:H.corona,trasero:H.detras});
  return crearRig({id,nombre:m.nombre??id,estatura:b.estatura,limites:{...b.limites,...LIMITES_FRONTAL},proporciones:b.proporciones,cuerpo:b.cuerpo,...(b.postura&&{postura:b.postura}),...(b.vigor&&{vigor:b.vigor}),
    aspecto:{detalle:1.6,colores:{piel:m.piel,camisa:manga(r),camisaSombra:mezcla(manga(r),'#000000',.20),pantalon:r.falda?m.piel:r.pantalon??'#4a5568',zapato:r.zapato??'#2c2830',suela:r.suela??'#8d8680',pelo:m.pelo.color,...(r.falda&&{extra:r.falda.color??r.color})},...(r.falda&&{falda:{desde:.12,largo:r.falda.largo??.46}}),ropa:{manga:r.manga??.95,pantalon:r.corto?.46:.97,faldon:-.05,holgura:.010,puno:true,pliegue:.060},arte:{cabeza,torso:medir(T.torso)}}});
}

/** Personaje con cabeza en volumen: la misma ficha de cuerpo y ropa, y el rostro como datos. Sin límite de giro de la cara. */
function armarVolumen(id,m,T){
  const b=cuerpoBase(m.cuerpo,m),r=m.ropa;
  // Con `cabezas`, la cabeza visible (cráneo y pelo) ocupa todo su hueso: de la base del cuello a la estatura, exactamente
  // 1/cabezas. Sin él se conserva la cabeza de antes, que se queda en torno al 70 % de su hueso.
  if(m.cabezas!==undefined){const ry=b.proporciones.cabeza*b.estatura*.47;b.cuerpo.cabeza=[ry*122/142,ry,ry*122/142];}
  return crearRig({id,nombre:m.nombre??id,estatura:b.estatura,proporciones:b.proporciones,cuerpo:b.cuerpo,...(b.limites&&{limites:b.limites}),...(b.postura&&{postura:b.postura}),...(b.vigor&&{vigor:b.vigor}),...(b.anatomia&&{anatomia:b.anatomia}),
    aspecto:{detalle:m.sombreado==='cartoon'?2.6:1.6,...((m.sombreado==='suave'||m.sombreado==='cartoon')&&{sombreado:m.sombreado}),...(m.tinta&&{tinta:[1,3,5].map(i=>parseInt(m.tinta.slice(i,i+2),16))}),colores:{piel:m.piel,camisa:manga(r),camisaSombra:mezcla(manga(r),'#000000',.20),pantalon:r.falda?m.piel:r.pantalon??'#4a5568',zapato:r.zapato??'#2c2830',suela:r.suela??'#8d8680',pelo:m.cabello?.color??m.pelo?.color??'#2b2226',...(r.falda&&{extra:r.falda.color??r.color})},
      ...(m.bolso&&{bolso:{color:m.bolso.color??'#e58fb4',detalle:m.bolso.detalle,lado:m.bolso.lado??'der',tam:m.bolso.tam??1}}),...(r.calcetas&&{calcetas:{color:r.calcetas.color??'#f4f2f6',alto:r.calcetas.alto??.85}}),...(r.falda&&{falda:{desde:.12,largo:r.falda.largo??.46,tablas:r.falda.tablas??0,vuelo:r.falda.vuelo??0,encaje:r.falda.encaje??null}}),...(r.guantes&&{guantes:{color:r.guantes.color??'#f6f2f6',largo:r.guantes.largo??1}}),ropa:{manga:r.manga??.95,pantalon:r.corto?.46:.97,faldon:r.falda?.10:-.05,holgura:.010,puno:true,pliegue:.060,cuello:.995},
      cabeza3d:{rostro:avanzado(m.rostro)||m.cabello?resolverRostro(m.rostro):rostro(m.rostro),pelo:m.pelo??{},...(m.cabello&&{cabello:resolverCabello(m.cabello)}),accesorios:accesorios(m)},arte:{torso:{...medir(T.torso),fijo:true},...(T.espalda&&{espalda:{...medir(T.espalda),fijo:true}})}}});
}
