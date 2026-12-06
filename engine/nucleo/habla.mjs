// Labios desde tiempos de voz. Entra lo que se tenga: palabras con tiempos, fonemas o visemas. Sale una pista continua que se evalúa por tiempo
// absoluto. No escucha el audio: no depende del volumen ni del reloj.
import {clamp,lerp,suave} from './vec.mjs';
/** abre: apertura · ancho: 1 en reposo, menos al redondear · sup: dientes de arriba a la vista · lengua · dom: cuánto impone su forma a las vecinas. */
export const VISEMAS=Object.freeze({
  a:{abre:.60,ancho:.98,sup:.45,lengua:.5,dom:1},e:{abre:.38,ancho:1.07,sup:.6,lengua:.4,dom:1},i:{abre:.21,ancho:1.15,sup:.9,lengua:.2,dom:1},
  o:{abre:.42,ancho:.66,sup:.25,lengua:.3,dom:1},u:{abre:.22,ancho:.47,sup:0,lengua:.1,dom:1},
  cierre:{abre:0,ancho:.95,sup:0,lengua:0,dom:1},roce:{abre:.05,ancho:.96,sup:0,lengua:0,dom:.8},labio:{abre:.14,ancho:1,sup:1,lengua:0,dom:.9},
  dental:{abre:.17,ancho:1,sup:.7,lengua:.75,dom:.35},ese:{abre:.15,ancho:1.06,sup:1,lengua:.1,dom:.6},che:{abre:.17,ancho:.74,sup:.8,lengua:.1,dom:.8},
  paladar:{abre:.17,ancho:1.03,sup:.6,lengua:.5,dom:.4},fondo:{abre:.22,ancho:1,sup:.35,lengua:.3,dom:.15},reposo:{abre:.03,ancho:1,sup:0,lengua:0,dom:.5}});
// fonema → [visema, peso de duración]. Los pesos son relativos dentro de la palabra.
const F={a:['a',1],e:['e',1],i:['i',.95],o:['o',1],u:['u',.95],j:['i',.5],w:['u',.5],p:['cierre',.78],b:['cierre',.62],m:['cierre',.72],'β':['roce',.55],f:['labio',.85],
  t:['dental',.72],d:['dental',.5],n:['dental',.62],l:['dental',.6],'ɾ':['dental',.34],r:['dental',.8],s:['ese',.92],'tʃ':['che',.95],'ʝ':['paladar',.7],'ɲ':['paladar',.78],k:['fondo',.75],g:['fondo',.5],x:['fondo',.82]};
