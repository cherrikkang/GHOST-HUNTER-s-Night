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

## 마시기·무지개 효과음

`./sound.ts`에서 별도 음원 없이 오리지널 Web Audio 효과음을 합성한다. 실제 `drink()`가 승인되어 20% 감소할 때만 짧은 꿀꺽 소리를 한 번 재생한다. 5회 이후 추가 인식은 무음이다. 무지개 효과음은 완료 시점의 카메라가 첫 사람 마스크를 반환할 때 시작하며, 약 3초 동안 부드러운 사인파 배음과 음높이 떨림으로 머리가 띵한 느낌을 표현한다. 카메라·마스크가 없으면 무지개 소리도 재생하지 않는다. 첫 사용자 입력 이후에만 활성화하고 기존 effectAudio 음소거를 따른다. Retry/Back/카메라 종료/탭 숨김/화면 폐기에서 남은 소리를 정리한다. 완료 상태로 재진입하는 것만으로 효과음을 다시 내지 않는다.

`node tests/slush-sound-browser.mjs`는 실제 Web Audio를 사용하고 카메라/마스크 콜백을 모의 처리하여 5모금, 완료 1회, 음소거, Retry/Back 정리를 검증한다. `node tests/slush-gestures.mjs`로 기존 입 판정도 확인한다. 실제 웹캠 및 스피커 청취는 미검증이다.
