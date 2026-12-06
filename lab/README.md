# Character Rig Lab

Run `npm run lab` from the source checkout or [launch the installed CLI](../docs/INSTALL.md#install-from-a-local-tarball). Open the loopback URL printed in your terminal. The Lab compiles, renders and stores nothing on a remote server.

## Explore a scene

- Start with **Transit Beacon** for motion and gestures or **Signal Relay** for a pickup, two-person handoff and tabletop placement. Choose **Silhouette Study** for body-shape and lighting contrasts.
- Play or scrub the timeline. When focus is outside an input, Space toggles playback, Left/Right step through time, and Home resets the playhead.
- Change the camera, lighting or rig overlay. Edit body dimensions and prop placement; when the planner rejects a change, the last valid scene stays on screen.

## Edit and save

Choose **New scene** to stage a custom scene. Use the Actors, Props and Actions tabs to place characters, add props and order actions. Select **Apply changes** to compile and preview. The compiled timeline shows when the planner actually schedules each action. A rejected action can indicate insufficient reach, a blocked path or a prop that is not held; change the scene rather than bypassing the check.

Use the session export to keep editable work in JSON. Scene files are limited to 48 KiB, six actors, twelve props and 28 actions. Legacy preset-session JSON files remain supported, with a 16 KiB limit. **Import character** and **Export character** work with portable procedural profiles up to 16 KiB; [example-character.json](example-character.json) is a sample. This is not an importer for meshes, images, scripts or URLs. No autosave is provided; save before closing the page.

## Record a video preview

Use the WebM export control to record up to **15 seconds** from the compiled scene. Recording uses the CPU painter at **640×360**, is **silent**, and targets **24 fps** in real time. Actual frame delivery depends on the browser and computer. Use a recent Chromium-based browser with MediaRecorder support, keep the tab visible, and cancel if you do not want to finish the recording. A browser without the required support cannot export WebM; JSON saves are still available.

The finished video downloads locally. It is a preview, not an editable scene file or an offline frame-by-frame render. Save your work as JSON separately.

The WebGL 2 preview is [optional and experimental](../docs/GPU.md); the Lab uses CPU if the peer or graphics context is unavailable.
