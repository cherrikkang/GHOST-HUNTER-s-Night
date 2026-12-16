# 공간 음악과 비즈 소리

복원 지점: `a5ff1b823ec8dd1a17e11bf9f2d75e3d14a76227`.

`src/features/hunt/room-music.ts`는 110 BPM, 8마디 오리지널 연주를 OfflineAudioContext로 한 번 합성한다. 둥근 삼각파 베이스, 짧은 사인파 멜로디, 킥·필터 잡음 드럼, 장난감 음을 사용하며 보컬·외부 음원·네트워크 요청은 없다. 22050 Hz 모노 약 17.45초 버퍼(약 1.5 MB) 하나를 계속 반복한다. 실시간 음표 타이머와 음악용 RAF는 없다.

사용자 pointerdown/keydown 이후 오디오를 활성화한다. 거실 합성 음악 출력 gain은 .12이다. My Room에서는 제공된 Through the Wall WAV를 별도 loop source, gain .08로 재생하며 기존 합성 음악 gain은 0으로 낮춘다. 두 source는 같은 AudioContext의 시간 흐름을 기준으로 맞추고, 장소 변경 시 gain을 1초간 전환한다. 별도 화면은 무음으로 전환한다. 마당은 Cupcake Sneak WAV를 gain .04로 반복한다. 다락방에서는 Secret Attic - Lamp On을 별도 source, gain .04로 재생한다. 리듬게임은 패드 미리듣기 이전 진입부터 공간 음악을 낮추고 거실 복귀 시 복원한다. 대화 중에는 원래 음량의 25%로 낮추며 기존 쌍둥이 대화 콜백을 연결했다. 마당 쌍둥이 대화 중에는 마당 음악도 25%로 낮아진다.

My Room의 비즈 애니메이션이 작동 중일 때만 4~9초 불규칙 간격으로 짧은 저공명 필터 잡음 4개를 가볍게 합성한다. 금속성 긴 잔향을 사용하지 않는다. reduced-motion으로 줄이 정지하면 소리도 내지 않는다. 비활성 구역·게임·대화·음소거·숨긴 탭에서는 비즈 예약과 소리를 정리한다. 탭 숨김에서는 음악 AudioContext도 일시 정지하고 복귀 시 같은 위치에서 재개한다. 화면 폐기·pagehide에서는 source·context를 종료한다.

`node tests/room-music-browser.mjs`는 macOS headless Chrome에서 개발 서버 없이 실제 Web Audio를 검사한다. 자동재생 없음, 구역 왕복 후 트랙당 하나의 loop, 제공 My Room 음원의 반복 경계 통과와 재방문, 중복 음악 없음, 다락방·마당 제공 음원 재생, 공통 음소거, 리듬게임 진입/복귀, 비즈 재생, 대화 duck/restore, 종료를 확인한다. 합성 버퍼 peak 약 .356, RMS 약 .031이며 마지막 샘플은 0이다. `npm run build`와 기존 컵케이크 음성 테스트도 통과했다. 실제 스피커·이어폰 청취 및 모바일 기기의 체감 성능은 미검증이다.

## My Room 제공 음원

복원 커밋: `4fd816624dcbed65a2582c1b56ca7b4dff4cf392`. `/Users/chaerim/Downloads/Ghost Disco - Through the Wall.wav`를 `public/audio/ghost-disco-through-the-wall.wav`로 원본 그대로 복사했다. 24 kHz 모노 PCM16, 약 17.4545초, 818 KB이며 시작과 끝 샘플은 0이다. 한 번 fetch/decode한 뒤 Web Audio의 native loop로 반복하고, ended 이벤트나 타이머로 재시작하지 않는다. 재방문해도 같은 source를 유지한다. 파일 SHA-256은 `3e16b1739104b7d9a9dc74b1f133a0ff4c830f7b28bc9fca231113c559f8d4f1`. 실제 스피커 청취는 미검증이다.

## 다락방 제공 음원과 방 음량 조정

복원 커밋: `28783792124749f8241d287add04ca28b7829e75`. My Room gain을 .04에서 .08로 두 배(+6 dB) 높였다. `/Users/chaerim/Downloads/Secret Attic - Lamp On.wav`는 `public/audio/secret-attic-lamp-on.wav`로 변경 없이 복사했다. 32 kHz 스테레오 PCM16, 약 18.1132초, 2.2 MB이며 시작과 끝 프레임이 동일하다. 첫 사용자 입력 후 한 번 fetch/decode하고 native loop로 반복한다. 구역 이동 시 1초 gain 전환, 음소거 시 60ms 감쇠, 별도 화면과 다른 장소에서는 해당 트랙이 0으로 내려간다. 트랙별 source는 한 개씩 유지한다. 기존 로봇 효과음과 공통 음소거를 공유한다.

브라우저 테스트에서 두 배 높아진 방 gain, 다락방 loop의 반복 경계 통과·재방문 시 단일 source, 투두리스트 왕복 시 무음/복구, 다른 구역 무음, 음소거를 확인했다. 원본 파일 SHA-256: `f21a2e65b92ee82622dbf48cb1e98facc746ca0dfe9500144e541bfe728433fd`. 실제 장치 청취는 미검증이다.

## 마당 Cupcake Sneak 제공 음원

복원 커밋: `41271be880248e73c9d2f7d97378eb0da2dfea38`. `/Users/chaerim/Downloads/Backyard v3 - Cupcake Sneak.wav`를 `public/audio/backyard-v3-cupcake-sneak.wav`로 원본 그대로 복사했다. 44.1 kHz 스테레오 PCM16, 약 17.4545초이며 시작과 끝 프레임은 0이다. native loop 한 개로 끊김 없이 반복하고, 구역 이동 시 동일 transport를 유지하면서 1초 동안 음량을 전환한다. 대화 시 25%, 음소거 시 0으로 낮춘다. 기존 마당 음악은 복원하지 않았다. SHA-256: `defb01d17da52c78256c00f4047d32a13c82e999972efc42df7834b8f84d17e4`. 실제 스피커 청취는 미검증이다.

## 내 방 음악 교체

`Ghost Disco - Living Room.wav`를 사용자 요청대로 My Room에 적용했다(거실 음악은 유지). 원본 그대로 `public/audio/ghost-disco-my-room.wav`에 복사했다. 24 kHz 모노 PCM16, 약 17.4545초. 기존 My Room gain .08, 반복 재생, 대화 음량 조절, 음소거, 구역 전환 로직은 유지했다. 이전 음원은 파일과 Git 기록에 보존하되 런타임에서는 사용하지 않는다. 새 음원 SHA-256: `248d96dc091bc51b7b0aed0d46e64ed02e721985eec1b4fa9326028dfae774af`.
