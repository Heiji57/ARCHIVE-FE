# 회고 리캡 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 주간·월간·연간 회고를 편집기 대신 읽기 전용 리캡(첫 애니메이션 + 스토리 장면)으로 보여 준다.

**Architecture:** 마크다운 읽기·숫자 세기·저절로 뜰 회고 고르기는 순수 함수로 만들어 node 에서 테스트한다. 화면은 `RetrospectiveStudio` 가 `isSummary` 회고일 때 body 에 띄우는 `RecapScreen` 하나이고, 장면은 React, 움직임은 CSS 키프레임이다(길 따라가기만 rAF). 확인 기록은 기존 `patchSettings` 의 `uiPreferences` 로 저장한다.

**Tech Stack:** React 19, TypeScript, CSS, vitest(node 환경), Playwright(확인용, 저장소에 넣지 않음)

**Spec:** `docs/superpowers/specs/2026-12-29-retro-recap-design.md`

## Global Constraints

- 새 런타임 라이브러리 금지, pnpm 만 사용, `api.yaml` 에 없는 필드 금지.
- 문서는 루트 `docs/` 에만. 커밋과 push 는 사용자가 요청할 때만 한다(그래서 각 Task 의 끝은 커밋이 아니라 테스트 통과다).
- 문구는 i18n 모듈 ko/en. 앱 말투는 "해요". 장식 아이콘과 잔글씨를 넣지 않는다.
- 색: `--k`(종류별 색), 어두운 색 `#0c0d10`, 흰색 `#f4f5f7`, 보라 `#5e6ad2`.
- 화면에서 본문 16px, 보조 12px 아래로 내려가지 않는다. 누르는 곳은 높이 44px 이상.
- 길이 단위 `--u: max(.55px, min(100vw / 600, 100dvh / 900))`. 시안의 1px = `1 * var(--u)`.
- lint 는 0 errors / 3 warnings 에서 늘리지 않는다.

## Review Focus

- 템플릿에 제목 없이 문단만 쓴 요약: 빈 화면이 아니라 본문 장면 하나 (Task 1)
- 끝낸 일이 0개인데 회고만 있는 주: 1·2번 장면 없이 자연스럽게 이어짐, 그래프 없음 (Task 5)
- 숫자 불러오기가 늦거나 실패: 1초 뒤 시작, 지나간 장면이 바뀌지 않음 (Task 5)
- 장면이 바뀌는 0.6초 동안 연달아 누르기: 장면 하나만 남고 두 칸 건너뜀 (Task 5)
- 두 설정을 잇달아 바꾸기(`seenRecaps` 직후 `startTab`): 둘 다 서버로 감 (Task 3)

## 파일

| 파일 | 하는 일 |
|---|---|
| `src/entities/entry/lib/recapMarkdown.ts` | 요약 마크다운 읽기 |
| `src/entities/todo/lib/doneOn.ts` | 할 일이 끝난 날 |
| `src/widgets/retrospective-studio/model/recap/recapStats.ts` | 기간 나누기, 세기, 장면 목록 |
| `…/model/recap/seenRecaps.ts` | 확인 기록, 저절로 뜰 회고 고르기 |
| `…/model/recap/useRecapStats.ts` | 할 일·회고 불러오기 |
| `…/model/recap/useAutoRecap.ts` | 회고에 들어올 때 한 번 띄우기 |
| `src/shared/lib/uiPreferences.ts` | `uiPreferences` 바뀐 키만 뽑고 합치기 |
| `…/ui/recap/RecapScreen.tsx` | 덮는 층, 키보드, 초점, 메뉴, 만드는 중·실패·빈 기간 |
| `…/ui/recap/RecapPlayer.tsx` | 장면 순서, 진행, 넘기는 선, 시트 |
| `…/ui/recap/RecapOpening.tsx` | 길 따라가기 |
| `…/ui/recap/scenes.tsx`, `BusyScene.tsx`, `RecapSheet.tsx` | 장면과 시트 |
| `…/ui/EntryMenu.tsx`, `…/model/usePushRetro.ts` | `RetroEditor` 에서 떼어 낸 폴더 메뉴, GitHub 올리기 |
| `src/app/styles/widgets/retro-recap.css`, `src/shared/lib/i18n/modules/retroRecap.ts` | 스타일, 문구 |

---

### Task 1: 요약 마크다운 읽기

