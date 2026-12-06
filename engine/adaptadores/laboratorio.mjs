// Rig por huesos del Character Rig Lab (Vera y derivados) → contrato universal.
// Lee longitudes, pivotes y límites de flexión; no usa sus poses ni su arte.
import {crearRig,ErrorContrato} from '../nucleo/contrato.mjs';
const G=180/Math.PI;
export function rigDesdeLaboratorio(r,{estatura=1.66,cabezaPorHueso=1.95,pie=.07,...extra}={}){
  const h=id=>r.bones?.find(b=>b.id===id)??(()=>{throw new ErrorContrato('bones',`falta el hueso «${id}»`);})();
  const th=h('leftThigh'),sh=h('leftShin'),up=h('leftUpper'),fo=h('leftFore'),to=h('torso'),he=h('head'),pierna=(th.length+sh.length)*(1+pie),torso=to.length*1.04,cabeza=he.length*cabezaPorHueso,S=pierna+torso+cabeza,k=estatura/S;
  const hom=Math.max(Math.abs(h('leftUpper').pivot[1])*2*k*1.25,estatura*.19),cad=Math.abs(th.pivot[0])*2*k;
  const codo=[Math.abs(fo.limits[1]),Math.abs(fo.limits[0])].map(x=>x*G),rod=sh.limits.map(x=>x*G);
  return crearRig({id:r.id,nombre:extra.nombre??r.id,estatura,proporciones:{cabeza:cabeza/S-.012,cuello:.012,torso:torso/S,pierna:pierna/S,brazo:(up.length+fo.length)/S,mano:.085},
    cuerpo:{hombros:hom,caderas:cad,
      // Las figuras editoriales de este laboratorio son delgadas; el contrato por defecto las engrosaría.
      pecho:[hom*.40,hom*.315,hom*.285],cintura:[hom*.335,hom*.275,hom*.25],pelvis:[cad*.55+hom*.23,hom*.33,hom*.36],repartoBrazo:up.length/(up.length+fo.length),repartoPierna:th.length/(th.length+sh.length)},
    limites:{codo:[Math.max(3,codo[0]),Math.min(150,codo[1])],rodilla:[Math.max(2,rod[0]),Math.min(150,rod[1])]},aspecto:extra.aspecto});
}
