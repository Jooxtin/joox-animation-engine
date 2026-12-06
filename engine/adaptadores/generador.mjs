// Generador de personajes: fichas completas (cuerpo, ropa, cabello y rostro del espacio facial) al azar o dirigidas por
// características. Cada estilo es una distribución sobre los controles —no un personaje—, y unas reglas de coherencia
// mantienen las combinaciones creíbles: la edad pone límites (sin barba ni arrugas en un niño, canas y entradas con los
// años, cuerpo infantil o mayor), el color del pelo y de los ojos acompaña al tono de piel, los recogidos piden pelo
// largo y el maquillaje, edad adulta. Lo que se pide explícitamente siempre gana a lo sorteado.
// Uso: generarPersonaje({semilla, edad, sexo, estilo, etiquetas, rasgos})
import {resolverCabello} from '../nucleo/cabello.mjs';
import {validarRostro} from '../nucleo/rostro.mjs';
import {CUERPOS,RANGOS} from './cuerpos.mjs';

/** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da siempre el mismo personaje. */
export function azar(semilla){let a=(semilla*2654435761)>>>0||1;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
const r2=v=>Math.round(v*1000)/1000;

/**
 * Siluetas corporales (ronda 6): cuerpo base, proporciones y anatomía —hombros con su caída, trapecios y deltoides,
 * clavículas, caja torácica, cintura y talle, pelvis, vientre, brazos y cuello— como rangos, no como un cuerpo fijo.
 * Inspiradas en los somatotipos (ecto, meso y endomorfo) y en las formas corporales de los editores de personajes.
 */
export const SILUETAS=Object.freeze({femenino:['delicada','estilizada','elegante','atletica','curvilinea'],masculino:['delgado','musculoso','robusto','estrecho','atletico']});
const SIL={
  delicada:{cuerpo:'femenino',cabezas:[6.4,7.0],prop:{hombros:[.80,.86]},an:{caidaHombros:[.6,.8],trapecios:[.65,.8],deltoides:[.65,.8],torax:[.86,.92],brazos:[.78,.86],cuello:[.74,.82],cuelloLargo:[1.2,1.4],cintura:[.82,.9],pelvis:[.95,1.05],busto:[.15,.35],gluteos:[.2,.4],claviculas:[.6,.9]}},
  estilizada:{cuerpo:'femenino',cabezas:[7.1,7.5],alta:.05,prop:{hombros:[.86,.92],piernas:[1.08,1.14]},an:{caidaHombros:[.4,.6],trapecios:[.75,.85],deltoides:[.75,.85],torax:[.88,.94],brazos:[.8,.88],cuello:[.76,.86],cuelloLargo:[1.35,1.6],cintura:[.8,.86],pelvis:[.92,1],busto:[.2,.4],claviculas:[.4,.7]}},
  elegante:{cuerpo:'femenino',cabezas:[6.8,7.2],prop:{hombros:[.88,.94]},an:{caidaHombros:[.35,.55],trapecios:[.8,.9],deltoides:[.8,.9],torax:[.9,.95],brazos:[.84,.9],cuello:[.78,.86],cuelloLargo:[1.25,1.45],cintura:[.78,.85],pelvis:[.98,1.06],busto:[.35,.5],claviculas:[.4,.7]}},
  atletica:{cuerpo:'femenino',cabezas:[6.6,7.1],prop:{hombros:[.98,1.06]},an:{caidaHombros:[0,.2],trapecios:[1,1.2],deltoides:[1.1,1.3],musculo:[.4,.65],torax:[1,1.06],cintura:[.86,.92],pelvis:[.92,1],busto:[.25,.4],gluteos:[.5,.7],muslos:[1.05,1.15],pantorrillas:[1.05,1.15]}},
  curvilinea:{cuerpo:'femenino',cabezas:[6.3,6.9],prop:{hombros:[.88,.95],caderas:[1.08,1.18]},an:{caidaHombros:[.3,.5],torax:[.93,1],cintura:[.72,.8],pelvis:[1.15,1.28],busto:[.7,.95],gluteos:[.75,.95],muslos:[1.12,1.22],brazos:[.9,.98]}},
  delgado:{cuerpo:'delgado',cabezas:[6.8,7.3],prop:{hombros:[.88,.95]},an:{caidaHombros:[.1,.3],trapecios:[.75,.9],deltoides:[.75,.9],torax:[.88,.94],brazos:[.8,.88],cuello:[.82,.9],cintura:[.88,.95],pelvis:[.88,.95]}},
  musculoso:{cuerpo:'atletico',cabezas:[6.9,7.4],prop:{hombros:[1.06,1.14]},an:{caidaHombros:[0,.2],trapecios:[1.35,1.6],deltoides:[1.1,1.25],musculo:[.7,.9],pectorales:[.7,.95],torax:[1.06,1.14],cintura:[.82,.88],brazos:[.9,.98],cuello:[1.15,1.3],muslos:[1.1,1.2]}},
  // El volumen del robusto sale sobre todo de la complexión (probada en el barrido); el vientre, moderado: con mucho vientre
  // y la cintura ancha, empujar algo cerca del cuerpo no tiene camino para el brazo (ver los límites).
  robusto:{cuerpo:'robusto',cabezas:[6.0,6.7],complexion:[.05,.25],prop:{hombros:[1.0,1.08]},an:{trapecios:[1.15,1.4],torax:[1.02,1.1],cintura:[1.0,1.06],pelvis:[1.04,1.12],brazos:[1.02,1.1],cuello:[1.1,1.25],cuelloLargo:[.65,.8]}},
  estrecho:{cuerpo:'delgado',cabezas:[6.6,7.1],prop:{hombros:[.76,.82]},an:{caidaHombros:[.5,.7],trapecios:[.75,.85],deltoides:[.7,.8],torax:[.86,.9],pelvis:[1,1.08],brazos:[.82,.88],cuelloLargo:[1.1,1.25]}},
  atletico:{cuerpo:'atletico',cabezas:[6.8,7.3],prop:{hombros:[1,1.06]},an:{caidaHombros:[0,.15],trapecios:[1.05,1.25],deltoides:[1,1.15],musculo:[.35,.55],torax:[1,1.06],cintura:[.88,.94]}}
};
const SIL_POR_ESTILO={femenino:{hermoso:['estilizada','curvilinea','atletica','elegante'],elegante:['elegante','estilizada','delicada'],intimidante:['atletica','estilizada'],comico:['curvilinea','delicada'],desagradable:['curvilinea','delicada','atletica'],corriente:SILUETAS.femenino},
  masculino:{hermoso:['atletico','delgado','musculoso'],elegante:['delgado','estrecho','atletico'],intimidante:['musculoso','robusto','atletico'],comico:['robusto','estrecho','delgado'],desagradable:['robusto','estrecho','delgado'],corriente:SILUETAS.masculino}};
export const ESTILOS=Object.freeze(['hermoso','elegante','desagradable','intimidante','comico','corriente']);
export const SEXOS=Object.freeze(['femenino','masculino']);
/** Tonos de piel de claro a oscuro; con cada uno, pelos e iris habituales (los raros también salen, con menos frecuencia). */
const PIELES=['#f4d6c0','#eec4a6','#e3b090','#d49c78','#c08460','#a56c4a','#87543a','#6a412c','#4e2f20'];
const PELOS_POR_MELANINA=[['#e8cf9a','#d9b46a','#b8823e','#a3542c','#6a4428','#3a2a20'],['#b8823e','#8a5a34','#5a3a24','#3a2a20','#2a2020'],['#3a2a20','#2a2020','#1c1618','#120e10']];
const IRIS_POR_MELANINA=[['#4a78a8','#5a8a5a','#7a9ab0','#6a5030','#4a3020','#8a7040'],['#6a5030','#4a3020','#5a7a4a','#3a2818'],['#3a2818','#2a1c14','#4a3020']];
const ROPA_POR_ESTILO={hermoso:['blusa','vestido','camisa','polo'],elegante:['saco','camisa','vestido','rebeca'],desagradable:['camiseta','sudadera','peto'],intimidante:['saco','camiseta','deportiva'],comico:['peto','sudadera','camiseta','polo'],corriente:['camiseta','camisa','sudadera','polo','blusa','rebeca']};
const COLORES_ROPA=['#7a1f3d','#2d4a6a','#3a5a40','#c8553d','#e2b04a','#4a4a58','#8a6aa8','#2f8f6a','#d97a50','#f1ede4','#1a1a22','#5a7a9a'];

/**
 * Crea la ficha de un personaje. `edad` en años (12–95); `sexo`: femenino o masculino; `estilo`: hermoso, elegante,
 * desagradable, intimidante, comico o corriente; `etiquetas`: rasgos con nombre (pecas, gafas, barba, calvo, rizado,
 * pelirrojo, rubio, canoso, cicatriz, lunar, coleta, moño, flequillo, rapado, largo, tatuado no existe y se avisa);
 * `rasgos`: fragmentos de ficha que se imponen tal cual ({cabello:{…}, rostro:{…}, piel:'#…', ropa:{…}}).
 */
export function generarPersonaje({semilla=1,edad,sexo,estilo,silueta,etiquetas=[],rasgos={},nombre}={}){
  const R=azar(semilla),u=(a,b)=>a+(b-a)*R(),uno=L=>L[Math.floor(R()*L.length)%L.length],si=p=>R()<p;
  const E=edad??Math.round(u(16,80)),S=sexo??uno(SEXOS),st=estilo??uno(ESTILOS),fem=S==='femenino',T=new Set(etiquetas);
  if(!SEXOS.includes(S))throw new RangeError(`generador: no existe el sexo «${S}»; hay ${SEXOS.join(', ')}`);
  if(!ESTILOS.includes(st))throw new RangeError(`generador: no existe el estilo «${st}»; hay ${ESTILOS.join(', ')}`);
  if(!(E>=12&&E<=95))throw new RangeError('generador: «edad» debe estar entre 12 y 95');
  const CONOCIDAS=['pecas','gafas','barba','bigote','calvo','rizado','afro','ondulado','pelirrojo','rubio','canoso','cicatriz','lunar','coleta','moño','trenza','flequillo','rapado','largo','corto','pendientes','orejas','dientes'];
  for(const t of T)if(!CONOCIDAS.includes(t))throw new RangeError(`generador: no conozco la etiqueta «${t}»; hay ${CONOCIDAS.join(', ')}`);
  const joven=E<18,mayor=E>=60,adulto=!joven;
  // Piel, pelo e iris coherentes entre sí.
  const pi=Math.floor(R()*PIELES.length),mel=pi<3?0:pi<6?1:2,piel=PIELES[pi];
  let colorPelo=T.has('pelirrojo')?uno(['#a3542c','#c0602c','#8a3a1c']):T.has('rubio')?uno(['#e8cf9a','#d9b46a','#c8a060']):uno(PELOS_POR_MELANINA[mel]);
  const iris=uno(IRIS_POR_MELANINA[mel]);
  const canas=T.has('canoso')?Math.max(.6,u(.6,1)):E>40?Math.min(1,Math.max(0,(E-40)/38*u(.6,1.25))):0;

  // ---- Rostro: forma por sexo y estilo, luego rasgos por estilo ----
  const ro={version:2,edad:E,semilla:Math.floor(R()*9999)};
  const forma=fem?{mandibula:r2(u(.80,.90)),menton:r2(u(.30,.50)),pomulos:r2(u(.35,.55)),cara:r2(u(.90,.98))}:{mandibula:r2(u(.94,1.06)),menton:r2(u(.05,.25)),pomulos:r2(u(.30,.50)),cara:r2(u(.95,1.04))};
  ro.forma=forma;ro.mandibula={angulo:r2(fem?u(0,.25):u(.35,.85)),curva:r2(fem?u(.5,.85):u(.15,.45))};ro.menton={ancho:r2(fem?u(-.35,0):u(0,.5)),saliente:r2(u(-.1,.35))};
  ro.ojos={forma:uno(fem?['almendra','almendra','felino','redondo','caido']:['almendra','rasgado','almendra','caido','redondo']),iris,ancho:r2(u(.19,.235)),alto:r2(u(.16,.205)),x:r2(u(.37,.42))};
  if(fem&&adulto){ro.ojos.pestanas=r2(u(.6,1.2));ro.ojos.delineado=r2(u(0,.6));}
  ro.cejas={forma:uno(fem?['arqueada','arqueada','redondeada','angulada']:['recta','recta','angulada','arqueada']),grosor:r2(fem?u(.026,.040):u(.040,.062)),arco:r2(u(.35,.9))};
  ro.nariz={forma:uno(fem?['recta','respingada','griega','boton']:['recta','romana','aguilena','recta','ancha']),tam:r2(fem?u(.82,.98):u(.95,1.15)),largo:r2(u(.95,1.15))};
  ro.boca={labioSup:r2(fem?u(.35,.6):u(.15,.35)),labioInf:r2(fem?u(.5,.8):u(.25,.5)),arco:r2(u(.4,.9)),ancho:r2(u(.28,.34))};
  ro.perfil={definicion:r2(u(.5,.8))};
  // Proporciones de adulto: cabeza ovalada, iris grande y párpado que cubre la parte de arriba del iris (mirada tranquila,
  // no de sorpresa); en los jóvenes, la cabeza más redonda. Los cómicos conservan los ojos de dibujo.
  // Variedad de base en todos los estilos: cada persona trae su cráneo, mejillas, pómulos, frente, orejas y boca.
  ro.mejillas={volumen:r2(u(-.45,.5))};ro.pomulos={alto:r2(u(-.5,.6)),ancho:r2(u(-.4,.5)),marcados:r2(u(0,.5))};ro.frente={alto:r2(u(-.5,.6)),inclinacion:r2(u(-.2,.5))};
  ro.orejas={tam:r2(u(.85,1.25)),separacion:r2(u(.15,.6)),alto:r2(u(-.4,.4))};ro.boca.ancho=r2(u(.26,.38));ro.nariz.proyeccion=r2(u(.8,1.3));ro.nariz.puente=r2(u(.3,1.2));
  ro.cejas.y=r2(u(.27,.36));ro.ojos.y=r2(u(-.02,.07));ro.ojos.inclinacion=r2(u(-.08,.16));
  if(si(.5))ro.nariz.forma=uno(['boton','recta','respingada','ancha','aguilena','griega','romana','chata','bulbosa','puntiaguda']);
  if(adulto){ro.cabeza={alto:r2(u(1.0,1.12)),ancho:r2(u(.88,1.04)),craneo:r2(u(-.5,.5))};if(st!=='comico'){ro.ojos.tamIris=r2(u(.86,.97));ro.ojos.parpado=r2(u(.45,.62));ro.ojos.apertura=r2(st==='intimidante'?u(.56,.66):u(.64,.76));}}ro.piel={rubor:r2(fem?u(.12,.25):u(.04,.12))};
  const caricatura={hermoso:u(.85,.95),elegante:u(.9,1.05),desagradable:u(1.15,1.45),intimidante:u(1.05,1.3),comico:u(1.35,1.75),corriente:u(.95,1.3)}[st];ro.caricatura=r2(caricatura);
  if(st==='hermoso'){ro.ojos.ancho=r2(u(.22,.245));ro.pomulos={alto:r2(u(.3,.6)),marcados:r2(u(.25,.5))};ro.perfil.definicion=r2(u(.65,.85));if(fem){ro.boca.labioSup=r2(u(.5,.65));ro.boca.labioInf=r2(u(.7,.9));ro.boca.arco=r2(u(.7,1));}else{ro.mandibula.angulo=r2(u(.6,.95));ro.menton.hoyuelo=r2(u(0,.8));}}
  if(st==='elegante'){ro.forma.cara=r2(u(.98,1.06));ro.frente={alto:r2(u(.1,.5))};ro.boca.labioSup=r2(ro.boca.labioSup*.8);ro.cejas.arco=r2(u(.7,1.1));ro.pomulos={alto:r2(u(.4,.8)),marcados:r2(u(.35,.7))};if(fem&&adulto)ro.maquillaje={labial:uno(['#a82a3c','#8a2a40','#b04a50','#904050']),sombra:uno(['#6a5060','#5a5a70','#7a6050']),sombraIntensidad:.35,contorno:.25};}
  if(st==='desagradable'){ro.asimetria={ojo:r2(u(-.6,.6)),boca:r2(u(-.6,.6)),nariz:r2(u(-.5,.5)),ceja:r2(u(-.6,.6))};ro.nariz.forma=uno(['bulbosa','ganchuda','chata','ancha']);ro.nariz.tam=r2(u(1.15,1.45));
    ro.ojos.forma=uno(['salton','caido','redondo']);ro.ojos.ancho=r2(u(.175,.20));ro.piel={...ro.piel,granos:r2(u(.2,.7)),manchas:r2(u(0,.5)),lunares:si(.6)?[{sitio:uno(['mejilla','menton','nariz']),pelo:true}]:[]};
    ro.dientes={irregulares:r2(u(.3,.8)),color:uno(['#e2d4a8','#d8c890']),salientes:r2(u(0,.6))};ro.cejas.pobladas=r2(u(.3,.9));ro.mandibula.papada=r2(u(0,.7));ro.boca.comisuras=r2(u(-.6,-.1));}
  if(st==='intimidante'){ro.frente={arco:r2(u(.6,1))};ro.ojos.profundidad=r2(u(.5,1));ro.ojos.forma=uno(['rasgado','almendra','felino']);ro.cejas={...ro.cejas,forma:'angulada',angulo:r2(u(.3,.8)),grosor:r2(u(.045,.07))};
    ro.mandibula={...ro.mandibula,angulo:r2(u(.6,1)),ancho:r2(u(.2,.7))};ro.boca.labioSup=r2(u(.05,.2));ro.boca.comisuras=r2(u(-.7,-.3));ro.nariz.forma=uno(['aguilena','romana','recta']);if(si(.6))ro.cicatrices=[{sitio:uno(['ceja','ojo','mejilla','labio']),lado:uno(['izq','der'])}];}
  if(st==='comico'){ro.nariz={forma:uno(['bulbosa','chata','respingada','puntiaguda']),tam:r2(u(1.25,1.55))};ro.ojos={...ro.ojos,forma:uno(['redondo','salton']),tamIris:r2(u(.7,.9))};ro.mejillas={volumen:r2(u(.2,.9)),mofletes:r2(u(0,.7))};
    ro.orejas={separacion:r2(u(.5,1)),tam:r2(u(1.05,1.35))};ro.boca.ancho=r2(u(.34,.42));ro.boca.comisuras=r2(u(.1,.6));if(si(.5))ro.dientes={salientes:r2(u(.4,.9)),separacion:r2(u(0,.7))};ro.piel={...ro.piel,pecas:r2(u(0,.7))};}
  if(st==='corriente'&&si(.3))ro.piel={...ro.piel,pecas:r2(u(.1,.5))};
  // Etiquetas de rostro.
  if(T.has('pecas'))ro.piel={...ro.piel,pecas:r2(u(.45,.85))};if(T.has('lunar'))ro.piel={...ro.piel,lunares:[...(ro.piel.lunares??[]),{sitio:uno(['belleza','mejilla','menton','labio'])}]};
  if(T.has('cicatriz'))ro.cicatrices=[...(ro.cicatrices??[]),{sitio:uno(['ceja','mejilla','labio','frente'])}];if(T.has('orejas'))ro.orejas={...ro.orejas,separacion:r2(u(.6,1))};if(T.has('dientes'))ro.dientes={...ro.dientes,salientes:r2(u(.5,.9))};
  // Vello facial: solo adultos, casi siempre hombres; el estilo elige la forma.
  const quiereBarba=T.has('barba')||(!fem&&adulto&&si(st==='intimidante'?.7:st==='elegante'?.35:st==='comico'?.35:.45)),quiereBigote=T.has('bigote')||(!fem&&adulto&&si(.25));
  // El vello de la cara suele ser algo más oscuro que el pelo claro (si no, sobre piel clara parece una máscara).
  const oscurece=c=>'#'+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)*.62).toString(16).padStart(2,'0')).join('');
  if((quiereBarba||quiereBigote)&&adulto){ro.vello={color:canas>.6?'#b8b4b0':mel===0?oscurece(colorPelo):colorPelo,densidad:r2(u(.75,1))};
    if(quiereBarba)ro.vello.barba=st==='elegante'?uno(['candado','vandyke','perilla','sombra']):st==='intimidante'?uno(['completa','candado','sombra','chivo']):st==='comico'?uno(['larga','collar','chivo','patillas']):uno(['sombra','completa','candado','sombra']);
    if(quiereBigote)ro.vello.bigote=st==='comico'?uno(['morsa','manubrio','herradura']):st==='elegante'?uno(['lapiz','clasico','chevron']):uno(['clasico','cepillo','chevron','herradura']);}
  if(joven&&E<16&&si(.25))ro.dientes={...ro.dientes,brackets:true};

  // ---- Cabello ----
  let ca={color:colorPelo,canas:r2(canas),semilla:Math.floor(R()*9999),volumen:r2(u(.2,.55)),densidad:r2(u(.45,.8))};
  const tex=T.has('afro')?'afro':T.has('rizado')?'rizado':T.has('ondulado')?'ondulado':mel===2?uno(['rizado','afro','liso','rizado']):uno(['liso','liso','ondulado','rizado']);ca.textura=tex;if(tex!=='liso')ca.onda=r2(u(.4,.9));
  if(fem)ca.largo=r2(T.has('corto')?u(.1,.3):uno([u(.45,.8),u(.7,1.4),u(.25,.5)]));else ca.largo=r2(T.has('largo')?u(.6,1.2):uno([u(.05,.14),u(.1,.2),u(.15,.3)]));
  if(T.has('largo'))ca.largo=r2(Math.max(ca.largo,u(.7,1.3)));if(T.has('corto'))ca.largo=r2(Math.min(ca.largo,u(.06,.14)));
  ca.raya=uno(['ninguna','izquierda','derecha','centro']);if(!fem&&ca.largo<.2)ca.direccion=st==='comico'?uno(['arriba','adelante']):uno(['atras','lado','atras']);
  if(st==='elegante'){ca.desorden=r2(u(0,.08));if(fem&&ca.largo>.45&&si(.6))ca.recogido=uno(['moño','moño-bajo','coleta']);if(!fem)ca.raya=uno(['izquierda','derecha']);}
  if(st==='desagradable'){ca.desorden=r2(u(.45,.85));ca.densidad=r2(u(.25,.45));}
  if(st==='intimidante'&&!fem){ca.largo=r2(uno([u(0,.05),u(.05,.1),ca.largo]));ca.lados=r2(u(0,.4));ca.degradado=r2(u(.3,.8));}
  if(st==='comico'){ca.volumen=r2(u(.5,.9));ca.desorden=r2(u(.3,.7));}
  if(st==='hermoso'&&fem)ca.volumen=r2(u(.35,.6));
  if(fem&&ca.largo>.3&&si(.35))ca.flequillo=uno(['recto','lateral','cortina','mechones']);if(!fem&&ca.largo<.3&&si(.2))ca.flequillo='corto';
  if(!fem&&adulto&&E>30){const p=clamp01((E-30)/45);if(si(.55*p+.1))ca.entradas=r2(u(.2,.9)*p+.1);if(si(.35*p))ca.coronilla=r2(u(.3,.9)*p);if(E>55&&si(.35))ca.linea='alta';}
  if(T.has('flequillo'))ca.flequillo=fem?uno(['recto','lateral','cortina']):'corto';if(T.has('rapado')){ca.lados=0;ca.degradado=r2(u(.3,.9));}
  if(T.has('coleta')||T.has('moño')||T.has('trenza')){ca.largo=r2(Math.max(ca.largo,.6));ca.recogido=T.has('coleta')?'coleta':T.has('moño')?'moño':'trenza';}
  if(ca.recogido&&ca.largo<.45)ca.largo=.6;
  if(T.has('calvo')){ca={...ca,largo:r2(u(0,.06)),coronilla:r2(u(.7,1)),entradas:1,linea:'alta',lados:.6};}
  if(si(.25)&&adulto&&tex!=='afro'&&mel<2&&st!=='elegante')ca.puntas=null;
  if(st==='comico'&&si(.3))ca.mechas=uno(['#3a7ad8','#d83a8a','#3ad88a']);

  // ---- Cuerpo y ropa ----
  // Silueta: elegida por el estilo (o pedida), con su propio sorteo para no mover el resto del personaje. Los niños no la
  // llevan; a partir de los 65 a veces se monta sobre el cuerpo mayor, más suave.
  const R2=azar(semilla*31+7),u2=(a,b)=>a+(b-a)*R2(),uno2=L=>L[Math.floor(R2()*L.length)%L.length];
  if(silueta!==undefined&&!SILUETAS[S].includes(silueta))throw new RangeError(`generador: no existe la silueta «${silueta}» para ${S}; hay ${SILUETAS[S].join(', ')}`);
  const sil=E<14?null:silueta??uno2(SIL_POR_ESTILO[S][st]),SP=sil?SIL[sil]:null;
  const cuerpo=!SP?(joven&&E<14?'infantil':fem?'femenino':'delgado'):E>=65&&R2()<.5?'mayor':SP.cuerpo;
  // Estatura y cabezas dentro de lo que admite cada cuerpo.
  const B=CUERPOS[cuerpo],tl=B.talla??[1.35,1.95],cb=B.cabezas??RANGOS.cabezas,dentro=(v,[a,b])=>r2(Math.min(b,Math.max(a,v)));
  const estatura=dentro((cuerpo==='infantil'?u(1.45,1.62):fem?u(1.55,1.74):u(1.66,1.88))+(SP?.alta??0),tl),cabezas=dentro(cuerpo==='infantil'?u(5.6,6.2):st==='comico'?u(4.6,5.8):SP?u2(...SP.cabezas):u(6.3,7.3),cb);
  const anat={cuello:r2(fem?u(.80,.92):u(.95,1.15))},prop={};if(SP){for(const [k,v] of Object.entries(SP.an))anat[k]=r2(u2(...v));for(const [k,v] of Object.entries(SP.prop))prop[k]=r2(u2(...v));}
  const tipo=uno(ROPA_POR_ESTILO[st].filter(t=>fem||(t!=='vestido'&&t!=='blusa'))),col=uno(COLORES_ROPA);
  const ropa={tipo,color:col,camisa:uno(['#efe7d6','#f4f1ea','#d8e0ea']),detalle:'#efe7d6',pantalon:uno(['#2d3142','#3a3a44','#4a5568','#5a4a3a']),...(tipo==='vestido'&&{falda:{largo:r2(u(.5,.7))}})};
  const acc=[];if(T.has('gafas')||(st==='elegante'&&si(.3))||(mayor&&si(.4)))acc.push({tipo:'gafas',color:uno(['#2d3142','#7a4a2a','#b08a50'])});if(T.has('pendientes')||(fem&&si(.35)))acc.push({tipo:'pendientes'});
  const ficha={nombre:nombre??`${st} ${S==='femenino'?'f':'m'} ${E}`,cuerpo,estatura,cabezas,cabeza:'volumen',sombreado:'suave',piel,anatomia:anat,...(Object.keys(prop).length&&{proporciones:prop}),...(SP?.complexion&&{complexion:r2(u2(...SP.complexion))}),...(sil&&{silueta:sil}),
    ropa,cabello:ca,rostro:ro,...(acc.length&&{accesorios:acc})};
  // Lo pedido explícitamente se impone a lo sorteado.
  const ficha2=fundir(ficha,rasgos);
  resolverCabello(ficha2.cabello);validarRostro(ficha2.rostro);
  return ficha2;
}
const clamp01=v=>v<0?0:v>1?1:v;
function fundir(a,b){if(!b||typeof b!=='object'||Array.isArray(b))return b===undefined?a:b;const o={...a};for(const [k,v] of Object.entries(b))o[k]=v&&typeof v==='object'&&!Array.isArray(v)&&a?.[k]&&typeof a[k]==='object'?fundir(a[k],v):v;return o;}