**Files:** Create `src/entities/entry/lib/recapMarkdown.ts`, Test `recapMarkdown.test.ts`

**Interfaces (Produces):**
```ts
interface RecapItem { text: string; checkbox: boolean; note: string; refs: string[] } // refs: "2026-10-28" | "2026-10"
interface RecapSection { title: string; items: RecapItem[] | null; markdown: string }   // items null = 목록이 아닌 내용
interface RecapDoc { title: string | null; sentence: string | null; sections: RecapSection[] }
parseRecap(md: string): RecapDoc
stripRefs(text: string): string
recapTitle(md: string): string | null
recapCardText(md: string): string          // 카드 두 줄용: 새 모양이면 제목 줄 제거, 날짜 제거
isEmptySummary(md: string): boolean        // 제목·목록·굵게 없는 한 줄 이하
```

- [x] 테스트: 새 모양 → `title`, `sentence`(`**` 유지, 괄호 날짜 제거), 섹션 2개, 항목 `text/note/refs/checkbox`.
- [x] 테스트: 첫 줄이 `# ` 여도 다음 문단에 `**` 가 없으면 `title === null` 이고 그 제목은 섹션이 된다.
- [x] 테스트: 예전 요약(`## 한 주 요약` + 문단) → `title null`, 그 섹션 `items null`. `(10/30)` 은 지우지 않는다(연도 없는 날짜는 약속이 아님).
- [x] 테스트: 제목 없는 문단 여러 줄 → 제목 `""` 섹션 하나. `### ` 은 앞 섹션의 `markdown` 에 남고 `items null`. ``` 코드 블록 안의 `#` 은 제목이 아니다.
- [x] 테스트: `- (없음)` / `- (none)` 뿐인 섹션은 빠진다. `isEmptySummary("이 기간에 기록된 회고가 없습니다.") === true`.
- [x] 실패 확인 → 구현 → `pnpm vitest run src/entities/entry` 통과.

### Task 2: 숫자 세기와 장면 목록

**Files:** Create `src/entities/todo/lib/doneOn.ts`(+test), `model/recap/recapStats.ts`(+test). Modify `ui/RetroEditor.tsx`(자기 `doneOn` 을 지우고 가져오기)

**Interfaces (Produces):**
```ts
doneDateKey(todo: Todo): string | null; doneOn(todo: Todo, dateKey: string): boolean
interface RecapUnit { key: string; from: string; to: string; rangeStart: string; rangeEnd: string; count: number; tasks: string[]; title: string; entry: JournalEntry | null }
interface RecapStats { units: RecapUnit[]; total: number; written: number; days: Array<{ key: string; on: boolean }>; busiest: number; max: number } // busiest -1 = 없음
recapUnits(kind, start, end, weekStart): Array<Pick<RecapUnit, "key"|"from"|"to"|"rangeStart"|"rangeEnd">>
buildRecapStats(input: { kind; start; end; today; weekStart; todos: Todo[]; entries: JournalEntry[] }): RecapStats
type SceneId = "title" | "done" | "busy" | "written" | "sentence" | `sec-${number}` | "final"
sceneIds(doc: RecapDoc, stats: RecapStats | null): SceneId[]   // 섹션은 최대 6
```

- [x] 테스트: 2026년 10월(월 시작) → 5주(9/28~10/4 포함), 첫 단위 `from 10-01`, `rangeStart 09-28`. 2026년 2월 → 4주. 2026년 1월 1~4일(12월 5주차에 속하지 않고 목~일 4일)은 1월 첫 주. 달의 모든 날이 정확히 한 단위에 든다(2026년 12달 × mon/sun).
- [x] 테스트: 여러 날 할 일은 끝낸 날에, 가상 회차 제외, `today` 뒤는 세지 않음, 같은 개수면 늦은 날이 `busiest`.
- [x] 테스트: 날 제목 = 회고 제목 → 첫 끝낸 일 → 회고 첫 글. `"2026-10-26 일일 회고"` 와 빈 제목은 제목이 아니다. 주 제목 = 주간 회고 기간 제목 → 가장 바빴던 날 제목.
- [x] 테스트: 진행 중인 주는 `days` 가 오늘까지. 13일짜리 주는 단위 13개.
- [x] 테스트: `sceneIds` 에서 total 0 → done·busy 없음, written 0 → written 없음, 문장과 한 일이 모두 없으면 sentence 없음, 섹션 7개 → 6개.
- [x] 실패 확인 → 구현 → 통과.

