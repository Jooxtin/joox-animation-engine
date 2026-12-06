// De láminas a cabeza 2.5D: malla, orejas, pelo de atrás, ojos y boca. Sirve igual para el elenco
// aprobado y para un modelo hecho por configuración: solo cambia de dónde salen las láminas.
import {medir,inflar,franja,bisagras} from '../nucleo/arte.mjs';
import {prepararBoca,estiloHabla} from '../nucleo/boca.mjs';
import {prepararOjo} from '../nucleo/ojos.mjs';
// `propia`: un pelo muy oscuro se confundiría con la tinta si no se toma su propio color.
const pelo=(t,{z,hondo,sigue,propia})=>{const malla=inflar(t,{hondo});malla.P=c=>(x,y,h)=>[x-c[0],y-c[1],h+z];return {malla,textura:t,franja:franja(t,propia?t:null),sigue};};
/**
 * arte: {craneo, orejas, pelo, trasero?} y `caras` como texturas {W,H,d} del mismo lienzo, y `rasgos` con el trazo de
 * ojos y boca de cada expresión. px: metros por píxel. centro: píxel sobre el que gira la cabeza.
 */
export function cabezaDibujada(arte,{px,centro,nuca=.62,corona,malla:opciones,trasero}){
  const Q=medir(arte.craneo),O=medir(arte.orejas),de=f=>Object.fromEntries(Object.entries(arte.rasgos).map(([e,r])=>[e,f(r)])),bocas=de(r=>prepararBoca(r.boca)),malla=inflar(Q,opciones),b=bocas.neutral,x=(b.x0+b.x1)/2;
  // Dónde están los labios en ese cráneo: ahí llega la taza.
  const cerca=malla.V.reduce((m,v)=>{const d=Math.hypot(v[0]-x,v[1]-b.media);return d<m.d?{d,z:v[2]}:m;},{d:1e9,z:0});
  return {malla,labios:[(x-centro[0])*px,(centro[1]-b.media)*px,cerca.z*px],craneo:Q,franja:franja(Q,arte.pelo),orejas:{textura:O,franja:franja(O),malla:bisagras(inflar(O,{paso:5,hondo:.09,lisa:7,filo:6}),Q)},
    caras:arte.caras,bocas,ojos:de(r=>r.ojos.map(prepararOjo)),habla:estiloHabla(bocas,Q.caja[2]-Q.caja[0]),px,trasero:arte.trasero&&pelo(medir(arte.trasero),trasero),centro,nuca,corona};
}
/** Un dibujo frontal solo cuenta una vista: el cuello se limita a lo que esa lámina sostiene. */
export const LIMITES_FRONTAL=Object.freeze({cuelloFlexion:[-12,6],cuelloGiro:44,cuelloLado:14,vista:32});
