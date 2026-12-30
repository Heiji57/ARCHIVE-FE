import type { JournalEntry } from "@/entities/entry/model/types";
import type { Folder } from "@/entities/folder/model/types";

/**
 * 회고 데모 데이터(시안 d-retro2.html 의 회고 목록 그대로, 2026년 10~11월).
 * seedState(mock 모드)와 데모 모드 시작 상태가 같이 쓴다.
 *
 * 시안과 다른 점: 요약의 dateKey 는 서버 계약대로 기간의 시작일(period_start)이고 끝은 periodEnd, 주는 ISO(월~일)다.
 * 그래서 시안의 "10/25 ~ 10/31" 주간은 10/26 ~ 11/1(dateKey 10/26), "10/18 ~ 10/24" 는 10/19 ~ 10/25 로 옮겼다.
 * 시안 본문의 [[회고 링크]]와 #태그는 앱에 없는 기능이라 평문으로 바꿨다.
 */


export const RETRO_SEED_FOLDERS: Folder[] = [
  { id: "folder-dev", name: "ARCHIVE 개발", parentFolderId: null, folderCount: 0, entryCount: 8, createdAt: "2026-09-01T00:00:00.000Z", updatedAt: null },
  { id: "folder-study", name: "스터디", parentFolderId: null, folderCount: 0, entryCount: 2, createdAt: "2026-09-02T00:00:00.000Z", updatedAt: null },
];

type Seed = Pick<JournalEntry, "id" | "dateKey" | "title" | "retroType" | "content"> & {
  periodEnd?: string;
  folderId?: string | null;
  synced?: boolean;
};

const seed = (x: Seed): JournalEntry => ({
  updatedAt: `${x.dateKey}T21:00:00.000Z`,
  githubPush: null,
  synced: x.synced ?? true,
  isSummary: x.retroType !== "daily",
  periodEnd: x.periodEnd ?? null,
  status: x.retroType === "daily" ? null : "completed",
  folderId: x.folderId === undefined ? "folder-dev" : x.folderId,
  ...x,
});

