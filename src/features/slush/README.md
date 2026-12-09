# Slush mouth interaction

Only mouth drinking is enabled. Camera permission is requested directly by the
camera-start button. One browser-local video stream feeds one worker. Neither
hand recognition nor mouse dragging can subtract a sip.

- Five sips, 20% each. Retry resets amount and gesture latches, not the camera.
- Calibration is unchanged: 1.8 seconds closed, 1.8 seconds comfortably open,
  with an initial 450 ms settling period for each. Insufficient separation
  repeats the open measurement; “다시 보정” restarts both measurements.
- Hysteresis thresholds: 76% of calibrated range opens, 24% closes.
- Timing: 80 ms initially closed, 80 ms open, 60 ms reclosed. A successful close
  immediately emits one sip and returns to armed. There is no inter-sip cooldown:
  another qualifying opening is required before another close can count.
- EMA response rate is 50/s (20 ms time constant), previously 18/s (56 ms).
  Face loss, invalid values, or a sample gap over 350 ms disarm the cycle.
- Capture target is 30fps at 320×320, previously limited to at least 85 ms between
  frames plus a processing-duration multiplier. There is at most one in-flight
  frame; busy frames are dropped and the newest video frame is captured next.
  Results older than 250 ms are rejected with guidance; no backlog is replayed.
- Face processing runs off the main thread. Image Segmenter is created and run
  only during the final rainbow effect, at at most 7fps. No normal mouth frame
  runs person segmentation. Mask temporal smoothing remains independent.
- `?slushDebug=1` exposes processing time, frame age, mouth ratio, thresholds and
  sensitivity (0.85–1.2). Normal UI contains only brief recognition guidance.
- Session key `ghost-hunters-night:slush:v2`: count 0–5. Existing v1 data migrates
  proportionally. Back updates the todo check; pouch image layers are preserved.
- Normal video and mask share a centered square crop and are mirrored once.
  The opaque rainbow fills only the person's silhouette, then clears after 3s.
- Back, camera-off, page hide and disposal terminate the worker and all tracks.

Validation: `npm run test:slush` checks calibration, five quick cycles, hysteresis,
opening jitter, held states, loss/reacquisition, stale gaps and Retry. At 33 ms
sample intervals the same synthetic closing trace improved from 363 to 99 ms
before any camera/inference overhead. At 16/50/85 ms intervals the new trace
measured 96/150/170 ms. These are deterministic input tests, not live webcam
measurements. Short small speech-like changes are rejected; real speech that
resembles a full open/close gesture can still count with these faster settings.

Browser QA uses synthetic streams/landmarks to check UI timing, single-flight
inference under artificial delay, five sips, no duplicates, Retry and cleanup.
The real Face and Image Segmenter models were previously checked with a known
portrait. Actual webcam latency and live speech/lighting behavior remain untested.

Bundled model attribution: `public/slush/vision/NOTICE.txt`.