export const FONEMAS=Object.freeze(Object.keys(F));
const CIFRAS=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'],TILDE={á:'a',é:'e',í:'i',ó:'o',ú:'u'};
/** Español de América: la escritura casi determina la pronunciación. Devuelve [{f, tonica}]. */
export function fonemas(palabra){
  const s=palabra.toLowerCase().replace(/\d/g,d=>CIFRAS[d]).replace(/[^a-záéíóúüñ]/g,''),o=[],v='aeiouáéíóúü';
  for(let i=0;i<s.length;i++){
    const c=s[i],n=s[i+1]??'',suave=n!==''&&'eiéí'.includes(n),pon=(f,salta=0)=>{o.push({f,i});i+=salta;};
    if(v.includes(c)){
      const debil='iuü'.includes(c),junto=k=>k!==undefined&&v.includes(k)&&!('iuü'.includes(k)&&k===c);
      if(debil&&(junto(s[i+1])||junto(s[i-1])&&!'iuü'.includes(s[i-1])))pon(c==='i'?'j':'w');
      else o.push({f:TILDE[c]??(c==='ü'?'u':c),i,vocal:true,tilde:c in TILDE});
    }else if(c==='c')n==='h'?pon('tʃ',1):pon(suave?'s':'k');
    else if(c==='l'&&n==='l')pon('ʝ',1);else if(c==='r')n==='r'?pon('r',1):pon(i===0||'nls'.includes(s[i-1])?'r':'ɾ');
    else if(c==='q')pon('k',n==='u'?1:0);else if(c==='g')suave?pon('x'):pon('g',n==='u'&&'eiéí'.includes(s[i+2]??'.')?1:0);
    else if(c==='y')!n||!v.includes(n)?o.push({f:'i',i,vocal:s.length===1}):pon('ʝ');
    else if(c==='b'||c==='v')pon(i===0||'mn'.includes(s[i-1])?'b':'β');
    else if(c==='x'){pon('k');pon('s');}else if(c==='z')pon('s');else if(c==='j')pon('x');else if(c==='ñ')pon('ɲ');else if(c==='w')pon('w');else if(c!=='h')pon(c);
  }
  const V=o.filter(x=>x.vocal),t=V.find(x=>x.tilde)??(/[aeiouns]$/.test(s)&&V.length>1?V.at(-2):V.at(-1));
  return o.map(x=>({f:x.f,tonica:x===t}));
}
const ATONAS=new Set('el la los las un una unos unas de del a al en con por para que y o u e ni mi tu su se me te le lo nos les es ya si'.split(' '));
const PAUSA=.16,TURNO=.8;
/**
 * {palabras:[{texto,ini,fin}]} | {fonemas:[{f,ini,fin}]} | {visemas:[{v,ini,fin}]}, en segundos desde el inicio del audio.
 * Devuelve {claves, frases, acentos, fin}.
 */
