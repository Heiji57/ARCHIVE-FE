/**
 * 화면 사이 일회성 신호(창 이벤트). 이미 열린 화면에 "이 항목을 열어라"를 알릴 때 쓴다
 * (예: 알림 링크로 설정의 내보내기 작업·AI 대화를 열기). detail 은 대상 id 문자열.
 */
export const OPEN_EXPORT_EVENT = "archive:open-export";
export const OPEN_CONVERSATION_EVENT = "archive:open-conversation";
export const OPEN_TRASH_EVENT = "archive:open-trash";
/** 할 일 DELETE 가 서버에서 끝났다(detail = 할 일 id). 서버 목록을 다시 읽어도 안전한 시점. */
export const TODO_DELETED_EVENT = "archive:todo-deleted";
/** AI 대화의 한 차례가 끝났다(detail = 대화 id). 같은 대화를 보는 다른 화면(빗금이 ↔ AI 탭)이 다시 읽는다. */
export const AI_CONVERSATION_UPDATED_EVENT = "archive:ai-conversation-updated";
/** AI 대화를 지웠다(detail = 대화 id). 그 대화를 이어 가던 빗금이는 새 대화로 돌아간다. */
export const AI_CONVERSATION_DELETED_EVENT = "archive:ai-conversation-deleted";

/** 회고 목록·폴더 내용이 서버에서 바뀌었다(detail = "all"). 열려 있는 회고 화면이 목록과 폴더를 다시 읽는다. */
export const RETRO_LIST_STALE_EVENT = "archive:retro-list-stale";
/** 회고가 휴지통으로 갔다(detail = 회고 id). 그 회고를 열어 둔 편집기는 목록으로 돌아간다. */
export const ENTRY_REMOVED_EVENT = "archive:entry-removed";
/** 그 이름의 태그가 없어졌다 — 지웠거나 이름이 바뀜(detail = 옛 태그 이름). 그 태그로 거르고 있던 화면은 거르기를 푼다. */
export const TAG_REMOVED_EVENT = "archive:tag-removed";

/** 앱 밖(Discord 버튼)에서 할 일·회고가 바뀌었다. entries 면 그 날짜의 회고도 다시 읽는다. */
export interface ServerChange {
  dateKeys: string[];
  todoIds: string[];
  entries: boolean;
}
const SERVER_CHANGED_EVENT = "archive:server-changed";

export function emitServerChanged(change: ServerChange): void {
  window.dispatchEvent(new CustomEvent(SERVER_CHANGED_EVENT, { detail: change }));
}

export function onServerChanged(handler: (change: ServerChange) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<ServerChange>).detail);
  window.addEventListener(SERVER_CHANGED_EVENT, listener);
  return () => window.removeEventListener(SERVER_CHANGED_EVENT, listener);
}

/** 창 이벤트로 id 하나를 알린다. */
export function emitAppEvent(name: string, id: string): void {
  window.dispatchEvent(new CustomEvent(name, { detail: id }));
}

export function onAppEvent(name: string, handler: (id: string) => void): () => void {
  const listener = (e: Event) => {
    const id = (e as CustomEvent<unknown>).detail;
    if (typeof id === "string" && id) handler(id);
  };
  window.addEventListener(name, listener);
  return () => window.removeEventListener(name, listener);
}
