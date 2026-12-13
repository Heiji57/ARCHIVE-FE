# 앱 리디자인 퍼블리싱: 발견한 문제 기록

계획: `2026-11-16-app-redesign-publishing.md`. Task마다 작업자 보고와 리뷰에서 나온 것을 모은다.
분류: [서버] 서버 변경 필요, [버그] 기존 코드 문제, [시안] 시안 모순이나 빈 곳, [결정] 계획에서 임의로 정한 것.

## 계획 단계

- [결정] 주 시작 요일 기본값은 시안대로 일요일. 서버 설정(03 `week_start`, 제안 기본 `mon`)이 생기면 그 값을 따른다.
- [결정] 처음 화면은 캘린더, 파비콘은 그대로(랜딩과 공유), 미번역 14개 언어는 영어 값.
- [결정] 서버에 없는 기능은 실제 모드에서 숨기고 데모 모드에서만 보인다(`useServerFeature`).
- [기존] `pnpm lint` 기준선 오류 11개(계획 문서 "기준선").

## Task 0 (기반)

- [결정] i18n 모듈 등록은 `modules/index.ts`에 `export { fooI18n } from "./foo";` 한 줄. `I18N_MODULES`와 `ModuleTranslationKey`, `mergeI18nModules`는 `modules/registry.ts`에 둔다(계획은 `index.ts`의 배열). import 한 줄 + 배열 한 줄 대신 한 줄로 끝나고, `index.ts`에서 모듈이 아닌 것을 내보내면 컴파일 에러.
- [결정] 계획 Step 2의 `translate("ja", "test.sample")`은 테스트 키가 실제 `TranslationKey`에 섞이므로, 테스트 전용 모듈로 `mergeI18nModules`를 직접 검사하고, 등록된 실제 모듈은 `translate`로 16개 로케일 전부 검사한다(`modules/index.test.ts`).
- [결정] `isDemoMode()`를 `shared/lib/demoMode.ts`로 옮기고 `app/config/demo.ts`는 다시 내보낸다. `shared/lib/serverFeatures.ts`가 `app`을 import하면 FSD 방향이 거꾸로 된다.
- [결정] 토큰은 계획 목록만이 아니라 최종 화면이 쓰는 시안 CSS 17개(`shared, retro-cards, topicv, ai, aiv, rpanel, settings, sidevar, todomodal, tododetail, newtodo, rest, usermenu, pet, planner, lab3, lab4`)의 `:root` 191개를 이름과 값 그대로 `tokens/redesign.css`에 넣었다. 병렬 작업자가 같은 파일에 토큰을 더하다 충돌하지 않게. 기존 앱 토큰과 이름이 겹치는 것은 `--ink`, `--canvas`(값 같음, 다시 정의 안 함)뿐이라 `--rd-` 접두는 쓰지 않았다.
- [결정] `app/config/demo-redesign`은 app 레이어라 widgets/pages가 직접 import하면 FSD 위반. 지금은 "app 레이어가 읽어서 props/Context로 내려 준다"로 적어 두었다. 위젯이 직접 써야 하면 위치를 `shared/config/demo-redesign` 같은 곳으로 옮길지 정해야 한다(Task 1 전에 결정 필요).
- [시안] 같은 값의 브랜드 색이 두 벌(`--br-gc-*`, `--sv-gc-*`), 위험 색이 여러 벌(`--danger` #d0563f, `--sx-danger`/`--sv-late`/`--td-late` oklch(66% 0.17 30), `--um-danger` #b4432f, `--tm-danger-bg`/`--z-danger-bg`). 시안 그대로 옮겼고 통합 점검(Task 11)에서 줄일 수 있다.
- [시안] `--font`(시안: Pretendard, Inter, system-ui)와 앱 `--font-text`(Pretendard, Inter, -apple-system, ...)의 글꼴 목록이 조금 다르다. 첫 두 글꼴은 같아 화면 차이는 없다.
- [기존] `pnpm build`의 "chunk 500 kB 넘음" 경고는 전부터 있던 것.

## 리뷰 (오케스트레이터)

- [시안] `d-retro2.html?empty=1`이 스크립트 오류(983행, `undefined.date`)로 셸(사이드바, 상단)을 그리지 못하고 빈 화면 문구만 보인다. 앱에서는 셸 안에 빈 화면 한 줄을 넣는다(Task 4).
- [결정] 데모 데이터 위치: 위젯 하나만 쓰는 것은 그 위젯의 `model/demo*.ts`, 여러 위젯이 같이 쓰는 것(캘린더 목록, 커밋, 주제 정리 결과)은 `entities/<entity>/model/demo.ts`. `app/config/demo-redesign`은 Task 1에서 지운다.

## Task 7 (로그인과 가입)

- [결정] 로고 표식(39번 둥근 날개)은 Task 1의 `AppLogo`가 아직 없어 `widgets/auth/ui/AuthParts.tsx`의 `AuthBrand`에 따로 그렸다. Task 1이 합쳐지면 `AppLogo`로 바꾼다(통합 점검 Task 11).
- [결정] Google 로고 네 색은 시안 `d-auth.html`의 `:root`(`--au-g-b/g/y/r`)를 `tokens/redesign.css` 끝에 새 묶음으로 넣었다(README 표에는 아직 안 적음).
- [결정] 인증 코드는 시안처럼 6칸이지만 서버 코드가 영숫자 6자(예: PW1YOT)라 숫자 키패드(`inputmode=numeric`)를 쓰지 않고, 칸 읽기 이름도 "n번째 숫자" 대신 "n번째 글자". 붙여넣기와 `one-time-code` 자동 완성은 칸을 차례로 채운다(`model/code.ts`, 테스트 있음).
- [결정] 가입 프로필 단계에 시안에 없는 "로그인 상태 유지" 스위치를 남겼다(기존 동작, 기본 켬). 가입 2, 3단계에도 "이미 계정이 있으신가요? 로그인"을 남겼다(시안은 1단계만). 이동 경로를 줄이지 않으려고.
- [결정] 비밀번호 찾기 발송 후 문구는 시안("you@example.com으로 보냈어요")이 아니라 기존 `auth.forgot.linkSent`("가입되어 있다면 보냈습니다")를 쓴다. 가입 여부를 드러내지 않는 기존 보안 방침. 시안의 "메일의 링크 열기 (시안)" 버튼은 옮기지 않았다.
- [결정] 재설정 링크 만료(`token-expired`)는 시안의 "링크가 만료됐어요" 화면 대신 기존처럼 폼 위 오류 문구로 보인다(오류 코드 → 문구 매핑 유지). 토큰 없이 들어오면 제목 + 오류 + "재설정 링크 다시 받기" 버튼.
- [결정] 오류는 시안의 `.er` 상자(폼 위)로 모았다. 비밀번호 확인 불일치만 칸 아래에 둔다. 비밀번호 칸의 보기 버튼(기존)은 남겼다.
- [결정] mock 모드(`VITE_USE_API` 아님)의 콘솔 안내 상자는 시안에 없지만 남겼다(실제 모드에서는 안 보임).
- [결정] 시안 글자 크기(라벨·링크 13px, 입력·버튼 14px, 제목 24px)를 따랐다. CLAUDE.md 10장(12/16/18) 밖의 값.
- [버그] 기존 `auth.forgot.subtitle`("인증 코드를 보내드려요")와 영어 `auth.forgot.emailSubmit`("Send reset code")가 링크 방식과 맞지 않았다. 새 키 `auth.forgot.lead`, `auth.forgot.sendLink`로 바꿔 쓰고 옛 키는 남겼다(Task 11 정리 대상: `auth.forgot.subtitle`, `auth.forgot.emailSubmit`, `auth.forgot.codeSubmit`, `auth.forgot.newPasswordSubmit`, `auth.forgot.success`, `auth.signup.subtitle`, `auth.onboarding.subtitle`, `auth.reset.success`).
- [버그] 기존 OAuth 버튼의 로딩 아이콘 `className="spin"`은 CSS가 없어 돌지 않았다. `auth-spin`으로 바꿨다.
- [결정] `auth.css`의 계정 유형 카드(`actype-*`)와 `.auth-secondary`는 `AccountTypeForm`이 아직 쓰므로 남겼다. Task 1이 그 화면을 지울 때 함께 지운다.
- [시안] 시안 로그인 화면의 로고는 링크(`d-auth.html`)지만 앱에서는 이동을 새로 만들지 않으려고 링크 없이 둔다.
## Task 1 (앱 셸)

- [결정] 계약에 더한 것(모두 선택 사항, 기존 모양은 계획 그대로): `ShellPage`의 `panelTitle?`(오른쪽 패널 맨 위 날짜 제목), `registerRightRailItem(id, { order, render, visible? })`(Task 8의 "오늘 마무리" 버튼 자리), `useRegisterPaletteCommand(...)`(화면별 팔레트 명령), `registerRightPanelTab`이 해제 함수를 돌려줌, `useShell()`.
- [결정] `SettingsSection` 타입은 `shared/config/settingsSections.ts`에 둔다(app 라우터와 위젯이 같이 씀). `useSettingsSheet`가 다시 내보낸다.
- [결정] `AppRoute`에 "dashboard", "settings"는 남겼다(랜딩의 데모 진입 `hashToRoute`가 "settings"를 씀, 랜딩은 건드리지 않음). `/dashboard`는 주소를 `/`로 바꾸고 캘린더, `/settings#<섹션>`은 캘린더 위에 설정 시트, 시트를 닫으면 `/`.
- [결정] 서버에 AI가 없으면(실제 모드) 상단 "AI" 탭을 숨기고 `/ai`는 캘린더를 보인다.
- [결정] "ai" 탭은 오른쪽 패널 탭 글자 줄에 넣지 않고 오른쪽 줄의 AI 추천 버튼으로만 연다(시안 cal-aip: AI 추천일 때 탭 줄 없음). 등록돼 있고 보일 때만 버튼이 생긴다.
- [결정] 오른쪽 패널 기본 틀로 하루, 시간표(할 일 화면만), 시간 미정, 마감, 커밋(GitHub 연결 때만) 탭 이름을 미리 등록해 두었다. Task 8이 같은 탭을 등록하면 덮어쓴다.
- [결정] 1000px 이하에서 시안은 사이드바를 아예 숨기지만, 그러면 사용자 메뉴(설정, 로그아웃)에 닿을 수 없어 52px 아이콘 레일로 접는다. 오른쪽 패널은 본문 위에 겹쳐 열리고 기본은 닫힘.
- [결정] 접힌 레일 맨 위는 시안의 보라 네모 대신 로고(39번) 표식. 레일의 화면별 아이콘(미니 달력, 캘린더와 태그, 연동)은 페이지 사이드바 내용이라 넣지 않았다.
- [결정] 사용자 메뉴의 "도움말과 의견"(사용법 보기, 의견 보내기, 바뀐 점)은 갈 곳(문서, 엔드포인트)이 없어 뺐다. 데모(로그인 전)는 이름 대신 "게스트", 로그아웃 대신 "로그인".
- [결정] 단축키 창에 시안 목록 중 AI 탭 두 줄(Enter, Shift Enter)은 빼고 사이드바 `[`를 넣었다.
- [결정] 팔레트 명령은 셸이 "새 할 일", "설정 열기"만 등록한다. 시안의 "오늘로 이동, 주간 보기, 월간 보기, 오늘 회고 쓰기, 하루 닫기"는 그 화면 Task(3, 4, 8)가 `useRegisterPaletteCommand`로 올린다. 빗금이에게 묻기 줄은 Task 9.
- [결정] 팔레트에서 할 일을 고르면 지금처럼 `requestFocus` + 캘린더로 간다(Task 2, 3에서 `useTodoEditor().openTodo`로 바꿀 수 있음).
- [결정] 데모 배너는 시안 rest.js(?demo=1)처럼 맨 위 32px 줄(닫기 없음). 기존 배너 CSS(`lp-demo-banner`)는 이미 없어서 화면에 안 보이던 상태였다.
- [결정] 계정 유형 제거: `canUseGithub(github)`는 연결 상태로만 판단. 설정의 GitHub 카드는 이제 항상 보인다(연결하려면 보여야 함). 회고 편집기의 "GitHub 연결하기" 안내는 연결 전에는 안 보인다. `accountType` 데이터 필드와 `setAccountType`, i18n 키는 서버 계약이라 그대로 두었다.
- [결정] 할 일 창(Task 2 전 임시): 기존 TaskDetailPanel을 가운데 `<dialog>`로, 새 할 일은 제목만 받는 작은 창.
- [시안] 375px에서 시안 상단 막대가 글자 단위로 줄바꿈된다(오늘, 탭). 앱은 줄바꿈 없이 도구 막대가 줄고 검색 버튼은 아이콘만.
- [기존] 데모로 처음 들어오면(자동 요약 마지막 확인 기록이 없어) "AI 요약 처리 중" 창이 바로 뜬다. 셸과 무관, 확인 화면은 최소화 후 찍었다.
- [기존] 데모 시작 데이터가 비어 있다(`getInitialAppState`가 데모에서 빈 상태). 확인 화면의 캘린더, 회고, 팔레트가 비어 보이는 이유. 각 Task의 데모 데이터에서 채운다.
- [기존] 옛 셸 CSS(`layout/nav.css`의 global-nav, `widgets/search.css`, 알림 side-panel 일부)는 쓰는 곳이 없어졌지만 지우지 않았다(Task 11 정리).

## Task 2 (할 일 모달 26, 새 할 일 창 3)

- [서버] `PATCH /todos/{id}`의 `recurrence_scope`는 `this | following` 뿐이라 "모든 반복 일정"(all)을 직접 보낼 수 없다. 지금은 시리즈 base(첫 회차) id에 `following`으로 보낸다(`toEditorCalls`). base에 following을 보낼 때 서버가 시리즈 전체(이미 있는 예외 회차 포함)를 바꾸는지 확인이 필요하고, 안 되면 `recurrence_scope: all`을 추가해야 한다. 시간 변경(all)은 base가 목록에 없으면 `updateTodoTimeRecurrence`가 날짜를 몰라 보내지 않는다.
- [결정] 범위 계산은 `widgets/todo-editor/model/applyScope.ts`: `applyScope(series, instanceDateKey, patch, scope)` → `ScopedChange[]`(this=회차 하나, following=전날까지 끊고 그날부터 새 시리즈, all=시리즈 자체, 첫날의 following=all), `toEditorCalls(changes, ctx)` → `useArchiveApp()` 액션 호출 목록. 반복 규칙 변경은 시안처럼 묻지 않고 "이 일정부터 이후 전체"(가상 회차) 또는 반복 전환.
- [결정] 데모/mock은 반복을 펼치지 않아 보이는 한 건이 시리즈 전체다. 범위와 상관없이 그 한 건을 로컬에서 고친다. 데모에서 반복을 만들 수 있게 `AppProvider`의 `convertTodoToRecurring`/`updateTodoRecurrence` 데모 분기가 로컬 한 건에 규칙만 적는다(`setLocalRecurrence`, 새 상태 없음). 전에는 아무것도 안 했다.
- [결정] 반복 변경(following/all) 뒤 실제 모드는 응답의 새 base로 모달을 옮긴다(같은 날짜 회차가 목록에 있으면 그 회차). 보이는 범위 재조회는 화면(Task 3, 8)이 한다. 모달이 범위를 모르기 때문.
- [결정] 할 일 창은 `App.tsx`에서 `AppShell` 안(`TodoEditorHost`)으로 옮겼다. Google 캘린더 줄의 "설정에서 연결"이 `useSettingsSheet().open("link")`을 부르려고. `TodoEditorProvider` props: `calendars?`, `calendarOf?`, `onCalendarChange?`, `onOpenSettings?`.
- [결정] 사용자 캘린더 목록은 Task 3 전 임시로 위젯 안 `FALLBACK_CALENDARS`(개인, ARCHIVE 팀, 스터디)와 임시 색 토큰 `--te-cal-me/team/study`(`widgets/todo-editor.css`의 `:root`). 할 일마다 고른 캘린더는 위젯 안에만 기억한다(서버 필드 없음). Task 3이 `entities/calendar/model/demo.ts`를 만들면 `TodoEditorHost`에서 `calendars`, `calendarOf`, `onCalendarChange`로 넘기고 임시 목록과 색 토큰을 지운다.
- [결정] Google 캘린더 줄은 시안처럼 늘 있고(값이 없으면 빈 속성), 연결 전이면 메뉴에 "설정에서 연결", 다시 연결 필요면 "설정에서 다시 연결", 연결돼 있으면 추가/다시 보내기/빼기(`toggleTodoCalendarLink`).
- [결정] 새 할 일 창의 값 메뉴는 26번과 같은 찾기 메뉴(찾기 칸 + 목록)를 쓴다. 시안 3번의 "다른 날" 입력(pickers.js 달력)은 메뉴 안 "다른 날" → 같은 달력으로, 시간 직접 입력(pickers.js 2번)은 30분 칸 목록(07:00~21:30)과 찾기로 대신했다. 추가하면 창을 닫는다(시안). 토스트("…에 추가했어요")는 앱에 토스트가 없어 뺐다.
- [결정] 상세 설명은 시안의 contenteditable 문단 대신 textarea(서버 description은 평문).
- [결정] `addTodo`가 지금 시각 기준 시간을 자동으로 넣으므로, 새 할 일 창은 만든 뒤 고른 시간대(없으면 종일)를 `setTodoTime`으로 다시 적는다. 실제 모드에서 새 id가 목록에 들어온 뒤 하도록 Provider가 기다린다(`afterCreate`). 실제 모드는 생성 POST 뒤 PATCH가 한 번 더 간다.
- [버그] Chrome은 사용자 활성화 없이 연달아 누른 Esc(두 번째 close request)에서 `cancel`을 막아도 `<dialog>`를 닫는다. 메뉴, 범위 질문의 Esc는 `keydown`에서 먼저 처리한다. 다른 Task의 중첩 Esc도 같은 문제가 있을 수 있다.
- [버그] Enter로 제목 입력을 끝내면 그 Enter가 바로 뜬 범위 질문의 첫 단추를 누르던 것을 막았다(`preventDefault`, 질문 포커스는 다음 프레임).
- [기존] `TaskDetailPanel`은 `CalendarDashboard`, `TodoBoard`(`TodoDetailPane`)가 아직 써서 지우지 않았다. 두 화면이 `useTodoEditor().openTodo`로 바뀌면(Task 3, 8) `TaskDetailPanel`, `TodoDetailPane`, `RecurrencePopover`, `DatePickerPopover`, `RecurrenceScopeDialog`, `RecurrenceCustomDialog`, `TagEditor`를 지운다(TagEditor의 lint 오류도 같이 없어짐).
- [기존] `shell.todoEditor.*` i18n 키(Task 1 임시 창)는 이제 안 쓴다. Task 11 정리 대상.
- [시안] 시안 26의 상태 줄 아이콘은 회색 원(진행 전)인데 앱은 기존 `StatusIcon`(lucide) 색을 따른다. 크기와 자리는 같다.
## Task 5 (회고 주제)

- [결정] 주제 색: `createdAt` 순서로 `--tpc1..4`를 돌려 쓰고(`assignTopicColors`), 실제 모드는 정한 색을 localStorage(`archive.topicColors`)에 기억해서 앞서 만든 주제를 지워도 남은 주제 색이 그대로다. 새 기기에서는 다시 `createdAt` 순서. 완전히 고정하려면 서버에 색을 두어야 하는데 06 §5 결정으로 만들지 않는다.
- [결정] 주제 데모(`entities/topic/model/demo.ts`, `buildDemoTopics(today)`)는 시안 TOPICS/TV 데이터를 그대로 쓰고 날짜만 `today - 2026-11-03` 만큼 옮긴다(기준일이 11-03이 되면 시안 날짜 그대로). 근거 회고 id는 시안 id(`d1102`, `w1025` ...)라 Task 4 데모 회고 id가 같으면 "회고 열기"가 그 회고로 간다. 제목 없는 회고는 화면이 기본 제목(`6월 2일 회고`, `6월 1주차 회고`)을 만든다.
- [결정] 힘 배치 엔진(`shared/lib/force-graph/engine.ts`)은 확정 분기(GN=5 동심원, 원 점, 종류 색)만 옮겼다. 계획 API의 `mode: "shape" | "glyph"`, 시안의 hulls, 깊이, 시간 재생, 점 찾기는 없다. 종류 숨기기 `hide(kinds)`를 더했다. 계산(`createSimulation`, `fitView`, `zoomView`)과 SVG(`createForceGraph`)를 나눠 계산만 테스트한다.
- [시안] 명세는 큰 주제 거르기에서 "하나를 고르면 나머지 흐리게"인데 시안 동작은 고르지 않은 항목, 빈 날, 빈 주를 숨긴다. 시안 동작을 따랐다(고르지 않은 거르기 글자는 흐리게).
- [시안] 연결 위 바의 안내 글("휠로 확대 ...")은 시안에 스타일이 없어 14px 본문색으로 보인다. 시안 그대로 맞췄다.
- [서버] 실제 모드 목록 카드에는 한 줄 요약, 기간, 정리 상태, 새 회고 수, 최근에 한 일이 없다(06 §3). 지금은 설명, 수, `digest_watermark_date_key` 유무("정리 전")만 보인다. 연결의 커밋은 07 §2 기간 커밋 조회가 있어야 해서 데모에서만 보인다.
- [결정] 실제 모드에서 넘기기 카드의 "정리하기"는 그 주제를 열고(정리 감시는 열린 주제 하나만 한다) 본문의 정리하기로 한다. 데모는 그 자리에서 1.8초 뒤 정리됨.
- [결정] 설명 고치기는 시안의 contenteditable 대신 `textarea`(`field-sizing: content`, Enter 저장, Esc 되돌림).
- [결정] 760px 아래: 카드 한 줄 한 장, 하루 카드의 큰 주제 열은 한 일 아래 줄, 연결 옆 칸은 그래프 아래.
- [기존] `widgets/retrospective-studio`의 옛 주제 파일(`TopicsPane`, `TopicDocument`, `TopicPicker`, `TopicPillBar`, `TopicSourceListModal`, `useTopics`, `useTopicDigest`, `useTopicStats`, `useLastViewedTopic`, `app/styles/widgets/topic-studio.css`)은 `RetrospectiveStudio.tsx`(Task 4)가 아직 `TopicsPane`을 import 해서 남겼다. Task 4가 주제 영역을 `TopicStudio`로 바꾸면 지울 수 있고 lint 오류 4개가 함께 없어진다. 실제 모드 동작(정리 생성 202, SSE+폴링, 열 때 진행 중 이어받기)은 `widgets/topic-studio/model/useLiveTopics.ts`로 옮겼다.

## 리뷰 (오케스트레이터, Task 5)

- [남은 일] 연결 그래프의 고리 이름이 셋(큰 주제, 회고, 할 일)만 보이고 시안의 바깥 "커밋" 고리 이름이 없다. Task 11에서 확인하고 고친다.
- [남은 일] 주제 화면의 회고 사이드바와 도구 막대는 Task 4가 붙인다.

## Task 3 (캘린더)

- [결정] 데모 기준일 `DEMO_ANCHOR_DATE_KEY` = 2026-11-03(시안과 같음), 데모 "지금" = 오후 2시 20분(`DEMO_NOW_MINUTES`, `useNowMinutes()`). 할 일 시드는 `app/config/seed/todoSeed.ts`(시안 t1~t14, m1~m12, id 앞에 `demo-`). 데모 `getInitialAppState` 가 빈 목록 대신 이 시드를 쓴다(`initialState.ts`, 한 줄).
- [결정] 시안의 마감(`due`)과 기간 끝(`until`)은 서비스에서 `dueDate` 하나라, 기간 할 일(리팩터링 스프린트, 온보딩 문서 개편, 사이드 프로젝트 배포)만 옮겼다. "i18n 문구 점검"의 마감 11/4 는 옮기지 않았다(옮기면 4시 블록이 기간 막대가 된다). "BE 요청 문서 초안"은 10/31 시작 11/2 마감으로 넣어 지난 마감 막대(빗금)가 11/1 주에 보인다(시안 캘린더에는 없음). 반복은 "일일 회고 작성"(매일)만, 데모에는 반복 펼치기 로직이 없어 11/3 에만 보인다(시안 화면과 같음).
- [결정] 데모 GitHub 은 연결됨(`DEMO_GITHUB_STATE`, 이메일 권한 없음 → 연동 문제 "GitHub 권한 필요"). 전에는 데모에서 미연결 고정이었다(`AppProvider` 의 데모 분기와 `loadCommits` 데모 분기를 바꿈). `loadCommits` 는 데모에서도 실제 API 를 부르던 버그가 있었다(`!USE_API` 만 검사) → 데모 커밋을 돌려준다.
- [결정] 연동 문제는 실제 데이터로 만든다: Google = `calendarPushStatus === "failed"` 인 할 일("다시 보내기" = `toggleTodoCalendarLink` → POST calendar-link, 데모는 화면에서만 지움), GitHub = 연결됨 && `hasVerifiedEmails === false`("권한 받기" = 설정 시트 link). 그래서 실제 모드에서도 보인다(서버 기능 플래그 아님).
- [결정] 사용자 캘린더(목록, 보이기/숨기기, 이것만 보기, 관리 창, 카드 책갈피)는 `userCalendars` 기능일 때만. 할 일↔캘린더 배정은 서버 필드가 없어 데모 표(`DEMO_TODO_CALENDAR`)와 화면 안 저장소. 데모에서 새로 만든 할 일은 기본 캘린더. 색은 팔레트 토큰 `--cal-c1..c8`(새로 더함).
- [결정] 태그 순서: 데모(`tagAdmin`)는 시안 순서(`DEMO_TAG_ORDER`), 실제 모드는 가나다순. 태그 거르기는 늘 보인다.
- [결정] 주간은 시안대로 옆으로 끝없이 이어지는 날짜 열(처음 70일, 끝에서 7열 안쪽에 닿으면 28일씩), 월간은 위아래로(처음 26주, 8주씩). 일간은 같은 열 구조에서 한 열이 화면 하나(옆으로 넘김, scroll-snap). 서버 목록은 보이는 범위 기준으로 62일 이하 한 번에 다시 불러온다(`hydrate/todos` 가 목록을 통째로 바꾸므로). 보이는 범위가 크게 바뀌면 그 전 범위 할 일은 다시 불러올 때까지 빠진다.
- [결정] 끌어 놓기는 캘린더 전용 포인터 끌기(`useCalendarDrag`)로 바꿨다(시간 칸 사이 날짜·시각 이동, 끝 시각 늘리기, 종일 줄로 놓으면 시간 빼기, 날짜 머리·월간 칸에 놓으면 날짜만, 기간 할 일은 시작·마감 함께). 옛 `DayCell`/`DraggableMonthChip`/`timelineDrag`/`CalendarLegend`/`useCalendarNav` 와 확대(Ctrl+Shift+F) 기능은 지웠다. `TODO_DRAG_KIND` 는 할 일 보드가 써서 남김.
- [결정] 할 일 카드를 누르면 `useTodoEditor().openTodo`, 빈 칸을 누르면 그 30분 칸부터 1시간, 끌면 그 범위로 `createTodo`. 월간 빈 칸은 날짜만. 옛 인라인 추가 입력은 없앴다.
- [결정] 시각 표시는 시안대로 12시간제(9:00 ~ 10:30 AM)를 모든 언어에 쓴다. 날짜·요일·달 이름은 `Intl`(로케일).
- [결정] 보기 메뉴는 셸 도구 막대가 `overflow:hidden` 이라 `body` 에 포털로 띄운다(fixed).
- [결정] 오늘 회고 "쓰기"는 하루 닫기(Task 8)가 오기 전까지 회고 화면으로 간다(`onWriteRetro` 로 바꿀 수 있음). "보기"는 그날 일일 회고 편집기.
- [결정] 시안 확인 화면 `?rdw=1`, `?issues=0`, `?gh=0` 은 앱에 쿼리 분기를 만들지 않고 데모 데이터를 잠깐 바꿔 찍었다(오늘 일일 회고 하나, 실패 푸시 없음과 이메일 권한 있음, GitHub 미연결).
- [기존] 375px 에서 셸 도구 막대가 좁아 달 제목이 0 폭으로 줄고 보기 버튼이 탭에 가린다(넘침은 없음). Task 1 의 375px 처리와 같이 Task 11 에서 볼 것.
- [서버] 사용자 캘린더(목록, 색, 기본, 할 일 배정)와 태그 순서·색은 서버에 없다(be-request 6단계). 실제 모드에서는 숨긴다.
- [시안] 시안 미니 달력·주간 머리의 회고 표시는 회고 데모(Task 4)가 들어와야 보인다. 지금 데모 회고는 비어 있다.

## Task 4 (회고 목록, 레일, 편집기, 새 회고 창)

- [결정] 구조: `RetroStudioProvider`(상태와 동작, `widgets/retrospective-studio/model/RetroStudioContext.tsx`)를 페이지가 감싸고, 셸 슬롯에 `RetroSidebar`(sidebar), `RetroTopbar`(toolbar: 오늘 + 회고/주제)를 넣는다. 본문은 `RetrospectiveStudio`(회고 영역 + 창들), 주제 영역 분기(`area === "topic"` → `TopicStudio`)는 위젯끼리 import 하지 않게 페이지(`RetrospectivesPage`)에 두었다(계획은 RetrospectiveStudio 안). 주제 영역에서도 같은 사이드바와 도구 막대가 보인다.
- [결정] 계획의 "도구 막대(연도, 월, 주 ...)"는 시안대로 본문 위 줄(`RetroToolbar`)이고, 셸 상단 toolbar 슬롯은 `RetroTopbar`. 시안 상단의 "한 화면씩"은 시안 번호(RL) 글자라 옮기지 않았다.
- [결정] `RetroRail`(`@/widgets/retrospective-studio`)은 Task 5의 TopicRail 구현을 옮겨 props(items, currentId, onGo, trackLabel, prevLabel, nextLabel, posText)에 `marks`(점 줄 아래 달 이름)와 currentId 따라가기(기간을 고르면 그 회고로)를 더했다. `topic-studio/ui/TopicRail.tsx`는 이것을 다시 내보내는 한 줄로 바꿨다. 넘기기 CSS는 `.rv-l1 .crl`(retro.css)과 `.tpv .crl`(topic-v.css)에 두 벌 있다(Task 11에서 하나로).
- [결정] 회고 데모: `app/config/seed/retroSeed.ts`(시안 12편, 폴더 2개, id 는 시안 id `d1102`, `w1025` ... 로 Task 5 근거와 같음). seedState(mock)와 데모 시작 상태가 같이 쓴다. 요약 dateKey 는 서버 계약대로 기간 끝, 주는 ISO(월~일)라 시안의 10/25~10/31 주간은 10/26~11/1, 10/18~10/24 는 10/19~10/25 로 옮겼다. 시안 본문의 `[[회고 링크]]`, `#태그`는 앱에 없는 기능이라 평문.
- [시안] 시안 주간은 일~토(10/25~10/31)인데 서버 요약 주는 ISO 월~일이다. 앱은 서버를 따른다. 요약 만들기 창의 주 이름("10월 4주")과 요약 제목("10월 4주차 회고")은 시작일이 그 달 몇째 칠일인지(시안 제목과 맞춤). 시안은 창의 "10월 5주"와 제목 "10월 4주차"가 서로 달랐다.
- [결정] 요약 제목은 이 화면에서 시안 모양("10월 4주차 회고", "10월 회고", "2025년 회고")으로 만든다(`model/format.ts` `retroTitle`). 다른 화면(명령 팔레트 등)은 아직 기존 `entryDisplayTitle`("2026-W44 주간 회고")이라 다르게 보인다(Task 11).
- [결정] 제목 없는 일간 회고는 "11월 1일 회고"로 보이고, 기존 서버 기본 제목("2026-11-03 일일 회고" 꼴)도 같은 이름으로 보인다. 새 회고 창에서 제목을 비우면 "11월 3일 회고"로 저장한다.
- [서버] 일간 회고는 하루 한 편(createDailyEntry, JOURNAL_ENTRY_ALREADY_EXISTS)이라 시안의 "이미 1편이 있어요. 따로 한 편으로 저장돼요"는 할 수 없다. 이미 있는 날을 고르면 "만들면 그 회고를 열어요"로 안내하고 연다.
- [서버] `/entries/paginated`에 폴더 거르기가 없고 `/folders/contents`는 검색, 기간을 받지 않는다. 실제 모드에서 폴더를 고르면 폴더 내용을 페이지씩 받아 그 안에서 검색, 기간을 거른다(받은 범위 안에서만).
- [결정] 폴더: 사이드바 "폴더"를 펴면 전체 + 폴더 트리(하위 폴더 들여쓰기). 폴더를 누르면 거르기(위 칩으로 풀기), 줄 옆 ⋯ 메뉴로 이름 바꾸기, 안에 폴더 만들기, 삭제. 카드를 폴더 줄에 끌어 놓으면 옮기고, 폴더 줄을 다른 폴더 줄에 놓으면 그 안으로 넣는다(기존 기능 유지). 시안의 폴더 카드 격자는 없다.
- [결정] "N개 더 보기": 데모/mock 은 9장씩, 실제 모드는 서버 20개씩 이어 받아 9장씩 보인다.
- [결정] 편집기는 시안 기본 분기(ed 없음, 문서 한 장)를 옮겼다. 본문은 기존 TipTap(rich-editor, 슬래시 메뉴, 블록 손잡이) 그대로이고 손잡이 자리 58px는 760px 이상에서 왼쪽 여백으로 뺐다. 시안 본문의 `[[` 회고 링크 고르기는 마크다운 저장과 맞지 않아 옮기지 않았다(placeholder 문구도 "/ 를 치면 블록").
- [결정] 기존 동작 유지: GitHub 연결 시 그날 커밋 목록과 "GitHub에 저장"(⋯ 메뉴), 저장 상태 점(GitHub 저장됨/저장 대기), AI 요약 되돌리기 확인, 요약 생성 중/실패 띠. 기존 확장 모드(목차 오버레이)는 시안의 집중 쓰기(Ctrl+Shift+F, Esc)로 바꿨다.
- [결정] "지난번에 해 보자고 한 것"은 바로 앞 일간 회고들에서 '내일/다음/tomorrow/next' 머리글 아래 목록을 찾는다(`prevActions`). 체크는 화면 안 상태(시안도 저장 안 함). "→ 할 일로"(목록 줄 옆)는 내일 할 일로 만든다. 시안의 "할 일에 넣음" 표시는 마크다운에 남길 수 없어 빼고 알림만 띄운다.
- [결정] 요약 만들기 창: 데모에서는 고르는 데까지 되고 "요약 만들기"를 누르면 기존처럼 로그인 안내(demo.locked). 덮어쓰기, 데이터 부족 확인은 시안처럼 같은 창 안에서 바뀐다(기존 ConfirmModal 두 개와 PeriodPickerModal 대신).
- [결정] 빈 화면: 회고가 하나도 없으면 셸 안 가운데에 시안 rest.js 문구("아직 회고가 없어요" + 첫 회고 쓰기). 거른 결과가 없을 때는 시안 `.q-empty` 상자. 데모에는 회고 시드가 있어서 빈 화면 확인은 시드 모듈을 비워 찍었다.
- [결정] 새 회고 창 폴더 기본값: 거르는 폴더, 없으면 가장 최근 일간 회고의 폴더(시안 기본 "ARCHIVE 개발"과 같은 결과).
- [결정] 단축키: N 새 회고, / 찾기, ←→ 넘기기(트랙에 포커스), Esc 메뉴, 창, 집중 끝내기. 팔레트 명령 "오늘 회고 쓰기"(order 50)는 회고 탭이 마운트된 동안만(셸 계약).
- [기존] 옛 회고 위젯 파일(RetroGallery, RetroCard, RetroFolderCard, RetroDocHead/Rail, RetroExpandOverlay, PeriodPickerModal, EntryFolderPicker, RetroTabBar, useRetroFilter, useFolderContents, useFolderNav, useRetroEntriesPage 등)과 옛 주제 파일(Topic*, useTopic*, topic-studio.css)을 지웠다. retro.css 는 새 화면 것만 남겼다. 남은 쓰지 않는 i18n 키(`retro.gallery.*`, `retro.period.*`, `retro.expand.*`, `retro.filter.*` 등)는 Task 11 정리 대상.
- [기존] 데모로 처음 들어오면 "AI 요약 처리 중" 창이 뜨는 문제는 그대로(최소화하고 찍었다).

## Task 6 (설정 시트)

- [시안] 명세와 계획은 "일하는 시간 4번"인데 `d-settings.html`의 번호 없는 기본값은 `wd=2`(요일별 표)이고 시안 기준 스크린샷 `proto/set-work.png`도 2번이다. 명세(4번: 요일별 하루 막대 + 시작, 끝 단계 버튼, 기본 길이 단계 버튼, 끝낸 일 라디오)를 따랐다. 서버 요청(03 `workSchedule.perDay`)은 요일별 시간을 받지만 4번 화면은 모든 날 같은 시간이다.
- [결정] 계획대로 "주 시작 요일"은 일반이 아니라 할 일과 캘린더 섹션에 두었다(시안은 일반). 기존 "전체 보기 기간"(할 일 보드 범위, 이 브라우저 저장)은 "지난 일 표시"라는 이름으로 같은 섹션에 시안 sx-range 모양 눈금자로 옮겼다(제곱근 눈금, 끌기, 화살표 키 동작 그대로).
- [결정] 데모 값: 서버에 없는 줄(settingsExt, notificationPrefs, ai, userCalendars, tagAdmin, exports, trash, accountDelete, avatar)은 `widgets/settings-sheet/model/localPrefs.ts` 등 위젯 안 상태로만 바뀐다(새로 고치면 처음 값). 주 시작 기본은 계획 단계 결정대로 일요일. 캘린더의 `weekStartPreference()`(Task 3)에는 아직 잇지 않았다(서버 03 `week_start` 가 오면 둘 다 그 값을 읽게 한다).
- [결정] 데모 연동: AppProvider 는 데모에서 GitHub 을 "연결 안 됨"으로 두지만, 설정 시트는 시안처럼 GitHub 연결 + 이메일 권한 경고, Google Calendar 연결을 화면 안 상태로 보인다(`model/useIntegrations.ts`, 서버 호출 0건). 그래서 데모에서 설정의 GitHub 상태와 캘린더 오른쪽 패널의 커밋 탭(연결 때만)이 다르다. 데모 GitHub 을 전역으로 연결할지는 Task 11에서 정한다.
- [서버] GitHub 계정 연결 해제 API 가 없다. 연동 카드 ⋯ 메뉴의 "연결 해제" 자리는 기존 동작인 "저장소 연결 모두 해제"(`unlinkAllGitHubRepos`)로 두었다. 캘린더는 기존 `disconnectCalendar`.
- [결정] 국가와 시간대: 시안은 시간대가 하나인 나라면 글자로만 보이지만, 기존 동작(아무 IANA 시간대나 고르기, PATCH /settings/timezone)을 지키려고 시간대도 찾기 있는 고르기로 둔다(그 나라 시간대가 맨 위). 국가를 바꾸면 기존 ConfirmModal 대신 시안의 줄 안 확인 상자("기존 시간대 유지 / 새 국가 기준으로")를 쓴다. 시간대 이름은 `Intl`로 "Seoul (UTC+9)"(도시 이름은 영어).
- [결정] 회고 템플릿: 일간은 기존 `/templates`(AppProvider), 주간, 월간, 연간은 `/summaries/templates`(AI 요약 템플릿). 기존 카드의 자동 저장 대신 시안 1번처럼 "등록하기 / 저장"을 눌러 저장한다. 이미 있는 템플릿은 기간을 바꿀 수 없다(저장소가 다르다). 일간 기본 제공 템플릿은 이름 고정, 지우기 없음, ⋯ 메뉴에 "처음 내용으로 되돌리기". AI 요약 템플릿의 "사용 안 함"(활성 없음)으로 되돌리는 손잡이는 카드에 없다(시안은 늘 기본 하나). 데모의 주간, 월간, 연간 템플릿은 화면 안 상태(`model/demo.ts`).
- [결정] 템플릿 본문은 TipTap 대신 시안처럼 마크다운 textarea + 같은 글꼴 구문 강조 + "/" 블록 목록(제목, 목록, 할 일, 인용, 콜아웃, 코드, 구분선). 시안의 표, 토글은 리치 에디터 마크다운 저장과 맞지 않아 뺐다. "본문 크게 보기"의 미리보기는 HTML 문자열 없이 React 로 그리는 작은 마크다운 보기.
- [결정] 찾기: `searchSettings(q, locale, { demo, github, calendar })`. 결과는 섹션별로 같은 줄 컴포넌트를 그리고 접힌 줄은 펼쳐서 보인다. 시안처럼 커스텀 섹션(일하는 시간 등)의 일반형 줄을 따로 만들지 않고 섹션 화면의 블록을 그대로 보인다. "회고 템플릿" 결과는 회고 섹션으로 가는 버튼.
- [결정] 760px 이하에서 셸이 왼쪽 섹션 목록을 숨기므로(시안도 숨김, 갈 곳이 없어짐) 제목 아래에 섹션 고르기를 하나 두었다.
- [결정] 데모(로그인 전) 계정 섹션: 이름 developer, developer@archive.dev(시안 값, 화면 안 상태). 로그아웃 줄은 서버 로그아웃을 부르지 않고 "로그인"(/login). 사용자 메뉴는 여전히 "게스트"라 이름이 다르게 보인다.
- [결정] 빗금이 끄기: `usePetEnabled()`(`@/widgets/settings-sheet`), localStorage `archive.petEnabled`("true"/"false", 없으면 켬), 같은 탭은 이벤트, 다른 탭은 storage 이벤트로 따라간다. 시안의 `archive.petOff` 키는 쓰지 않는다.
- [결정] 처음 열 화면의 "AI" 선택지와 알림 종류의 "예약한 일 실행", 내보내기의 "AI 대화"는 `ai` 기능이 꺼지면 함께 숨긴다.
- [기존] 옛 `widgets/settings-studio`와 `app/styles/widgets/settings.css`를 지웠다. 그 위젯만 쓰던 i18n 키(`settings.section.*`, `settings.group.*`, `settings.github.preview*`, `settings.language.rowHint` 등)는 `keys.ts`에 남았다(Task 11 정리). 오류 문구 키(`settings.github.connectFailed`, `settings.templates.error.*`, `settings.todoRange.*`, `settings.sessions.*` 등)는 새 시트가 계속 쓴다.
- [확인] 캘린더 사이드바의 GitHub 문제 "권한 받기"는 `useSettingsSheet().open("link")`로 이 시트의 연동 섹션을 연다(`CalendarSidebar.tsx`). 실제 모드에서 `hasVerifiedEmails === false`면 연동 카드에 "주의 이메일 권한이 필요해요 / 자세히"와 "GitHub 권한 다시 받기"(= 기존 `linkGitHubAccount`)가 보인다.

## 리뷰 (오케스트레이터, Task 6)

- [결정, 사용자 확인 필요] 일하는 시간: 명세(1장 "설정")는 4번(하루 막대 + 단계 버튼)인데, 시안 `d-settings.html`을 번호 없이 열면 기본이 2번(요일별 표, `pickV('wd', 2)`)이다. 명세대로 4번으로 만들었다.
- [남은 일] 데모에서 설정 시트는 GitHub 연결 상태를 시안처럼 보여 주지만 다른 화면(AppProvider 데모)은 다르게 볼 수 있다. 사용자 메뉴는 "게스트", 설정은 developer. Task 11에서 데모 계정 상태를 하나로 맞춘다.
- [남은 일] 설정의 주 시작 요일 값(데모)이 캘린더 `weekStartPreference()`에 아직 이어지지 않았다. Task 11.

## 통합(2026-12-14)

`feat/app-redesign` 을 develop(PR #17 연동, #18 프록시 Worker, #20 가입 수정) 위에 합쳤다. 화면·구조는 리디자인, 데이터·연동·버그 수정은 develop 을 따랐다.
서버 기능 플래그(`shared/lib/serverFeatures.ts`)는 `featureSource()` 로 "demo | live | off" 를 나눈다. 데모 데이터는 "demo" 일 때만 쓰고, 실제 모드("live")는 shared/api 로 읽고 쓴다.

### 실제 API 에 연결한 것 (플래그 14개 모두 켬)
- [결정] `ai` — AI 탭(서버 대화 SSE·제안 출처 경고·확인 다이얼로그는 develop 의 AiWorkspace 를 셸 안에 둠), 추천 패널(`/ai/suggestions`, actionCode 적용, 409 되돌리기 안내), AI 설정(`/ai/settings·memories·schedules·usage`, `DELETE /ai/learning`), 빗금이 보이기·부탁은 AI 탭으로.
- [결정] `userCalendars`, `tagAdmin` — `/calendars`, `/todos/tags*`. 설정 시트와 사이드바 캘린더 관리가 같은 목록(UserColorsProvider)을 읽는다. 태그 순서도 서버 순서.
- [결정] `trash`, `exports` — `/trash*`, `/exports*`(알림 링크로 이어 보기 포함).
- [결정] `settingsExt`, `notificationPrefs` — 설정 시트가 데모·실제 모두 `AppState.settings` 를 읽고 `patchSettings` 로 쓴다(섹션별 PATCH). 캘린더의 주 시작 요일도 같은 값(`useWeekStartPreference`).
- [결정] `avatar`, `accountDelete` — `/auth/me/avatar`, `DELETE /auth/me`(403 재로그인 후 이어서 삭제).
- [결정] `topicStructured` — 목록 카드(`GET /topics` 의 digest_summary·기간·새 회고 수·recent_items), 열린 주제의 `structured`·`sources`.
- [결정] `overdueQuery`, `todoBatch`, `commitRange`, `searchScope` — 마감 탭의 지난 마감·7일 마감(`GET /todos?overdue|due`), 하루 닫기·지난 마감 오늘로 옮기기(`POST /todos/batch`, 되돌리기), 주제 그래프의 커밋(`GET /github/commits?from&to`, 31일), 명령 팔레트 검색 범위·주제 결과(`GET /search?scope`).
- 그 밖에 되살린 develop 연동: 알림 `link` 이동(설정 시트 데이터 섹션·AI 대화·주제), 사용자 메뉴 프로필 사진, 휴지통 안내 문구, 연동 문제 카드가 서버의 실패 푸시도 읽음, 주간 요약 기간(`dateKey`=기간 시작일, `periodEnd`) 계산.

### 숨긴 채 / 데모만 / 서버가 없는 것
- [서버] 내보내기 기간 지정 — api.yaml `POST /exports` 는 `scopes`, `format` 뿐. 실제 모드는 기간 고르기를 그리지 않음.
- [서버] 기본 캘린더 바꾸기 — `PATCH /calendars/{id}` 에 isDefault 없음. 실제 모드는 "기본으로 지정" 숨김(이름 고정, 삭제 불가).
- [서버] AI "확인 방식 고르기" — `confirmMode` 는 `always` 하나. 실제 모드에서 고르기 없음. `deepSearch` 는 서버가 저장만 함.
- [서버] 일하는 시간 — 서버는 요일별(`perDay`)을 받지만 4번 화면은 모든 날 같은 시간. GitHub 계정 연결 해제 API 없음(기존). 대화 기록 "모두 지우기" API 없어 대화를 하나씩 지움.
- [서버] 브라우저 알림 — `uiPreferences.browserNotifications` 에 저장만 한다. 알림을 브라우저로 띄우는 코드는 없음(권한 요청·표시 미구현).
- [남은 일] 저장만 되고 화면에 적용하지 않는 값: 처음 열 화면(`startTab`), 시간 표시(`timeFormat`), 끝낸 일 보이기(`doneDisplay`). 서버(uiPreferences)에 저장되지만 소비 화면이 아직 읽지 않는다.
- [남은 일] 회고 목록의 "월 N주" 거르기는 시안대로 일요일 시작 달력 주(설정 weekStart 와 무관). 주간 요약 카드 기간만 요약 자신의 시작일·period_end 를 따른다.
- [남은 일] 실제 모드 AI 탭은 시안 모양이 아니라 develop 의 AiWorkspace(보안 UX 유지). 시안 모양은 useAiChat 을 AiHome 에 붙이면 됨.
- [결정] 설정 시트(widget)가 calendar-dashboard 의 `useUserCalendars` 를 import 한다(위젯 간 import). 공용 훅을 shared/app 쪽으로 올리면 해소.
- [결정] i18n: develop 연동 키는 `modules/integration.ts` 로 등록(중복 `ai.send` 제거).
- [버그] 리디자인이 회고 주간 `dateKey` 를 기간 끝으로 가정해 일요일 시작 요약이 ISO 주로 보였음 → 서버 규약(시작일)으로 바로잡고 데모 시드도 옮김.
- [기존] lint: 통합 후 error 0, warning 3(기준선 16건보다 줄어듦).
