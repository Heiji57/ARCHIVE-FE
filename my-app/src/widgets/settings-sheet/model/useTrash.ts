/**
 * 휴지통(실제 모드): GET /trash 목록(페이지), 되살리기, 영구 삭제, 비우기.
 * 알림 링크({kind:"trash"})는 `?trash=1` 또는 창 이벤트로 이 목록을 다시 읽고 줄을 펼친다.
 * 에러: TRASH_ITEM_NOT_FOUND, TRASH_KIND_INVALID, JOURNAL_ENTRY_ALREADY_EXISTS(회고 되살리기).
 */
import { useCallback, useEffect, useState } from "react";
import {
  apiEmptyTrash,
  apiErrorMessageKey,
  apiListTrash,
  apiPurgeTrashItem,
  apiRestoreTrashItem,
  isApiError,
  type TrashItem,
  type TrashPage,
} from "@/shared/api";
import { OPEN_TRASH_EVENT, onAppEvent } from "@/shared/lib/appEvents";
import { useTranslation } from "@/shared/lib/i18n";

export const TRASH_PAGE_SIZE = 20;

export interface TrashApi {
  data: TrashPage | null;
  page: number;
  totalPages: number;
  busy: boolean;
  error: string | null;
  /** 알림 링크로 열렸다. */
  linked: boolean;
  setPage: (p: number) => void;
  restore: (item: TrashItem) => Promise<boolean>;
  purge: (item: TrashItem) => Promise<boolean>;
  empty: () => Promise<boolean>;
}

export function useTrash(enabled: boolean): TrashApi {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TrashPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [linked, setLinked] = useState(() => {
    try {
      return enabled && !!new URLSearchParams(window.location.search).get("trash");
    } catch {
      return false;
    }
  });

  const errorText = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      return key ? t(key) : t("auth.error.network");
    },
    [t],
  );

  useEffect(() => {
    if (!enabled) return;
    return onAppEvent(OPEN_TRASH_EVENT, () => {
      setPage(1);
      setNonce((n) => n + 1);
      setLinked(true);
    });
  }, [enabled]);

  const load = useCallback(
    (p: number) => {
      apiListTrash({ page: p, size: TRASH_PAGE_SIZE })
        .then((res) => {
          // 마지막 페이지의 항목을 모두 되살리거나 지웠으면 앞 페이지로 옮긴다.
          if (res.items.length === 0 && p > 1) {
            setPage(Math.max(1, Math.ceil(res.total / TRASH_PAGE_SIZE)));
            return;
          }
          setData(res);
        })
        .catch((e) => setError(errorText(e)));
    },
    [errorText],
  );

  useEffect(() => {
    if (!enabled) return;
    load(page);
  }, [enabled, load, page, nonce]);

  const run = useCallback(
    async (fn: () => Promise<unknown>): Promise<boolean> => {
      if (busy) return false;
      setError(null);
      setBusy(true);
      try {
        await fn();
        load(page);
        return true;
      } catch (e) {
        setError(errorText(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, errorText, load, page],
  );

  return {
    data,
    page,
    totalPages: data ? Math.max(1, Math.ceil(data.total / TRASH_PAGE_SIZE)) : 1,
    busy,
    error,
    linked,
    setPage,
    restore: (item) => run(() => apiRestoreTrashItem(item.kind, item.id)),
    purge: (item) => run(() => apiPurgeTrashItem(item.kind, item.id)),
    empty: () => run(() => apiEmptyTrash()),
  };
}
