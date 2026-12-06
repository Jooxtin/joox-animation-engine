// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// Blends are stateless; the opt-in profile does not alter bone lengths or tolerances.
import {clamp,suave,mul} from './vec.mjs';

/** Maintain cross-section area while reshaping the proximal arm as it raises. */
export function shoulderSection(ring,shoulder,upperLength,elevation){
  if(!(upperLength>0)||!Number.isFinite(elevation))return ring;
  const width=upperLength*.48;
  const local=1-suave(clamp(Math.abs(ring.s-shoulder)/width));
  const pose=suave(clamp((elevation-.35)/1.15));
  const stretch=Math.sqrt(1+.24*local*pose);
  return stretch===1?ring:{...ring,u:mul(ring.u,stretch),v:mul(ring.v,1/stretch)};
}

/** Redistribute no more than 1.8 cm of support target toward loaded feet in ground contact. */
export function supportCorrection(samples,legacy,maxShift=.018){
  let total=0, x=0,z=0;
  for(const {point,load,lift} of samples){
    const grounded=1-suave(clamp((lift-.004)/.046));
    const weight=clamp(load,0,1)*grounded;
    total+=weight;x+=point[0]*weight;z+=point[1]*weight;
  }
  if(total<.05)return legacy;
  const dx=x/total-legacy[0],dz=z/total-legacy[1],distance=Math.hypot(dx,dz);
  if(distance<1e-12)return legacy;
  const blend=Math.min(1,maxShift/distance);
  return [legacy[0]+dx*blend,legacy[1]+dz*blend];
}

/** Stagger the visual curl from the inner finger to the outer finger.
 * Vanishes continuously at both curl extremes and as a scripted grip takes over.
 */
export function fingerCurl(curl,index,contactWeight){
  const c=clamp(curl*1.06),freedom=1-suave(clamp(contactWeight));
  const stagger=Math.min(c,1-c)*.48;
  return clamp(curl*(1+.06*index))*(1-freedom)+(c+(index-1)*stagger)*freedom;
}

/** Small anticipation, main movement and settling rebound, all within the original action window. */
export function reactionPulses(duration){
  if(!Number.isFinite(duration)||duration<.25)return [[.14,Math.max(.02,(duration||0)*1.05),1]];
  const d=duration;
  return [[.06,.17*d,-.20],[.10+.16*d,.68*d,1],[.10+.79*d,.26*d,-.14]];
}

/** Stateless secondary motion: lag sampled analytically from the absolute-time tracks. */
export function secondaryLag(turnNow,turnPrior,accelForward){
  const yaw=(turnNow*.34+turnPrior*.66);
  return {lateral:clamp(-yaw*.075,-.035,.035),back:clamp(-accelForward*.70,-.028,.028)};
}
