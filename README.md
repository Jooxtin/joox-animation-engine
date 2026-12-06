<p align="center">
  <img src="https://raw.githubusercontent.com/Jooxtin/joox-animation-engine/v0.1.0-alpha.4/media/jae-mark.svg" width="132" alt="JAE Community rig mark">
</p>

# Joox Animation Engine Community

[![Community checks](https://github.com/Jooxtin/joox-animation-engine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Jooxtin/joox-animation-engine/actions/workflows/ci.yml)
[![npm alpha](https://img.shields.io/npm/v/joox-animation-engine/alpha?label=npm%20alpha&color=5bc7a4)](https://www.npmjs.com/package/joox-animation-engine)
[![Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-8e75c9)](https://github.com/Jooxtin/joox-animation-engine/blob/main/LICENSE)

**Give a character a scene, a goal, and something to do.**

Joox Animation Engine (JAE) is an open-source 2D/2.5D procedural character animation engine by **Jooxtin**. Its local **Character Rig Lab** lets you stage actors and props, sequence actions, and scrub the result in your browser. No account, cloud service, AI model, or dedicated GPU is required for the CPU workflow.

![Character Rig Lab showing two characters handing off a yellow case in Signal Relay](https://raw.githubusercontent.com/Jooxtin/joox-animation-engine/v0.1.0-alpha.4/media/character-rig-lab.png)

*Signal Relay, rendered in the Lab. Scrub to about 5.8 seconds to inspect the shared grasp.*

## Try the Lab

Use Node.js **22, 24 or 26** and a recent Chromium-based browser.

**From source:** run `npm run lab` in the checkout. Open the URL printed by the launcher (normally `http://127.0.0.1:8080/lab/`).

**From npm:**

```sh
npm install --omit=peer joox-animation-engine@0.1.0-alpha.4
npm exec -- joox-animation-engine lab
```

1. Open **Transit Beacon** and drag the playhead. Try changing a character's proportions in the inspector.
2. Choose **New scene** to stage your own actors, props, and actions. Select **Apply changes** to preview your edit.
3. Use **Save project** to keep editable JSON, or **Export WebM** to make a short video preview.

[See the scene editor](https://raw.githubusercontent.com/Jooxtin/joox-animation-engine/v0.1.0-alpha.4/media/scene-editor.png) · [Full installation guide](docs/INSTALL.md) · [Lab guide](lab/README.md)

## Original demos

| Scene | Try this |
| --- | --- |
| **Transit Beacon** | Follow a stride, point, and wave. [Download the Lab's 7-second WebM export](https://raw.githubusercontent.com/Jooxtin/joox-animation-engine/v0.1.0-alpha.4/media/transit-beacon.webm). |
| **Signal Relay** | See two actors pick up, hand off, and set down a case. |
| **Silhouette Study** | Compare character proportions through a sit-to-stand movement. |

All three demos are built into the Lab and run locally. [Explore the demos from JavaScript](demos/README.md).

## Render a frame in JavaScript

After installing the package, save this example as `frame.mjs` and run `node frame.mjs`. From the source checkout, replace the import specifier with `./index.mjs`.

```js
import { crearRig, compilar, crearPintor } from 'joox-animation-engine';

const rig = crearRig({ id: 'nova', estatura: 1.65 });
const plan = compilar({
  actores: { nova: { rig, en: [-0.65, 0], mira: 1.2 } },
  acciones: [{ actor: 'nova', hace: 'ir', a: [0.25, 0] }],
});
const painter = crearPintor(plan, { W: 320, H: 240, ss: 1, escala: 90 });
const frame = painter.pintar(plan.duracion / 2);
console.log(frame.rgba.length); // 307200 bytes of raw RGBA
```

[API reference, including the English façade](docs/API.md)

## What to expect from this alpha

WebM is a local, real-time preview: silent, 640×360, up to 15 seconds. Keep the editable JSON separately. The CPU renderer is the default; [WebGL 2](docs/GPU.md) is optional and experimental. APIs and scene formats may change before 1.0.

[Contributing](CONTRIBUTING.md) · [Reporting security issues](SECURITY.md) · [Authorship](AUTHORS.md) · [Notices](NOTICE.md)

Copyright 2026 Jooxtin. Licensed under [Apache License 2.0](LICENSE).
