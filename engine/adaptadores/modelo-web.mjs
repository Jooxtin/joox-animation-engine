// Personaje por configuración en el navegador.
import {laminasModelo,armarModelo} from './modelo.mjs';
import {texturaSvg} from './textura-web.mjs';
const hechos=new Map();
/** Un mismo personaje en varios paneles se dibuja una sola vez. */
export function cargarModelo(id,m){const k=id+JSON.stringify(m);if(!hechos.has(k))hechos.set(k,armar(id,m));return hechos.get(k);}
async function armar(id,m){
  return armarModelo(id,m,Object.fromEntries(await Promise.all(Object.entries(laminasModelo(m)).map(async([k,s])=>[k,await texturaSvg(s)]))));
}
