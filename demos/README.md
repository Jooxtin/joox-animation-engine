# Built-in procedural demonstrations

Community includes two complete starter scenes. Both are original and asset-free: procedural actors, props, light and cameras, with no internet access or external media required.

| Starter scene | Running time | What to look for |
|---|---:|---|
| **Transit Beacon** | 7.46 s | A planted stride, a point toward the beacon and a wave. Try changing the actor’s proportions, then scrub to see the pose at a specific time. |
| **Signal Relay** | 11.48 s | Two actors lift and hand off a case, then place it on a table. Scrub near 5.8 s to see the shared grasp. |
| Silhouette Study | 5.94 s | An additional reference preset for comparing proportions and a sit/rise under studio light. |

Start Character Rig Lab with `npm run lab` from the checkout, or `npm exec -- joox-animation-engine lab` after installing the package. Follow the localhost URL printed by the launcher. Pick a built-in preset to preview it, then choose **New scene** to create your own scene with a starter actor. **Edit scene** returns to your custom scene editor; it does not make a copy of a built-in preset. **Save project** downloads editable JSON. **Export WebM** records the current stage in a browser that supports WebM recording. Recording runs locally in real time, and **Cancel** stops it without saving a file. Video export is currently silent.

The public package also exports the same scenes programmatically:

```js
import {compilar, crearPintor} from 'joox-animation-engine';
import {DEMO_PRESETS} from 'joox-animation-engine/demos';

const demo = DEMO_PRESETS.find(preset => preset.id === 'relay').create();
const plan = compilar(demo.scene);
const painter = crearPintor(plan, {...demo.view, camara: demo.camera});
const {rgba, piso, vista} = painter.pintar(plan.duracion / 2);
```

`rgba` is the foreground and `piso` is the shadow overlay. For a browser
stage, render `pintarDecorado(context2D, vista, demo.decorado)` before compositing
the two overlays. Use `demo.background` as a fallback CSS backdrop. The view
defaults to 720×420; scale `escala` with the canvas height if resizing.

Run `node --test demos/presets.test.mjs` from the checkout for the prepared
scenes' sampled physical checks, framing and deterministic seeking. These
checks describe the built-in presets, not arbitrary custom scenes.
