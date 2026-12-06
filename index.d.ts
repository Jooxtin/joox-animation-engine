// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type Side = 'izq' | 'der';
export interface RigSpec {
  id: string; estatura: number; nombre?: string; version?: number;
  proporciones?: Partial<Record<'cabeza'|'cuello'|'torso'|'pierna'|'brazo'|'mano',number>>;
  anatomia?: Readonly<Record<string,number>>;
  topologia?: { brazos?: readonly Side[]; piernas?: readonly Side[] };
  limites?: Readonly<Record<string,number|Vec2>>;
  cuerpo?: Readonly<Record<string,unknown>>;
  aspecto?: Readonly<Record<string,unknown>>;
  [field: string]: unknown;
}
export interface Rig {
  readonly id: string; readonly estatura: number; readonly nombre: string; readonly version: number;
  readonly largo: Readonly<Record<string,number>>;
  readonly topologia: { readonly brazos: readonly Side[]; readonly piernas: readonly Side[] };
  readonly [field: string]: unknown;
}
export interface ActorSpec { rig: Rig; en?: Vec2; mira?: number; desde?: number; [field: string]: unknown; }
export interface PropSpec { tipo?: string; medidas?: Vec3; en?: Vec2|Vec3; giro?: number; masa?: number; roce?: number; fijo?: boolean; [field: string]: unknown; }
export declare const ACCIONES: readonly ['levantar','tomar','beber','usar','dejar','empujar','arrastrar','sentarse','pararse','entregar','girar','ir','acercarse','esperar','decir','apoyar','mostrar','inclinarse','reir','mirar','expresar','volverse','reaccionar','asentir','negar','senalar','saludar','cambiarMano'];
export type ActionName = typeof ACCIONES[number];
export interface ActionSpec { actor: string; hace: ActionName; t?: number; retraso?: number; [field: string]: unknown; }
export interface SceneSpec {
  actores: Readonly<Record<string,ActorSpec>>; objetos?: Readonly<Record<string,PropSpec>>;
  acciones?: readonly ActionSpec[]; duracion?: number; choques?: boolean;
  [field: string]: unknown;
}
export interface PlanEvent { readonly tipo: string; readonly t: number; readonly [field: string]: unknown; }
export interface PlanState {
  readonly t: number;
  readonly actores: Readonly<Record<string,Readonly<Record<string,unknown>>>>;
  readonly objetos: Readonly<Record<string,{readonly p: Vec3; readonly q: readonly [number,number,number,number]}>>;
}
export interface Plan {
  readonly duracion: number; readonly eventos: readonly PlanEvent[]; readonly avisos: readonly unknown[];
  en(seconds: number, actors?: readonly string[]|null): PlanState;
}
export interface CameraPose { x: number; y: number; zoom?: number; rotation?: number; }
export interface View {
  readonly W: number; readonly H: number; readonly ss: number; readonly escala: number;
  readonly centro: Vec3; readonly pxPorMetro: number;
  escenario(point: Vec3): Vec3; pantalla(point: Vec3): Vec3;
}
export interface Frame {
  rgba: Uint8ClampedArray; piso: Uint8ClampedArray|null; estado: PlanState; vista: View;
}
export interface PainterOptions {
  W?: number; H?: number; ss?: number; escala?: number; centro?: Vec3; picado?: number; luz?: Vec3;
  camara?: (seconds: number, state: PlanState, base: View)=>CameraPose|null;
}
export interface CpuOptions extends PainterOptions { trazo?: number; estilo?: Readonly<Record<string,unknown>>; }
export interface GpuOptions extends PainterOptions { canvas?: object|null; three?: object|null; }
export interface CpuPainter { readonly base: View; pintar(seconds: number, options?: {camara?: CameraPose|null}): Frame; }
export interface GpuPainter extends CpuPainter { readonly gpu: true; dispose(): void; }
export declare const VERSION_CONTRATO: number;
export declare class ErrorContrato extends Error { readonly campo: string; constructor(campo:string, message:string); }
export declare class ErrorPlan extends Error { readonly codigo: string; readonly datos: Readonly<Record<string,unknown>>; constructor(code:string, message:string, data?:Readonly<Record<string,unknown>>); }
export declare class ErrorGuion extends Error { readonly errores: readonly ScriptIssue[]; constructor(issues:readonly ScriptIssue[]); }
export declare function crearRig(spec: RigSpec): Rig;
export declare function compilar(scene: SceneSpec): Plan;
export declare function esfuerzoDe(rig: Rig, kg: number): number;
export declare function crearPintor(plan: Plan, options?: CpuOptions): CpuPainter;
export declare function crearPintorGPU(plan: Plan, options?: GpuOptions): Promise<GpuPainter>;
export declare function auditar(plan: Plan, options?: {fps?:number; desde?:number; hasta?:number}): Readonly<Record<string,unknown>>;
export declare function resumen(metrics: Readonly<Record<string,unknown>>): Readonly<Record<string,unknown>>;
export interface Lexicon { actores?: Readonly<Record<string,readonly string[]>>; objetos?: Readonly<Record<string,readonly string[]>>; }
export interface ScriptIssue { readonly linea: number; readonly codigo: string; readonly mensaje: string; readonly opciones?: readonly string[]; }
export declare function interpretar(source: string, lexicon: Lexicon): {acciones:ActionSpec[]; errores:ScriptIssue[]};
export declare function exigirGuion(source: string, lexicon: Lexicon): ActionSpec[];
export interface CameraViewport {x:number; y:number; width:number; height:number; cx:number; cy:number;}
export interface CameraKey {
  time:number; shot?:string; x?:number; y?:number; zoom?:number; rotation?:number;
  focus?:Vec2; target?:Vec2|string; lag?:number; ease?:string;
}
export interface CameraTrack {
  keys:readonly CameraKey[]; shake?:{start:number;end:number;x?:number;y?:number;rotation?:number;frequency?:number;seed?:number};
}
export declare const cameraShots: Readonly<Record<'wide'|'medium'|'close'|'detail',{readonly zoom:number; readonly focus:Vec2}>>;
export declare function cameraView(viewBox:string): CameraViewport;
export declare function sampleCamera(seconds:number, track:CameraTrack, view:CameraViewport, resolve?:(target:string,time:number)=>Vec2|null): Required<CameraPose>;
export interface Timeline {
  seek(seconds:number): Timeline; time():number; time(seconds:number):Timeline;
  duration():number; totalDuration():number; progress():number; progress(value:number):Timeline;
}
export interface CompositeOptions {
  lienzo: object; escena?: SceneSpec; plan?:Plan; id?:string; vista?:CpuOptions;
  ss?:number; camara?:CameraTrack|null; decorado?:Readonly<Record<string,unknown>>;
  luz?:boolean; diagnostico?:boolean; pintor?:CpuPainter;
  fondo?:(ctx:unknown,view:View,seconds:number,look:CinematicLook)=>void;
  antes?:(ctx:unknown,view:View,seconds:number,state:PlanState)=>void;
  despues?:(ctx:unknown,view:View,seconds:number,state:PlanState)=>void;
}
export interface CinematicLook {
  readonly enabled:boolean;
  material<T>(category:string,base:T): T|Readonly<Record<string,unknown>>;
  pintarFondo(context:object,image?:object,options?:Readonly<Record<string,unknown>>):boolean;
  contacto(context:object,options:Readonly<Record<string,unknown>>):void;
  iluminarCapa(context:object,options?:Readonly<Record<string,unknown>>):void;
}
export declare function montar(options:CompositeOptions & ({escena:SceneSpec}|{plan:Plan})): {plan:Plan; dibujar(seconds:number):PlanState & {camara:CameraPose|null}; tl:Timeline};
export declare function pintarDecorado(context:object,view:View,options?:Readonly<Record<string,unknown>>):void;
export declare function crearLookCinematico(options?:{enabled?:boolean}): CinematicLook;