### Task 3: 확인 기록과 설정 저장

**Files:** Create `src/shared/lib/uiPreferences.ts`(+test), `model/recap/seenRecaps.ts`(+test). Modify `src/app/providers/AppProvider.tsx`(patchSettings, 설정을 읽었는지), `useCoalescingQueues.ts`(settingsQueue merge·resync), `src/app/model/types.ts`

**Interfaces (Produces):**
```ts
diffUiPreferences(cur, next): Record<string, unknown>   // 바뀐 키만, 없어진 키는 null
applyUiPreferences(cur, patch): Record<string, unknown> // null 이면 지움
// context: settingsReady: boolean — 서버 설정을 읽었거나(성공·실패) 서버를 안 쓰는 모드
recapKey(e): string                 // "w:2026-10-26" | "m:2026-10-01" | "y:2025-01-01"
readSeen(ui): string[]; isSeen(list, key): boolean; addSeen(list, key): string[]   // 최근 120개
pickAutoRecap(entries, seen, today): JournalEntry | null
```

- [x] 테스트: diff/apply 왕복, 같은 값은 보내지 않음, 배열은 내용으로 비교. 두 번 이어 넣은 patch 가 합쳐짐.
- [x] 테스트: `pickAutoRecap` 연간 > 월간 > 주간, 같은 종류는 최근 것, 끝난 지 31일 초과·진행 중 기간·pending·failed·빈 요약·본 것 제외.
- [x] 테스트: 120개가 차면 가장 오래된 것이 빠지고, 그보다 앞선 기간은 `isSeen === true`.
- [x] 구현: `patchSettings` 는 화면에는 전체를, 큐에는 `diffUiPreferences` 결과만 넣는다. 큐 merge 는 `uiPreferences` 를 한 단계 더 합친다. resync 때는 `applyUiPreferences` 로 얹는다.

### Task 4: 수정 길 없애기

**Files:** Create `ui/EntryMenu.tsx`, `model/usePushRetro.ts`. Modify `ui/RetroEditor.tsx`, `ui/PopMenu.tsx`(`onOpenChange?: (open: boolean) => void`), `AppProvider.tsx`, `useCoalescingQueues.ts`, `useServerSync.ts`, `app/model/types.ts`, `shared/api/summaries.ts`·`index.ts`, i18n(`retro.ed.hintSummary`, `retro.ed.aiNote`, `retro.ed.wait` 등 안 쓰는 키)

**Interfaces (Produces):** `EntryMenu({ entry, close, canPush, pushing, onPush, before? })`, `usePushRetro(entry): { canPush: boolean; pushing: boolean; push(): Promise<void> }`

- [x] `revertSummaryEdit`, `summaryQueue`, `apiUpdateSummaryContent` 를 지운다. `updateEntry` 는 요약이면 화면 상태만 바꾸고 저장하지 않는다.
- [x] `RetroEditor` 에서 `isSummary` 분기를 지운다. `grep -rn "revertSummaryEdit\|summaryQueue\|apiUpdateSummaryContent" src` 결과 0줄, `pnpm exec tsc -b` 통과, 기존 테스트 통과.

### Task 5: 리캡 화면

**Files:** Create `ui/recap/*.tsx`, `model/recap/useRecapStats.ts`, `retro-recap.css`, `retroRecap.ts`. Test `ui/recap/recap.test.tsx`(renderToStaticMarkup)

**Interfaces:** Consumes Task 1~4. Produces `RecapScreen({ entry, onClose })`, `useRecapStats(entry): { state: "loading" | "ready" | "failed"; stats: RecapStats | null }`

