# AGENTS.md

## 지원 환경

- 최신 버전 Android Chrome과 삼성 인터넷만 지원한다. 그 외 브라우저는 고려하지 않는다.
- 폴리필, 폴백, 구버전 브라우저 대응 코드를 넣지 않는다. 최신 Web API를 적극적으로 쓴다.
- 단, 삼성 인터넷의 Chromium은 Chrome보다 몇 버전 늦다. 새 API는 삼성 인터넷 지원 여부를 먼저 확인한다.
- UI는 터치와 세로 화면 기준. `hover:` 대신 `active:`를 쓴다.
- 메모리가 제한적이다. 큰 파일을 통째로 메모리에 올리지 말고 청크 단위로 스트리밍한다. 긴 목록은 `RowVirtualizer`로 그린다.

## 위협 모델

- 수동적 공격자를 가정한다. 서버의 메모리, DB, 파일 시스템 등을 읽을 수 있지만 조작하지는 않는다.
- 서버가 응답이나 저장된 데이터를 조작하는 공격은 범위 밖이다. 이를 막기 위한 코드를 추가하지 않는다.
- 사용자 간 접근 제어와 입력 검증은 이와 별개로 항상 지킨다.

## 명령어

```bash
pnpm db:up                  # 개발용 DB
pnpm db:migrate             # 개발 환경에서는 수동 실행. production은 서버 시작 시 자동
pnpm check                  # 서비스 워커 포함 타입 검사
pnpm lint
pnpm format
pnpm test                   # server 프로젝트는 Docker 필요
pnpm test --project unit    # Docker 불필요
pnpm test:e2e -g "cache"    # Docker 필요. 인자는 Playwright로 전달
pnpm build:libav            # Docker 필요. `vendor/libav`의 구성을 바꿨을 때만 실행하고 결과물도 커밋
```

- 작업을 마치기 전에 `check`, `lint`, `test`를 실행한다. 업로드, 다운로드, 캐시, 서비스 워커, 인증을 건드렸다면 `test:e2e`도 실행한다.
- `lint`에는 기존 오류가 남아 있다. 새 오류만 만들지 않으면 되고, 요청 없이 기존 오류를 고치지 않는다.

## 구조

모듈 간 의존 방향은 ESLint가 강제한다. 규칙을 끄거나 우회하지 말고 코드를 옮긴다.

| 경로 | 역할 |
| :- | :- |
| `lib/shared` | 서버, 클라이언트, 서비스 워커 공용 순수 코드 |
| `lib/client` | 브라우저 인프라 (키, 캐시, IndexedDB, OPFS, 전송) |
| `lib/features` | 도메인 로직과 도메인 컴포넌트 |
| `lib/ui` | 도메인과 무관한 컴포넌트 |
| `lib/server` | 서비스, Repository, 파일 저장소 |
| `trpc` | 입력 검증과 DTO 변환만 하는 Router |

### 서버

- Router → Service → Repository. 비즈니스 규칙과 트랜잭션 경계는 Service에만 둔다.
- Repository 함수는 첫 인자로 `Executor`를 받는다. 트랜잭션이 필요하면 `Tx`를 받는다. 행을 잠그는 함수의 이름은 `lock`으로 시작한다.
- 트랜잭션은 `db.transaction()` 대신 `transaction()`으로 연다. 콜백은 재시도될 수 있으므로 여러 번 실행돼도 안전해야 한다.
- 클라이언트에 노출할 오류는 `AppError`로 던진다. 메시지는 영어.
- DB에 기록된 파일은 직접 지우지 않는다. 트랜잭션 안에서 `enqueueFileDeletions`로 등록하고, 커밋 후 `schedulePendingFileDeletions`를 호출한다.
- 행 수만큼 바인드 파라미터가 늘어나는 쿼리를 피한다. PostgreSQL은 쿼리당 65,535개까지만 허용한다.

### 클라이언트

- SSR은 꺼져 있다.
- 파일, 폴더, 카테고리는 `features/filesystem`의 `use*`로 읽고 같은 모듈의 함수로 변경한다. 컴포넌트에서 `trpc`로 직접 변경하면 캐시가 갱신되지 않는다.
- 사용자 동작의 오류는 `tryAction`이나 `showErrorToast`로 알린다.
- 한 페이지에 모달이나 바텀시트가 여럿이면 `OverlayGroup`으로 관리한다.

## 반드시 지킬 것