export function pistaLabial({palabras,fonemas:fs,visemas:vs}){
  let S=[];const acentos=[];
  if(vs)S=vs.map(x=>({v:x.v,ini:x.ini,fin:x.fin}));
  else if(fs)S=fs.map(x=>({v:F[x.f]?.[0],ini:x.ini,fin:x.fin,f:x.f}));
  else for(const [k,p] of (palabras??[]).entries()){
    if(!(p.fin>p.ini))throw new RangeError(`tiempo no válido en «${p.texto}»`);
    const L=fonemas(p.texto),final=(palabras[k+1]?.ini??Infinity)-p.fin>PAUSA,W=L.map((x,i)=>F[x.f][1]*(x.tonica?1.45:1)*(final&&i>=L.length-2?1.25:1)),T=W.reduce((a,b)=>a+b,0)||1;
    let t=p.ini;L.forEach((x,i)=>{const d=W[i]/T*(p.fin-p.ini);S.push({v:F[x.f][0],ini:t,fin:t+d,f:x.f});
      if(x.tonica&&!ATONAS.has(p.texto.toLowerCase().replace(/[^a-záéíóúüñ]/g,'')))acentos.push({t:t+d*.4,fuerza:clamp(.55+(p.fin-p.ini)*.7+(/!/.test(p.texto)?.3:0),.5,1.25),pregunta:/\?/.test(p.texto)});t+=d;});
  }
  // Solo los acentos que destacan: cabecear en cada palabra parece un tic.
  const fuertes=[];for(const a of [...acentos].sort((p,q)=>q.fuerza-p.fuerza||p.t-q.t))if(fuertes.every(b=>Math.abs(b.t-a.t)>.42))fuertes.push(a);
  fuertes.sort((p,q)=>p.t-q.t);
  for(const [i,x] of S.entries())if(!VISEMAS[x.v]||!(x.fin>=x.ini)||i&&x.ini<S[i-1].ini-1e-6)throw new RangeError(`segmento de voz no válido en ${x.ini}: «${x.v??x.f}»`);
  // Frases: separadas por silencio. Fuera de ellas manda la expresión.
  const frases=[];for(const x of S){const u=frases.at(-1);if(u&&x.ini-u.fin<PAUSA){u.fin=x.fin;u.S.push(x);}else frases.push({ini:x.ini,fin:x.fin,S:[x]});}
  const claves=[];
  for(const r of frases){
    const L=r.S,forma=i=>{const x=L[i],V=VISEMAS[x.v],d=x.fin-x.ini,vec=[L[i-1],L[i+1]].filter(Boolean).map(y=>VISEMAS[y.v]).filter(y=>y.dom>V.dom),m=k=>vec.length?vec.reduce((s,y)=>s+y[k],0)/vec.length:V[k];
      // Coarticulación: lo que no exige una forma propia adopta la de sus vecinos; lo breve no llega a abrirse del todo.
      const corto=x.v.length===1?clamp(.45+d/.11*.55,.45,1):1;
      return {abre:lerp(m('abre'),V.abre,Math.max(V.dom,.55))*corto,ancho:lerp(m('ancho'),V.ancho,V.dom),sup:V.sup,lengua:V.lengua};};
    L.forEach((x,i)=>{const c=(x.ini+x.fin)/2,q=forma(i);
      // Los labios se cierran de verdad unos 70 ms: si no, un fotograma podría saltarse el cierre.
      if(x.v==='cierre'){const h=Math.max(.036,(x.fin-x.ini)*.38);claves.push({t:c-h,...q},{t:c+h,...q});}else claves.push({t:c,...q});});
  }
  // Pausa dentro del mismo turno: los labios se juntan y esperan. Solo al callar vuelve la boca de la expresión.
  const turnos=[];for(const r of frases){const u=turnos.at(-1);if(u&&r.ini-u.fin<TURNO){const q=VISEMAS.reposo;for(const t of [u.fin+.12,r.ini-.10])if(t>u.fin+.05&&t<r.ini-.05)claves.push({t,abre:.01,ancho:q.ancho,sup:0,lengua:0});u.fin=r.fin;}else turnos.push({ini:r.ini,fin:r.fin});}
  claves.sort((a,b)=>a.t-b.t);for(let i=1;i<claves.length;i++)if(claves[i].t<=claves[i-1].t)claves[i].t=claves[i-1].t+1e-4;
  return {claves,acentos:fuertes,turnos,frases:frases.map(({ini,fin})=>({ini,fin})),fin:S.at(-1)?.fin??0};
}
/** Forma pedida por la voz en `t`, sin inercia. */
function forma(P,t){
  const C=P.claves,b0=C.length-1,de=(c,k=1)=>[c.abre*k,c.ancho,c.sup,c.lengua];
  if(t<=C[0].t)return de(C[0]);if(t>=C[b0].t)return de(C[b0],1-suave((t-C[b0].t)/.14));
  let a=0,b=b0;while(b-a>1){const m=a+b>>1;C[m].t<=t?a=m:b=m;}
  const p=de(C[a]),q=de(C[b]),hueco=C[b].t-C[a].t,u=clamp((t-C[a].t)/hueco),r=p.map((v,i)=>lerp(v,q[i],suave(u)));
  // En una pausa corta dentro de la frase la boca se relaja sin cerrarse de golpe.
  if(hueco>.2)r[0]*=1-.7*Math.sin(Math.PI*u)**2;
  return r;
}
const INERCIA=[[-.032,1],[-.016,2],[0,3],[.016,2],[.032,1]];
/** Forma de los labios en `t`, o null en silencio. `w` mezcla con la boca de la expresión. */
export function labios(P,t){
  let w=0;for(const r of P.turnos)w=Math.max(w,suave((t-r.ini+.11)/.11)*(1-suave((t-r.fin)/.15)));
  if(w<=0||!P.claves.length)return null;
  // Los labios pesan: abrir del todo lleva unos 80 ms. Los cierres duran más que esta inercia, así que se conservan.
  const r=[0,0,0,0];for(const [d,k] of INERCIA){const f=forma(P,t+d);for(let i=0;i<4;i++)r[i]+=f[i]*k/9;}
  return {w,abre:r[0],ancho:r[1],sup:r[2],lengua:r[3]};
}
