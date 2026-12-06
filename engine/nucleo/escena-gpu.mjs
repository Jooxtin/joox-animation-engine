// Pintor GPU (three.js) con la misma interfaz que crearPintor (CPU): pintar(t,op) -> {rgba, piso, estado, vista}.
// El plan, la piel y las mallas son los del motor; solo cambia quién dibuja. Sin estado entre fotogramas salvo cachés de
// texturas (que dependen solo del contenido, no del tiempo), así que pintar(t) sigue siendo una función de t.
//  - luz por píxel con rampa de dos tonos y color de sombra por material, contraluz Fresnel;
//  - sombras proyectadas desde la luz (mapa de profundidad) con corte nítido, y sombra en el suelo para la composición;
//  - contornos en pantalla: silueta gruesa, interior fino por cambio de material, salto de profundidad o pliegue;
//  - pintores del motor horneados a textura (luz y sombra); la cara se vuelve a hornear cuando cambia su estado.
import {crearVista} from './raster.mjs';
import {Malla} from './raster.mjs';
import {vestir,figura} from './piel.mjs';
import {vestirObjeto,pintarObjeto} from './objetos.mjs';

const VS_COLOR=`uniform mat4 VPluz; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec4 vL;
void main(){ vN = normalize(normal); vec4 w = vec4(position,1.); vV = normalize(cameraPosition - w.xyz); vUv = uv; vL = VPluz*w; gl_Position = projectionMatrix*viewMatrix*w; }`;
const FS_COLOR=`uniform vec3 luz, rgb, oscuro, bordec; uniform float corte, borde, brillo, nitido; uniform bool conTex; uniform sampler2D t0, t1, mapaLuz; uniform vec4 uvr;
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec4 vL;
float sombra(){ vec3 p = vL.xyz/vL.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.; float s = 0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ float d = texture2D(mapaLuz, p.xy + vec2(i,j)/2048.).r; s += p.z - .0015 > d ? 0. : 1.; } return s/9.; }
void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; float l = dot(n, luz);
  float t = smoothstep(corte - nitido, corte + nitido, l); t = min(t, smoothstep(.35, .65, sombra()));
  vec3 c; if(conTex){ vec2 q = (vUv - uvr.xy)/uvr.zw; c = mix(texture2D(t0, q).rgb, texture2D(t1, q).rgb, t); } else c = mix(oscuro, rgb, t);
  float f = 1. - max(dot(n, normalize(vV)), 0.); c = mix(c, bordec, pow(f, 3.) * borde * (.35 + .65*t));
  if(brillo > 0. && l > .86) c = mix(c, vec3(1.), (l - .86)/.14*brillo);
  gl_FragColor = vec4(c, 1.); }`;
