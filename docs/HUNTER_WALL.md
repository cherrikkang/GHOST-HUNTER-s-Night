# Hunter Wall 공개 저장소

게임은 기존 GitHub Pages에서 제공하고, Hunter Wall은 Supabase Auth, Database, Storage를 사용합니다. 사진은 ‘게시하기’를 누른 뒤에만 전송됩니다. 포토부스 PNG 다운로드는 브라우저에서 별도로 처리합니다.

Supabase 연결값이 없는 빌드에서는 게시판과 게시 확인 화면을 로컬 미리보기로 열 수 있습니다. 게시 버튼은 비활성화됩니다. 이전 Cloudflare 코드와 마이그레이션은 `server/hunter-wall/`에 보존돼 있습니다. 새 Supabase 게시판에 이전 게시물과 작성 권한을 자동으로 옮기지는 않습니다.

## Supabase 프로젝트 만들기

1. [Supabase 대시보드](https://supabase.com/dashboard)에서 사용할 프로젝트를 선택합니다. 프로젝트가 없다면 **New project**로 생성합니다. 생성할 때 정한 데이터베이스 비밀번호는 프런트엔드에 입력할 값이 아닙니다.
2. **Authentication → Sign In / Providers**에서 **Allow anonymous sign-ins**를 켭니다. 기존 프로젝트에서 익명 인증에 CAPTCHA를 요구하는 경우에는 그 프로젝트의 정책에 맞는 토큰 연결이 별도로 필요합니다. 현재 앱의 익명 인증에는 CAPTCHA 위젯이 포함되어 있지 않습니다. [익명 인증 안내](https://supabase.com/docs/guides/auth/auth-anonymous)
3. **SQL Editor → New query**에서 [Hunter Wall SQL](../supabase/migrations/20261217000100_hunter_wall.sql) 전체를 실행합니다. 사진과 배치 데이터 테이블, 700 KB JPEG 전용 비공개 `hunter-wall` 버킷, 작성자 권한 및 저장·삭제 처리 함수가 생성됩니다. 별도 버킷 생성이나 공개 버킷 전환은 필요하지 않습니다. [Storage 접근 권한](https://supabase.com/docs/guides/storage/security/access-control)
4. 프로젝트의 **Connect** 패널이나 **Settings → API Keys**에서 **Project URL**과 **Publishable key**를 복사합니다. 예전 프로젝트의 **anon** 키도 사용할 수 있습니다. `service_role`이나 `sb_secret_…` 키, 데이터베이스 비밀번호는 이 사이트 빌드에 사용하지 않습니다. [Supabase API 키](https://supabase.com/docs/guides/getting-started/api-keys)

## 로컬에서 연결 확인

프로젝트 URL과 공개 키를 프로젝트의 `.env.local`에 추가합니다. 이미 파일에 있던 항목은 보존합니다.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

`npm run dev`로 사이트를 실행합니다. 로컬 Supabase를 사용하려면 Docker가 실행 중인 환경에서 프로젝트 루트에서 `npx supabase start`를 실행하고, CLI가 출력한 로컬 URL과 publishable 또는 anon 키를 넣습니다. 익명 로그인은 `supabase/config.toml`에 활성화돼 있습니다. [Supabase 로컬 CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)

## GitHub Pages 배포 설정

1. [GitHub Actions 변수 설정](https://github.com/cherrikkang/GHOST-HUNTER-s-Night/settings/variables/actions)에서 **Settings → Secrets and variables → Actions → Variables** 아래에 저장소 변수 두 개를 만듭니다.
   - `VITE_SUPABASE_URL`에는 Project URL을 넣습니다.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`에는 Publishable 또는 anon 키를 넣습니다.
2. 코드와 SQL을 검토한 뒤 변경 사항을 `main`에 푸시합니다. 변수를 푸시 이후에 추가했다면 **Actions → Deploy to GitHub Pages → Run workflow**를 실행합니다. 워크플로는 빌드할 때 공개 변수 두 개를 읽습니다. Cloudflare 재인증이나 Worker 배포 단계는 필요하지 않습니다.
3. [공개 사이트](https://cherrikkang.github.io/GHOST-HUNTER-s-Night/)에 접속한 뒤 아래 검증을 로컬과 별도로 반복합니다.

## 검증 절차

- 브라우저 A에서 사냥 화면 → Hunter Wall → Take a Photo로 이동합니다. 포토부스에서 먼저 PNG만 다운로드하고, 게시 취소도 한 번 확인합니다. 이 두 행동으로 게시물이 추가되지 않아야 합니다.
- A에서 사진을 꾸민 다음 ‘게시하기’를 선택합니다. 독립 프로필이나 다른 브라우저 B에서 게시판을 열거나 새로고침하면 같은 사진과 배치가 표시되어야 합니다. B에는 ‘내 사진’과 삭제 버튼이 나타나지 않아야 합니다.
- B의 인증으로 서버에 A의 사진 삭제를 요청해도 Database는 거부해야 하고 Storage 객체도 남아 있어야 합니다. 로컬이나 테스트 프로젝트에서만 권한을 검증합니다.
- A를 새로고침해도 자신의 사진을 관리할 수 있어야 합니다. 삭제를 확인한 뒤 B에서 게시판을 다시 열었을 때 사진이 사라지고 새 이미지 링크를 발급할 수 없어야 합니다. 이미 조회한 링크의 CDN 캐시가 무효화되기까지 최대 60초가 걸릴 수 있습니다. [Supabase Storage CDN 안내](https://supabase.com/docs/guides/storage/cdn/smart-cdn)

## 중간 실패 처리

게시 예약은 사진 UUID와 JPEG 해시를 사용합니다. 데이터베이스가 파일의 존재와 작성자를 확인한 뒤에만 게시물을 공개합니다. 업로드가 끝났는데 응답이 유실된 경우에는 같은 파일로 재시도해도 게시물이 중복되지 않습니다. 실패한 사진을 수정해 다시 게시하면 이전 미공개 파일을 정리한 뒤 새 버전을 저장합니다.

삭제는 게시물 숨기기, Storage 파일 삭제, 파일이 없는 것을 확인한 후 게시물 삭제 순서입니다. 중간에 실패하면 같은 브라우저에서 다시 삭제하거나 게시판을 다시 열어 정리를 이어갈 수 있습니다. 작성자가 같은 브라우저로 다시 열었을 때 하루 넘게 남은 미공개 업로드도 정리합니다. 작성자 세션을 잃은 미완료 작업은 프로젝트 관리자가 Storage API나 대시보드로 정리해야 합니다. 파일 삭제는 Storage API로 처리합니다. [Storage 스키마 안내](https://supabase.com/docs/guides/storage/schema/design)

공개 페이지는 진입, 페이지 이동, 새로고침 때 데이터를 읽습니다. 등록 시 정한 페이지, 위치, 각도와 압정 모양은 데이터베이스에 저장합니다. 게시 한도는 익명 작성자별 8초에 1장, 1시간에 20장입니다.
