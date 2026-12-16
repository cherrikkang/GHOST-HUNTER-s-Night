# Special Ghost Shotgun crystal capture

Uses the hunting scene's existing opaque hit testing and animation clock. Only `shotgun` triggers this effect; other equipment keeps its own capture path. The target is locked immediately, and the room counter increments through the existing guarded `finishCapture` only after 1250ms.

The invisible muzzle plane shares the PNG's fit, aim, recoil and 33.5-degree transform. Its marker is 12% across / 46% down the original art. Three pink/purple bolts launch after 100ms, spread along a narrow curved fan and meet at the frozen target at 400ms. A translucent faceted rainbow bubble surrounds the ghost, which squashes and bounces twice until 880ms. The bubble contracts locally into a gem, followed by star fragments; no attraction toward the gun is used.

SVG gradients, thin highlights and stable polygons provide the crystal surface. No additional image downloads, animation loops or intervals are introduced. Original Web Audio synthesis supplies the shot, chime and pop; it follows shared mute, visibility and scene cleanup.

Validation: `npm run build`, `tests/crystal-browser.mjs` (headless Chrome; real transformed muzzle anchor, 3 bolts, bubble/gem phases, delayed single +1, duplicate click guard, other ghosts preserved, interrupted capture cleanup and room counter persistence), `tests/horn-browser.mjs` regression, `tests/capture-geometry.mjs`. Physical webcam interaction and subjective speaker sound were not verified. A temporary screenshot is written to `/tmp/crystal-shot-preview.png` by the browser test.
