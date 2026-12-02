# GHOST HUNTER’s Night

Vite + vanilla TypeScript. The current experience contains the supplied **intro → menu → four hunting locations**, with shared To do list and interactive Ghost Detector detail screens. Other menu destinations and hunting mechanics are not implemented yet.

## Commands

```sh
npm install
npm run dev
npm run build
```

The development server is not started automatically.

## Original artwork

Files in `public/intro/` are byte-for-byte copies of the three supplied PNG sources. No image generation, recoloring, cropping, or re-encoding was applied.

| Asset | Role | SHA-256 |
| --- | --- | --- |
| `room.png` | Fixed full-screen background, 2880 × 1800 | `aa1f618a4e6719d45b5db95eee41d23bc608953945fb6b659b15217891050356` |
| `title-ghosts.png` | Title and ghosts move together, 1891 × 1184 | `221efeb2b856d93f662bc9bdda76946faf37147f88aa08fe892cd8d6987c5275` |
| `click-anywhere.png` | Bottom prompt, 604 × 68 | `f530aae313e7fbf3be5c3b582274b7d6dcbe8499b41ea8949ac1bcb9d7cdc8cf` |

The first image is the composition reference, not a flattened page background. The room covers the viewport without distortion; foreground elements sit inside a contained 8:5 composition so they remain visible at any viewport ratio. On portrait screens the prompt is larger for readability. Original title slant is preserved, with only a gentle ±0.45° sway over 6.8 seconds. The prompt pulses over 3 seconds without disappearing. Reduced-motion preferences disable the looping animations.

Click/tap anywhere (or Tab then Enter/Space) to fade the intro out over 850ms. The menu then fades in over 700ms against the same fixed room background. The menu preloads behind the intro, and its controls remain disabled and inert through the reveal, preventing the intro click or a delayed touch click from activating a menu button. Reload to see the intro again.

## Second menu scene

The layout follows the supplied `2번째 장면` reference: title on the left, signal above four independent image buttons on the right. Narrow portrait screens stack the title above the buttons; all artwork keeps its aspect ratio and stays within the viewport without scrolling.

`public/menu/` contains unchanged copies of `signal.png`, `hunter-id.png`, `weapon.png`, `hunt.png`, and `archive.png`. The signal source is rendered in two complementary SVG masks (`fixed-mask.svg`, `wave-mask.svg`). Only the central waveform layer receives short, randomly spaced 180–280ms visual bursts every 2.4–7.2 seconds. The gold decorations and pillars remain fixed. No sound is played. Hidden tabs suspend bursts, and reduced-motion preferences disable them.

Button hover uses brightness 1.09 and a centered transform adding 3px to total width (about 1.5px per horizontal edge) over 200ms without changing layout. Pressing slightly shrinks and darkens the button. Touch, keyboard, pointer cursors, and visible keyboard focus are supported.

`mountMenu(host, { onSelect })` accepts an action callback. The host also emits `menu:select` with detail `hunter-id`, `weapon`, `hunt`, or `archive`. `hunt` now reveals My Room; the other buttons leave the menu visible. `suspend()` disables menu input and stops the signal effect while opening My Room.

## Four locations / shared hunting scene

`GO GHOST HUNTING` always opens My Room with a separate shared HUD: logo at top left, detector at top right, to-do note on the right, independent arrows at the bottom corners, and the location label at bottom center. The previous menu becomes inert immediately; room controls unlock after the reveal to prevent repeated input during transition. To do list opens the memo scene; Ghost Detector opens the interactive detector scene.

All PNG files in `public/hunt/` are exact copies of supplied sources: the four backgrounds (`my-room.png`, `living-room.png`, `attic.png`, `backyard.png`), their `*-label.png` images, and shared `detector.png`, `todo.png`, `arrows.png`. Completed composition mockups are not used as backgrounds. The logo reuses the supplied `public/intro/title-ghosts.png`. No background graphics are flattened together. `arrows.png` is one wide source with transparent space between its ends: two small independently positioned buttons show only its ends using CSS background positioning. No full-width arrow click target exists, and the HUD wrappers use `pointer-events: none` so empty areas remain available for future room interactions.

