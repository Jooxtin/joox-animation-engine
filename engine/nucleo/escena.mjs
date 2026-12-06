// Une plan, piel y raster. No guarda estado entre fotogramas: pintar(t) depende solo de t.
import {Malla,Raster,crearVista} from './raster.mjs';
import {vestir,figura} from './piel.mjs';
import {vestirObjeto,pintarObjeto} from './objetos.mjs';
export function crearPintor(plan,{W=1080,H=810,ss=2,escala=330,centro=[0,.8,0],picado=.14,luz=[-.45,.74,.50],trazo=.0085,camara=null,estilo={}}={}){
  const mats=[null],M=new Malla(),R=new Raster(W,H,ss),ropa={},cosas={};
  for(const a of Object.values(plan.actores))ropa[a.id]=vestir(mats,a.rig,a.n);
  Object.values(plan.objetos).forEach((o,i)=>{cosas[o.id]=vestirObjeto(mats,o,i);});
  const l=Math.hypot(...luz),L=luz.map(x=>x/l),base=crearVista({W,H,ss,escala,centro,picado});
  return {mats,R,base,pintar(t,op={}){
    const s=plan.en(t),cam=op.camara??camara?.(t,s,base),V=cam?crearVista({W,H,ss,escala,centro,picado,camara:cam}):base;
    M.limpiar();
    for(const [id,a] of Object.entries(s.actores))figura(M,a.P,ropa[id],mats,{nombre:a.nombre,cambio:a.cambio,expresion:a.expresion,habla:a.habla,risa:a.risa,mirada:a.mirada,manos:a.manos,suavidad:Math.max(.006,.75/(V.pxPorMetro*ss*a.P.rig.cuerpo.cabeza[1]))});
    for(const [id,p] of Object.entries(s.objetos))pintarObjeto(M,plan.objetos[id],p,cosas[id]);
    R.empezar();R.dibujar(M,V,L,mats);
    const rgba=R.resolver(V,mats,{trazo,...estilo});return {rgba,piso:R.piso,estado:s,vista:V};
  }};
}
