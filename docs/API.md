# Public API and scene contracts

Import from `index.mjs` in a local built checkout, or from `joox-animation-engine` when consuming its local tarball. Public property names are preserved in Spanish. Use the root export or a documented subpath instead of relying on internal directory paths.

## Package subpaths

| Import | Exports |
| --- | --- |
| `joox-animation-engine/adapters` | `cuerpoBase` for procedural body presets, `generarPersonaje` for seeded character specs, `rigDesdeLaboratorio` for Lab rig data, and `validarModelo` / `laminasModelo` for model validation and SVG layers. Also exposes the preset tables `CUERPOS`, `RANGOS`, `SILUETAS` and `ESTILOS`. The two measured legacy cast profiles are not included. |
| `joox-animation-engine/gpu` | `crearPintorGPU`, the same optional WebGL painter exported at the root. Importing it alone does not load Three.js. |
| `joox-animation-engine/demos` | `DEMO_PRESETS`, the standalone procedural demo catalog. |

After [installing the local tarball](INSTALL.md#install-from-a-local-tarball), try these imports:

```js
import { crearRig, compilar } from 'joox-animation-engine';
import { cuerpoBase } from 'joox-animation-engine/adapters';
import { crearPintorGPU } from 'joox-animation-engine/gpu';
import { DEMO_PRESETS } from 'joox-animation-engine/demos';

const rig = crearRig({ id: 'nova', ...cuerpoBase('delgado', { estatura: 1.65 }) });
const { scene } = DEMO_PRESETS[0].create();
console.log(rig.id, compilar(scene).duracion, typeof crearPintorGPU);
```

The example imports the GPU function without starting WebGL. See [WebGL setup](GPU.md) to create a GPU painter.

## English façade (optional)

Use `joox-animation-engine/english` for English field names and explicit units. It delegates to the same engine and leaves the original Spanish API available. Rigs can be shared unchanged between both APIs, and an English plan still supports the Spanish `duracion` and `en(t)` interface.

```js
import { createRig, compileScene, createCpuPainter } from 'joox-animation-engine/english';

const rig = createRig({ id: 'nova', heightMeters: 1.65 });
const plan = compileScene({
  actors: { nova: { rig, position: [-0.65, 0], yawRadians: 1.2 } },
  actions: [{ actor: 'nova', type: 'walk', to: [0.25, 0] }],
});
const painter = createCpuPainter(plan, { width: 160, height: 96, supersample: 1 });
console.log(painter.paint(plan.durationSeconds / 2).rgba.length); // 61440
```

The curated actions are `walk`, `turn`, `wait`, `pickUp` (one-handed props), `lift`, `putDown`, `handOff`, `push`, `pull`, `sit` and `stand`. Timing uses seconds; positions and sizes use meters; yaw, tilt and camera rotation use radians. Invalid or unknown English fields throw rather than being silently ignored. Use the Spanish API for the complete action vocabulary, custom rig fields and low-level configuration. Planner and rig errors retain their original diagnostic codes and messages.

`createGpuPainter` is asynchronous and still requires optional Three/WebGL. Use its `dispose()` at teardown. `createCpuPainter` can return a separate shadow buffer with `separateShadows: true`; otherwise `frame.shadows` can be null. Both paths return reusable pixel arrays, not image files.

## Rig and timeline

| Export | Contract |
| --- | --- |
| `crearRig(spec)` | Build a biped rig from an `id` (lowercase letters, digits and hyphens) and `estatura` in meters; `proporciones`, `cuerpo`, `anatomia`, `topologia` and `limites` customize it. Invalid fields throw `ErrorContrato`, whose `campo` names the field. |
| `VERSION_CONTRATO` | Rig input contract version; it is separate from the package's version. |
| `esfuerzoDe(rig, kg)` | Compute a normalized effort estimate for a load. It is an animation heuristic, not a physical capacity prediction. |
| `compilar(escena)` | Compile actor, object and action records. The plan exposes `duracion` in seconds and `en(t)` for explicit-time state. Invalid or infeasible actions can throw `ErrorPlan`; inspect its `codigo`. |
| `ACCIONES` | Recognized action names; fields are action-specific. Start from a demo to see a valid combination. |

A minimal scene has `actores` keyed by actor ID, optional `objetos` keyed by prop ID, and an `acciones` list. An actor's `en` is a ground-plane `[x, z]` position and `mira` is its yaw in radians. For props, `medidas` holds width, height and depth; `en` can be a ground-plane position or `[x, groundHeight, z]` positioning the base. Distances use meters, times use seconds, and rig joint limits are input in degrees. Do not assume every angle-bearing field uses the rig-limit unit.

For a custom body, `cabeza + cuello + torso + pierna` must total 1 within 0.015. These values describe proportions of standing height; they are not lengths in meters. The engine permits fewer arms, but expects two legs. `limites` and `anatomia` are validated, not silently coerced. For predictable replay, pass explicit time rather than summing rendering delays.

### Closed Spanish script parser

`interpretar(texto, lexico)` returns `{ acciones, errores }` without compiling the result. Supply a lexicon mapping IDs to arrays of aliases under `actores` and `objetos`. `exigirGuion` returns actions or throws `ErrorGuion`, whose `errores` include source line numbers. This is a closed grammar, not free-form text-to-animation or an AI parser.

```js
import { interpretar, exigirGuion } from './index.mjs';

const lexico = { actores: { nova: ['Nova'], atlas: ['Atlas'] }, objetos: {} };
const result = interpretar('Nova saluda a Atlas.', lexico);
console.log(result.errores);
const actions = exigirGuion('Nova saluda a Atlas.', lexico);
console.log(actions[0].hace); // saludar
```

## Render and composite

- **`crearPintor(plan, options)`** returns a CPU painter synchronously. Common options are `W`, `H`, `ss` (supersampling), `escala` (projection scale), `centro`, `picado`, and `luz`. Choose small dimensions when developing a scene.
- **`await crearPintorGPU(plan, options)`** creates a WebGL 2 painter with an optional `canvas` and `three`. Its returned painter supports the same basic frame operation. Always call `dispose()` in a `finally` block; a disposed painter cannot paint again. Prefer separate 2D display and WebGL canvases.
- **`pintor.pintar(t, { camara })`** yields `{ rgba, piso, estado, vista }`. The two pixel buffers contain foreground and shadow/layer data. Render the background first, then composite the shadow and foreground if you need a finished frame. Copy pixel buffers when retaining them; the painter may reuse its storage.
- **`montar({ lienzo, escena, ... })`** is a browser convenience for a 2D canvas. It can accept a compiled plan, camera track and injected painter, and returns a `tl` timeline with `seek(t)`. This compatibility bridge also uses browser globals; keep it out of headless Node. To control ownership and disposal yourself, call the lower-level painters.
- **`pintarDecorado(ctx, vista, options)`** draws a procedural background; **`crearLookCinematico(options)`** supplies optional canvas-based lighting and grading, not a physics light solver.

## Camera and audit

`cameraShots` supplies framing defaults. `cameraView('0 0 320 240')` makes a viewport; `sampleCamera(seconds, {keys}, viewport, resolve?)` evaluates a nonempty track of finite-time keys and returns a camera pose. It sorts a copy rather than changing the track. Use `resolve` for tracked targets; supply projected viewport coordinates, not world positions.

`auditar(plan, { fps, desde, hasta })` samples diagnostics such as reach, contact, penetration and support; `resumen(metrics)` formats values for review. An audit is sampling, not a theorem about all times or configurations. Do not lower tolerances to make a changed scene pass.

## Demo preset contract

The `joox-animation-engine/demos` subpath (locally `demos/index.mjs`) exports `DEMO_PRESETS`: entries have an ID, title, description and a `create()` factory. Factories supply a raw scene plus optional camera, view and background values. Some presets also supply procedural decor options.
