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