`src/features/hunt/locations.ts` defines `HuntLocation` and ordered `huntLocations`: **My Room → Living Room → Attic → Backyard → My Room**. Right advances one step; left reverses, including wraparound. All background/label pairs begin preloading while the intro/menu is shown. Each arrow input queues one destination relative to the last requested destination, preserving the order of rapid or mixed clicks. `mountHunt().setLocation(next)` uses the same serialized queue. Decode failures keep the current images visible and report `hunt:locationerror`; later queued requests can still proceed.

Two reusable background layers and two name-image layers perform a 300ms fade on a shared animation clock. The old background remains fully opaque under the incoming one, avoiding a blank/dark frame. Name images keep their natural ratios at a common height and center. Only after each transition completes is the displayed location committed, with `hunt:locationchange` detail `{ locationId, name }`. Shared logo/buttons are never recreated or animated by room changes. Reduced-motion preferences make location changes immediate.

`mountHunt(host, { onAction })` and the host's `hunt:action` event provide four independent hooks. Event detail is `{ action: 'detector' | 'todo' | 'previous' | 'next', locationId }`, with the currently displayed location ID. Arrows navigate; to-do and detector open their respective detail screens. Future weapon/ID buttons can be placed in the same HUD composition without changing location data; neither is shown now.

Hover brightens only the hovered button and adds 3px to its total width with a 200ms centered transform; a ResizeObserver keeps the expansion at about 1.5px per side at all sizes. Pressing slightly shrinks/darkens the button. Keyboard focus and touch activation are supported. On portrait screens the HUD stays near screen edges with independent, proportional image sizing; no buttons overlap or require scrolling.

## To do list detail

The same dedicated scene opens from all four rooms. `public/todo/background.png`, `note.png`, and `back.png` are unchanged copies of the supplied memo-free background, complete handwritten memo PNG, and Back PNG. The full composition reference is not used as a background. Text and check marks remain image content, with no interactive checkboxes or editable text.

`mountTodo()` owns the detail scene, with a 300ms opacity fade on entry/return. Only the note image floats ±6px vertically over 4 seconds; no rotation is added. The background and Back stay fixed. Back uses the existing 200ms brightness/centered enlargement and pressed effects. A contained reference composition and a portrait layout keep the note and Back visible without scrolling. Reduced-motion preferences remove the float and make fades immediate.

When opening, `hunt.suspend()` disables the hunting HUD and freezes the last committed location, cancelling an in-progress crossfade and any queued moves through a navigation epoch. The room host is hidden after the memo becomes opaque. Back reveals that retained room under its fade-out, then `hunt.resume()` restores input and focus to the To do list button. The same room/HUD elements are retained; the current location is not reset. Repeated clicks during entry/return are ignored, and keyboard focus stays in the memo while open.

Before this change, the complete four-room version was preserved at commit `5ad58547e6ff53bc7a0926679706dfaf3e58b3b2`, branch `backup/pre-todo-detail-2026-11-11`, and bundle `../ghost-hunters-night-before-todo-2026-11-11.bundle`. To inspect it without replacing current work:

```sh
git worktree add ../ghost-hunters-night-pre-todo backup/pre-todo-detail-2026-11-11
```

## Ghost Detector detail

Before implementation, commit `a8d0217bbe06371c0b2a59c7fee56c4ef8daf584` (`탐지기 확대 화면 작업 전 복원 지점`) preserved the complete existing experience. All five PNGs in `public/detector/` are unchanged source copies: dedicated `background.png`, empty-radar `body.png`, `ghost.png`, `title.png`, `prompt.png`. The completed mockup is not used as a background. Back reuses `public/todo/back.png`.

`mountDetector()` creates one shared scene for all four rooms. The dedicated background, title, prompt, Back and detector are separate elements. On every open, the device slides from below the viewport into place over 700ms using a smooth deceleration curve. Entry/return fades take 300ms. The lower handle intentionally continues beyond the desktop viewport, following the supplied reference; the circular screen, title, prompt and Back remain visible. Portrait layout shows the complete device at a smaller scale.

The original 1418 × 2464 body defines a glass circle centered at source (672,686), radius 420. A fixed circular button is a sibling of the shaking artwork; its source-proportional geometry is shared with the clipped ghost layer. Only entering this circle activates the effect. Circle corners outside the disc reject pointer hits. Keyboard focus activates the same effect; on touch devices, holding the circular screen activates it until release.

