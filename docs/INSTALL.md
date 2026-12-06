# Installation and offline use

Node.js **22, 24 or 26** is recommended. For Character Rig Lab and its video preview, use a recent Chromium-based browser. The CPU path needs no optional dependency and works offline.

## Run from source

From the checkout root:

```sh
npm run lab
```

Open [http://127.0.0.1:8080/lab/](http://127.0.0.1:8080/lab/) in your browser. The server listens on loopback only; stop it with Ctrl+C. Opening the HTML directly as `file://` does not load the modules correctly.

## Install from npm

Run these commands in your project:

```sh
npm install --omit=peer joox-animation-engine@0.1.0-alpha.4
npm exec -- joox-animation-engine lab
```

Use the exact version above or the `alpha` dist-tag. The CPU Lab runs locally after installation.

## Install from a local tarball

From the source checkout, create a local tarball:

```sh
npm pack --offline --pack-destination ..
```

This verifies the allowlist and writes `joox-animation-engine-0.1.0-alpha.4.tgz` in the parent directory, outside the source checkout. In a separate project, install that file and launch the installed CLI:

```sh
npm install --offline --ignore-scripts --omit=peer /path/to/joox-animation-engine-0.1.0-alpha.4.tgz
npm exec --offline -- joox-animation-engine lab
```

The installed command accepts `joox-animation-engine lab --port 8090` when port 8080 is in use:

```sh
npm exec --offline -- joox-animation-engine lab --port 8090
```

These commands use local files and do not publish anything. No registry release is assumed. Import `joox-animation-engine` from your own ES modules after installing.

## Optional graphics support

The [experimental WebGL 2 path](GPU.md) needs a compatible local Three.js `0.180.x` module. The Lab falls back to CPU if WebGL or Three.js is unavailable. Video previews always use CPU rendering in the browser; see [Lab guide](../lab/README.md#record-a-video-preview).
