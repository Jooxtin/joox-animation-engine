// Instrucciones escritas → acciones validadas. Gramática cerrada en español, sin
// IA y sin adivinar: lo que no se reconoce o admite dos lecturas se devuelve como
// error con su línea y las opciones. Nada se ignora en silencio.
import {EXPRESIONES} from './piel.mjs';
export class ErrorGuion extends Error{constructor(errores){super(errores.map(e=>`Línea ${e.linea}: ${e.mensaje}`).join('\n'));this.name='ErrorGuion';this.errores=errores;}}
export const llano=s=>s.toLowerCase().replace(/ñ/g,'\u0001').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\u0001/g,'ñ');
const VERBOS=[
  [/^(cambia|pasa)\b(?=.*\b(de mano|a la otra mano)$)/,'cambiarMano'],
  [/^(gira|vuelve) el torso\b/,'volverse'],[/^(reacciona)\b/,'reaccionar'],[/^(asiente)\b/,'asentir'],[/^(niega)( con la cabeza)?\b/,'negar'],[/^(señala)\b/,'senalar'],[/^(saluda)\b/,'saludar'],
  [/^se (sienta)\b/,'sentarse'],[/^se (levanta|pone de pie|incorpora)\b/,'pararse'],[/^se (gira|vuelve|voltea)\b/,'girar'],[/^se (acerca)\b/,'acercarse'],
  [/^(intenta|trata de) (levantar|alcanzar|coger|agarrar|tomar)\b/,'intentar'],
  [/^se (inclina)\b/,'inclinarse'],[/^se (endereza)\b/,'enderezarse'],[/^(se rie|rie)\b/,'reir'],[/^(apoya las manos)\b/,'apoyar'],[/^(muestra|enseña)\b/,'mostrar'],
  [/^(levanta|alza|recoge|agarra|toma|coge)\b/,'levantar'],[/^(deja|apoya|coloca|pone)\b/,'dejar'],[/^(empuja)\b/,'empujar'],[/^(arrastra|jala|tira de)\b/,'arrastrar'],
  [/^(bebe|sorbe)\b/,'beber'],[/^(usa|consulta)\b/,'usar'],[/^(le )?(entrega|da|pasa)\b/,'entregar'],[/^(mira)\b/,'mirar'],[/^(espera)\b/,'esperar'],[/^(camina|va)\b/,'acercarse'],
  [/^(sonrie|se alegra)\b/,'=alegria'],[/^(se sorprende)\b/,'=sorpresa'],[/^(se enfada)\b/,'=enfado'],[/^(se entristece)\b/,'=tristeza'],[/^(duda)\b/,'=duda'],[/^(suspira aliviad[oa]|se alivia)\b/,'=alivio']];
const EMOCION={alegria:'alegria',sorpresa:'sorpresa',enfado:'enfado',tristeza:'tristeza',duda:'duda',alivio:'alivio',esfuerzo:'esfuerzo'};
const NUM={medio:.5,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5};
const distancia=(a,b)=>{const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!==b[j-1]));return d[a.length][b.length];};

