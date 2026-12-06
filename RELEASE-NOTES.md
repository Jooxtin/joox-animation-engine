# Joox Animation Engine Community 0.1.0-alpha.4

The first Community alpha brings the standalone procedural engine and its local Character Rig Lab together. Start with Signal Relay and scrub to the point where two characters share their grip on a case; then stage an interaction of your own.

## Highlights

- Launch the Lab locally from npm or the source checkout.
- Stage procedural actors and props, edit ordered actions, and scrub the compiled timeline.
- Open and save editable JSON projects.
- Export short WebM previews locally in supported browsers.
- Explore three original presets: Transit Beacon, Signal Relay, and Silhouette Study.

## Install this alpha

```sh
npm install --omit=peer joox-animation-engine@0.1.0-alpha.4
npm exec -- joox-animation-engine lab
```

Use Node.js 22, 24 or 26 and a recent Chromium-based browser. The npm dist-tag is `alpha`.

## Known limits

- WebM previews are silent, capped at 15 seconds and 640×360, and recorded in real time. Some players may not show a duration even when the file plays correctly.
- The default CPU path does not require Three.js; WebGL 2 is experimental.
- The API and scene format may change before 1.0.

Copyright 2026 Jooxtin. Apache License 2.0.
