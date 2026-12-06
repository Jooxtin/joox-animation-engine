// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import {crearRig,sampleCamera} from '../index.mjs';

const acting=(id,nombre,estatura,shirt,pants,skin,extra={})=>({
  id,nombre,estatura,...extra,aspecto:{
    colores:{piel:skin,camisa:shirt,pantalon:pants,zapato:'#27263d',suela:'#e0ceac',pelo:'#302838',iris:'#54453b'},
    ropa:{manga:.73,pantalon:.96},pelo:{tipo:'corto',frente:.54,lado:.08,nuca:-.43,volumen:.055}
  }
});
const make=(rigSpecs,actors,objects,actions)=>({
  actores:Object.fromEntries(Object.entries(actors).map(([id,a])=>[id,{...a,rig:crearRig(rigSpecs[id])}])),
  objetos:objects,acciones:actions
});
function lens(keys,tracking=.58){
  return (t,state,base)=>sampleCamera(t,{keys},{width:base.W,height:base.H,cx:base.W/2,cy:base.H/2},(id)=>{
    const actor=state.actores[id],prop=state.objetos[id];
    const p=actor?[actor.P.cabeza.centro[0],actor.P.cabeza.centro[1]*.58,actor.P.cabeza.centro[2]]:prop?.p;
    if(!p)return null;
    const [x,y]=base.escenario(p);
    return [base.W/2+(x-base.W/2)*tracking,base.H/2+(y-base.H/2)*tracking];
  });
}
const option=(escala,light,altura=.92)=>({W:720,H:420,ss:1,escala,centro:[0,altura,0],picado:.16,luz:light});
const key=(time,zoom,target,rotation=0)=>({time,zoom,target,rotation,ease:'smoother',lag:0});

function transit(){
  const rigSpecs={vale:acting('vale','Vale',1.71,'#d9984a','#373a5e','#b9795f')};
  return {
    rigSpecs,scene:make(rigSpecs,{vale:{en:[-1.18,.1],mira:1.1}},
      {beacon:{tipo:'caja',medidas:[.30,.62,.27],en:[1.35,-.54],color:'#2b7c85',color2:'#b8f2d9',fijo:true}},
      [{actor:'vale',hace:'ir',a:[.12,.16]},{actor:'vale',hace:'senalar',a:'beacon',segundos:.54},
       {actor:'vale',hace:'girar',hacia:.13},{actor:'vale',hace:'saludar',a:'camara',segundos:.64},{actor:'vale',hace:'esperar',segundos:.35}]),
    camera:lens([key(0,.99),key(1.9,1.08),key(3.1,1.16,'vale',-.012),key(5.5,1.05,'vale'),key(7.2,.99)]),
    view:option(170,[-.38,.86,.34]),
    background:'linear-gradient(148deg,#243443,#527083 51%,#344056)',
    decorado:{fondo:-1.55,pared:['#486272','#799397'],suelo:['#5b6974','#354051'],ventana:[-.8,1.16,.88,.89],
      cielo:['#abc9eb','#f6d6a1'],friso:'#49748744',listones:'#536c79',zocalo:'#394e59',cuadros:[[1.15,1.28,.43,.51,'#658da9']]}
  };
}

