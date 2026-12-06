// Ojos dibujados: la pupila del artista se desplaza dentro de su blanco y el párpado baja con
// su propio color. Sustituye a las láminas de mirada, que solo cambiaban esa traslación.
import {clamp,lerp} from './vec.mjs';
import {columnas,en,hex} from './boca.mjs';
export function prepararOjo(o){
  const c=columnas(o.blanco,true);
  return {...c,w:c.x1-c.x0,pupila:o.pupila.map(p=>({...p,c:hex(p.color)})),piel:o.piel==='none'?null:hex(o.piel),tinta:hex(o.tinta),grosor:o.grosor,pliegue:o.pliegue??0};
}
/** `mir`: [-1,1] en horizontal y vertical. `cierra`: 0 abierto, 1 cerrado. */
export function pintorOjos(O,mir,cierra,F){
  const x0=Math.min(...O.map(o=>o.x0))-6,x1=Math.max(...O.map(o=>o.x1))+6,y0=Math.min(...O.flatMap(o=>o.A.map(a=>a-o.pliegue)))-6,y1=Math.max(...O.flatMap(o=>o.B))+6,piel=[0,0,0];
  return (x,y,c)=>{
    if(x<x0||x>x1||y<y0||y>y1)return;
    for(const o of O){
      if(x<=o.x0||x>=o.x1)continue;
      const u=(x-o.x0)/o.w,a=en(o.A,u),b=en(o.B,u);if(y<=a-1-(cierra>0?o.pliegue:0)||y>=b+o.grosor*.5)continue;
      if(y>a+o.grosor*.5&&y<b-1.6)for(const p of o.pupila){const d=Math.hypot((x-p.x-mir[0]*o.w*.17)/p.rx,(y-p.y+mir[1]*o.w*.12)/p.ry),k=clamp((1-d)*Math.min(p.rx,p.ry)+.5);if(k>0)for(let i=0;i<3;i++)c[i]=lerp(c[i],p.c[i],k);}
      if(cierra<=0)continue;
      if(o.pliegue){ // el párpado arrastra el trazo de las pestañas y deja arriba un pliegue suave
        if(F.pelo(x,y)>.5)continue;
        const l=lerp(a,b,cierra),g=o.grosor*lerp(.85,.5,cierra);if(y<l)for(let i=0;i<3;i++)c[i]=o.piel[i];
        const p=clamp(1.8-Math.abs(y-a+o.grosor*.2))*.34*cierra*Math.sin(Math.PI*u),t=clamp(g-Math.abs(y-l)+.5);for(let i=0;i<3;i++)c[i]=lerp(lerp(c[i],o.tinta[i],p),o.tinta[i],t);continue;}
      const l=lerp(a,b,cierra),q=o.piel??F.color(0,o.x0+o.w*.5,o.A[10]-o.w*.45,piel);
      if(y<l)for(let i=0;i<3;i++)c[i]=q[i];const t=clamp(o.grosor*.5-Math.abs(y-l)+.5);for(let i=0;i<3;i++)c[i]=lerp(c[i],o.tinta[i],t);
    }
  };
}
