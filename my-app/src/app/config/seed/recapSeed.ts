import type { Todo } from "@/entities/todo/model/types";

/**
 * 데모 리캡에서만 세는 끝낸 일(2026년 10~11월 초, 2025년).
 * 할 일 화면의 데모는 11월 3일 앞뒤만 보여 주므로 여기 것을 섞지 않는다.
 */
const DAYS: Record<string, string[]> = {
  "2026-10-02": ["설정 화면 정보 구조 정리", "디자인 토큰 이름 맞추기"],
  "2026-10-06": ["설정 메뉴 와이어프레임", "주간 계획 세우기"],
  "2026-10-08": ["설정 시트 레이아웃", "접근성 점검", "PR #3 코드 리뷰"],
  "2026-10-09": ["설정 검색 추가"],
  "2026-10-13": ["i18n 키 정리", "번역 누락 점검"],
  "2026-10-15": ["언어 선택 화면", "날짜 형식 맞추기", "영어 문구 다듬기", "PR #6 코드 리뷰"],
  "2026-10-16": ["언어별 줄바꿈 확인"],
  "2026-10-20": ["스프린트 계획 정리"],
  "2026-10-21": ["연동 카드 재디자인", "기간 눈금자 버그 수정", "눈금자 테스트 추가"],
  "2026-10-23": ["React 19 문서 읽기"],
  "2026-10-26": ["알림 설정 화면 정리"],
  "2026-10-27": ["지역별 로케일 16개 추가", "스프린트 회고"],
  "2026-10-28": ["알림 설정 API 연결", "백엔드 요청 문서 작성"],
  "2026-10-30": ["월간 뷰 무한 스크롤", "스크롤 보정 공용으로 빼기", "디자인 리뷰", "PR #12 코드 리뷰"],
  "2026-10-31": ["경계 케이스 테스트 추가"],
  "2026-11-01": ["그래프 문제 두 개"],
};

/** 2025년: 달마다 가장 큰 일과 끝낸 일의 수. */
const MONTHS: Array<[string, number]> = [
  ["서비스 이름 정하기", 9],
  ["첫 화면 설계", 14],
  ["회고 편집기 첫 버전", 22],
  ["로그인과 회원가입", 19],
  ["할 일 보드", 27],
  ["AI 요약 연결", 24],
  ["베타 공개", 31],
  ["피드백 반영", 18],
  ["GitHub 연동", 26],
  ["캘린더 주간 뷰", 38],
  ["알림 보내기", 29],
  ["연말 정리", 15],
];
const SMALL = ["PR 코드 리뷰", "문서 정리", "버그 수정", "주간 계획 세우기", "디자인 리뷰", "테스트 추가", "배포 점검"];
MONTHS.forEach(([title, n], m) => {
  const day = (d: number) => `2025-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  // 첫날에 큰 일과 작은 일 둘을 몰아 두어 그달의 제목이 큰 일이 되게 한다.
  DAYS[day(2)] = [title, SMALL[m % 7], SMALL[(m + 1) % 7]];
  for (let i = 3; i < n; i += 1) (DAYS[day(3 + (i % 25))] ??= []).push(SMALL[(i + m) % 7]);
});

export const RECAP_SEED_TODOS: Todo[] = Object.entries(DAYS).flatMap(([dateKey, titles]) =>
  titles.map((title, i) => ({
    id: `recap-${dateKey}-${i}`,
    title,
    completed: true,
    dateKey,
    createdAt: `${dateKey}T09:00:00.000Z`,
    completedAt: `${dateKey}T10:00:00.000Z`,
    status: "done",
    description: "",
    startTime: null,
    endTime: null,
    calendarLinked: false,
    calendarPushStatus: null,
    isVirtual: false,
    seriesId: null,
    originalDateKey: null,
    recurrenceRule: null,
    tags: [],
    dueDate: null,
  })),
);
