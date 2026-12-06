// JAE (Joox Animation Engine) — API pública del paquete standalone v0.1.0-alpha.
// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// Implementaciones originales de Jooxtin; el historial y los avisos aplicables están en AUTHORS.md y NOTICE.md.
export {crearRig,ErrorContrato,esfuerzoDe,VERSION_CONTRATO} from './engine/nucleo/contrato.mjs';
export {compilar,ACCIONES,ErrorPlan} from './engine/nucleo/plan.mjs';
export {crearPintor} from './engine/nucleo/escena.mjs';
export {crearPintorGPU} from './engine/nucleo/escena-gpu.mjs';
export {auditar,resumen} from './engine/nucleo/auditoria.mjs';
export {interpretar,exigirGuion,ErrorGuion} from './engine/nucleo/guion.mjs';
export {montar} from './engine/composicion.mjs';
export {pintarDecorado} from './engine/decorado.mjs';
export {cameraShots,cameraView,sampleCamera} from './comun/camera.mjs';
export {crearLookCinematico} from './comun/look-cinematico.mjs';