export const RETRO_SEED_ENTRIES: JournalEntry[] = [
  seed({
    id: "d1102",
    dateKey: "2026-11-02",
    retroType: "daily",
    title: "토큰 재발급 루프 잡은 날",
    content: `## 오늘 한 일
- 토큰 재발급 루프 버그 수정. 만료 직전 요청 두 개가 겹치면 refresh 가 두 번 돌았다.
- 설정 가이드 문서 정리

## 배운 점
- 동시에 401 이 오면 refresh 를 하나로 모으는 큐가 필요하다. \`pendingRefresh\` 프라미스를 공유해서 해결.
- 10월 28일 에 본 401 도 같은 원인이었다.

## 내일
- 드래그로 마감일 옮길 때 dueDate 가 하루 밀리는 문제 보기
- 스프린트 회의 안건 정리`,
  }),
  seed({
    id: "d1101",
    dateKey: "2026-11-01",
    retroType: "daily",
    title: "",
    folderId: "folder-study",
    content: `## 오늘 한 일
- 그래프 문제 두 개. 다익스트라는 아직 손에 익지 않음.
- 다음 주 계획: 캘린더 DnD 마무리, 회고 페이지 시안

## 느낀 점
일요일에 계획을 세워 두니 월요일 아침이 편하다. 매주 하기.`,
  }),
  seed({
    id: "d1030",
    dateKey: "2026-10-30",
    retroType: "daily",
    title: "월간 뷰 무한 스크롤",
    content: `## 오늘 한 일
- 월간 뷰를 세로 무한 스크롤로 바꿈. 위로 붙일 때 스크롤 위치를 보정해야 화면이 안 튐.
- 10월 21일 눈금자 손잡이 때 쓴 보정 방식을 그대로 가져옴.
- 디자인 리뷰: 경계선 색이 너무 강하다는 의견

## 아쉬운 점
- 테스트 없이 머지했다. 내일 경계 케이스 테스트 추가.`,
  }),
  seed({
    id: "d1028",
    dateKey: "2026-10-28",
    retroType: "daily",
    title: "",
    synced: false,
    content: `## 오늘 한 일
- 알림 설정 API 연결. 백엔드 응답 필드 이름이 문서와 달라서 요청 문서 작성.

## 내일
- be-request 문서 공유`,
  }),
  seed({
    id: "d1027",
    dateKey: "2026-10-27",
    retroType: "daily",
    title: "",
    content: `## 오늘 한 일
- i18n 지역별 로케일 16개 추가
- 스프린트 회고: 리뷰가 몰리는 금요일을 피하자는 이야기. 3주차 회고 에서 처음 나옴

## 배운 점
- 하드코딩 문자열은 lint 규칙으로 막는 게 제일 싸다.`,
  }),
  seed({
    id: "d1023",
    dateKey: "2026-10-23",
    retroType: "daily",
    title: "",
    folderId: "folder-study",
    content: `## 오늘 한 일
- React 19 \`use\` 훅 문서. 서버 컴포넌트 없이도 쓸 데가 있을지 보기.`,
  }),
  seed({
    id: "d1021",
    dateKey: "2026-10-21",
    retroType: "daily",
    title: "",
    content: `## 오늘 한 일
- 설정의 GitHub · Calendar 연동 카드 재디자인
- 기간 눈금자 손잡이가 겹칠 때 잡히지 않던 버그

## 내일
- mock 모드 기간 값 이관`,
  }),
  seed({
    id: "d1020",
    dateKey: "2026-10-20",
    retroType: "daily",
    title: "",
    content: `## 오늘 한 일
- 스프린트 계획. 이번 스프린트 목표는 캘린더 다듬기.`,
  }),
  seed({
    id: "w1025",
    dateKey: "2026-10-26",
    periodEnd: "2026-11-01",
    retroType: "weekly",
    title: "",
    content: `# 알림과 월간 뷰를 끝까지 마무리한 한 주
**알림 설정 API 연결**(2026-10-28)과 **월간 뷰 무한 스크롤**(2026-10-30)이 중심이었던 한 주.

## 잘된 점
- 스크롤 보정을 공용으로 뽑음 (2026-10-30)
  - 눈금자에만 쓰던 보정을 월간 뷰도 같이 쓰게 했습니다. 위로 붙일 때 화면이 튀지 않습니다.
- 백엔드 요청 문서를 바로 씀 (2026-10-28)
  - 응답 필드 이름이 문서와 달랐지만 그날 바로 정리해서 막힌 시간이 짧았습니다.

## 아쉬운 점
- 테스트 없이 머지함 (2026-10-30)
  - 월간 뷰를 먼저 머지하고 다음 날에야 경계 케이스 테스트를 붙였습니다.
- 금요일에 리뷰가 몰림 (2026-10-27)
  - 스프린트 회고에서도 같은 이야기가 나왔습니다.

## 다음 주에
- [ ] 머지 전에 경계 케이스 테스트 쓰기
- [ ] 리뷰를 수요일까지 나눠서 올리기`,
  }),
  seed({
    id: "w1018",
    dateKey: "2026-10-19",
    periodEnd: "2026-10-25",
    retroType: "weekly",
    title: "",
    content: `# 설정 화면을 새로 다듬은 한 주
**연동 카드 재디자인**(2026-10-21)과 **기간 눈금자 수정**(2026-10-21)을 끝낸 한 주.

## 잘된 점
- 눈금자 손잡이 버그를 원인까지 찾음 (2026-10-21)
  - 손잡이가 겹치면 잡히지 않던 문제를 고치고 테스트도 붙였습니다.

## 다음 주에
- [ ] mock 모드 기간 값 옮기기`,
  }),
  seed({
    id: "m10",
    dateKey: "2026-10-31",
    retroType: "monthly",
    title: "",
    folderId: null,
    content: `# 설정과 캘린더를 새로 다듬은 한 달
**설정 재디자인**(2026-10-21)에서 시작해 **월간 뷰 무한 스크롤**(2026-10-30)로 끝난 한 달.

## 이달의 성과
- 설정 화면을 새 디자인으로 바꿈 (2026-10-21)
  - 연동 카드와 기간 눈금자까지 같은 모양으로 맞췄습니다.
- 16개 지역 언어를 지원함 (2026-10-27)
  - 하드코딩된 문구를 모두 옮기고 lint 규칙으로 막았습니다.
- 월간 뷰를 끊김 없이 넘김 (2026-10-30)

## 배운 것
- 문서를 먼저 쓰면 막히는 시간이 줄어듦 (2026-10-28)
  - 백엔드와 필드 이름이 달랐을 때 요청 문서 하나로 하루 만에 풀렸습니다.
- 경계 케이스는 머지 전에 봐야 함

## 다음 달에
- [ ] 회고 페이지 개편
- [ ] 캘린더 여러 개 관리`,
  }),
  seed({
    id: "y25",
    dateKey: "2025-12-31",
    retroType: "yearly",
    title: "",
    folderId: null,
    content: `# ARCHIVE를 처음 만들어 세상에 내놓은 한 해
**회고 편집기**(2025-03)에서 시작해 **베타 공개**(2025-07)와 **캘린더 주간 뷰**(2025-10)까지 이어진 한 해.

## 올해의 성과
- 여름에 베타를 공개함 (2025-07)
  - 첫 사용자들의 의견을 받아 8월 한 달 동안 고쳤습니다.
- 할 일, 회고, 캘린더를 한곳에 모음 (2025-10)
- AI 요약을 붙임 (2025-06)

## 배운 것
- 작게 내놓고 자주 고치는 편이 빠름
  - 가장 많이 쓰이는 기능은 대부분 공개한 뒤에 나왔습니다.

## 내년에
- [ ] 회고를 다시 보고 싶게 만들기
- [ ] 다른 도구와 연결 늘리기`,
  }),
];

/** 시작 상태에 넣을 사본(상태가 바뀌어도 원본 배열은 그대로). */
export const retroSeedEntries = (): JournalEntry[] => RETRO_SEED_ENTRIES.map((x) => ({ ...x }));
export const retroSeedFolders = (): Folder[] => RETRO_SEED_FOLDERS.map((x) => ({ ...x }));
