import { useEffect } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { RETRO_LIST_STALE_EVENT, emitAppEvent, onServerChanged } from "@/shared/lib/appEvents";
import { useLatestRef } from "@/shared/lib/useLatestRef";

/** 앱 밖(Discord 버튼)에서 바뀐 할 일과 회고를 다시 읽어 열려 있는 화면에 바로 보인다. */
export function useServerChanged(): void {
  const app = useLatestRef(useArchiveApp());
  useEffect(
    () =>
      onServerChanged(({ dateKeys, todoIds, entries }) => {
        void app.current.refreshTodos({ dateKeys, todoIds });
        if (!entries) return;
        void app.current
          .refreshEntries(dateKeys.flatMap((dateKey) => [{ dateKey, retroType: "daily" as const }, { dateKey, retroType: "weekly" as const }]))
          .then(() => emitAppEvent(RETRO_LIST_STALE_EVENT, "all"));
      }),
    [app],
  );
}
