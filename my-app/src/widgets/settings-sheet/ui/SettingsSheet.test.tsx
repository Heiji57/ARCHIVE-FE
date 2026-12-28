import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AppContext } from "@/app/providers/context";
import { getInitialAppState } from "@/app/model/initialState";
import type { ArchiveAppContextValue } from "@/app/model/types";
import type { SettingsSection } from "@/shared/config/settingsSections";
import { I18nContext } from "@/shared/lib/i18n/context";
import { translate } from "@/shared/lib/i18n";
import { SettingsSheet } from "./SettingsSheet";
import { TagLines } from "./WorkLive";

/**
 * 실제 모드(데모 아님) 모양: node 에는 window 가 없어 isDemoMode() 가 false, vitest env 로 API 는 켜짐.
 * api.yaml 에 있는 기능(SERVER_FEATURES)의 줄이 그려지고 데모 데이터는 섞이지 않아야 한다.
 */
function render(section: SettingsSection): string {
  const state = getInitialAppState();
  // 빈 함수로 채운 가짜 앱 값(그리기만 확인한다)
  const app = new Proxy({ state, isDemo: false } as unknown as ArchiveAppContextValue, {
    get: (target, key) => (key in target ? target[key as keyof ArchiveAppContextValue] : () => Promise.resolve([])),
  });
  return renderToStaticMarkup(
    <I18nContext.Provider value={{ locale: "ko", t: (k, v) => translate("ko", k, v) }}>
      <AppContext.Provider value={app}>
        <SettingsSheet section={section} onSection={() => {}} onClose={() => {}} />
      </AppContext.Provider>
    </I18nContext.Provider>,
  );
}

describe("SettingsSheet 실제 모드", () => {
  it("섹션 목록에 AI 비서가 있다(서버 AI 연결)", () => {
    const html = render("account");
    expect(html).toContain("데이터와 보안");
    expect(html).toContain("AI 비서");
  });

  it("계정: 사진 바꾸기 줄은 로그인 상태에서만. 데모 이름(developer)은 없다", () => {
    const html = render("account");
    expect(html).toContain("로그인 계정");
    expect(html).not.toContain("developer@archive.dev");
  });

  it("일반: 언어, 국가와 시간대, 처음 열 화면, 시간 표시(서버 uiPreferences)", () => {
    const html = render("general");
    expect(html).toContain("국가와 시간대");
    expect(html).toContain("처음 열 화면");
  });

  it("할 일과 캘린더: 서버 설정 값(일하는 시간, 주 시작, 기본 길이)이 보인다", () => {
    const html = render("work");
    expect(html).toContain("지난 일 표시");
    for (const s of ["일하는 시간", "주 시작 요일", "기본 길이"]) expect(html).toContain(s);
  });

  it("회고: 하루 마무리 알림과 새 회고 기본 폴더", () => {
    const html = render("retro");
    expect(html).toContain("회고 템플릿");
    expect(html).toContain("하루 마무리 알림");
    expect(html).toContain("새 회고 기본 폴더");
  });

  it("알림: 종류, 방해 금지, 이메일 요약, 보관 기간", () => {
    const html = render("notify");
    expect(html).toContain("알림 보관 기간");
    for (const s of ["알림 종류", "방해 금지", "이메일 요약"]) expect(html).toContain(s);
  });

  it("데이터와 보안: 로그인한 기기, 내보내기, 휴지통", () => {
    const html = render("data");
    expect(html).toContain("로그인한 기기");
    expect(html).toContain("내보내기");
    expect(html).toContain("휴지통");
  });

  it("데모 데이터(예: 시안 캘린더 이름)는 실제 모드 화면에 섞이지 않는다", () => {
    for (const sec of ["account", "work", "retro", "data"] as const) {
      const html = render(sec);
      expect(html).not.toContain("ARCHIVE 팀");
      expect(html).not.toContain("스터디");
    }
  });
});

describe("TagLines", () => {
  const html = renderToStaticMarkup(
    <I18nContext.Provider value={{ locale: "ko", t: (k, v) => translate("ko", k, v) }}>
      <TagLines
        items={[
          { name: "업무", count: 12, color: "c1", sortOrder: 0 },
          { name: "사이드", count: 3, color: null, sortOrder: 1 },
        ]}
        onRename={() => {}}
        onColor={() => {}}
        onReorder={() => {}}
        onDelete={() => {}}
      />
    </I18nContext.Provider>,
  );

  it("삭제 버튼은 태그 이름으로 부른다(캘린더 문구가 섞이지 않는다)", () => {
    expect(html).toContain('aria-label="업무 삭제"');
    expect(html).not.toContain("캘린더");
  });

  it("줄에는 색 점 하나만 두고 여덟 색은 눌렀을 때만 그린다", () => {
    expect(html).toContain('aria-label="업무 태그 색"');
    expect(html).not.toContain("menuitemradio");
  });
});
