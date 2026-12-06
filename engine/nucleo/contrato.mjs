// Contrato de rig: proporciones, topología y límites. No conoce identidades ni
// recursos. Una especificación incompleta toma valores derivados de su propia
// estatura; una contradictoria falla con un mensaje que nombra el campo.
import {clamp} from './vec.mjs';
export const VERSION_CONTRATO=1;
const G=Math.PI/180;
export class ErrorContrato extends Error{constructor(campo,msg){super(`Rig no válido en «${campo}»: ${msg}`);this.campo=campo;this.name='ErrorContrato';}}
const num=(x,c,a=-Infinity,b=Infinity)=>{
  if(!Number.isFinite(x))throw new ErrorContrato(c,'se esperaba un número finito');
  if(x<a||x>b)throw new ErrorContrato(c,`${x} está fuera de [${a}, ${b}]`);return x;
};
// Rangos articulares estilizados, en grados. Cada rig puede estrecharlos o ampliarlos.
export const LIMITES=Object.freeze({
  codo:[4,148],rodilla:[3,150],muneca:[80,40],tobillo:[-45,42],
  hombroAtras:52,hombroArriba:172,hombroCruce:58,
  caderaFlexion:[-22,128],caderaAbre:52,
  claviculaSube:24,claviculaAdelanta:20,
  columnaFlexion:[-24,88],columnaLado:32,columnaGiro:46,
  cuelloFlexion:[-34,42],cuelloGiro:68,cuelloLado:26,
  vista:180 // giro máximo de la cara respecto a la cámara: lo baja quien solo tiene dibujo frontal
});
const AL_VALIDAR={codo:2,rodilla:2,muneca:2,tobillo:2,caderaFlexion:2,columnaFlexion:2,cuelloFlexion:2};
/** Volúmenes que no son huesos: el contrato los valida y el tronco, la piel y las colisiones los usan igual. 0 o 1 no cambian nada. */
// Ronda 6: hombros (caída, trapecios, deltoides, clavículas), caja torácica, talle, pelvis, vientre, brazos y cuello largo.
// El valor neutro de cada rasgo no cambia nada: los cuerpos de antes salen idénticos.
export const ANATOMIA=Object.freeze({busto:[0,1],gluteos:[0,1],pectorales:[0,1],musculo:[0,1],muslos:[.8,1.3],pantorrillas:[.8,1.3],cuello:[.7,1.3],
  caidaHombros:[-1,1],trapecios:[0,2],deltoides:[.5,1.6],claviculas:[0,1],torax:[.8,1.25],talle:[-1,1],pelvis:[.8,1.3],vientre:[0,1],brazos:[.7,1.3],cuelloLargo:[.6,1.8]});
export const ANATOMIA_NEUTRA=Object.freeze({busto:0,gluteos:0,pectorales:0,musculo:0,muslos:1,pantorrillas:1,cuello:1,
  caidaHombros:0,trapecios:1,deltoides:1,claviculas:0,torax:1,talle:0,pelvis:1,vientre:0,brazos:1,cuelloLargo:1});
// Fracciones de la estatura. `cabeza+cuello+torso+pierna` debe sumar 1.
const PROP={cabeza:.25,cuello:.02,torso:.31,pierna:.42,brazo:.33,mano:.085};