One recursive timeout generates 1–4 copies of the provided ghost PNG every 600–1000ms. Random sprite positions keep all four corners inside the disc; clipping also contains the green glow. Each group briefly fades in/out. The body and ghost layer share a ±1.5px fast CSS tremble; background, title, Back and prompt do not tremble. The prompt independently floats ±5px over 4 seconds. Leaving the circle immediately stops trembling and clears the timeout, then fades ghosts out over 160ms. Reentry cancels the old fade without adding a second timer.

Back clears all signals, sprite nodes, vibration, entrance/fade animations and pending timers, and restores the retained room with focus on its detector button. Blur/hidden tabs also stop signals. A shared detail-screen lock prevents opening the memo and detector simultaneously. Reduced-motion preferences remove the slide/tremble/float while retaining readable ghost signals. No audio or physical vibration is used.

## My Room fingertip capture

Only My Room mounts active ghosts and camera controls. `public/hunt/my-room-ghost.png` is the supplied 509×426 transparent PNG, copied byte-for-byte. Up to three sprites fade in over 1s, vary in size/mirroring/angle, and float gently. Placement reserves the entire rotated sprite plus movement margin and excludes measured logo, detector, to-do, label, arrows and camera controls. Small screens may show fewer than three if space is insufficient. Capturing a ghost schedules a replacement after 2–4s; a failed placement retries at 500ms intervals. Resizing and changing help text recheck exclusion zones.

Click **손으로 유령 잡기 시작** to request video-only permission and start a single-hand MediaPipe Hand Landmarker (1.2.3) worker, using the local model/WASM in `public/hand-tracking/`. The video remains invisible; no user image or skeleton is displayed. Frames stay in-browser and are not stored or uploaded. CPU inference processes one transferred ImageBitmap at a time, at most every 50ms. The small glowing green cursor follows mirrored landmark 8, with virtual object-fit:cover crop correction and exponential smoothing. Missing/off-screen/stale tips hide it and reset contact.

Touching an alpha-opaque part of a ghost for 150ms captures it without a pinch/press gesture. The hit test reverses translation, rotation and horizontal flip, then samples the source PNG alpha (threshold 80/255); transparent margins do not count. A captured sprite immediately stops accepting hits, brightens/shrinks/fades over 300ms, and is removed. Ghosts and cursor do not intercept mouse clicks. No score, collection or sound was added.

Moving rooms or opening either detail screen immediately cancels camera/model work, stops actual media tracks, terminates the worker, clears contact/ghosts/respawn schedules and cancels the field animation. Back/return to My Room restores ghosts and an idle start button, never automatically restarting the camera. Tab hiding/page exit also stops tracking. Stop/retry, permission refusal, missing camera, camera-use errors and model failure have Korean messages. Camera requires HTTPS or localhost.

Capture implementation: `src/features/hunt/my-room-capture.ts` and `.css`; coordinate/alpha geometry: `capture-geometry.ts`; worker: `capture.worker.ts`. Unit check: `node tests/capture-geometry.mjs` (Node 22.18+). A pre-change restore point is commit `d94caaf0845ec94d28bad311e50b2e5e26a88515`.

Validation: production build and alpha/mirror/rotation geometry tests pass. Chrome tests use an official hand photo as a simulated stream to run the **real local Hand Landmarker**, then inject synthetic fingertip coordinates to verify direction, alpha-margin rejection, dwell capture, respawn, permission errors and room/detail cleanup. Prior detector/todo/room-cycle regression tests pass. This is not a physical webcam gesture test: live-user accuracy under real lighting/occlusion still requires manual verification. Reduced motion stops idle floating while retaining fades.

## Structure

### Slush work branch — artwork pending (2026-12-02)

Branch `work/slush-awaiting-artwork-2026-12-02` contains the to-do item 3 link, nested slush scene/Back lifecycle, session-storage amount/completion model, single-hand MediaPipe worker, fist/vertical-cycle recognition, and a renderer API for separated pouch artwork. This branch is **not deployed and not a completed drinking screen**. The existing deployed site remains unchanged. Restore point before this work: `e48c2ce6738ff730d4cc080c6e064215f3bc13cb`.

