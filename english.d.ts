// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import type { Rig, Plan, PlanState, Frame, View, Vec2, Vec3, CpuPainter, GpuPainter } from 'joox-animation-engine';

export interface RigOptions {
  id:string; heightMeters:number; name?:string;
  proportions?:Partial<Record<'head'|'neck'|'torso'|'leg'|'arm'|'hand',number>>;
  anatomy?:Partial<Record<'muscle'|'thighs'|'calves'|'pelvis'|'chest'|'upperArms',number>>;
}
export interface Actor {
  rig:Rig; position?:Vec2; yawRadians?:number; startSeconds?:number;
}
export interface Prop {
  type?:'box'|'table'|'seat'|'shelf'|'furniture'|'cup'|'phone';
  size?:Vec3; position?:Vec2|Vec3; massKg?:number; yawRadians?:number;
  fixed?:boolean; friction?:number; color?:string; accentColor?:string;
}
export type Action = Readonly<{actor:string; atSeconds?:number; delaySeconds?:number}> & (
  | {type:'walk';to:Vec2}
  | {type:'turn';yawRadians:number}
  | {type:'wait';seconds:number}
  | {type:'pickUp';prop:string;hand?:'left'|'right'}
  | {type:'lift';prop:string}
  | {type:'putDown';on?:string;position?:Vec2}
  | {type:'handOff';toActor:string;prop?:string}
  | {type:'push'|'pull';prop:string;distanceMeters?:number;yawRadians?:number}
  | {type:'sit';seat:string}
  | {type:'stand'}
);
export interface Scene {
  actors:Readonly<Record<string,Actor>>; props?:Readonly<Record<string,Prop>>;
  actions?:readonly Action[]; durationSeconds?:number;
}
export interface EnglishPlan extends Plan { readonly durationSeconds:number; at(timeSeconds:number):PlanState; }
export interface RenderOptions {
  width?:number; height?:number; supersample?:number; pixelsPerMeter?:number;
  center?:Vec3; tiltRadians?:number; light?:Vec3;
}
export interface CpuRenderOptions extends RenderOptions {separateShadows?:boolean;}
export interface GpuRenderOptions extends RenderOptions {canvas?:object|null;three?:object|null;}
export interface Camera { x:number; y:number; zoom?:number; rotationRadians?:number; }
export interface EnglishFrame { rgba:Frame['rgba']; shadows:Frame['piso']; state:PlanState; view:View; }
export interface EnglishCpuPainter { readonly raw:CpuPainter; paint(timeSeconds:number,camera?:Camera):EnglishFrame; }
export interface EnglishGpuPainter extends EnglishCpuPainter { readonly raw:GpuPainter; dispose():void; }
export declare function createRig(options:RigOptions):Rig;
export declare function compileScene(scene:Scene):EnglishPlan;
export declare function createCpuPainter(plan:Plan,options?:CpuRenderOptions):EnglishCpuPainter;
export declare function createGpuPainter(plan:Plan,options?:GpuRenderOptions):Promise<EnglishGpuPainter>;