const VS_INFO=`varying vec3 vN; void main(){ vN = normalize(mat3(viewMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;
const FS_INFO=`uniform float id; varying vec3 vN; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, id); }`;
// Keep RGB normals exact; large scenes write packed uint16 IDs to another WebGL2 attachment.
const VS_INFO_AMPLIA=VS_INFO.replace('varying','out');
const FS_INFO_AMPLIA=`uniform vec2 idBytes; in vec3 vN;
layout(location=0) out vec4 outNormal; layout(location=1) out vec4 outMaterial;
void main(){vec3 n=normalize(vN); if(!gl_FrontFacing)n=-n; outNormal=vec4(n*.5+.5,1.); outMaterial=vec4(idBytes,0.,1.);}`;
const FS_FINAL=amplia=>`uniform sampler2D col, inf, prof, tinta, grupo; uniform vec2 px; uniform float grueso, fino, near, far; varying vec2 vUv;
float lin(float d){ float z = d*2.-1.; return 2.*near*far/(far+near - z*(far-near)); }
${amplia?`uniform sampler2D ids; uniform float filas;
float unpackId(vec2 rg){vec2 b=floor(rg*255.+.5);return b.x+256.*b.y;}
float mid(vec2 u){return unpackId(texture2D(ids,u).rg);}
vec2 slot(float id){return vec2((mod(id,256.)+.5)/256.,(floor(id/256.)+.5)/filas);}
float groupAt(float id){return unpackId(texture2D(grupo,slot(id)).rg);}`:`
float mid(vec2 u){return floor(texture2D(inf,u).a*255.+.5);}
vec2 slot(float id){return vec2((id+.5)/256.,.5);}
float groupAt(float id){return texture2D(grupo,slot(id)).r;}`}
void main(){
  float id = mid(vUv); vec3 c = texture2D(col, vUv).rgb; float a = id > 0. ? 1. : 0.;
  float zc = lin(texture2D(prof, vUv).r); vec3 nc = texture2D(inf, vUv).rgb*2.-1.; float tinte = 0., donde = id;
  for(int k=0;k<16;k++){ float an = float(k)*0.3926991; vec2 o = vec2(cos(an), sin(an));
    for(int r=1;r<=2;r++){ float rr = r==1 ? grueso : grueso*.55; float j = mid(vUv + o*px*rr);
      if((j > 0.) != (id > 0.)){ tinte = 1.; if(id < .5) donde = j; } } }
  if(id > 0.){ for(int k=0;k<8;k++){ float an = float(k)*0.7853982; vec2 u = vUv + vec2(cos(an), sin(an))*px*fino; float j = mid(u); if(j < .5) continue;
      float zj = lin(texture2D(prof, u).r); vec3 nj = texture2D(inf, u).rgb*2.-1.;
      float gi = groupAt(id), gj = groupAt(j), peso = texture2D(tinta,slot(min(id,j))).a;
      if(j != id && gi != gj) tinte = max(tinte, .85*peso); else if(abs(zj - zc) > .0028*zc) tinte = max(tinte, .75); else if(dot(nj, nc) < .45) tinte = max(tinte, .55); } }
  vec3 ti = texture2D(tinta,slot(donde)).rgb;
  gl_FragColor = vec4(mix(c, ti, clamp(tinte, 0., 1.)), max(a, tinte)); }`;

/** Hornea el pintor de un material sobre su rango de UV: dos imágenes, iluminada (t=1) y en sombra (t=0). */
function hornear(THREE,mat,uv,Wt,Ht){
  const [u0,v0,du,dv]=uv,o=[];
  for(const t of [0,1]){const d=new Uint8Array(Wt*Ht*4),c=[0,0,0],b=mat.rgb,q=mat.oscuro;
    for(let y=0;y<Ht;y++)for(let x=0;x<Wt;x++){c[0]=q[0]+(b[0]-q[0])*t;c[1]=q[1]+(b[1]-q[1])*t;c[2]=q[2]+(b[2]-q[2])*t;mat.pinta(u0+(x+.5)/Wt*du,v0+(y+.5)/Ht*dv,c,t,t);const k=(y*Wt+x)*4;d[k]=c[0];d[k+1]=c[1];d[k+2]=c[2];d[k+3]=255;}
    const tx=new THREE.DataTexture(d,Wt,Ht);tx.colorSpace=THREE.NoColorSpace;tx.magFilter=THREE.LinearFilter;tx.minFilter=THREE.LinearMipmapLinearFilter;tx.generateMipmaps=true;tx.anisotropy=8;tx.needsUpdate=true;o.push(tx);}
  return o;
}

export async function crearPintorGPU(plan,{W=1080,H=810,ss=2,escala=330,centro=[0,.8,0],picado=.14,luz=[-.45,.74,.50],camara=null,three=null,canvas=null}={}){
  if(![W,H,ss].every(x=>Number.isSafeInteger(x)&&x>0)||!Number.isFinite(escala)||escala<=0||!Number.isFinite(picado)||!Array.isArray(centro)||centro.length!==3||!centro.every(Number.isFinite)||!Array.isArray(luz)||luz.length!==3||!luz.every(Number.isFinite)||Math.hypot(...luz)===0)throw new RangeError('opciones GPU no válidas');
  const THREE=three??await import('three').catch(()=>{throw new Error('backend GPU: install the optional three@0.180 peer, inject three, or use the CPU painter');});
  const mats=[null],M=new Malla(),ropa={},cosas={};
  for(const a of Object.values(plan.actores))ropa[a.id]=vestir(mats,a.rig,a.n);
  Object.values(plan.objetos).forEach((o,i)=>{cosas[o.id]=vestirObjeto(mats,o,i);});
  // ID zero stands for background; 65,535 material slots fit the 256×256 atlas and Malla's uint16 indices.
  if(mats.length>65536)throw new RangeError('GPU supports at most 65,535 materials per scene');
  const amplia=mats.length>256,filas=Math.ceil(mats.length/256);
  const l=Math.hypot(...luz),L=luz.map(x=>x/l),LUZ=new THREE.Vector3(...L),base=crearVista({W,H,ss,escala,centro,picado});
  if(!canvas&&typeof OffscreenCanvas==='undefined'&&typeof document==='undefined')throw new Error('GPU requiere canvas o un navegador con WebGL');
  const lienzo=canvas??(typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(W*ss,H*ss):Object.assign(document.createElement('canvas'),{width:W*ss,height:H*ss}));
  // Three r180 crea en la construcción unos framebuffers privados (_scratchFrameBuffer, _srcFramebuffer, _dstFramebuffer)
  // que renderer.dispose() no suelta. Se crea aquí el contexto (si el lienzo lo permite), se registran los framebuffers que
  // Three reserve durante la construcción y se eliminan después con WebGL público, sin forceContextLoss ni tocar un
  // contexto ajeno al motor.
  const atributos={alpha:true,depth:true,stencil:false,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true};
  let gl=null,restaurarFbo=null;const fbo=new Set();
  try{gl=lienzo?.getContext?.('webgl2',atributos)??null;}catch{gl=null;}
  if(gl&&typeof gl.createFramebuffer==='function'){
    const original=gl.createFramebuffer, descriptor=Object.getOwnPropertyDescriptor(gl,'createFramebuffer');
    const hook=function(...args){const f=Reflect.apply(original,gl,args);if(f)fbo.add(f);return f;};
    // Restore the exact caller-owned descriptor, including a native method inherited from its prototype.
    if(descriptor&&'value' in descriptor)Object.defineProperty(gl,'createFramebuffer',{value:hook});
    else Object.defineProperty(gl,'createFramebuffer',{value:hook,writable:true,configurable:true,enumerable:descriptor?.enumerable??false});
    restaurarFbo=()=>{if(descriptor)Object.defineProperty(gl,'createFramebuffer',descriptor);else delete gl.createFramebuffer;};
  }
  let renderer;
  try{
    renderer=new THREE.WebGLRenderer({canvas:lienzo,antialias:false,preserveDrawingBuffer:true,alpha:true,...(gl?{context:gl}:{})});
  }catch(e){
    for(const f of fbo)try{gl?.deleteFramebuffer?.(f);}catch{}
    throw e;
  }finally{
    restaurarFbo?.();
  }
  renderer.setSize(W*ss,H*ss,false);renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
  const RT=(w,h,d,opts)=>{const r=new THREE.WebGLRenderTarget(w,h,opts);if(d)r.depthTexture=new THREE.DepthTexture(w,h);return r;};
  const rtColor=RT(W*ss,H*ss,true),rtInfo=RT(W*ss,H*ss,true,amplia?{count:2}:undefined),rtFinal=RT(W*ss,H*ss,false),rtBaja=RT(W,H,false),rtLuz=RT(2048,2048,true),rtPiso=RT(W,H,false);
  if(amplia){rtInfo.textures[1].minFilter=THREE.NearestFilter;rtInfo.textures[1].magFilter=THREE.NearestFilter;}
  const escena=new THREE.Scene(),info=new THREE.Scene(),luzEsc=new THREE.Scene(),matLuz=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false});
  const camLuz=new THREE.OrthographicCamera(-3,3,3,-3,.1,30),VPluz=new THREE.Matrix4();
  const tinta=new Uint8Array(256*filas*4),grupos=new Uint8Array(tinta.length),grupoId=new Map();
  // Sparse source group numbers map to dense ones, preserving equality without byte aliasing.
  for(let mi=1;mi<mats.length;mi++){
    const m=mats[mi],ti=m.tinta??[33,26,29],k=mi*4;
    tinta.set(ti,k);tinta[k+3]=Math.round(255*Math.min(1,m.linea??1));
    if(!grupoId.has(m.grupo))grupoId.set(m.grupo,grupoId.size);
    const g=grupoId.get(m.grupo);grupos[k]=g&255;grupos[k+1]=g>>>8;
  }
  const c3=a=>new THREE.Vector3(a[0]/255,a[1]/255,a[2]/255),porMat=new Map(),caras=new Map();
  // Material de cara de cada actor (se vuelve a hornear con su expresión) y materiales de cabello (textura larga y estrecha).
  const caraDe=new Map(Object.entries(ropa).filter(([,r])=>r.cara!==undefined).map(([id,r])=>[r.cara,id])),pelos=new Set(Object.values(ropa).map(r=>r.cabello).filter(v=>v!==undefined));
  // Una malla por material: se reutiliza en cada fotograma, solo cambian sus atributos.
  const mallaDe=mi=>{let x=porMat.get(mi);if(x)return x;const m=mats[mi],g=new THREE.BufferGeometry(),lado=m.dosCaras?THREE.DoubleSide:THREE.FrontSide;
    const u={luz:{value:LUZ},rgb:{value:c3(m.rgb)},oscuro:{value:c3(m.oscuro)},corte:{value:m.corte??.12},nitido:{value:m.dib?.045:m.v2?.12:.08},borde:{value:m.dib?.borde??m.v2?.borde??0},bordec:{value:c3(m.dib?.bordec??m.v2?.bordec??m.rgb)},
      brillo:{value:m.brillo??0},conTex:{value:false},t0:{value:null},t1:{value:null},uvr:{value:new THREE.Vector4(0,0,1,1)},VPluz:{value:VPluz},mapaLuz:{value:rtLuz.depthTexture}};
    const color=new THREE.ShaderMaterial({side:lado,uniforms:u,vertexShader:VS_COLOR,fragmentShader:FS_COLOR}),datos=new THREE.ShaderMaterial(amplia?{side:lado,glslVersion:THREE.GLSL3,
      uniforms:{idBytes:{value:new THREE.Vector2((mi&255)/255,(mi>>>8)/255)}},vertexShader:VS_INFO_AMPLIA,fragmentShader:FS_INFO_AMPLIA}:
      {side:lado,uniforms:{id:{value:mi/255}},vertexShader:VS_INFO,fragmentShader:FS_INFO});
    const a=new THREE.Mesh(g,color),b=new THREE.Mesh(g,datos),c=new THREE.Mesh(g,matLuz);for(const z of [a,b,c])z.frustumCulled=false;escena.add(a);info.add(b);luzEsc.add(c);
    x={g,u,m,uv:null,attr:null,cap:0};porMat.set(mi,x);return x;};
  const tTinta=new THREE.DataTexture(tinta,256,filas),tGrupo=new THREE.DataTexture(grupos,256,filas);
  tTinta.needsUpdate=tGrupo.needsUpdate=true;
  const quad=(fs,uni)=>{const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:uni,vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',fragmentShader:fs,depthTest:false,depthWrite:false})));return s;};
  const qFinal=quad(FS_FINAL(amplia),{...(amplia?{ids:{value:rtInfo.textures[1]},filas:{value:filas}}:{}),col:{value:rtColor.texture},inf:{value:rtInfo.texture},prof:{value:rtInfo.depthTexture},tinta:{value:tTinta},grupo:{value:tGrupo},px:{value:new THREE.Vector2(1/(W*ss),1/(H*ss))},grueso:{value:2.6*ss},fino:{value:1.1*ss},near:{value:.1},far:{value:60}});
  const qBaja=quad('uniform sampler2D f; varying vec2 vUv; void main(){ gl_FragColor = texture2D(f, vUv); }',{f:{value:rtFinal.texture}});
  // Suelo: recibe la sombra del personaje desde la luz (lo que la composición pinta como «piso»).
  const piso=new THREE.Mesh(new THREE.PlaneGeometry(40,40).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:{VPluz:{value:VPluz},mapaLuz:{value:rtLuz.depthTexture}},
    vertexShader:'uniform mat4 VPluz; varying vec4 vL; void main(){ vec4 w = modelMatrix*vec4(position,1.); vL = VPluz*w; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader:'uniform sampler2D mapaLuz; varying vec4 vL; void main(){ vec3 p = vL.xyz/vL.w*.5+.5; float s=0.; for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){ float d=texture2D(mapaLuz,p.xy+vec2(i,j)/1024.).r; s += p.z-.002>d?1.:0.; } gl_FragColor = vec4(30./255., 24./255., 40./255., s/25.*.34); }',transparent:true}));
  const pisoEsc=new THREE.Scene();pisoEsc.add(piso);
  const cam=new THREE.PerspectiveCamera(30,W/H,.1,60),proy=new THREE.Matrix4(),rgba=new Uint8ClampedArray(W*H*4),pisoRGBA=new Uint8ClampedArray(W*H*4),buf=new Uint8Array(W*H*4);
  /** Cámara de three.js equivalente a crearVista + la cámara 2D (desplazamiento, giro y zoom en píxeles lógicos). */
  const colocar=V=>{const D=V.distancia,E=V.escala,C=new THREE.Vector3(...V.centro);cam.fov=2*Math.atan(H/(2*E*D))*180/Math.PI;cam.aspect=W/H;cam.near=.1;cam.far=60;
    cam.position.set(C.x,C.y+D*V.cs,C.z+D*V.cc);cam.up.set(0,1,0);cam.lookAt(C);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    const k=V.cam,Z=k.zoom??1,cr=V.cr,sr=V.sr,ox=(k.x-W/2),oy=(k.y-H/2);
    // NDC -> píxel lógico relativo al centro (y hacia abajo), cámara 2D, y vuelta a NDC.
    const S=new THREE.Matrix4().makeScale(W/2,-H/2,1),Si=new THREE.Matrix4().makeScale(2/W,-2/H,1),T=new THREE.Matrix4().makeTranslation(-ox,-oy,0),R=new THREE.Matrix4().set(cr,sr,0,0,-sr,cr,0,0,0,0,1,0,0,0,0,1),Zm=new THREE.Matrix4().makeScale(Z,Z,1);
    const A=new THREE.Matrix4().multiplyMatrices(Si,Zm).multiply(R).multiply(T).multiply(S);proy.multiplyMatrices(A,cam.projectionMatrix);cam.projectionMatrix.copy(proy);cam.projectionMatrixInverse.copy(proy).invert();};
  let liberado=false;
  return {mats,base,gpu:true,dispose(){
    if(liberado)return;liberado=true;
    // Los recursos propios van antes que el renderer: three solo suelta su rastreo interno si aún viven al disponerlos.
    // El contexto WebGL pertenece al lienzo del llamador y no se pierde aquí.
    const recursos=new Set([rtColor,rtInfo,rtFinal,rtBaja,rtLuz,rtPiso,tTinta,tGrupo]);
    for(const s of [escena,info,luzEsc,qFinal,qBaja,pisoEsc])for(const mesh of s.children){recursos.add(mesh.geometry);recursos.add(mesh.material);}
    for(const x of porMat.values())for(const k of ['t0','t1'])if(x.u[k].value)recursos.add(x.u[k].value);
    for(const par of caras.values())for(const tx of par)recursos.add(tx);
    for(const r of recursos)r.dispose();
    renderer.setRenderTarget(null);renderer.dispose();
    // Los framebuffers privados que Three creó en la construcción se eliminan al final, con WebGL público.
    if(gl&&!gl.isContextLost?.())for(const f of fbo)try{gl.deleteFramebuffer(f);}catch{}
    fbo.clear();
    caras.clear();porMat.clear();
  },pintar(t,op={}){
    if(liberado)throw new Error('pintor GPU liberado');
    const s=plan.en(t),c2=op.camara??camara?.(t,s,base),V=c2?crearVista({W,H,ss,escala,centro,picado,camara:c2}):base;M.limpiar();
    for(const [id,a] of Object.entries(s.actores))figura(M,a.P,ropa[id],mats,{nombre:a.nombre,cambio:a.cambio,expresion:a.expresion,habla:a.habla,risa:a.risa,mirada:a.mirada,manos:a.manos,suavidad:Math.max(.006,.75/(V.pxPorMetro*ss*a.P.rig.cuerpo.cabeza[1]))});
    for(const [id,p] of Object.entries(s.objetos))pintarObjeto(M,plan.objetos[id],p,cosas[id]);
    // Reparte la malla del fotograma por material.
    const cuenta=new Map();for(let i=0;i<M.nt;i++){const mi=M.M[i];cuenta.set(mi,(cuenta.get(mi)??0)+1);}
    for(const x of porMat.values())x.g.setDrawRange(0,0);
    let caja=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
    for(const [mi,n] of cuenta){const x=mallaDe(mi),Pv=new Float32Array(n*9),Nv=new Float32Array(n*9),Uv=new Float32Array(n*6);let k=0;
      for(let i=0;i<M.nt;i++){if(M.M[i]!==mi)continue;for(let j=0;j<3;j++){const v=M.T[i*3+j],a=M.N[v*3],b=M.N[v*3+1],c=M.N[v*3+2],h=Math.hypot(a,b,c)||1;
        Pv[k*3]=M.P[v*3];Pv[k*3+1]=M.P[v*3+1];Pv[k*3+2]=M.P[v*3+2];Nv[k*3]=a/h;Nv[k*3+1]=b/h;Nv[k*3+2]=c/h;Uv[k*2]=M.U[v*2];Uv[k*2+1]=M.U[v*2+1];
        for(let q=0;q<3;q++){caja[q]=Math.min(caja[q],Pv[k*3+q]);caja[q+3]=Math.max(caja[q+3],Pv[k*3+q]);}k++;}}
      // Atributos reutilizados por material: nada se vuelve a reservar en fotogramas del mismo tamaño. Si la malla crece,
      // se suelta el rastreo de la geometría antes de sustituir sus atributos, para no dejar buffers vivos.
      const total=n*3;
      if(!x.attr||x.cap<total){
        if(x.attr)x.g.dispose();
        x.cap=Math.ceil(total*1.5);
        x.attr={position:new THREE.BufferAttribute(new Float32Array(x.cap*3),3),normal:new THREE.BufferAttribute(new Float32Array(x.cap*3),3),uv:new THREE.BufferAttribute(new Float32Array(x.cap*2),2)};
        x.g.setAttribute('position',x.attr.position);x.g.setAttribute('normal',x.attr.normal);x.g.setAttribute('uv',x.attr.uv);
      }
      x.attr.position.array.set(Pv);x.attr.position.needsUpdate=true;
      x.attr.normal.array.set(Nv);x.attr.normal.needsUpdate=true;
      x.attr.uv.array.set(Uv);x.attr.uv.needsUpdate=true;
      x.g.setDrawRange(0,total);
      // Pintores: los fijos se hornean una vez; la cara, cada vez que cambia su contenido (expresión, mirada, boca).
      const m=x.m;if(m.pinta){if(!x.uv){let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(let i=0;i<Uv.length;i+=2){u0=Math.min(u0,Uv[i]);u1=Math.max(u1,Uv[i]);v0=Math.min(v0,Uv[i+1]);v1=Math.max(v1,Uv[i+1]);}x.uv=[u0,v0,(u1-u0)||1,(v1-v0)||1];x.u.uvr.value.set(...x.uv);}
        if(caraDe.has(mi)){const a=s.actores[caraDe.get(mi)],clave=JSON.stringify([caraDe.get(mi),a?.nombre,a?.cambio,a?.expresion,a?.habla,a?.risa,(a?.mirada??[]).map(v=>Math.round(v*40))]);
          if(x.clave!==clave||m.pinta!==x.pinta){x.clave=clave;x.pinta=m.pinta;const t2=caras.get(clave)??hornear(THREE,m,x.uv,1024,640);caras.set(clave,t2);[x.u.t0.value,x.u.t1.value]=t2;x.u.conTex.value=true;
            if(caras.size>64){const activos=new Set([...porMat.values()].flatMap(v=>[v.u.t0.value,v.u.t1.value]));for(const [k,par] of caras){if(caras.size<=64)break;if(par.some(tx=>activos.has(tx)))continue;caras.delete(k);par.forEach(tx=>tx.dispose());}}}}
        else if(x.pinta!==m.pinta&&!x.fijo){x.fijo=true;x.pinta=m.pinta;const pelo=pelos.has(mi);[x.u.t0.value,x.u.t1.value]=hornear(THREE,m,x.uv,pelo?Math.min(8192,Math.round(x.uv[2]*48)):1024,pelo?64:512);x.u.conTex.value=true;}}}
    // Luz que abarca a todo lo dibujado.
    const cx=(caja[0]+caja[3])/2,cy=(caja[1]+caja[4])/2,cz=(caja[2]+caja[5])/2,r=Math.max(caja[3]-caja[0],caja[4]-caja[1],caja[5]-caja[2])*.6+.3;
    camLuz.left=-r;camLuz.right=r;camLuz.top=r;camLuz.bottom=-r;camLuz.position.set(cx+L[0]*10,cy+L[1]*10,cz+L[2]*10);camLuz.lookAt(cx,cy,cz);camLuz.updateProjectionMatrix();camLuz.updateMatrixWorld();VPluz.multiplyMatrices(camLuz.projectionMatrix,camLuz.matrixWorldInverse);
    colocar(V);
    renderer.setRenderTarget(rtLuz);renderer.setClearColor(0,1);renderer.clear();renderer.render(luzEsc,camLuz);
    renderer.setRenderTarget(rtColor);renderer.setClearColor(0,0);renderer.clear();renderer.render(escena,cam);
    renderer.setRenderTarget(rtInfo);renderer.clear();renderer.render(info,cam);
    renderer.setRenderTarget(rtFinal);renderer.clear();renderer.render(qFinal,cam);
    renderer.setRenderTarget(rtBaja);renderer.clear();renderer.render(qBaja,cam);renderer.readRenderTargetPixels(rtBaja,0,0,W,H,buf);
    for(let y=0;y<H;y++)rgba.set(buf.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);
    renderer.setRenderTarget(rtPiso);renderer.setClearColor(0,0);renderer.clear();renderer.render(pisoEsc,cam);renderer.readRenderTargetPixels(rtPiso,0,0,W,H,buf);
    for(let y=0;y<H;y++)pisoRGBA.set(buf.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);
    renderer.setRenderTarget(null);
    return {rgba,piso:pisoRGBA,estado:s,vista:V};
  }};
}
