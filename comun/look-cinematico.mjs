// Direction-of-art pass. Fixed scene-space or pixel-space coordinates; no time/history.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const LOOKS=Object.freeze({
 calida:Object.freeze({
  wall:'#d1a27c', floor:'#4c5863', key:'250, 196, 127', fill:'78, 115, 150', ink:'30, 33, 49',
 }),
 fria:Object.freeze({
  wall:'#91b7c4', floor:'#444366', key:'168, 215, 241', fill:'244, 159, 106', ink:'31, 29, 52',
 }),
});
const SWATCHES=Object.freeze({
 'madera-clara':'#c58654', 'madera-media':'#99603d','madera-oscura':'#643e32',
 'papel-luz':'#dba267','papel-medio':'#b77540','papel-sombra':'#925637',
 metal:'#567584', acento:'#bf654b', tinta:'#35303c',
});
const rgba=(rgb,a)=>'rgba('+rgb+', '+a+')';
function radial(ctx,x,y,r,stops){
 const p=ctx.createRadialGradient(x,y,0,x,y,r);
 stops.forEach(([at,c])=>p.addColorStop(at,c));
 return p;
}
function linear(ctx,x0,y0,x1,y1,stops){
 const p=ctx.createLinearGradient(x0,y0,x1,y1);
 stops.forEach(([at,c])=>p.addColorStop(at,c));
 return p;
}
function scratchOf(canvas) {
 if(typeof OffscreenCanvas!=='undefined')return new OffscreenCanvas(canvas.width,canvas.height);
 if(canvas.ownerDocument) {
  const s=canvas.ownerDocument.createElement('canvas');
  s.width=canvas.width;s.height=canvas.height;
  return s;
 }
 return null;
}
export function crearLookCinematico({enabled=true}={}){
 let rimCanvas;
 return Object.freeze({
  enabled,
  material(categoria,base){return enabled?(SWATCHES[categoria]??base):base;},
  // Returns false with the disabled look so the caller can preserve the actual original plate.
  pintarFondo(ctx,imagen,{width,height,colors,source=[0,275,1080,1250,-14,-12,1108,814],
                              temperatura='calida'}={}){
   if(!enabled)return false;
   const p=LOOKS[temperatura]??LOOKS.calida, w=width??ctx.canvas.width,h=height??ctx.canvas.height;
   ctx.save();
   const background=colors??[p.wall,p.floor];
   ctx.fillStyle=linear(ctx,0,0,w*.69,h,[[0,background[0]],[1,background[1]]]);ctx.fillRect(0,0,w,h);
   if(imagen?.naturalWidth){
    ctx.save();
    ctx.globalAlpha=.90;
    // Less defocus than the base. Tune the plate only; never the foreground art or captions.
    ctx.filter='blur(.65px) saturate(1.12) contrast(1.025)';
    ctx.drawImage(imagen,...source);
    ctx.restore();
   }
   ctx.fillStyle=radial(ctx,w*.28,h*.24,w*.87,[[0,rgba(p.key,.28)],[.55,rgba(p.key,.11)],[1,rgba(p.key,0)]]);
   ctx.fillRect(0,0,w,h);
   ctx.fillStyle=radial(ctx,w*.90,h*.54,w*.78,[[0,rgba(p.fill,.21)],[.53,rgba(p.fill,.07)],[1,rgba(p.fill,0)]]);
   ctx.fillRect(0,0,w,h);
   ctx.fillStyle=linear(ctx,w*.41,h*.53,w*.58,h,[[0,rgba(p.ink,0)],[.48,rgba(p.ink,.09)],[1,rgba(p.ink,.34)]]);
   ctx.fillRect(0,h*.48,w,h*.52);
   ctx.restore();
   return true;
  },
  // Two soft ellipses in the caller's current coordinate system. Use per foot/leg support and under props.
  contacto(ctx,{x,y,rx,ry,strength=.31,temperatura='calida'}={}){
   if(!enabled||![x,y,rx,ry,strength].every(Number.isFinite)||rx<=0||ry<=0||strength<=0)return;
   const p=LOOKS[temperatura]??LOOKS.calida, a=clamp(strength,0,.55);
   ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
   for(const [r,k] of [[1,.57],[.58,.57]]){
    ctx.fillStyle=radial(ctx,0,0,r,[[0,rgba(p.ink,a*k)],[.5,rgba(p.ink,a*k*.66)],[1,rgba(p.ink,0)]]);
    ctx.fillRect(-r,-r,r*2,r*2);
   }
   ctx.restore();
  },
  // Apply ONLY to transparent, isolated foreground (actor/prop). Bounding region is in canvas pixels.
  // source-atop preserves the input alpha and subsequent compositing/occlusion.
  iluminarCapa(ctx,{x=0,y=0,width=ctx.canvas.width,height=ctx.canvas.height,
                    temperatura='calida',categoria='personaje',rim=true,strength=1}={}){
   if(!enabled||width<=0||height<=0||!Number.isFinite(strength)||strength<=0)return;
   const p=LOOKS[temperatura]??LOOKS.calida, s=clamp(strength,0,1), prop=categoria==='objeto';
   ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
   ctx.filter='none';ctx.shadowBlur=0;ctx.shadowColor='transparent';ctx.globalCompositeOperation='source-atop';
   ctx.fillStyle=linear(ctx,x+width*.22,y+height*.20,x+width*.79,y+height*.83,[
    [0,rgba(p.key,(prop?.22:.13)*s)],[.45,rgba(p.key,0)],
    [.60,rgba(p.ink,0)],[1,rgba(p.ink,(prop?.22:.14)*s)],
   ]);
   ctx.fillRect(x,y,width,height);
   if(rim){
    const canvas=ctx.canvas;
    if(!rimCanvas||rimCanvas.width!==canvas.width||rimCanvas.height!==canvas.height)rimCanvas=scratchOf(canvas);
    if(rimCanvas){
     const r=rimCanvas.getContext('2d'), q=clamp(Math.min(width,height)*.006,1,2.9);
     r.clearRect(0,0,rimCanvas.width,rimCanvas.height);
     r.globalCompositeOperation='source-over';
     r.drawImage(canvas,0,0);
     r.globalCompositeOperation='destination-out';
     r.drawImage(canvas,q,q*.76);
     r.globalCompositeOperation='source-in';
     r.fillStyle=radial(r,x+width*.22,y+height*.19,Math.max(width,height)*.62,[
      [0,rgba(p.key,(prop?.31:.24)*s)],[.48,rgba(p.key,(prop?.22:.17)*s)],[1,rgba(p.key,0)],
     ]);
     r.fillRect(x,y,width,height);
     r.globalCompositeOperation='source-over';
     ctx.drawImage(rimCanvas,0,0);
    }
   }
   ctx.restore();
  },
 });
}
