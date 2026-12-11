/**
 * 알림 link({kind, id?}) → 화면 이동 (지시서 3.3).
 *  - todo / due / day_close → 할 일
 *  - topic                  → 회고록 주제 보기(그 주제)
 *  - summary                → 회고록(그 요약)
 *  - export                 → 설정 > 데이터 > 내보내기(그 작업, ?export=)
 *  - ai_conversation        → AI 비서(그 대화, ?conversation=)
 *  - trash                  → 설정 > 데이터 > 휴지통(?trash=1, 카드로 스크롤)
 * 이미 그 화면에 있으면 페이지가 다시 마운트되지 않으므로 창 이벤트로 알린다.
 */
import type { AppFocusTarget, AppRoute } from "@/app/model/types";
import type { NoticeLink } from "@/entities/notification/model/types";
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
  },
): boolean {
  const go = (route: AppRoute, query?: [string, string], event?: string) => {
    if (route === deps.currentRoute && query && event) {
      window.dispatchEvent(new CustomEvent(event, { detail: query[1] }));
      return;
    }
    deps.navigate(route);
    if (query) {
      const url = new URL(window.location.href);
      url.searchParams.set(query[0], query[1]);
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
  };
  switch (link.kind) {
    case "todo":
    case "due":
    case "day_close":
      go("todos");
      return true;
    case "topic":
      if (link.id) deps.requestFocus({ kind: "topic", topicId: link.id });
      go("retrospectives");
      return true;
    case "summary":
      if (link.id) deps.requestFocus({ kind: "entry", entryId: link.id });
      go("retrospectives");
      return true;
    case "export":
      go("settings", link.id ? ["export", link.id] : undefined, OPEN_EXPORT_EVENT);
      return true;
    case "trash":
      go("settings", ["trash", "1"], OPEN_TRASH_EVENT);
      return true;
    case "ai_conversation":
      go("ai", link.id ? ["conversation", link.id] : undefined, OPEN_CONVERSATION_EVENT);
      return true;
    default:
      return false;
  }
}