export function crearRig(spec){
  if(!spec||typeof spec!=='object')throw new ErrorContrato('rig','falta la especificación');
  if(typeof spec.id!=='string'||!/^[a-z0-9][a-z0-9-]*$/.test(spec.id))throw new ErrorContrato('id','usa minúsculas, números y guiones');
  if((spec.version??VERSION_CONTRATO)!==VERSION_CONTRATO)throw new ErrorContrato('version',`solo se admite la ${VERSION_CONTRATO}`);
  const H=num(spec.estatura,'estatura',.3,4);
  const p={...PROP,...spec.proporciones};
  for(const k of Object.keys(p)){
    if(!(k in PROP))throw new ErrorContrato('proporciones.'+k,'proporción desconocida');
    num(p[k],'proporciones.'+k,.005,.8);
  }
  const suma=p.cabeza+p.cuello+p.torso+p.pierna;
  if(Math.abs(suma-1)>.015)throw new ErrorContrato('proporciones',`cabeza+cuello+torso+pierna suma ${suma.toFixed(3)}, no 1`);
  // Topología: la ausencia de una extremidad es válida; un cuadrúpedo no está soportado.
  const top={brazos:['izq','der'],piernas:['izq','der'],...spec.topologia};
  for(const k of ['brazos','piernas'])if(!Array.isArray(top[k])||new Set(top[k]).size!==top[k].length||top[k].some(x=>x!=='izq'&&x!=='der'))
    throw new ErrorContrato('topologia.'+k,"se admite una lista sin repetir de 'izq' y 'der'");
  if(top.piernas.length!==2)throw new ErrorContrato('topologia.piernas','este núcleo equilibra rigs bípedos; hacen falta dos piernas');

  const lim={};
  const bruto={...LIMITES,...spec.limites};
  for(const [k,v] of Object.entries(bruto)){
    if(!(k in LIMITES))throw new ErrorContrato('limites.'+k,'límite desconocido');
    if(AL_VALIDAR[k]){
      if(!Array.isArray(v)||v.length!==2)throw new ErrorContrato('limites.'+k,'requiere [mínimo, máximo]');
      v.forEach(x=>num(x,'limites.'+k,-180,180));
      if(k!=='muneca'&&v[0]>=v[1])throw new ErrorContrato('limites.'+k,'el mínimo debe ser menor que el máximo');
      if((k==='codo'||k==='rodilla')&&v[0]<0)throw new ErrorContrato('limites.'+k,'flexión debe estar entre 0 y 180 grados');
      lim[k]=v.map(x=>x*G);
    }else lim[k]=num(v,'limites.'+k,0,180)*G;
  }
  const L={cabeza:p.cabeza*H,cuello:p.cuello*H,torso:p.torso*H,pierna:p.pierna*H,brazo:p.brazo*H,mano:p.mano*H};
  const c=spec.cuerpo??{},def=(k,v,a=.002,b=2)=>num(c[k]??v,'cuerpo.'+k,a,b);
  const hombros=def('hombros',H*.235),caderas=def('caderas',H*.105);
  // Radios: [lateral, delante, detrás].
  const tri=(k,v)=>{const x=c[k]??v;if(!Array.isArray(x)||x.length!==3)throw new ErrorContrato('cuerpo.'+k,'requiere [lateral, delante, detrás]');return x.map(n=>num(n,'cuerpo.'+k,.01,1));};
  const pecho=tri('pecho',[hombros*.44,H*.082,H*.078]),cintura=tri('cintura',[H*.088,H*.08,H*.066]),pelvis=tri('pelvis',[caderas*.5+H*.058,H*.076,H*.084]);
  const rad=(k,v)=>{const x=c[k]??v;if(!Array.isArray(x)||x.length!==3)throw new ErrorContrato('cuerpo.'+k,'requiere tres radios');return x.map(n=>num(n,'cuerpo.'+k,.004,.6));};
  const brazoR=rad('brazo',[H*.036,H*.03,H*.023]),piernaR=rad('pierna',[H*.056,H*.041,H*.03]);
  const pie=rad('pie',[H*.145,H*.034,H*.044]);// largo, semiancho, alto del tobillo
  const reparto=k=>{const v=num(c[k]??.5,'cuerpo.'+k,0,1);if(v===0||v===1)throw new ErrorContrato('cuerpo.'+k,'ambos huesos deben tener largo positivo');return v;};
  if(pie[2]>=L.pierna)throw new ErrorContrato('cuerpo.pie','el tobillo debe quedar por debajo de la cadera');
  const humero=L.brazo*(c.repartoBrazo===undefined?.52:reparto('repartoBrazo')),muslo=(L.pierna-pie[2])*reparto('repartoPierna');
  const R={
    id:spec.id,nombre:spec.nombre??spec.id,version:VERSION_CONTRATO,estatura:H,topologia:top,limites:lim,
    largo:{...L,humero,antebrazo:L.brazo-humero,muslo,tibia:L.pierna-pie[2]-muslo,
      espina:[L.torso*.20,L.torso*.33,L.torso*.47]},
    cuerpo:{hombros,caderas,pecho,cintura,pelvis,brazo:brazoR,pierna:piernaR,pie,
      cabeza:(c.cabeza??[L.cabeza*.42,L.cabeza*.5,L.cabeza*.43]).map((n,i)=>num(n,'cuerpo.cabeza',.02,1)),
      hombroAlto:def('hombroAlto',.715,.5,1)},
    postura:{flexion:num(spec.postura?.flexion??4,'postura.flexion',-180,180)*G,codos:num(spec.postura?.codos??14,'postura.codos',0,180)*G,apertura:num(spec.postura?.apertura??1,'postura.apertura',0,10),...spec.postura&&{lado:num(spec.postura.lado??0,'postura.lado',-180,180)}},
    aspecto:spec.aspecto??{},
    anatomia:Object.freeze(Object.fromEntries(Object.entries(ANATOMIA_NEUTRA).map(([k,v])=>{const x=spec.anatomia?.[k]??v;return [k,num(x,'anatomia.'+k,...ANATOMIA[k])];})))
  };
  for(const k of Object.keys(spec.anatomia??{}))if(!(k in ANATOMIA))throw new ErrorContrato('anatomia.'+k,'campo de anatomía desconocido');
  // Masa por volumen del propio rig: una cabeza caricaturesca pesa menos por litro.
  const cono=(a,b,l)=>Math.PI*l*(a*a+a*b+b*b)/3,elip=(r,l)=>Math.PI*r[0]*(r[1]+r[2])/2*l;
  const [e0,e1,e2]=R.largo.espina,C=R.cuerpo,V={
    pelvis:elip(pelvis,e0+L.torso*.10),lumbar:(elip(cintura,e1)+elip(pelvis,e1))/2,torax:(elip(cintura,e2)+elip(pecho,e2)*1.4)/2.4,
    cabeza:4/3*Math.PI*C.cabeza[0]*C.cabeza[1]*C.cabeza[2]*def('densidadCabeza',.42,.02,1),
    humero:cono(brazoR[0],brazoR[1],humero),antebrazo:cono(brazoR[1],brazoR[2],R.largo.antebrazo),mano:(L.mano*.5)**3*1.1,
    muslo:cono(piernaR[0],piernaR[1],muslo),tibia:cono(piernaR[1],piernaR[2],R.largo.tibia),pie:pie[0]*pie[1]*2*pie[2]*.6};
  const total=V.pelvis+V.lumbar+V.torax+V.cabeza+top.brazos.length*(V.humero+V.antebrazo+V.mano)+2*(V.muslo+V.tibia+V.pie);
  const masa=num(spec.masa??total*1010,'masa',1,600);
  R.masa=masa;R.masas=Object.fromEntries(Object.entries(V).map(([k,v])=>[k,v/total*masa]));
  // Carga cómoda en kilos: sirve para dosificar esfuerzo, no para impedir una acción. `vigor` la da como fracción del propio peso.
  R.fuerza=num(spec.fuerza??masa*num(spec.vigor??.42,'vigor',.1,1.2),'fuerza',.2,600);
  R.alcanceBrazo=R.largo.humero+R.largo.antebrazo;
  // Altura de la línea de caderas al estar de pie, con la rodilla apenas desbloqueada.
  R.alturaPie=pie[2]+(R.largo.muslo+R.largo.tibia)*.9965;
  return Object.freeze(R);
}
/** Esfuerzo 0..1 de mover una masa con este rig. Saturación suave, sin umbrales. */
export const esfuerzoDe=(rig,kg)=>clamp(1-Math.exp(-1.35*Math.max(0,kg)/rig.fuerza));
