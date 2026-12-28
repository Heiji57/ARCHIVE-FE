# ARCHIVE FE — 백엔드 리디자인 연동 작업 프롬프트

> 이 문서는 FE 저장소에서 작업할 개발자(또는 AI 코딩 에이전트)에게 그대로 넘기는 작업 지시서다.
> 백엔드 브랜치 기준: `integrate/pr29` → `integrate/pr30` · `integrate/pr31` → `feat/ai-injection-defense`
> (PR #29·#30·#31 + 프롬프트 주입 방어 PR). 머지 후에는 `develop` 의 `api.yaml` 이 기준이다.

---

## 0. 역할과 원칙

너는 ARCHIVE(할 일·회고·캘린더·AI 비서 앱) 프론트엔드를 새 백엔드 API 에 맞게 고치는 엔지니어다.

- **API 계약의 단일 기준은 백엔드 저장소의 `api.yaml`** 이다. 이 문서는 무엇이 바뀌었는지 요약일 뿐이니,
  요청·응답 필드·에러 코드는 반드시 `api.yaml` 에서 확인하고 추측으로 만들지 마라.
- 기존 mock(localStorage·setTimeout)으로 처리하던 곳은 실제 API 호출로 바꾼다.
- 한 번에 다 바꾸지 말고 아래 **1장(깨지는 변경) → 2~6장(기능별) → 7장(보안 요구) → 8장(QA)** 순서로,
  기능 단위로 작은 PR 로 나눠라. 각 PR 은 타입 정의 → API 클라이언트 → 화면 순으로 고친다.
- 애매하면 임의로 정하지 말고 질문 목록을 남겨라.

### 공통 규칙
- Base URL: `/api/v1` (로컬 `http://localhost:8000/api/v1`).
- 인증: `Authorization: Bearer <accessToken>`. refresh token 은 HttpOnly 쿠키(`refresh_token`, 7일) —
  401 이면 기존 자동 refresh 흐름을 그대로 쓴다.
- 성공 응답: `ApiResponse` 봉투 `{ status, data }`. 비동기 작업은 **202** 로 시작만 알린다.
- 에러 응답: `{ status: "error", code: "<에러 코드>", data: null, details?: [...] }`.
  **화면 분기는 HTTP 상태가 아니라 `code` 로** 한다(같은 409 라도 코드마다 처리가 다르다).
- 필드 이름은 대부분 camelCase 이지만 할 일(`TodoResponse`, `TodoCreateRequest` 등)처럼 snake_case 인
  기존 스키마도 있다 — `api.yaml` 그대로 따른다.
- 날짜 `YYYY-MM-DD`(사용자 시간대), 시각은 UTC ISO 문자열.

---

## 1. 반드시 먼저 고칠 것 (기존 화면이 깨지는 변경)

| 바뀐 것 | 이전 | 이후 | FE 할 일 |
|---|---|---|---|
| 설정 저장 | `PUT /settings` (전체 덮어쓰기) | **삭제됨.** 섹션별 `PATCH` 6개 | 설정 화면을 섹션별 저장으로 (2.1) |
| 사용자 계정 구분 | `UserResponse.accountType`, `PATCH /auth/me` 의 `accountType` | **삭제됨** | GitHub 기능 노출은 "GitHub 연결 여부"로 판단 |
| 프로필 이름 | `PATCH /auth/me` 의 `display_name` | `displayName` | 요청 필드 이름 변경 |
| 프로필 응답 | `UpdateProfileResponse.accessToken` | **삭제됨** (`user` 만) | 응답의 토큰으로 갱신하던 코드 제거 |
| 사용자 응답 | — | `UserResponse.displayName`, `avatarUrl` 추가 | 헤더·프로필에 이름·사진 표시 |
| 설정 응답 | `lastScheduleCheckAt` | **삭제됨**, 새 필드 다수(2.1) | 타입 갱신 |
| 할 일 응답 | — | `calendar_id` 추가(필수) | 타입 갱신, 사용자 캘린더(2.4) |
| 커밋 응답 | — | `dateKey` 추가 | 타입 갱신 |

에러 코드 이름도 확인: 설정 검증 오류는 `422 VALIDATION_ERROR`, AI 사용량 초과는 `429 AI_USAGE_LIMIT_EXCEEDED`.

---

## 2. 설정·계정·데이터

### 2.1 설정 (섹션별 PATCH — 보낸 필드만 바뀐다)
| 엔드포인트 | 필드 |
|---|---|
| `PATCH /settings/general` | `locale`, `weekStart`, `uiPreferences`(object — 너무 크면 `SETTINGS_UI_PREFS_TOO_LARGE`) |
| `PATCH /settings/work` | `workSchedule`, `defaultTodoMinutes`, `dayEndReminder` |
| `PATCH /settings/auto-summary` | `autoSummaryWeekly/Monthly/Yearly` |
| `PATCH /settings/notifications` | `notificationRetentionDays`, `notificationPrefs`(종류별 수신), `quietHours`(방해 금지), `emailDigest` |
| `PATCH /settings/calendar` | `calendarAutoPushTodo`, `calendarAutoDeleteTodo` |
| `PATCH /settings/github` | `pushTargetRepositoryId` |

- `weekStart` 는 통계(`/todos/stats` 의 이번 주·`weekly_trend`)와 주간 요약 기간에 쓰인다 — 주 단위 화면은
  월요일 고정 가정을 버리고 이 값을 따른다.
- 주간 이메일 구독 해지 링크: `GET|POST /settings/email-digest/unsubscribe`(메일 링크용, 로그인 불필요).

### 2.2 프로필 사진
- `POST /auth/me/avatar` — `multipart/form-data`, 필드 이름 **`file`**. png/jpeg/webp, 2MB 이하.
  - 너무 크면 `413 AVATAR_TOO_LARGE`(인증 확인보다 먼저 나올 수 있음), 형식 오류 `AVATAR_UNSUPPORTED_TYPE`.
- `DELETE /auth/me/avatar` — 사진 지우기.
- `avatarUrl` 은 **운영에서는 CDN 절대 주소**(`https://…`), 개발(로컬 저장)에서는 `/static/avatars/…` 상대
  경로 — 둘 다 그대로 `<img src>` 에 넣으면 된다.

### 2.3 계정 삭제
- `DELETE /auth/me` 본문 `{ confirm }` — 표시 이름(그대로) 또는 이메일(대소문자 무시).
  - 다르면 `400 AUTH_DELETE_CONFIRM_MISMATCH`.
  - **최근 10분 안에 실제 로그인**하지 않았으면 `403 AUTH_REAUTH_REQUIRED` → "보안을 위해 다시 로그인"
    화면 → 로그인 후 삭제 재시도. (자동 refresh 로는 이 시간이 갱신되지 않는다. 401 이 아니라 403 이니
    자동 refresh 흐름에 태우지 마라.)
  - 성공 `204`, refresh 쿠키가 지워진다 → 로그아웃 처리.

### 2.4 사용자 캘린더 · 태그
- 캘린더: `GET/POST /calendars`, `PATCH/DELETE /calendars/{id}` — `{id, name, color, sortOrder, isDefault,
  pushToGoogle}`. 할 일 생성·수정에 `calendar_id`(null = 기본 캘린더). 에러: `CALENDAR_NAME_DUPLICATE`(409),
  `CALENDAR_LIMIT_EXCEEDED`, `CALENDAR_DEFAULT_UNDELETABLE`, `CALENDAR_NOT_FOUND`.
- 태그: `GET /todos/tags`(`{name, count, color, sortOrder}`), `PATCH /todos/tags/{name}`(이름·색·순서),
  `DELETE /todos/tags/{name}`, `PUT /todos/tags/order`(`{names: [...]}`). `TAG_NOT_FOUND`.

### 2.5 휴지통
- `GET /trash`, `POST /trash/{kind}/{id}/restore`, `DELETE /trash/{kind}/{id}`(영구 삭제),
  `DELETE /trash`(비우기). 항목 `{kind, id, title, dateKey, deletedAt, purgeAt}` — 30일 뒤 자동 삭제.
- `kind` 는 `todo` | `entry`(회고). 할 일·회고 삭제는 이제 휴지통으로 간다(삭제 확인 문구를 "휴지통으로
  이동"으로). 폴더를 지우면 폴더는 바로 지워지고 안의 회고만 휴지통으로 가며, 되살린 회고는 미분류로 돌아온다.
- 할 일은 일반 할 일과 반복 시리즈 **전체**만 휴지통에 간다. 반복의 "이번 회차만/이후" 삭제는 휴지통을
  거치지 않는다(되살릴 수 없음 — 확인 문구에 반영).
- Google 에서 지운 일정은 자동 삭제 설정이면 휴지통으로 가고 `sync` 알림이 온다.

### 2.6 내보내기
- `POST /exports` `{scopes: ["retro"|"todo"|"ai"...], format: "md"|"json"}` → 202.
- `GET /exports/{id}` 로 상태 폴링: `pending` → `ready`(`downloadUrl`, `expiresAt`) | `failed`.
  - `downloadUrl` 은 **24시간** 서명 URL — 다시 조회하면 새 URL 을 준다(오래 열어 둔 화면은 누를 때 다시 조회).
    `expiresAt` 은 **파일을 지우는 시각**(완료 + 7일) — 그 뒤 조회·다운로드는 `410 EXPORT_EXPIRED`.
  - 1시간 넘게 `pending` 이던 작업은 `failed` 로 보인다.
- 다운로드는 `downloadUrl` 로 **브라우저 이동(`<a href>` / `window.location`)** — 로그인 헤더 불필요.
  운영에서는 서버가 저장소 서명 URL 로 **307 리다이렉트**한다. `fetch` 로 받아야 한다면 리다이렉트를
  따라가게 하고 백엔드에 CORS 설정을 요청하라.
- 에러: `EXPORT_IN_PROGRESS`(409, 사용자당 하나), `EXPORT_DAILY_LIMIT`(최근 24시간 3번), `EXPORT_EXPIRED`
  (410, 7일 지남), `EXPORT_NOT_FOUND`, `STORAGE_UNAVAILABLE`(503 — 잠시 후 재시도 안내).
- 완료되면 `export` 링크가 달린 알림이 온다.

---

## 3. 할 일·검색·주제·커밋

### 3.1 할 일 묶음 수정 — `POST /todos/batch`
- 본문 `{ operations: [{ id, patch }] }`(1~100건, id 중복 불가). 각 `patch` 는 단건 `PATCH` 와 같은 규칙.
- **전부 성공하거나 전부 롤백**: 하나라도 실패하면 `400 TODO_BATCH_FAILED`, `details: [{id, code}]` 로 실패한
  건을 알려 준다(나머지도 적용되지 않았다). 하루 닫기·이월·여러 개 옮기기에 쓴다.
- 응답에 바뀌기 전 값(`previous`)이 있어 "되돌리기"를 만들 수 있다.

### 3.2 할 일 조회 확장 — `GET /todos`
- 새 파라미터: `overdue=true`(지난 마감), `due=<YYYY-MM-DD>`, `calendarPushStatus=failed`(Google 동기화 실패),
  `calendarIds`, `page`, `size`.
- 이 필터들과 `dateKey`/`from`/`to` 를 섞으면 `422 TODO_QUERY_CONFLICT`.
- 지난 마감·마감 조회는 반복 일정의 가상 회차를 펼치지 않는다(실제 할 일만). 기준 날짜는
  `due_date_key` 가 있으면 그것, 없으면 `date_key`(= `coalesce(due_date_key, date_key)`), "오늘"은 사용자 시간대.

### 3.3 기타
- 검색 `GET /search?scope=all|todo|retro|topic` — 응답에 `topics` 추가.
- 주제 `GET /topics?include=recent` — `digest_status`, `digest_summary`, `period_*`, `recent_items`,
  `unreflected_entry_count`. 정리(`/topics/{id}/digest`)는 `structured`(JSON) + `sources`(근거 E1/T1 표식).
- GitHub 커밋 `GET /github/commits?from&to` — 최대 31일(`GITHUB_RANGE_TOO_LONG`), 잘못된 조합
  `GITHUB_COMMIT_QUERY_INVALID`.
- 알림 `NotificationResponse.link` 추가 — `{kind, id?}`(예: `todo`, `topic`, `summary`, `due`, `day_close`,
  `export`, `ai_conversation`). 카테고리에 `due`, `schedule`, `ai` 추가. 링크로 해당 화면 이동.
- `/todos/stats` 의 "이번 주"는 사용자 `weekStart` 기준.

---

## 4. AI 추천 (규칙 + 개인 학습)

- `GET /ai/suggestions` — `{id, kind, todoId, title, reason, reasonCode, learned, slot?, actions[], status}`.
  - `actions[]` 각 항목에 `code`(`to_today|to_tomorrow|drop|schedule|mark_done`) — **학습으로 버튼 순서가
    바뀔 수 있으니 위치가 아니라 `code` 로 적용**한다.
  - `learned=true` 면 "내 패턴을 반영했어요" 같은 표시 가능.
  - 같은 시간대(0~12·12~18·18~24시) 안에서는 다른 추천을 눌러도 나머지 노출이 바뀌지 않는다.
- `POST /ai/suggestions/{id}/apply` `{actionCode}`(권장; `actionIndex` 와 같이 보내면 둘이 맞아야 함).
- `POST /ai/suggestions/{id}/undo` — 적용 뒤 사용자가 그 할 일을 또 고쳤거나 지웠으면
  **`409 AI_SUGGESTION_STALE`**(`details: [{todoId}]`) → "이미 바뀐 할 일이라 되돌리지 않았어요" 안내.
  이 경우 추천은 `applied` 로 남는다.
- `POST /ai/suggestions/{id}/dismiss` 본문(선택) `{reason: "not_now"|"not_needed"|"wrong_time"}`.
- `GET /ai/usage` — 하루·한 달 사용량 + `learning`(최근 30일 보임·적용·넘김·되돌림·적용 후 끝냄과 비율).
  `undoRate = undone / (applied + undone)`.
- 학습 켜기/끄기 `PATCH /ai/settings {learningEnabled}`, 학습 기록 지우기 `DELETE /ai/learning`.

## 5. AI 대화 (SSE)

### 5.1 흐름
1. `POST /ai/conversations` → 대화 생성. 목록 `GET /ai/conversations`, 삭제 `DELETE /ai/conversations/{id}`.
2. `POST /ai/conversations/{id}/messages {text, context?}` → **202**, 응답 `data.id` = 보낸 사용자 메시지 id.
   - 사용량 초과면 `429 AI_USAGE_LIMIT_EXCEEDED`(`details: [{scope, used, limit}]` — 배열의 첫 항목). 요청 수는 보낼 때 세므로
     실패한 차례도 1회로 남는다.
3. **`GET /ai/conversations/{id}/stream?after={보낸 메시지 id}`** 로 SSE 구독 — `after` 를 꼭 넘겨라.
   (202 는 서버 커밋 전에 나가므로, `after` 없이 열면 이전 차례의 답으로 바로 닫힐 수 있다.)
4. 끝나면 `GET /ai/conversations/{id}/messages` 를 다시 읽는다.

### 5.2 SSE 이벤트 (`data` 는 JSON, 모두 `replyTo` 포함)
- `{type: "step", text}` 진행 문장
- `{type: "delta", text}` 답 조각
- `{type: "proposal", proposal}` 제안 카드(AiProposalResponse 모양, `provenance` 포함)
- `{type: "done", messageId, proposalIds, replyTo}` 끝 → 메시지 다시 읽기
- `{type: "error", code, replyTo}` 실패(`AI_LLM_UNAVAILABLE`, `INTERNAL_ERROR`, `TIMEOUT` …)
- `replyTo` 가 내가 보낸 메시지 id 와 다른 이벤트는 무시하라(이전 차례 진행 중에 다음 메시지를 보낸 경우).
- 최대 420초 뒤 `TIMEOUT`. 답은 토큰 단위 실시간 스트리밍이 아니라 완성된 답을 잘라 보낸다.

### 5.3 제안(proposal) 적용
- `GET /ai/conversations/{id}/proposals`, `GET /ai/proposals/{id}`,
  `POST /ai/proposals/{id}/apply {itemKeys?, confirmUntrusted?}`, `POST .../undo`, `POST .../dismiss`.
- 제안 종류 `add | move | retro_draft`, 항목 `{key, todoId?, title, before?, after, clash[]}` —
  `clash` 는 같은 시간에 이미 있는 할 일 id(겹침 경고 표시).
- `itemKeys` 로 고른 항목만 적용 가능(생략 = 전부). 하나라도 실패하면 전부 롤백.
- `409 AI_PROPOSAL_STALE`(`details: [{key, todoId}]`) — 그사이 할 일이 바뀜 → 다시 만들기 안내.
- 되돌리기 응답의 `skipped` = 적용 뒤 사용자가 고쳐서 되돌리지 않은 항목 key.
- **`provenance` 와 확인 절차는 7장 참고(필수).**

### 5.4 AI 설정·기억·예약
- `GET/PATCH /ai/settings` — `petEnabled, tools, confirmMode, answerLength, deepSearch, memoryEnabled,
  retentionDays, learningEnabled`(PUT 아님).
- 기억 `GET/POST /ai/memories`, `DELETE /ai/memories/{id}`(`AI_MEMORY_LIMIT_EXCEEDED`).
- 예약 `GET/POST /ai/schedules`, `PATCH/DELETE /ai/schedules/{id}` — `{prompt, repeat, enabled}`
  (`AI_SCHEDULE_LIMIT_EXCEEDED`). 실행 결과는 `schedule` 알림(링크 `{kind: "ai_conversation", id}`)으로 온다.

---

## 6. 백엔드가 명세와 다르게 구현한 점 (화면 문구·흐름 확인)
- 지난 마감·마감 조회는 반복 일정의 가상 회차를 포함하지 않는다.
- 설정 검증 오류는 `422 VALIDATION_ERROR`, AI 설정은 `PATCH /ai/settings`.
- 할 일 휴지통은 일반 할 일·시리즈 전체만.
- AI 답 SSE 는 완성된 답을 잘라 보낸다(토큰 실시간 아님).
- 계정 삭제 확인 불일치 `AUTH_DELETE_CONFIRM_MISMATCH`(400) 신설, 내보내기 하루 3번은 최근 24시간 롤링.
- 계정 삭제의 "최근 로그인"은 토큰 발급 시각이 아니라 실제 로그인 시각 기준(10분).

---

## 7. 보안 요구사항 (필수 — 프롬프트 주입 방어)

AI 는 다른 사람이 쓴 데이터(Google 초대 일정 제목, 커밋 메시지)를 읽는다. 그 안에 심은 지시로 AI 가 이상한
제안을 만들거나 링크로 데이터를 빼돌릴 수 있어, 백엔드가 막고 FE 도 아래를 지켜야 한다.

1. **AI 가 쓴 글은 기본 서식이나 일반 텍스트로만 렌더링한다.** (2026-12-28 변경, `be-request-2026-12-28-ai-basic-markdown.md`)
   - 기본 서식(굵게·기울임·코드·제목·목록·인용·구분선·표)만 살리는 것: 답(`delta`·메시지 `content`), 제안의
     `summary`, 회고 본문 `content`, 지금 요약. `BasicMarkdown` 으로 그린다.
   - 일반 텍스트인 것: 제안 항목 `title`, 회고 질문·보기, 저장소·폴더·태그 이름, 메시지 `toolCalls`, 회고 전후
     비교. `PlainText` 로 그린다.
   - 제안 `before` 의 저장된 원문과 회고 수정에서 안 바뀐 줄은 서버가 정리하지 않은 글이다. 이미지·링크·HTML 을
     그리지 않는 FE 규칙이 유일한 방어이므로 느슨하게 하지 않는다.
   - 마크다운 이미지·HTML 렌더링 금지(`dangerouslySetInnerHTML`, 마크다운 이미지 렌더러, 원격 이미지 자동
     로드 금지). 열기만 해도 주소에 실린 데이터가 밖으로 나간다.
   - 링크를 꼭 클릭 가능하게 하려면 사용자 클릭 시에만 열고(`rel="noopener noreferrer"`), 자동 미리보기·
     linkify 로 원격 요청을 만들지 마라. `[링크 숨김]` 은 서버가 지운 자리다.
2. **제안 카드의 `provenance` 를 표시한다.**
   - `provenance = {tainted, sources, flagged, unattended}`.
   - `tainted: true` 면 카드에 경고를 띄운다. 예: "다른 사람이 만든 일정/외부 데이터를 읽고 만든 제안이에요.
     항목을 확인한 뒤 적용하세요." `sources` 배열 값: `google_invite`(초대 일정), `github`(커밋), `ai_tainted`
     (이전 AI 제안으로 만든 할 일), `history`(이 대화의 앞부분이 외부 데이터를 읽음). 예약 실행은 `sources` 가
     아니라 별도 boolean `unattended: true` 로 온다("예약 실행으로 만든 제안" 문구).
   - `flagged > 0` 이면 "지시문처럼 보이는 내용이 있어 AI 에게 숨겼어요" 같은 보조 문구.
3. **`tainted` 제안의 적용은 확인을 한 번 더 받는다.**
   - `confirmUntrusted` 없이 적용하면 서버가 **`409 AI_PROPOSAL_CONFIRM_REQUIRED`**(`details: [{sources,
     flagged}]`) 를 준다. 처음부터 경고 확인 다이얼로그를 띄우고, 사용자가 확인하면
     `POST /ai/proposals/{id}/apply { itemKeys?, confirmUntrusted: true }` 로 보낸다. 409 를 받았을 때도
     같은 다이얼로그로 처리하라(자동으로 `true` 를 붙여 재전송하지 마라).
4. AI 가 "이 대화에서는 항목 5개까지/30일 안으로만" 또는 "회고 초안은 이 대화에서 만들 수 없어요" 라고 답하면
   정상 동작이다 — **"새 대화 시작" 버튼**을 눈에 띄게 두어라(외부 데이터를 읽은 대화는 그 범위가 좁다).
5. 계정 삭제·내보내기 다운로드 토큰 등 쿼리스트링 토큰을 로그·분석 도구로 보내지 마라.

---

## 8. 작업 순서와 완료 기준(QA 체크리스트)

1. 타입 재생성/갱신(`api.yaml` → TS 타입). 컴파일 에러로 1장 변경을 모두 찾는다.
2. 1장 깨지는 변경 수정 → 로그인·설정·프로필 화면 회귀 확인.
3. 2~3장 기능(설정 섹션, 사진, 계정 삭제, 캘린더, 태그, 휴지통, 내보내기, 묶음 수정, 필터, 검색, 주제, 알림 링크).
4. 4~5장 AI(추천, 대화 SSE, 제안, 설정·기억·예약).
5. 7장 보안 요구 — 아래 체크를 통과해야 완료.

### 꼭 확인할 시나리오
- [ ] 설정 섹션 하나만 저장해도 다른 섹션 값이 그대로다.
- [ ] 계정 삭제: 오래된 로그인 → 403 → 재로그인 → 삭제 성공 → 로그아웃.
- [ ] 2MB 넘는 사진 → 413 `AVATAR_TOO_LARGE` 안내.
- [ ] 내보내기: 요청 → 폴링 → 다운로드(운영에서는 307 따라감) → 7일 뒤 410 안내.
- [ ] 묶음 수정 중 하나 실패 → 아무것도 바뀌지 않고 실패 항목 표시.
- [ ] 추천 적용 후 할 일을 고치고 되돌리기 → 409 `AI_SUGGESTION_STALE` 안내.
- [ ] AI 대화: 답 진행 중 두 번째 메시지 전송 → 두 번째 스트림이 첫 번째 답으로 닫히지 않는다(`replyTo`).
- [ ] AI 답에 `![x](https://…)` 나 `<img>` 가 섞여도 이미지가 로드되지 않는다(네트워크 탭 확인).
- [ ] 초대 일정을 읽은 대화에서 만든 제안 → 경고 표시 → 확인 다이얼로그 → `confirmUntrusted: true` 로 적용.
- [ ] `confirmUntrusted` 없이 적용 → 409 `AI_PROPOSAL_CONFIRM_REQUIRED` 를 같은 다이얼로그로 처리.
- [ ] 알림의 `link` 로 각 화면 이동(`ai_conversation`, `export`, `due`, `day_close` …).

### 새 에러 코드 (화면 처리 필요)
`AUTH_REAUTH_REQUIRED`, `AUTH_DELETE_CONFIRM_MISMATCH`, `AVATAR_TOO_LARGE`, `AVATAR_UNSUPPORTED_TYPE`,
`CALENDAR_NAME_DUPLICATE`, `CALENDAR_LIMIT_EXCEEDED`, `CALENDAR_DEFAULT_UNDELETABLE`, `CALENDAR_NOT_FOUND`,
`TAG_NOT_FOUND`, `TODO_BATCH_FAILED`, `TODO_QUERY_CONFLICT`, `TRASH_ITEM_NOT_FOUND`, `TRASH_KIND_INVALID`,
`EXPORT_IN_PROGRESS`, `EXPORT_DAILY_LIMIT`, `EXPORT_EXPIRED`, `EXPORT_NOT_FOUND`, `STORAGE_UNAVAILABLE`,
`GITHUB_RANGE_TOO_LONG`, `GITHUB_COMMIT_QUERY_INVALID`, `SETTINGS_UI_PREFS_TOO_LARGE`,
`AI_USAGE_LIMIT_EXCEEDED`, `AI_LLM_UNAVAILABLE`, `AI_CONVERSATION_NOT_FOUND`, `AI_SUGGESTION_NOT_FOUND`,
`AI_SUGGESTION_ACTION_INVALID`, `AI_SUGGESTION_STALE`, `AI_PROPOSAL_NOT_FOUND`, `AI_PROPOSAL_ALREADY_APPLIED`,
`AI_PROPOSAL_STALE`, `AI_PROPOSAL_STATE_INVALID`, `AI_PROPOSAL_ITEMS_INVALID`, `AI_PROPOSAL_CONFIRM_REQUIRED`,
`AI_MEMORY_LIMIT_EXCEEDED`, `AI_MEMORY_NOT_FOUND`, `AI_SCHEDULE_LIMIT_EXCEEDED`, `AI_SCHEDULE_NOT_FOUND`.

### 남길 것
- PR 마다: 바꾼 화면, 확인한 시나리오, `api.yaml` 과 다르게 보이는 점(질문 목록).
