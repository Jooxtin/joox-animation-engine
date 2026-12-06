# Contributing to JAE Community

Use Node.js 22, 24 or 26. Changes can be developed and tested offline from the source checkout.

1. Reproduce the behavior with a small procedural scene. Include the rig, prop dimensions, exact sample time, and expected and actual results.
2. Edit the implementation and add the smallest useful regression test. For animation timing, sample either side of the action boundary and seek backward as well as forward.
3. Run `npm run build` and `npm test`. Use `npm run lab` to check changes to the workbench in the browser. For renderer issues, identify whether you used CPU, software WebGL or physical GPU hardware.
4. Keep examples offline and procedural. Preserve applicable license notices and identify external material; do not add assets you cannot redistribute.
5. State what you could not verify. Avoid weakening validation or animation tolerances simply to pass a test.

General bugs can be discussed openly when an issue tracker is available. For reports that could put users at risk, follow [SECURITY.md](SECURITY.md).
