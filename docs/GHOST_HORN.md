# Ghost Horn capture

Hunting-only effect; the photo booth retains its independent outward-facing renderer.

The horn sprite and its invisible mouth marker share `fitWeapon`, the 70%/92% pivot, horizontal mirroring and -12 degree rotation. The marker is at 79%/21% of the original PNG and inherits aim sway and recoil. Alpha-bound fitting measures the same mirrored transform. Adjust these together if replacing the source art.

Capture uses the existing opaque-PNG contact/click test. A busy horn locks one target immediately, freezes that target, and owns four vector rings. One existing requestAnimationFrame clock drives recoil, staggered rings, 290–770ms jelly reaction and 770–1170ms suction. At 1200ms the existing guarded finishCapture increments that room's counter once. Other ghosts remain active. Effects are pointer-transparent and below HUD buttons.

Original Web Audio triangle/vibrato synthesis creates a rounded low toy horn and a short rising/falling capture chirp. No sampled or external audio is used. Shared mute stops the voice; pause, room exit, weapon switch, page visibility and disposal cancel effects and sound. No new perpetual timer/animation loop is created.

Validation: TypeScript/Vite build, tests/horn-browser.mjs (real headless Chrome with mouse input, mouth marker, four rings, jelly/suction phases, deferred +1, duplicate click, remaining ghosts, exit cancellation and per-room count), existing weapon-sounds-browser.mjs (hammer/yo-yo timings/mute/cleanup), capture-geometry.mjs (opaque hit test and mirroring). Physical webcam input and subjective speaker loudness were not verified.
