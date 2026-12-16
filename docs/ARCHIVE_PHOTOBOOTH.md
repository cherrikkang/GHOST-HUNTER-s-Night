# Hunter Archive photo booth

Entry: start menu → HUNTER ARCHIVE. Back returns to that menu. Existing hunting, equipment, rhythm game and missions are unchanged.

## Assets and adjustment

- `public/archive/room-frame.png`: original `포토부스1.png` (the version without controls).
- `public/archive/yard-frame.png`: original `포토부스2..png` (without controls/characters).
- Both are the original 2880 × 1800 transparent-window PNGs from `/Users/chaerim/Documents/Ghost Hunter's Nights`.
- Separate arrows, shutter, title, weapon icon, four weapon bubbles and cyan blaster are copied from that folder. The yo-yo uses the existing weapon sprite in a CSS bubble. Backyard cupcakes reuse the existing body/cream/angry layers.
- `src/features/archive/config.ts`: normalized image grip point, palm-width multiplier, default rotation, frame photo rectangles. Adjust grips in original sprite coordinates; mirroring/rotation applies around that grip.
- `screen.ts` contains the frame decorations' positions. Both live display and capture call the same `render` function in 2880 × 1800 scene coordinates. The stage contains the complete scene at 8:5, including on narrow screens.

## Camera and tracking

Camera permission is requested when Archive opens. Video stays local; audio is not requested. The only video consumers are a canvas and a local MediaPipe worker. No upload, recording, external camera endpoint or landmark drawing is used.

Raw video is sent to Hand Landmarker with `numHands: 2`. Subject-side handedness labels are retained; only display coordinates are mirrored. Hand identity uses labels and recent wrist motion, never screen-side sorting. Palm center averages wrist and MCPs; palm width is index–pinky MCP distance. Wrist→middle MCP determines rotation. Position/angle smoothing time is 45ms, scale smoothing 110ms. Hands fade in over 140ms, retain pose 250ms after loss and fade out over 300ms. Long complete occlusion cannot guarantee identity on every camera; physical crossing/occlusion testing remains needed.

Display/capture mapping uses the exact same mirrored cover crop, including portrait camera streams. Worker input is reduced to width 640 at matching aspect. There is only one inference in flight, with a minimum 65ms interval and unchanged video frames skipped. Live drawing is capped at 30fps. Preview pauses drawing/inference while retaining the stream for Retake. Back, hidden tab, ended stream and disposal terminate the worker and actual tracks; re-entry creates one new session. A model failure permits camera photography and mouse selection, with a separate tracking retry.

## Interaction and photo handoff

Index-tip dwell: menu 400ms, weapon 500ms. Per-hand dwell latches and resets on leaving the target. Bubbles have a 100ms stagger; hand selection is gated until the fan finishes. Mouse users choose Left/Right, open the weapon menu and click a bubble; absent hands use two fixed preview grips. This is an explicitly labelled mouse test, not fabricated hand detection. Camera is still required for photography.

Countdown uses one `performance.now()` deadline (3000ms), with a single capture latch. Capture occurs on the first animation frame at/after the deadline; the unavoidable frame scheduling delay is at most the next rendered frame under normal load. Camera/tracking remains active during countdown. Arrow changes and capture are locked. Output is PNG at 2880 × 1800. Video then weapons are clipped to the photo window; frame and its decorative title/cupcakes render last. All controls, rings, countdown and status are DOM elements and never reach the photo canvas.

`archivePhoto` holds the latest Blob, object URL, frame ID and independent hand equipment for this page lifetime. Retake preserves equipment and stream. Download is provided. SAVE PHOTO downloads the untouched captured composite. DECORATE opens the glitter editor described in `docs/GLITTER_EDITOR.md`. The captured composite remains immutable; the editor keeps a separate ink layer and stroke history. Replacing a photo revokes the previous URL. Nothing is persisted to localStorage or a server.

## Validation

- `npm run build`: TypeScript and Vite production build.
- `node tests/archive-geometry.mjs`: mirrored cover mapping for landscape/portrait streams, dwell threshold/latch, crossed handedness, missing-hand isolation, angle wrap.
- `node tests/archive-browser.mjs`: real headless Chrome, static dist requests intercepted without a development server. Camera and inference are mocked. Tests actual Archive menu entry, frame cycle without camera restart, hand dwell open/equip, independent mouse hand equipment, two moving palms and palm-relative size, 3-second single capture/locked arrows, mirrored live/output pixels, output dimensions, exclusion of shutter UI, preview/retake, narrow viewport bounds, permission refusal, track and worker cleanup.
- Visual inspection: original frame, separate buttons and two weapon sprites align in the live composition.
- **Not physically verified:** actual webcam inference/accuracy, lighting, anatomical labels on target devices, rapid hand crossing and full occlusion. Automated fixtures do not claim to validate real MediaPipe recognition or its hardware performance.

Restore commit before this feature: `d1369963b1628cacd6f7cf3b175179450fd94347`.

## Outward weapon direction

Each weapon has a normalized `end` (muzzle, horn opening, hammer head or yo-yo body) alongside its original `grip`. The shared live/capture renderer mirrors each sprite as needed and rotates its working end upwards and towards the nearest outer side of the photo. Wrist tilt is limited to ±0.22 radians to prevent inward-facing openings. Screen position determines outward direction even with crossed hands; handedness still determines which weapon is equipped. Palm position, size smoothing, original proportions and grip alignment are unchanged. The frozen photo and glitter export inherit exactly this composition.
