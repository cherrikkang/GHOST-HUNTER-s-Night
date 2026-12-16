# 공간 음악과 비즈 소리

복원 지점: `a5ff1b823ec8dd1a17e11bf9f2d75e3d14a76227`.

`src/features/hunt/room-music.ts`는 110 BPM, 8마디 오리지널 연주를 OfflineAudioContext로 한 번 합성한다. 둥근 삼각파 베이스, 짧은 사인파 멜로디, 킥·필터 잡음 드럼, 장난감 음을 사용하며 보컬·외부 음원·네트워크 요청은 없다. 22050 Hz 모노 약 17.45초 버퍼(약 1.5 MB) 하나를 계속 반복한다. 실시간 음표 타이머와 음악용 RAF는 없다.

사용자 pointerdown/keydown 이후 오디오를 활성화한다. 거실 출력 gain .12, My Room은 그 20%인 .024이며 저역통과 필터가 4200 Hz에서 600 Hz로 바뀐다. 같은 source를 유지하고 gain/filter만 1초간 전환한다. 실내 반복 음악은 다락방·마당·별도 화면에서 무음으로 전환한다. 마당에서는 아래의 별도 WAV 음원을 사용한다. 리듬게임은 패드 미리듣기 이전 진입부터 공간 음악을 낮추고 거실 복귀 시 복원한다. 대화 중에는 원래 음량의 25%로 낮추며 기존 쌍둥이 대화 콜백을 연결했다. 현재 대화 장소인 마당은 공간 음악 자체가 무음이다.

My Room의 비즈 애니메이션이 작동 중일 때만 4~9초 불규칙 간격으로 짧은 저공명 필터 잡음 4개를 가볍게 합성한다. 금속성 긴 잔향을 사용하지 않는다. reduced-motion으로 줄이 정지하면 소리도 내지 않는다. 비활성 구역·게임·대화·음소거·숨긴 탭에서는 비즈 예약과 소리를 정리한다. 탭 숨김에서는 음악 AudioContext도 일시 정지하고 복귀 시 같은 위치에서 재개한다. 화면 폐기·pagehide에서는 source·context를 종료한다.

`node tests/room-music-browser.mjs`는 macOS headless Chrome에서 개발 서버 없이 실제 Web Audio를 검사한다. 자동재생 없음, 구역 왕복 후 하나의 loop, 20% gain/600 Hz 필터, 다락방·마당 무음, 공통 음소거, 리듬게임 진입/복귀, 비즈 재생, 대화 duck/restore, 종료를 확인한다. 합성 버퍼 peak 약 .356, RMS 약 .031이며 마지막 샘플은 0이다. `npm run build`와 기존 컵케이크 음성 테스트도 통과했다. 실제 스피커·이어폰 청취 및 모바일 기기의 체감 성능은 미검증이다.

## 마당 음원

작업 전 복원: `c92b393b3e04bc8a1eb0759d10f62de5d7108cff`. 제공 원본 `/Users/chaerim/Downloads/Midnight Yard v2 - Ghost Hop.wav`를 `public/audio/midnight-yard-ghost-hop.wav`로 변경 없이 복사했다(32 kHz 스테레오 PCM16, 약 18.4615초, 2.3 MB). 시작·끝 프레임은 동일하고 긴 무음 꼬리가 없다. Web Audio에서 한 번 디코딩하고 `AudioBufferSourceNode.loop`로 반복하므로 setTimeout이나 ended 후 재시작에 의한 반복 공백이 없다.

첫 사용자 조작 후 미리 불러오며 마당 첫 진입에 단일 source를 시작한다. 마당 gain .10, 대화 중 .025, 다른 장소·별도 화면·음소거·숨긴 탭에서는 0이다. 전환은 1초(음소거 60ms)이며 원래 실내 음악과 별도 gain으로 관리한다. 마당 재방문에서는 기존 source의 흐름을 이어가고 중복 생성하지 않는다. 폐기 시 source/context를 정리한다. 테스트는 반복 경계 통과, 재방문 시 source 하나, 대사 음량 감소·복구, 이탈 시 무음을 실제 Web Audio로 검사한다. 실제 스피커 청취는 미검증이다.
