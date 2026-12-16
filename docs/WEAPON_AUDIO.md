# 무기 포획 효과음

복원 커밋: `e0c532bb22567862048a591b46ca3647315d88bf`.

Downloads의 원본 세 WAV를 변환 없이 `public/audio/`에 같은 파일명으로 복사했다.
- `soul-hammer-star-shower.wav`: 망치 700ms 동작의 46% 지점(322ms), 별 충격 효과와 함께 한 번 재생.
- `soul-catch-yoyo-throw.wav`: 요요 1250ms 동작의 12% 지점(150ms), 뒤로 당긴 뒤 발사할 때 한 번 재생.
- `soul-catch-yoyo-catch.wav`: 요요 동작의 69% 지점(862.5ms), 유령이 축소되며 올가미가 조여들기 직전에 한 번 재생.

`weapon-sounds.ts`의 반복하지 않는 플레이어 세 개만 재사용한다. 음량은 .5이며 공통 effectAudio 음소거를 따른다. 애니메이션 진행률과 유령별 플래그로 실행하므로 별도 효과음 타이머가 없고 중복 접촉으로 재생되지 않는다. 구역/화면 이동, 무기 교체, 레이아웃 초기화, 탭 숨김, 페이지 종료 시 정지한다. 오디오 로딩·재생 실패는 포획을 막지 않는다. 기존 요요·망치 비주얼, 포획 수, 다른 무기는 변경하지 않는다.

검증: `npm run build`, `node tests/weapon-sounds-browser.mjs`. 실제 스피커 청취 및 실제 웹캠 검증은 하지 않았다.