- [x] 장면: 스펙 "장면 순서" 표 그대로. 위치는 번호가 아니라 `SceneId` 로 들고 있어, 늦게 온 숫자가 장면을 끼워 넣어도 지금 장면이 바뀌지 않는다.
- [x] 진행: 막대 하나의 CSS 애니메이션이 끝나면 다음. 시트·메뉴·창이 열렸거나, 탭이 가려졌거나, 장면 안을 만졌으면 멈춘다. 동작 줄이기에서는 저절로 넘어가지 않는다.
- [x] 넘기기: 다음 배경색의 굵은 선이 600ms 동안 칠한다. 그동안 또 넘기면 앞 장면을 버리고 바로 이어 간다.
- [x] 길 따라가기: 시안 `open5.js` 의 4번 값(점 간격 370/430/270, 3000ms·연간 3600ms, 물러나기 720ms, 채우기 680ms). 누르면 건너뛴다.
- [x] 글자: 시안 `busy5.js` 의 1번 값(고른 글자 폭 315/290/250, 나머지는 520 안에서 `개수 + 최대×0.3` 비율).
- [x] 시트: 날을 누르면 그 회고, `전체 읽기` 는 모든 섹션. `Esc` 는 시트 → 리캡 순서로 닫는다.
- [x] 테스트(정적 렌더): 섹션 장면, 마지막 장면, 만드는 중, 실패, 빈 기간에 맞는 글이 있고 `contenteditable`·`input` 이 없다.

### Task 6: 회고 화면에 잇기

**Files:** Create `model/recap/useAutoRecap.ts`, `ui/recap/AutoSummaryAsk.tsx`. Modify `RetrospectiveStudio.tsx`, `RetroCard.tsx`, `RetroRailView.tsx`, `format.ts`, `SummaryDialog.tsx`, `RetroStudioContext.tsx`, `retroStudio.ts`

- [x] `isSummary` 회고는 목록 위에 `RecapScreen`. 일간은 그대로 `RetroEditor`.
- [x] 들어올 때 한 번: `settingsReady` 뒤 세 종류를 `loadEntriesPage({ retroType, page: 1, size: 5, from: today-45일, to: today })` 로 읽어 `pickAutoRecap`. 이미 다른 회고를 열었거나 `focusTarget` 이 있으면 그만둔다. 데모는 `state.entries` 에서, 오늘 대신 마지막 일간 회고 날짜로 고른다.
- [x] `setSummaryKind(kind, target?: { start: string; end: string })`: target 이 있으면 `SummaryDialog` 가 그 기간의 덮어쓰기 확인부터 시작한다.
- [x] 세 자동 정리가 모두 꺼져 있고 `autoSummaryAsked` 가 없으면 목록 위에 한 줄로 묻는다. 리캡이 저절로 뜬 방문에는 묻지 않는다.
- [x] 요약의 카드 제목은 `recapTitle` → 없으면 지금 이름. 넘기기 버튼은 요약이면 "열어 보기".

### Task 7: 템플릿, 데모, 백엔드 요청

**Files:** Modify `settings-sheet/ui/SectionRetro.tsx`, `model/useRetroTemplates.ts`, i18n `settings.ts`, `app/config/seed/retroSeed.ts`, `app/lib/summaryFactory.ts`. Create `app/config/seed/recapSeed.ts`, `settings-sheet/model/defaultRecap.ts`, `docs/be-request-2026-12-29-retro-recap.md`

- [x] 주간·월간·연간 탭의 첫 카드 "기본 구성"(스펙 1번 표의 제목). 켜진 템플릿이 없으면 `기본` 표시, 있으면 `기본으로`(`apiSetActiveSummaryTemplate(type, null)`), `복제`.
- [x] 데모 요약 4편을 새 모양으로. 10월 끝낸 일은 `recapSeed.ts` 에 두고 리캡에서만 쓴다(데모 할 일 화면은 바꾸지 않는다).
- [x] `summaryFactory`: 새 모양, `isSummary: true`, `status: "completed"`, `dateKey` 는 기간 시작일.
- [x] BE 요청 문서는 스펙 8번의 다섯 가지를 코드 위치와 함께.

### Task 8: 브라우저 확인

- [x] `?demo=true` 로 Playwright: 저절로 뜸 → 끝까지 → 닫기 → 다시 안 뜸, 건너뛰기, 연달아 누르기, 시트, 키보드만으로 끝까지, 초점 복귀.
- [x] 주간·월간·연간 × 390×844, 1440×900, 1600×1100, 영어, 동작 줄이기에서 넘침·겹침 검사와 화면 확인.
- [x] 실제 모드는 `/api` 응답을 흉내 내어: 예전 요약, 고쳐 둔 요약, 사용자 템플릿, 빈 기간, 만드는 중, 실패, 숫자 실패, 확인 기록 저장 요청의 내용.
- [x] `pnpm test`, `pnpm build`, `pnpm lint`.
