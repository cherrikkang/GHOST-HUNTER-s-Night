# Glitter-glue photo decoration

Start menu → HUNTER ARCHIVE → capture → SAVE PHOTO (untouched PNG) or DECORATE.
Retake remains available. Decorate freezes the captured video/weapon/frame composite.
Returning to the preview and reopening the same photo preserves edits; Retake with a new
photo clears the ink history. Nothing uploads or persists across page reloads.

## Files and settings

- `src/features/archive/decorate.ts`: photo/editor state, mouse and index input ownership,
  single-hand lock, dwell controls, palette, PNG output. Glue widths: 17 / 30 / 52 in the
  original 2880 × 1800 scene coordinates. Scale both preview and saved image together.
- `glitter-brush.ts`: separate committed/live transparent canvases, deterministic stroke
  texture, rounded interpolated paths, Undo history. Four palettes have dark edges,
  reflective gel cores, dense fixed small flakes, larger six-sided holographic chips and
  narrow offset white highlights. Source-over blending prevents additive white buildup.
  Reference wave images are not stamped or tiled. Live updates batch into animation frames;
  completed strokes render only on edit/Undo rather than in an idle animation loop.
- `index-gesture.ts`: index-only PIP/DIP angles and normalized reach, extension hysteresis,
  bend/extend rearm state. Other fingers and pinch are not used.
- `decorate.css`: fixed-composition controls, four 120ms staggered bottle entrances,
  independent slow float, palette collapse, brush/progress pointer.
- `public/archive/glitter/{lime,teal,purple,pink}.png`: unchanged original copies of
  `그린풀.png`, `블루풀.png`, `보라풀.png`, `핑크풀.png` in
  `/Users/chaerim/Documents/Ghost Hunter's Nights` (source filenames use decomposed Unicode).
  Images load lazily. Display crops transparent side padding via an offscreen canvas;
  original files/design/aspect/color are preserved. Alpha is retained, with no black fill.

## Input and safety against stray lines

One camera stream and existing local worker are shared with the booth. During editing,
video is never drawn: only landmarks are processed, at most one inference in flight and
at least 65ms apart. The first reliable handedness is locked for the editing session;
absence never transfers control to the other hand. Missing detections or a 180ms result
gap end hand strokes and hide the pointer. On reacquisition a fresh bend/extend is required.
Coordinates use the mirrored cover mapping across the full editor (including controls),
so all buttons are reachable. A 0.76 recent-value interpolation reduces jitter.

Index color dwell is 500ms, toolbar dwell 600ms, with a latch until leaving that target.
Only the index must be extended for drawing; it can be bent while choosing controls.
Menu, toolbar, camera controls, confirmation dialog and photo border are excluded from
ink. Selection, leaving the photo or touching UI resets the drawing gate; bend then
extend again inside the photo. The palette edge opens by mouse hover with no button held,
or by index while no hand stroke is in progress; a straight-index dwell also opens the tab.
A stationary extended finger deposits only the initial dab. Movement thresholds suppress
repeated stationary deposits. Mouse-down/drag/up shares the same brush with exclusive
mouse/hand ownership. Lost pointer capture and page suspension end strokes.

CLEAR first opens an explicit confirm/cancel dialog. UNDO removes a complete stroke.
PNG export draws only original composite + ink at 2880 × 1800; DOM controls, bottle
animations, pointer, rings and notices are excluded. Export does not reset edits.
Editor Back stops tracks, worker, strokes and tracking; Retake/camera retry starts a fresh
single camera session. Pending image decoding and PNG export use cancellation generations.

## Validation

- `npm run build`: strict TypeScript + production Vite build.
- `node tests/glitter-gesture.mjs`: index joint extension, bend/extend gating and reset.
- `node tests/archive-geometry.mjs`: mirrored cover mapping including portrait cameras,
  identity association and dwell latch.
- `node tests/archive-browser.mjs`: existing booth regression tests.
- `node tests/glitter-browser.mjs`: real Chrome with intercepted production static assets
  (no dev server). Mocked stream/landmarks cover original transparent bottles, all four
  colors, freehand curves and overlap, stable glitter pixels, bounded click dab, Undo,
  Clear confirmation, exact full-resolution saved-photo pixel comparison, hand folding,
  loss/reacquisition, second-hand exclusion, color dwell/rearm, toolbar latch, palette
  edge hover, narrow viewport, edit retention, camera/worker shutdown and retry.

Physical webcam recognition, varying real skin/lighting/occlusion and hardware frame
latency have not been verified by these automated landmark fixtures.
Restore checkpoint: `46562859c9b48ef84f31590d959a47db8fac588c`.
