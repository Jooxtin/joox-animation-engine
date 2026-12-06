// Pistas por tiempo absoluto. Las transiciones se suman, así que dos acciones
// solapadas se mezclan sin decidir un orden ni integrar fotogramas.
import {clamp,lerp,minjerk,suave,add,sub,mul,mix,norm,rot,qSlerp,qEje,envolver} from './vec.mjs';
const campana=x=>x<=0||x>=1?0:16*x*x*(1-x)*(1-x);
/** 0→1 con anticipación y asentamiento opcionales; velocidad continua. */
export const gesto=(u,antic=0,rebote=0)=>minjerk((u-.10*(antic>0))/(1-.10*(antic>0)-.16*(rebote>0)))-antic*campana(u/.34)+rebote*campana((u-.74)/.40);
export class Canal{
  constructor(v=0){this.base=v;this.fin=v;this.pasos=[];}
  ir(t,d,valor,{antic=0,rebote=0}={}){const k=valor-this.fin;this.fin=valor;if(Math.abs(k)>1e-9||antic||rebote)this.pasos.push({t,d:Math.max(.02,d),k,antic,rebote});return this;}
  pulso(t,d,k){this.pasos.push({t,d,k,pulso:true});return this;}
  en(t){let v=this.base;for(const p of this.pasos){const u=(t-p.t)/p.d;if(u<=0)continue;v+=p.k*(p.pulso?campana(u):u>=1.2?1:gesto(u,p.antic,p.rebote));}return v;}
}
/** Pies: cada paso es un intervalo; fuera de él la suela no se mueve. */
export class Pie{
  constructor(p,yaw){this.p=p;this.yaw=yaw;this.pasos=[];}
  get fin(){const u=this.pasos.at(-1);return u?{p:u.p1,yaw:u.yaw1}:{p:this.p,yaw:this.yaw};}
  paso(t0,d,p1,yaw1,alza=.07){const f=this.fin;this.pasos.push({t0,t1:t0+d,p0:f.p,yaw0:f.yaw,p1,yaw1,alza});}
  en(t){
    let a={p:this.p,yaw:this.yaw,y:0,talon:0,aire:0};
    for(const s of this.pasos){
      if(t<s.t0)break;
      const u=clamp((t-s.t0)/(s.t1-s.t0)),m=minjerk(clamp((u-.04)/.90)),dy=envolver(s.yaw1-s.yaw0);
      const largo=Math.hypot(s.p1[0]-s.p0[0],s.p1[1]-s.p0[1]);
      // Despega primero el talón y aterriza casi plano; la altura depende del largo del paso.
      a={p:[lerp(s.p0[0],s.p1[0],m),lerp(s.p0[1],s.p1[1],m)],yaw:s.yaw0+dy*m,y:s.alza*(.45+Math.min(1,largo/.3)*.55)*campana(clamp(u*.98+.01))**.8,
        talon:u<1?(.46*campana(u/.62)-.17*campana((u-.52)/.47))*Math.min(1,.30+largo/.40):0,aire:u>0&&u<1?1:0};
    }
    return a;
  }
  /** Cuánto del peso debe estar en el otro pie: media móvil exacta del tiempo en el aire. */
  fase(t,h=.19){let f=0;for(const s of this.pasos){if(t<s.t0-h)break;f+=suave((t-s.t0+h)/(2*h))-suave((t-s.t1+h)/(2*h));}return f;}
}
export const poseMezcla=(a,b,s,arco=0)=>({p:add(mix(a.p,b.p,s),[0,arco*4*s*(1-s),0]),q:qSlerp(a.q,b.q,s)});
