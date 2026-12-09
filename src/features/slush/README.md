# Slush interaction

Default mode is mouth. Camera permission is requested only by the camera-start
button. One browser-local video stream feeds one worker; only the selected
Face/Hand task is run. Person segmentation runs at low frequency only during the
three-second completion effect. There is no recorder or frame-upload endpoint.

- Five sips, 20% each. Retry resets the amount and cycle latches, not the camera.
- Mouth calibration: 1.8 seconds closed, 1.8 seconds comfortably open (with an
  initial 450 ms settling period for each pose). Insufficient separation retries
  the open sample; use “다시 보정” to restart both measurements.
- Mouth thresholds: 76% of the calibrated range for opening, 24% for closing.
  Require 350 ms closed, 350 ms open, 240 ms reclosed; 950 ms cooldown. EMA
  smoothing and face-loss resets prevent a held mouth or interrupted cycle from
  becoming repeated sips. Deliberately hold an open mouth briefly before closing.
- Fist: curled finger angles and wrist-relative distances; 250 ms stable fist,
  0.75 palm-length vertical excursion, full return. Open palms, loss, horizontal
  motion, and very small hands reset/reject the gesture.
- `?slushDebug=1` exposes the hidden diagnostic readings and opening-threshold
  multiplier (0.85–1.2). No diagnostic values appear in the normal UI.
- Session key `ghost-hunters-night:slush:v2`: sip count 0–5. Older v1 count 0–10
  migrates proportionally on initial load. Back updates the existing todo check.
- Existing pouch source layers and mouse-drag test are preserved.
- Normal video and mask use the same centered square crop. Both preview layers
  are mirrored once. The mask's interior is opaque rainbow, not a video tint.
- Back, camera-off, page hide, and disposal terminate the worker and every track.

Validation: `npm run test:slush` checks calibration, deliberate cycles, short
speech-like changes, held opening, loss/reacquisition, mode resets, and normalized
fist motion. Browser QA used mock landmarks/streams for state transitions and a
known portrait with the real bundled Face/Hand/Image Segmenter models for model
loading, face landmarks and foreground-only masks. Actual human webcam behavior,
lighting extremes and ordinary conversation have not been tested live.

Bundled model attribution: `public/slush/vision/NOTICE.txt`.