/** lexico: {actores:{id:[nombres]}, objetos:{id:[nombres]}} */
export function interpretar(texto,lexico){
  const acciones=[],errores=[],act=Object.entries(lexico.actores??{}).map(([id,n])=>[id,[id,...(n??[])].map(llano)]),obj=Object.entries(lexico.objetos??{}).map(([id,n])=>[id,[id,...(n??[])].map(llano)]);
  const falla=(l,codigo,mensaje,opciones)=>{errores.push({linea:l,codigo,mensaje,...(opciones?{opciones}:{})});return null;};
  // Busca la mención más larga al inicio de `r`, con artículo o preposición opcional.
  const menciona=(r,tabla)=>{const s=r.replace(/^(a |al |hacia |hasta |de |del |en |sobre |con |encima de )+/,'').replace(/^(el|la|los|las|su)\b ?/,'');let m=[];
    for(const [id,ns] of tabla)for(const n of ns)if(s===n||s.startsWith(n+' '))m.push([n.length,id,r.length-s.length+n.length]);
    if(!m.length)return null;const L=Math.max(...m.map(x=>x[0]));m=m.filter(x=>x[0]===L);const ids=[...new Set(m.map(x=>x[1]))];return {ids,fin:m[0][2]};};
  const una=(l,r,tabla,que)=>{const m=menciona(r,tabla);if(!m)return falla(l,'referencia-desconocida',r.trim()?`no reconozco ${que} en «${r.trim()}»`:`falta decir ${que}`,tabla.map(x=>x[0]));
    if(m.ids.length>1)return falla(l,'referencia-ambigua',`«${r.trim()}» puede ser ${m.ids.map(x=>`«${x}»`).join(' o ')}; nómbralo por su id`,m.ids);return {id:m.ids[0],resto:r.slice(m.fin).trim()};};
  texto.split(/\r?\n/).forEach((cruda,i)=>{
    const l=i+1,linea=cruda.replace(/#.*$/,'').trim();if(!linea)return;
    let sujeto=null,juntos=false;
    const partes=llano(linea).replace(/[.;!¡]+\s*$/,'').split(/\s*(?:,? y luego |,? luego |,? despues |;\s*|\.\s+|,\s+y |\s+y (?=(?:se|le|sonrie|mira|levanta|deja|empuja|arrastra|entrega|espera|duda|agarra|toma|coge|bebe|usa|muestra|rie|camina|asiente|niega|señala|saluda|reacciona|gira)\b))\s*/).filter(Boolean);
    for(let p of partes){
      const n0=acciones.length;p=p.trim();const mt=p.match(/^(mientras(?: tanto)?|al mismo tiempo),? /);if(mt){juntos=true;p=p.slice(mt[0].length);}
      const a=menciona(p,act);
      if(a){if(a.ids.length>1){falla(l,'referencia-ambigua',`el sujeto de «${p}» es ambiguo`,a.ids);return;}sujeto=a.ids[0];p=p.slice(a.fin).trim();}
      if(sujeto&&new RegExp(`^y (${act.flatMap(x=>x[1]).join('|')})\\b`).test(p)){falla(l,'varios-sujetos',`«${p}» nombra a más de un personaje; escribe una línea para cada uno`);return;}
      if(!sujeto){const q=p.split(' ')[0],verbo=VERBOS.some(([r])=>r.test(p.slice(q.length).trim()));
        if(verbo&&!/^(el|ella|ellos|ellas|este|esta|alguien)$/.test(q)){falla(l,'personaje-desconocido',`no conozco a «${q}»`,act.map(x=>x[0]));return;}
        falla(l,'sin-sujeto',`«${p}» no dice quién actúa`,act.map(x=>x[0]));return;}
      const v=VERBOS.map(([r,h])=>[p.match(r),h]).find(x=>x[0]);
      if(!v){const w=p.split(' ')[0]==='se'?p.split(' ').slice(0,2).join(' '):p.split(' ')[0],cer=['levanta','deja','empuja','arrastra','entrega','mira','espera','se sienta','se levanta','se gira','se acerca','sonríe'].map(x=>[distancia(llano(x),w),x]).sort((x,y)=>x[0]-y[0])[0];
        if(w==='no'){falla(l,'negacion',`«${p}» es una negación; escribe lo que sí hace`);return;}
        falla(l,'verbo-desconocido',`no conozco «${w}»${cer[0]<=2?`; ¿quisiste decir «${cer[1]}»?`:''}`);return;}
      let r=p.slice(v[0][0].length).trim(),hace=v[1];const x={actor:sujeto,origen:{linea:l,texto:cruda.trim()}};
      if(/^(lo|la|los|las|selo|se lo|se la)\b$/.test(r)||/^(lo|la) (levanta|deja|empuja|da)/.test(p)){falla(l,'pronombre',`«${p}» usa un pronombre; nombra el objeto`);return;}
      // «con la mano izquierda»: solo tiene sentido en lo que se toma, se usa o se deja.
      const mn=r.match(/\bcon la mano (izquierda|derecha)\b/);if(mn){if(!['levantar','dejar','beber','usar'].includes(hace)){falla(l,'matiz-no-soportado',`«${mn[0]}» no se aplica a esa acción`);return;}x.mano=mn[1]==='izquierda'?'izq':'der';r=r.replace(mn[0],'').trim();}
      if(hace==='reaccionar'){const m=r.match(/\bcon (sorpresa|susto|alegria|interes|duda)\b/);if(!m){falla(l,'falta-reaccion',`«${cruda.trim()}» no dice cómo; por ejemplo «con sorpresa»`,['sorpresa','susto','alegría','interés','duda']);return;}x.como=m[1];r=r.replace(m[0],'').trim();}
      // Emoción: capa independiente que acompaña a la acción.
      let emo=null;const em=r.match(/\bcon (alegria|sorpresa|enfado|tristeza|duda|alivio|esfuerzo)\b/);if(em){emo=EMOCION[em[1]];r=r.replace(em[0],'').trim();}
      const metros=()=>{const m=r.match(/(\d+(?:[.,]\d+)?|medio|un|uno|dos|tres) ?(m|metros?|cm|centimetros?)\b/);if(!m)return null;r=r.replace(m[0],'').trim();const n=NUM[m[1]]??parseFloat(m[1].replace(',','.'));return /^c/.test(m[2])?n/100:n;};
      const necesita=q=>{const u=una(l,r,q===act?act:obj,q===act?'a qué personaje':'qué objeto');if(u)r=u.resto;return u?.id;};
      if(hace[0]==='='){acciones.push({...x,hace:'expresar',cual:hace.slice(1)});}
      else if(hace==='levantar'||hace==='intentar'){const q=necesita(obj);if(!q)return;acciones.push({...x,hace:'levantar',que:q,...(hace==='intentar'?{siNoAlcanza:'intentar'}:{})});}
      else if(hace==='dejar'){const q=menciona(r,obj);if(q){if(q.ids.length>1){necesita(obj);return;}x.que=q.ids[0];r=r.slice(q.fin).trim();}
        if(/^(en el suelo|en el piso)\b/.test(r)){r=r.replace(/^en el (suelo|piso)/,'').trim();}else if(r){const s=necesita(obj);if(!s)return;x.sobre=s;}acciones.push({...x,hace:'dejar'});}
      else if(hace==='beber'||hace==='usar'){if(r){const q=necesita(obj);if(!q)return;x.que=q;}acciones.push({...x,hace});}
      else if(hace==='cambiarMano'){r=r.replace(/\b(de mano|a la otra mano)$/,'').trim();if(r){const q=necesita(obj);if(!q)return;x.que=q;}acciones.push({...x,hace});}
      else if(hace==='empujar'||hace==='arrastrar'){const d=metros(),q=necesita(obj);if(!q)return;if(d===null){falla(l,'falta-distancia',`«${cruda.trim()}» no dice cuánto; por ejemplo «60 cm»`);return;}acciones.push({...x,hace,que:q,distancia:d});}
      else if(hace==='entregar'){let q=menciona(r,obj);if(!q||q.ids.length>1){necesita(obj);return;}x.que=q.ids[0];r=r.slice(q.fin).trim();const b=necesita(act);if(!b)return;acciones.push({...x,hace,a:b});}
      else if(hace==='reir'){const m=r.match(/^(?:durante )?(\d+(?:[.,]\d+)?) ?(s|segundos?)\b/);if(m)r=r.replace(m[0],'').trim();acciones.push({...x,hace,...(m?{segundos:parseFloat(m[1].replace(',','.'))}:{})});}
      else if(hace==='asentir'||hace==='negar')acciones.push({...x,hace});
      else if(hace==='volverse'&&/^al frente\b/.test(r)){r=r.replace(/^al frente/,'').trim();acciones.push({...x,hace,cuanto:0});}
      else if(['volverse','senalar','saludar','reaccionar'].includes(hace)){const k=hace==='volverse'?'hacia':'a';if(/^(a |hacia )?(la )?camara\b/.test(r)){r=r.replace(/^(a |hacia )?(la )?camara/,'').trim();x[k]='camara';}else{const q=menciona(r,[...act,...obj]);if(!q||q.ids.length>1){una(l,r,[...act,...obj],'hacia quién o hacia qué');return;}r=r.slice(q.fin).trim();x[k]=q.ids[0];}acciones.push({...x,hace});}
      else if(hace==='enderezarse')acciones.push({...x,hace:'inclinarse',cuanto:0});
      else if(hace==='apoyar'){const q=necesita(obj);if(!q)return;acciones.push({...x,hace,en:q});}
      else if(hace==='inclinarse'){const q=menciona(r,[...act,...obj]);if(!q||q.ids.length>1){una(l,r,[...act,...obj],'hacia quién o hacia qué');return;}r=r.slice(q.fin).trim();acciones.push({...x,hace,hacia:q.ids[0]});}
      else if(hace==='mostrar'){const q=necesita(obj);if(!q)return;x.que=q;if(/^a (la )?camara\b/.test(r)){r=r.replace(/^a (la )?camara/,'').trim();x.a='camara';}else{const b=necesita(act);if(!b)return;x.a=b;}acciones.push({...x,hace});}
      else if(hace==='sentarse'){const q=necesita(obj);if(!q)return;acciones.push({...x,hace,en:q});}
      else if(hace==='pararse')acciones.push({...x,hace});
      else if(hace==='girar'||hace==='mirar'){
        if(/^(a |hacia )?(la )?camara\b/.test(r)){r=r.replace(/^(a |hacia )?(la )?camara/,'').trim();acciones.push(hace==='girar'?{...x,hace,hacia:0}:{...x,hace,a:'camara'});}
        else if(/\b(derecha|izquierda)\b/.test(r)){const m=r.match(/^(a|hacia) la (derecha|izquierda) de la pantalla/);if(!m){falla(l,'direccion-ambigua',`«${r}» puede ser la del personaje o la de la pantalla; escribe «a la derecha de la pantalla»`);return;}r=r.slice(m[0].length).trim();const s=m[2]==='derecha'?1:-1;acciones.push(hace==='girar'?{...x,hace,hacia:s*1.15}:{...x,hace,a:[s*4,1.4,2]});}
        else{const q=menciona(r,[...act,...obj]);if(!q){una(l,r,[...act,...obj],'hacia dónde');return;}if(q.ids.length>1){falla(l,'referencia-ambigua',`«${r}» es ambiguo`,q.ids);return;}r=r.slice(q.fin).trim();acciones.push(hace==='girar'?{...x,hace,hacia:q.ids[0]}:{...x,hace,a:q.ids[0]});}
      }
      else if(hace==='acercarse'){const q=menciona(r,[...act,...obj]);if(!q||q.ids.length>1){una(l,r,[...act,...obj],'a quién o a qué');return;}r=r.slice(q.fin).trim();acciones.push({...x,hace,a:q.ids[0]});}
      else if(hace==='esperar'){const m=r.match(/(\d+(?:[.,]\d+)?|medio|un|dos|tres) ?(s|segundos?)\b/);if(!m){falla(l,'falta-tiempo',`«${cruda.trim()}» no dice cuántos segundos`);return;}r=r.replace(m[0],'').trim();acciones.push({...x,hace,segundos:NUM[m[1]]??parseFloat(m[1].replace(',','.'))});}
      if(juntos){acciones.at(-1).con='anterior';juntos=false;}
      if(emo)acciones.push({actor:sujeto,hace:'expresar',cual:emo,con:'anterior',retraso:.1,origen:x.origen});
      r=r.replace(/^(a|en|de|el|la)$/,'').trim();
      if(r){acciones.length=n0;falla(l,'matiz-no-soportado',`no sé qué hacer con «${r}»; quítalo o exprésalo como otra acción`);return;}
    }
  });
  return {acciones,errores};
}
export function exigirGuion(texto,lexico){const r=interpretar(texto,lexico);if(r.errores.length)throw new ErrorGuion(r.errores);return r.acciones;}
