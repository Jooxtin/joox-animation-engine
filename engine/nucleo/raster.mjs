// Rasterizador en CPU con profundidad e identidad por píxel. La oclusión y el
// escorzo salen de la geometría; la tinta, de las discontinuidades. El mismo
// código corre en Node y en el navegador, por lo que el resultado no depende de la GPU.
import {clamp} from './vec.mjs';

/** Búfer de geometría reutilizable entre fotogramas. */
export class Malla{
  constructor(cap=90000){this.P=new Float32Array(cap*3);this.N=new Float32Array(cap*3);this.U=new Float32Array(cap*2);this.T=new Uint32Array(cap*6);this.M=new Uint16Array(cap*2);this.nv=0;this.nt=0;}
  limpiar(){this.nv=0;this.nt=0;return this;}
  crecer(){
    const g=(A,k)=>{const b=new A.constructor(k);b.set(A);return b;};
    this.P=g(this.P,this.P.length*2);this.N=g(this.N,this.N.length*2);this.U=g(this.U,this.U.length*2);this.T=g(this.T,this.T.length*2);this.M=g(this.M,this.M.length*2);
  }
  v(x,y,z,u=0,w=0){
    if(this.nv*3+3>this.P.length||this.nt*3+200>this.T.length)this.crecer();
    const i=this.nv++,k=i*3;this.P[k]=x;this.P[k+1]=y;this.P[k+2]=z;this.N[k]=this.N[k+1]=this.N[k+2]=0;this.U[i*2]=u;this.U[i*2+1]=w;return i;
  }
  t(a,b,c,m){
    if(this.nt*3+3>this.T.length)this.crecer();
    const P=this.P,N=this.N,k=this.nt*3;this.T[k]=a;this.T[k+1]=b;this.T[k+2]=c;this.M[this.nt++]=m;
    const A=a*3,B=b*3,C=c*3,x1=P[B]-P[A],y1=P[B+1]-P[A+1],z1=P[B+2]-P[A+2],x2=P[C]-P[A],y2=P[C+1]-P[A+1],z2=P[C+2]-P[A+2];
    const nx=y1*z2-z1*y2,ny=z1*x2-x1*z2,nz=x1*y2-y1*x2;
    N[A]+=nx;N[A+1]+=ny;N[A+2]+=nz;N[B]+=nx;N[B+1]+=ny;N[B+2]+=nz;N[C]+=nx;N[C+1]+=ny;N[C+2]+=nz;
  }
}

/** Proyección de escenario: picado suave, perspectiva larga y cámara 2D encima. */
export function crearVista({W,H,ss=2,escala=360,centro=[0,.8,0],picado=.14,distancia=11,camara=null}){
  const c=Math.cos(picado),s=Math.sin(picado),cam=camara??{x:W/2,y:H/2,zoom:1,rotation:0};
  const cr=Math.cos(cam.rotation??0),sr=Math.sin(cam.rotation??0),Z=(cam.zoom??1);
  const V={W,H,ss,escala,centro,picado,distancia,cam,cc:c,cs:s,cr,sr,Z};
  // Coordenadas de escenario (px lógicos) antes de la cámara 2D: las usa `camera.mjs`.
  V.escenario=p=>{const x=p[0]-centro[0],y=p[1]-centro[1],z=p[2]-centro[2],zc=y*s+z*c,k=distancia/(distancia-zc)*escala;return [W/2+x*k,H/2-(y*c-z*s)*k,zc];};
  V.pantalla=p=>{const [a,b,z]=V.escenario(p),dx=a-cam.x,dy=b-cam.y;return [W/2+(dx*cr+dy*sr)*Z,H/2+(-dx*sr+dy*cr)*Z,z];};
  V.pxPorMetro=escala*Z;
  return V;
}