- 파일 내용, 이름, 생성 및 수정 시각, 카테고리 이름, 복호화된 키는 평문으로 서버에 보내거나 로그로 남기지 않는다. MIME 타입과 폴더 구조는 예외적으로 평문이다.
- 클라이언트가 보낸 ID는 상위 항목을 포함해 모두 `userId`로 소유권을 검증한다.
- `lib/shared/crypto`와 `lib/shared/format`의 형식을 바꾸면 기존 파일을 읽을 수 없게 된다. 하위 호환 없이 바꾸지 않는다. 구형 파일(`isLegacy`)도 계속 읽을 수 있어야 한다.
- IndexedDB의 `keyStore`를 지우거나 초기화하지 않는다. 사용자가 데이터를 영영 복호화하지 못할 수 있다.
- IndexedDB 스키마를 바꾸면 Dexie 버전을 올리고 업그레이드 로직을 작성한다.
- 이미 추가된 DB 마이그레이션은 수정하지 않는다. `<Unix 초>-<PascalCase>.ts`로 새로 만들고 `migrations/index.ts`와 `schema/`에도 반영한다.
- 환경 변수를 바꾸면 `src/env.ts`, `src/lib/server/config.ts`, `.env.example`, `docker-compose.yaml`, `README.md`를 함께 고친다.

## 코딩 컨벤션

- 새 코드는 기존 코드베이스와 잘 어울려야 한다. 작성하기 전에 비슷한 역할의 기존 코드를 찾아 구조, 이름, 오류 처리, 주석 문체를 맞춘다.
- 함수는 화살표 함수로 쓴다. 오버로드와 제너레이터만 예외.
- 파일과 폴더, 라우트는 kebab-case. Svelte 컴포넌트만 PascalCase.
- import에는 실제 확장자를 쓴다 (`.ts`, `.svelte.ts`). `#lib/`, `#trpc/`, `#workers/`를 쓰고, 가까운 파일끼리만 상대 경로로 가져온다.
- 아이콘(`~icons/`) import는 한 줄 띄우고 마지막에 둔다.
- Svelte Store 대신 Rune을 쓴다.
- 일부러 기다리지 않는 Promise에는 `void`를 붙인다.
- 오류를 만드는 함수의 이름은 `Error`로 끝낸다 (`fileNotFoundError`).
- 약어: MEK(마스터 키), DEK(데이터 키), HSK(HMAC 키). 암호화된 값은 `enc`로 시작한다 (`encName`).
- 요청과 무관한 리팩토링을 섞지 않는다.

### 주석

- 영어로, 짧게 쓴다. 한 문장이면 마침표를 생략한다.
- 코드만 봐서는 알 수 없는 이유나 제약만 적는다. 코드가 하는 일을 풀어 쓰지 않는다.

```ts
// Bad: Delete the temporary file
// Good: May be read several times if the transaction is retried
```

### UI 문구

- 한국어 해요체. 실패 메시지는 "~하지 못했어요."로 쓴다.
- "디렉터리"가 아니라 "폴더"로 표기한다.

### 테스트

- 제목은 영어로, 3인칭 현재형 동사로 시작한다 (`rejects creating a directory under another user's directory`).
- 서버 테스트는 DB를 모킹하지 않고 실제 PostgreSQL에서 Service를 호출한다.
- 버그를 고칠 때는 재현하는 테스트를 함께 추가한다.

## 커밋 컨벤션

- 제목은 한국어 한 줄. `feat:` 같은 접두사와 마침표는 붙이지 않는다.
- 제목에는 대표적인 변화만 짧게 담는다. 사소한 변경까지 나열하지 않고, 여럿이면 "등"으로 묶는다.
- 본문은 기본적으로 쓰지 않는다. 설명이 꼭 필요하거나 변경사항이 많을 때만 "~합니다." 형태로 간결하게 쓴다.
- 제목은 "수정", "추가", "변경", "개선", "구현", "삭제" 같은 명사로 끝맺는다.
- 파일명이 아니라 바뀐 동작을 적는다. 버그 수정은 증상을 적는다.
- 의존성만 올렸다면 `패키지 버전 업데이트`, 동작이 바뀌지 않는 자잘한 정리는 `사소한 리팩토링`. 같은 브랜치에서 반복되면 뒤에 `2`, `3`을 붙인다.
- 요청받았을 때만 커밋하고 푸시한다.
- 작업 브랜치는 `dev`에서 만들고 `dev`로 PR을 보낸다. `main`은 릴리스용이다. 브랜치 이름은 영어 kebab-case (`add-chunked-upload`).

```text
모바일 환경에서 SearchBar의 레이아웃이 깨지는 문제 수정
파일을 다운로드할 때 전체 파일을 메모리에 올리는 대신 서비스 워커에서 스트리밍으로 복호화하도록 변경
```