function relay(){
  const rigSpecs={
    mira:acting('mira','Mira',1.7,'#637a57','#504061','#ad7359',{proporciones:{cabeza:.23,cuello:.022,torso:.295,pierna:.453,brazo:.357}}),
    fen:acting('fen','Fen',1.59,'#b25e54','#454d70','#d4a384',{proporciones:{cabeza:.272,cuello:.016,torso:.34,pierna:.372,brazo:.349}})
  };
  return {
    rigSpecs,scene:make(rigSpecs,{mira:{en:[-.80,0],mira:.93},fen:{en:[.75,0],mira:-.50}},
      {bench:{tipo:'mesa',medidas:[.70,.56,.46],en:[1.20,1],fijo:true,color:'#64526f',color2:'#9c7792'},
        case:{tipo:'caja',medidas:[.32,.22,.25],en:[-.18,.23],masa:1,color:'#e5b956',color2:'#5d4043'}},
      [{actor:'mira',hace:'levantar',que:'case'},{actor:'mira',hace:'entregar',que:'case',a:'fen'},
       {actor:'fen',hace:'dejar',que:'case',sobre:'bench'},{actor:'fen',hace:'esperar',segundos:.4}]),
    camera:lens([key(0,1),key(2.1,1.1),key(4.3,1.14),key(7.4,1.14,'fen'),key(10.1,1.07,'case'),key(11.4,1.0)]),
    view:option(141,[-.65,.67,.34],.89),background:'linear-gradient(160deg,#4e314b,#a77467 55%,#524257)',
    decorado:{fondo:-1.48,pared:['#a16b66','#d29a7b'],suelo:['#996d68','#5a455e'],ventana:null,friso:'#83586066',
      listones:'#825667',zocalo:'#714b62',lamparas:[[-1.17,2.13,-1.35],[1.04,2.0,-1.34]],
      cuadros:[[-.12,1.19,.50,.56,'#887aa3']]}
  };
}

function silhouettes(){
  const rigSpecs={
    arden:acting('arden','Arden',1.81,'#3d8192','#3c4164','#a77464',{
      proporciones:{cabeza:.22,cuello:.025,torso:.29,pierna:.465,brazo:.356},
      anatomia:{torax:1.19,deltoides:1.26,musculo:.47,claviculas:.6,cuelloLargo:1.15}}),
    sol:acting('sol','Sol',1.46,'#b37b69','#424f78','#dfb084',{
      proporciones:{cabeza:.267,cuello:.018,torso:.335,pierna:.38,brazo:.332},
      anatomia:{pelvis:1.18,muslos:1.14,pantorrillas:1.08,caidaHombros:.18,talle:.2}})
  };
  return {
    rigSpecs,scene:make(rigSpecs,{arden:{en:[-.71,-.1],mira:-.42},sol:{en:[.71,.12],mira:.43}},
      {seat:{tipo:'asiento',medidas:[.51,.30,.45],en:[1.15,-.44],giro:.42,fijo:true,
        color:'#324b70',color2:'#6c83aa'}},
      [{actor:'arden',hace:'girar',hacia:.38},{actor:'arden',hace:'saludar',a:'camara',segundos:.45},
       {actor:'sol',hace:'sentarse',en:'seat'},{actor:'sol',hace:'esperar',segundos:.7},{actor:'sol',hace:'pararse'}]),
    camera:lens([key(0,.98),key(1.65,1.10,'arden',-.014),key(2.65,.97),key(4.2,1.12,'sol',.014),key(5.85,1)]),
    view:option(149,[.56,.73,.37]),background:'linear-gradient(140deg,#222138,#454865 55%,#242945)',
    decorado:{fondo:-1.45,pared:['#535776','#87819b'],suelo:['#575970','#2e3654'],ventana:[-1.32,1.3,.74,1.1],cielo:['#6588af','#d3c5ca'],
      friso:'#47496855',listones:'#4e5776',zocalo:'#3b405f',lamparas:[[1.68,2.13,-1.28]],
      cuadros:[[.12,1.24,.47,.78,'#b1849d'],[.67,1.46,.25,.39,'#95a9bf']]}
  };
}

export const DEMO_PRESETS=Object.freeze([
  Object.freeze({id:'transit',title:'Transit Beacon',description:'Track a stride, a point and a wave across a slate-blue concourse.',create:transit}),
  Object.freeze({id:'relay',title:'Signal Relay',description:'Follow a golden field case from a floor pickup through a two-person transfer to a supported tabletop placement.',create:relay}),
  Object.freeze({id:'silhouettes',title:'Silhouette Study',description:'Compare two differently proportioned rigs, then follow a sit-and-rise under split studio light.',create:silhouettes})
]);