export class Raster{
  constructor(W,H,ss=2){
    Object.assign(this,{W,H,ss,w:W*ss,h:H*ss});const n=this.n=this.w*this.h;
    this.Z=new Float32Array(n);this.I=new Uint16Array(n);this.L=new Float32Array(n);this.UA=new Float32Array(n);this.UB=new Float32Array(n);
    this.K=new Uint8Array(n);this.KC=new Uint16Array(n);this.S=new Uint8Array((W>>1)*(H>>1));this.S2=new Uint8Array(this.S.length);this.out=new Uint8ClampedArray(W*H*4);
    this.xy=new Float32Array(3*120000);this.F=null;
  }
  empezar(){this.Z.fill(-1e9);this.I.fill(0);this.K.fill(0);this.KC.fill(0);this.S.fill(0);this.S2.fill(0);this.caja=[this.w,this.h,0,0];return this;}
  dibujar(m,V,luz,mats,{sombra=true}={}){
    const {w,h,ss,Z,I,L,UA,UB}=this,{P,N,U,T,M}=m,nv=m.nv;
    if(this.xy.length<nv*4)this.xy=new Float32Array(nv*4);
    const xy=this.xy,{cc,cs,cr,sr,distancia:D,escala:E,centro:C,cam}=V,zm=V.Z,W2=V.W/2,H2=V.H/2;
    // Sombreado suave: cuánto mira cada vértice a la cámara, para la luz de borde. Solo si algún material la usa.
    const conBorde=mats.some(x=>x&&(x.v2||x.dib)),FV=conBorde?(this.FV&&this.FV.length>=nv?this.FV:(this.FV=new Float32Array(nv*2))):null;
    if(conBorde&&!this.F)this.F=new Float32Array(this.n);const F=this.F;
    for(let i=0,k=0,q=0;i<nv;i++,k+=3,q+=4){
      const x=P[k]-C[0],y=P[k+1]-C[1],z=P[k+2]-C[2],zc=y*cs+z*cc,e=D/(D-zc)*E;
      const dx=W2+x*e-cam.x,dy=H2-(y*cc-z*cs)*e-cam.y;
      xy[q]=(W2+(dx*cr+dy*sr)*zm)*ss;xy[q+1]=(H2+(-dx*sr+dy*cr)*zm)*ss;xy[q+2]=zc;
      const a=N[k],b=N[k+1],c=N[k+2],l=Math.sqrt(a*a+b*b+c*c)||1;
      xy[q+3]=(a*luz[0]+b*luz[1]+c*luz[2])/l;
      if(FV)FV[i]=(b*cs+c*cc)/l;
    }
    // Entre prendas del mismo cuerpo manda la exterior salvo que la otra esté claramente delante.
    const nm=mats.length,CP=new Float32Array(nm),AC=new Int16Array(nm);for(let i=1;i<nm;i++){CP[i]=mats[i].capa*mats[i].holgura;AC[i]=mats[i].capa?mats[i].actor:-i-1;}
    let [bx0,by0,bx1,by1]=this.caja;
    for(let t=0,k=0;t<m.nt;t++,k+=3){
      const a=T[k]*4,b=T[k+1]*4,c=T[k+2]*4,ax=xy[a],ay=xy[a+1],bx=xy[b],by=xy[b+1],cx=xy[c],cy=xy[c+1];
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      const mat=M[t];
      if(area>=0&&!mats[mat].dosCaras)continue;// y de pantalla hacia abajo: cara frontal = área negativa
      if(Math.abs(area)<1e-7)continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
      if(x0>x1||y0>y1)continue;
      if(x0<bx0)bx0=x0;if(y0<by0)by0=y0;if(x1>bx1)bx1=x1;if(y1>by1)by1=y1;
      const inv=1/area,az=xy[a+2],bz=xy[b+2],cz=xy[c+2],al=xy[a+3],bl=xy[b+3],cl=xy[c+3];
      const uv=mats[mat].uv,ia=T[k]*2,ib=T[k+1]*2,ic=T[k+2]*2;
      // Baricéntricas incrementales.
      const d1x=-(cy-by)*inv,d1y=(cx-bx)*inv,d2x=-(ay-cy)*inv,d2y=(ax-cx)*inv;
      const px=x0+.5,py=y0+.5;
      let r1=((cx-bx)*(py-by)-(cy-by)*(px-bx))*inv,r2=((ax-cx)*(py-cy)-(ay-cy)*(px-cx))*inv;
      const cara=area<0?1:-1,cp=CP[mat],ac=AC[mat];
      for(let y=y0;y<=y1;y++,r1+=d1y,r2+=d2y){
        let w1=r1,w2=r2,i=y*w+x0;
        for(let x=x0;x<=x1;x++,i++,w1+=d1x,w2+=d2x){
          const w3=1-w1-w2;if(w1<-1e-6||w2<-1e-6||w3<-1e-6)continue;
          const z=w1*az+w2*bz+w3*cz;let zi=Z[i];if(cp){const e=I[i];if(e&&AC[e]===ac)zi-=cp-CP[e];}
          if(z<=zi)continue;
          Z[i]=z;I[i]=mat;L[i]=(w1*al+w2*bl+w3*cl)*cara;
          if(FV&&mats[mat].v2)F[i]=(w1*FV[T[k]]+w2*FV[T[k+1]]+w3*FV[T[k+2]])*cara;
          if(uv){UA[i]=w1*U[ia]+w2*U[ib]+w3*U[ic];UB[i]=w1*U[ia+1]+w2*U[ib+1]+w3*U[ic+1];}
        }
      }
    }
    this.caja=[bx0,by0,bx1,by1];
    if(sombra)this.sombra(m,V,luz,mats);
  }
  /** Sombra proyectada al suelo: la de luz, y otra cenital y corta que asienta lo que está cerca. */
  sombra(m,V,luz,mats){
    const {P,T,M}=m,W=this.W>>1,H=this.H>>1,piso=.0;
    const pon=(buf,dir,hmax,val)=>{
      const q=new Float32Array(m.nv*2),alto=new Float32Array(m.nv);
      for(let i=0,k=0;i<m.nv;i++,k+=3){const y=Math.max(0,P[k+1]-piso);alto[i]=y;const r=V.pantalla([P[k]-dir[0]*y,piso,P[k+2]-dir[2]*y]);q[i*2]=r[0]/2;q[i*2+1]=r[1]/2;}
      for(let t=0,k=0;t<m.nt;t++,k+=3){
        if(mats[M[t]].sinSombra)continue;
        const a=T[k],b=T[k+1],c=T[k+2];const hm=Math.min(alto[a],alto[b],alto[c]);if(hm>hmax)continue;const tono=val>254&&hmax>1?val:val*(1-hm/hmax);
        const ax=q[a*2],ay=q[a*2+1],bx=q[b*2],by=q[b*2+1],cx=q[c*2],cy=q[c*2+1],ar=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if(Math.abs(ar)<1e-6)continue;
        const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(W-1,Math.ceil(Math.max(ax,bx,cx))),y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(H-1,Math.ceil(Math.max(ay,by,cy)));
        const s=Math.sign(ar);
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
          const X=x+.5,Y=y+.5;
          if(s*((cx-bx)*(Y-by)-(cy-by)*(X-bx))>=-.3&&s*((ax-cx)*(Y-cy)-(ay-cy)*(X-cx))>=-.3&&s*((bx-ax)*(Y-ay)-(by-ay)*(X-ax))>=-.3){const j=y*W+x;if(buf[j]<tono)buf[j]=tono;}
        }
      }
    };
    const l=Math.max(.2,luz[1]);pon(this.S,[luz[0]/l,0,luz[2]/l],9,255);pon(this.S2,[0,0,0],.075,255);
  }
  desenfocar(buf,r){
    const W=this.W>>1,H=this.H>>1,tmp=new Float32Array(buf.length),k=2*r+1;
    for(let y=0;y<H;y++){let s=0;const o=y*W;for(let x=-r;x<=r;x++)s+=buf[o+clamp(x,0,W-1)];for(let x=0;x<W;x++){tmp[o+x]=s/k;s+=buf[o+Math.min(W-1,x+r+1)]-buf[o+Math.max(0,x-r)];}}
    for(let x=0;x<W;x++){let s=0;for(let y=-r;y<=r;y++)s+=tmp[clamp(y,0,H-1)*W+x];for(let y=0;y<H;y++){buf[y*W+x]=s/k;s+=tmp[Math.min(H-1,y+r+1)*W+x]-tmp[Math.max(0,y-r)*W+x];}}
  }
  tinta(V,mats,trazo){
    const {w,h,ss,Z,I,K,KC}=this,[x0,y0,x1,y1]=this.caja;if(x1<=x0)return;
    const R=Math.max(.9,trazo*V.pxPorMetro*ss*.5);
    const disco=r=>{const o=[],n=Math.ceil(r+.6);for(let y=-n;y<=n;y++)for(let x=-n;x<=n;x++){const a=clamp(r+.5-Math.hypot(x,y));if(a>0)o.push(y*w+x,Math.round(a*255),x);}return o;};
    const D=[1,.87,.75,.64,.53,.42,.32,.22].map(k=>disco(R*k)),fino=(d,u)=>{const k=d/u;return k<.5?-1:Math.round(7-clamp((k-.5)/2.4)*5);};
    const X0=Math.max(1,x0-1),Y0=Math.max(1,y0-1),X1=Math.min(w-2,x1+1),Y1=Math.min(h-2,y1+1),n=this.n;
    // KC guarda de qué material sale cada trazo: un personaje puede pedir su propio color de tinta.
    const sello=(i,d,m)=>{const x=i%w;for(let q=0;q<d.length;q+=3){const j=i+d[q],X=x+d[q+2];if(X<0||X>=w||j<0||j>=n)continue;if(K[j]<d[q+1]){K[j]=d[q+1];KC[j]=m;}}};
    const par=(i,j,ant)=>{
      const a=I[i],b=I[j];
      if(a!==b){
        if(!a||!b)return 0;
        const A=mats[a],B=mats[b];
        if(A.actor!==B.actor)return 0;
        if(A.grupo===B.grupo)return fino(Math.abs(Z[i]-Z[j]),Math.min(A.salto,B.salto));
        if(Math.abs(Z[i]-Z[j])>.055)return 2;
        return Math.min(A.linea,B.linea)<.5?(Math.min(A.linea,B.linea)<=0?-1:4):2;
      }
      if(!a)return -1;
      // Misma pieza: solo hay línea si la superficie salta, no si está inclinada.
      const z=Z[i],d=Math.abs(Z[j]-z),k=I[ant]===a?Math.abs((Z[j]-z)-(z-Z[ant])):d;
      const u=mats[a].salto;
      return fino(Math.min(d,k*1.2),u);
    };
    // Descarte barato: dentro de una pieza casi nunca hay línea.
    const u2=new Float32Array(mats.length);for(let i=1;i<mats.length;i++)u2[i]=mats[i].salto*.5;
    for(let y=Y0;y<=Y1;y++)for(let x=X0,i=y*w+X0;x<=X1;x++,i++){
      const a=I[i],b=I[i+1],c=I[i+w],z=Z[i];
      if(a!==b||a&&(Z[i+1]-z>u2[a]||z-Z[i+1]>u2[a])){const g=par(i,i+1,i-1);if(g>=0)sello(i,D[g],a||b);}
      if(a!==c||a&&(Z[i+w]-z>u2[a]||z-Z[i+w]>u2[a])){const g=par(i,i+w,i-w);if(g>=0)sello(i,D[g],a||c);}
    }
  }
  /** Devuelve RGBA con alfa recta; `fondo` opcional compone sobre un RGBA opaco. */
  resolver(V,mats,{trazo=.0085,colorTinta=[33,26,29],sombra=.34,colorSombra=[30,24,40],separar=false}={}){
    const {W,H,ss,w,I,L,K,KC,UA,UB,out,S,S2}=this,n2=ss*ss;
    this.tinta(V,mats,trazo);
    const r=Math.max(1,Math.round(V.pxPorMetro*.016)),r2=Math.max(1,Math.round(V.pxPorMetro*.006));
    this.desenfocar(S,r);this.desenfocar(S,r);this.desenfocar(S2,r2);this.desenfocar(S2,r2);
    const [tr,tg,tb]=colorTinta,[zr,zg,zb]=colorSombra,c=[0,0,0],W2=W>>1,piso=separar?(this.piso??=new Uint8ClampedArray(W*H*4)):null;
    for(let y=0,o=0;y<H;y++)for(let x=0;x<W;x++,o+=4){
      let R=0,G=0,B=0,A=0;
      for(let sy=0;sy<ss;sy++){let i=(y*ss+sy)*w+x*ss;for(let sx=0;sx<ss;sx++,i++){
        const a=I[i],k=K[i];if(!a&&!k)continue;
        // Tinta del material que trazó la línea, si la pide (acabado cartoon); si no, la común.
        const tc=k&&KC[i]&&mats[KC[i]]?.tinta,ir=tc?tc[0]:tr,ig=tc?tc[1]:tg,ib=tc?tc[2]:tb;
        let cr=ir,cg=ig,cb=ib,al=1;
        if(a){
          const m=mats[a],l=L[i],s2=m.v2;let t=s2?(l-m.corte+.17)/.34:m.dib?(l-m.corte+.06)/.12:(l-m.corte+.11)/.22;t=t<0?0:t>1?1:t*t*(3-2*t);
          const b=m.rgb,q=m.oscuro;cr=q[0]+(b[0]-q[0])*t;cg=q[1]+(b[1]-q[1])*t;cb=q[2]+(b[2]-q[2])*t;
          if(s2){// sombreado suave: terminador cálido, tercer tono de luz y luz de borde, sin brillo plástico
            const tm=1-Math.abs(2*t-1);if(s2.calido){const w=tm*s2.fuerza;cr+=(s2.calido[0]-cr)*w;cg+=(s2.calido[1]-cg)*w;cb+=(s2.calido[2]-cb)*w;}
            if(l>.45){const w=(l-.45)/.55*s2.luz;cr+=(s2.claro[0]-cr)*w;cg+=(s2.claro[1]-cg)*w;cb+=(s2.claro[2]-cb)*w;}
            const f=this.F[i],e=f<1?1-(f>0?f:0):0,w=e*e*e*s2.borde*(.35+.65*t);if(w>.004){cr+=(s2.bordec[0]-cr)*w;cg+=(s2.bordec[1]-cg)*w;cb+=(s2.bordec[2]-cb)*w;}}
          // Acabado cartoon: la piel que queda justo bajo la cara (el cuello) va en sombra, como la barbilla en el dibujo.
          if(m.dib?.barbilla&&t>0){const B=m.dib.barbilla,R=Math.round(this.radioBarbilla??(V.pxPorMetro*ss*.045));let hit=0;for(let d=2;d<=R;d+=2){const j=i-d*w;if(j<0)break;const q2=I[j];if(q2===B){hit=1;break;}if(q2!==a)break;}
            if(hit){cr=q[0];cg=q[1];cb=q[2];}}
          if(m.dib){// acabado cartoon: dos tonos nítidos y luz de borde fría en el contorno
            const f=this.F[i],e=f<1?1-(f>0?f:0):0,w=e*e*e*m.dib.borde;if(w>.004){cr+=(m.dib.bordec[0]-cr)*w;cg+=(m.dib.bordec[1]-cg)*w;cb+=(m.dib.bordec[2]-cb)*w;}}
          if(m.brillo&&l>.86){const u=(l-.86)/.14*m.brillo;cr+=(255-cr)*u;cg+=(255-cg)*u;cb+=(255-cb)*u;}
          if(m.pinta){c[0]=cr;c[1]=cg;c[2]=cb;m.pinta(UA[i],UB[i],c,t,l);cr=c[0];cg=c[1];cb=c[2];}
          if(k){const u=k/255;cr+=(ir-cr)*u;cg+=(ig-cg)*u;cb+=(ib-cb)*u;}
        }else al=k/255;
        R+=cr*al;G+=cg*al;B+=cb*al;A+=al;
      }}
      let a=A/n2;
      const e=(y>>1)*W2+Math.min(x>>1,W2-1),z=a>=.999&&!piso||e>=S.length?0:Math.max(S[e]/255*sombra,S2[e]/255*sombra*1.75);
      if(piso){piso[o]=zr;piso[o+1]=zg;piso[o+2]=zb;piso[o+3]=z*255;}
      const f=piso?a:a+z*(1-a);
      if(f<=0){out[o]=out[o+1]=out[o+2]=out[o+3]=0;continue;}
      const q=1/(n2*f),u=piso?0:z*(1-a)/f;
      out[o]=R*q+zr*u;out[o+1]=G*q+zg*u;out[o+2]=B*q+zb*u;out[o+3]=f*255;
    }
    return out;
  }
}
const hex=c=>Array.isArray(c)?c:[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
/** Material: color plano, sombra de dos tonos y comportamiento de la línea. */
export function material({color,oscuro,actor=0,grupo=0,linea=1,corte=.12,salto=.022,brillo=0,pinta=null,dosCaras=false,sinSombra=false,capa=0,holgura=.045}){
  const rgb=hex(color),o=oscuro?hex(oscuro):[rgb[0]*.74,rgb[1]*.70,rgb[2]*.78];
  return {rgb,oscuro:o,actor,grupo,linea,corte,salto,brillo,pinta,uv:!!pinta,dosCaras,sinSombra,capa,holgura};
}
