/**
 * 알림 link({kind, id?}) → 화면 이동 (지시서 3.3).
 *  - todo / due / day_close → 할 일
 *  - topic                  → 회고 화면의 주제 보기(그 주제)
 *  - summary                → 회고록(그 요약)
 *  - export                 → 설정 시트 > 데이터 > 내보내기(그 작업, ?export=)
 *  - ai_conversation        → AI 비서(그 대화, ?conversation=)
 *  - trash                  → 설정 시트 > 데이터 > 휴지통(?trash=1)
 * 이미 그 화면에 있으면 페이지가 다시 마운트되지 않으므로 창 이벤트로 알린다.
 */
import type { AppFocusTarget, AppRoute } from "@/app/model/types";
import type { NoticeLink } from "@/entities/notification/model/types";
import type { SettingsSection } from "@/shared/config/settingsSections";
import {
  OPEN_CONVERSATION_EVENT,
  OPEN_EXPORT_EVENT,
  OPEN_TRASH_EVENT,
} from "@/shared/lib/appEvents";

export function openNoticeLink(
  link: NoticeLink,
  deps: {
    currentRoute: AppRoute;
    navigate: (route: AppRoute) => void;
    requestFocus: (target: AppFocusTarget) => void;
    /** 설정 시트를 그 섹션으로 연다(설정은 시트라 화면 이동이 아니다). */
    openSettings: (section: SettingsSection) => void;
    /** 회고 화면의 주제 보기를 그 주제로 연다. */
    openTopic: (topicId: string) => void;
  },
): boolean {
  /** 쿼리를 주소에 남기고, 이미 열린 화면에는 이벤트로 알린다(화면이 처음 열릴 때는 주소를 읽는다). */
  const withQuery = (key: string, value: string, event: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent(event, { detail: value })), 0);
  };
  switch (link.kind) {
    case "todo":
    case "due":
    case "day_close":
      deps.navigate("todos");
      return true;
    case "topic":
      if (link.id) deps.openTopic(link.id);
      else deps.navigate("retrospectives");
      return true;
    case "summary":
      if (link.id) deps.requestFocus({ kind: "entry", entryId: link.id });
      deps.navigate("retrospectives");
      return true;
    case "export":
      if (link.id) withQuery("export", link.id, OPEN_EXPORT_EVENT);
      deps.openSettings("data");
      return true;
    case "trash":
      withQuery("trash", "1", OPEN_TRASH_EVENT);
      deps.openSettings("data");
      return true;
    case "ai_conversation":
      deps.navigate("ai");
      if (link.id) {
        const url = new URL(window.location.href);
        url.searchParams.set("conversation", link.id);
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
        // 이미 AI 화면이면 열려 있는 화면에 알린다.
        if (deps.currentRoute === "ai") window.dispatchEvent(new CustomEvent(OPEN_CONVERSATION_EVENT, { detail: link.id }));
      }
      return true;
    default:
      return false;
  }
}
