import { EmptyState } from "../empty-state/EmptyState";

/** mock/데모 모드에서 서버 전용 기능 자리에 보여 주는 안내. 문구는 호출측이 번역해 넘긴다. */
export function ServerOnlyNotice({ message }: { message: string }) {
  return <EmptyState message={message} minHeight={64} fontSize={12} />;
}
