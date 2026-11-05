# GHOST HUNTER’s Night — ID 카드 설정

현재 화면은 **이름 입력, 사진 업로드, 카드 애니메이션**만 구현합니다.
임명장 발급·무기 제작·유령 사냥·다운로드·캐릭터 선택·단계 메뉴는 표시하지 않습니다.

## 실행 및 빌드

```sh
npm install
npm run dev
npm run build
```

Vite + TypeScript, 프레임워크 없음. 개발 서버는 자동으로 시작하지 않습니다.

## 원본 카드

`public/hunter-id-original.png`는 제공된 3312 × 2480 PNG의 원본 복사본입니다.
리사이즈·자르기·재인코딩·배경 제거를 하지 않았습니다. 이미지의 흰 여백도 보존합니다.

SHA-256:

```text
9ba2817b03d6833a9ea3c43fced97da5f94664c9125b03562e5e637beb9449b1
```

원본 이미지 자체를 `<img>`로 표시하며, 사진과 이름은 별도 HTML 요소로 겹칩니다.
좌표는 원본 전체 크기를 기준으로 비율 환산하며 `layout.ts` 한 곳에서 관리합니다.

- 사진 창: x=771, y=643, 너비=690, 높이=1064. `object-fit: cover`, 8각 모서리 클리핑.
- 이름: x=2130, y=448, 너비=520, 높이=120. 오른쪽 금속판의 볼트·벤트를 피한 영역.
- 이름 글자 크기는 실제 글자 폭을 측정해 자동 축소하고 `cqw`로 카드와 함께 확대·축소합니다.
- 사진을 업로드하지 않거나 삭제하면 원본 흰색 창이 그대로 보입니다.
- 사진은 브라우저의 Object URL로만 표시하며, 서버나 localStorage에 저장하지 않습니다.
- JPEG·PNG·WebP·AVIF, 최대 20MB. 잘못된 파일을 선택해도 이전 사진은 유지합니다.

## 구조

```text
src/
  main.ts                    # 간단한 레트로 단말기 화면 연결
  styles.css                 # 레이아웃, 오버레이, 별도의 floating 래퍼
  core/
    models.ts                # 현재 입력 데이터 및 향후 단계 타입
    stages.ts                # 향후 단계 메타데이터, 현재 화면에 표시하지 않음
    sound.ts                 # 향후 기능용 모듈, 현재 사용하지 않음
  features/id-card/
    screen.ts                # 이름·사진 입력, 업로드/교체/삭제, 글자 크기 맞춤
    layout.ts                # 원본 크기와 오버레이 좌표
    motion.ts                # 포인터 보간, ±4도 tilt, 약한 반사/그림자 이동
```

Floating은 바깥 `.card-float`에 3.8초 주기로 적용합니다. Tilt는 안쪽
`.card-object`에 적용하므로 이미지·사진·이름이 항상 함께 움직입니다.
포인터가 떠나면 부드럽게 원위치로 돌아옵니다. 터치에서는 스크롤을 방해하지
않도록 tilt를 적용하지 않습니다. 동작 줄이기 설정에서는 floating과 tilt,
반사를 중지합니다. `.card-scene`의 perspective는 1500px입니다.
