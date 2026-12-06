# Experimental WebGL 2 backend

JAE's CPU painter is the default and needs no optional dependency. Use the GPU painter when you have a browser WebGL 2 context and a compatible Three.js `~0.180.0` ES module. Three is an optional peer under its [own MIT license](https://github.com/mrdoob/three.js/blob/r180/LICENSE) and is not bundled in the alpha tarball. The GPU constructor loads it only when requested; importing JAE does not require it.

## Inject Three from the host

The host must supply a **local** Three module or resolve the bare `three` import with its bundler or import map. When running JAE's local Lab server, an existing compatible peer installed under the package's `node_modules/three` can be served from `/node_modules/three/build/three.module.js`. The server does not install the peer or fetch it from a CDN.

For an existing compiled `plan`, construct the painter in a browser module:

```js
import { crearPintorGPU } from '/index.mjs';
import * as three from '/node_modules/three/build/three.module.js';

async function renderStill(plan, displayCanvas) {
  const W = 320, H = 240;
  const gpuCanvas = document.createElement('canvas');
  const painter = await crearPintorGPU(plan, { W, H, ss: 1, canvas: gpuCanvas, three });
  try {
    const frame = painter.pintar(plan.duracion / 2);
    displayCanvas.width = W;
    displayCanvas.height = H;
    const context = displayCanvas.getContext('2d');
    context.putImageData(new ImageData(new Uint8ClampedArray(frame.rgba), W, H), 0, 0);
  } finally {
    painter.dispose();
  }
}
```

This copies only the foreground into a separate display canvas. To compose a complete frame, draw the background and blend the `piso` shadow layer before the foreground. For multiple frames, keep one painter for the lifetime of the scene and release it on teardown, not after every frame. Copy buffers retained past a subsequent paint.

If Three cannot load or the browser cannot create WebGL 2, select the CPU renderer. Browser and driver support still matter. An optional npm peer in a Node environment does not create an HTML canvas or provide a WebGL context.

## Verified scope

Local Chromium exercised the compiled package with an injected Three r180 module and real WebGL 2 running on **SwiftShader**. The strict test checked repeated draws, resource release, disposal behavior, and preservation of a caller-owned canvas/context. The benchmark measures software rendering and synchronous output, not a physical GPU, VRAM budget, or display refresh rate. Package verification specifically used injection; it did not test every bundler or browser peer resolution path.

The Community Lab records WebM previews using CPU rendering, independent of the optional WebGL preview preference. See the [Lab guide](../lab/README.md#record-a-video-preview).