The supplied full and empty PNGs are not the same artwork with liquid removed: the empty version changes creases, imprint position and eye/mouth colors. Masked intermediate previews produced doubled print and colored residue. Those experimental masks were removed. The final source renders the unmodified full PNG as a preview and disables camera/drinking until matching separated artwork is configured. It does not silently fade/clip the whole bag or modify the supplied PNGs.

Required assets: a **1053×1743 transparent fixed frame layer** (original outline, folds/reflections, straw, ghost print, lettering; liquid area transparent), and a **same-coordinate liquid-only PNG**. A layered original document with those components is also sufficient. `SlushPouch(canvas, { frameSrc, contentSrc })` accepts those layers; `canDrain` gates camera use. Its renderer clips only the liquid layer from its upper surface downward, then draws the fixed frame over it. Until these assets are supplied, end-to-end completion is pending.

Preserved sources in `public/slush/`: `full.png` is the upright full original from `/Users/chaerim/Downloads/슬러시 유령 copy.png` (1053×1743); `empty.png` is `/Users/chaerim/Documents/Ghost Hunter's Nights/빈거.png` (1036×1718); `prompt.png` is the supplied 1274×69 English instruction image. Source files were copied byte-for-byte. The supplied rotated 769×1206 full version and overall scene mockup were inspected but not modified or used as a flattened background. The scene reuses `/todo/background.png` and `/todo/back.png`.

Recognition uses four folded-finger joint-angle tests in world landmarks, palm-size-normalized vertical travel, 120ms fist stabilization, 0.65-palm outbound motion, 0.2-palm reversal hysteresis, a 320ms minimum complete cycle, horizontal-motion rejection, first-extremum calibration, and reset on missing/open/switched/stale hands. A full out-and-return counts once. Ten counts decrease the model in 10% steps and persist in the current tab via `sessionStorage` (`ghost-hunters-night:slush:v1`). Completing stops the camera. The existing memo already contains its third check mark, so no new check graphic is added; the item's accessible completion state is updated instead.

Validation: final `npm run build`, `node tests/slush-gesture.mjs`, and `node tests/capture-geometry.mjs` pass. The gesture unit tests reject stationary hands, jitter, horizontal-only motion and open palms, and test full vertical cycles at multiple hand sizes. Before rejecting the mismatched-artwork experiment, Chrome ran the actual local model (21 landmarks) against an official hand-photo stream and synthetic-motion integration passed 10 counts, session/reload retention, camera shutdown, nested Back through all four original locations, no duplicate check, and responsive bounds. Those tests establish logic behavior, **not approval of the rejected imagery**. The final gated preview needs renewed camera/integration/visual verification after matching layers arrive. Physical-webcam gesture validation has not been performed.

The TypeScript include patterns now select this app's entry/features/direct core files, keeping unrelated nested experimental projects out of this app's build. No files within those other projects were modified.

- `src/main.ts`: current entry point.
- `src/features/intro/screen.ts`: isolated intro lifecycle and dismissal.
- `src/features/menu/screen.ts`: menu reveal lifecycle, action hooks, signal effects.
- `src/features/hunt/screen.ts`: shared room HUD, reveal, location updates, action hooks.
- `src/features/hunt/locations.ts`: location-specific artwork configuration.
- `src/features/todo/screen.ts`: memo scene lifecycle, fade, Back, keyboard focus.
- `src/features/detector/screen.ts`: detector entrance, circular inspection, signals, cleanup.
- `src/styles.css`: scene styles and proportional layouts.
- `src/features/id-card/`, `src/core/`: previous modules retained but not mounted/imported by the intro.

## Restore the previous experiment

The previous ID setup is saved at commit `ba2d8a1aa6a61a37807f935263d86a2a4433bbb9` and branch `backup/pre-intro-2026-11-11`.
A separate repository bundle is stored next to this project at `../ghost-hunters-night-before-intro-2026-11-11.bundle`.

To inspect the previous version without changing this checkout:

```sh
git worktree add ../ghost-hunters-night-id-backup backup/pre-intro-2026-11-11
```
