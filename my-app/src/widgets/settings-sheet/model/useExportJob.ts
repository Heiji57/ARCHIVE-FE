/**
 * 내보내기(실제 모드): POST /exports(202) → GET /exports/{id} 폴링 → downloadUrl 로 브라우저 이동.
 * - 이 브라우저에서 마지막으로 시작한 작업을 사용자별로 기억해 화면에 다시 들어와도 이어 보여 준다.
 * - 알림 링크({kind:"export", id})는 `?export=<id>` 또는 창 이벤트로 그 작업을 연다.
 * - downloadUrl 은 24시간 서명 URL — 누를 때마다 GET /exports/{id} 로 새 주소를 받아 이동한다.
 *   쿼리스트링 토큰은 로그·분석 도구로 보내지 않는다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import {
  apiErrorMessageKey,
  apiGetExport,
  apiStartExport,
  isApiError,
  resolveDownloadUrl,
  type ExportFormat,
  type ExportJob,
  type ExportScope,
} from "@/shared/api";
import { OPEN_EXPORT_EVENT, onAppEvent } from "@/shared/lib/appEvents";
import { useTranslation } from "@/shared/lib/i18n";

const POLL_MS = 3000;
const MAX_POLL_FAILURES = 5;
const LAST_EXPORT_KEY = "archive.lastExport";

function readLastExport(userId: string | null): string | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(LAST_EXPORT_KEY);
    const v = raw ? (JSON.parse(raw) as { userId?: string; id?: string }) : null;
    return v?.userId === userId && typeof v.id === "string" ? v.id : null;
  } catch {
    return null;
  }
}

function writeLastExport(userId: string | null, id: string | null): void {
  try {
    if (!userId || !id) localStorage.removeItem(LAST_EXPORT_KEY);
    else localStorage.setItem(LAST_EXPORT_KEY, JSON.stringify({ userId, id }));
  } catch {
    /* 저장소 접근 불가 — 이어 보기만 안 된다 */
  }
}

function exportIdFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("export");
  } catch {
    return null;
  }
}

export interface ExportJobApi {
  job: ExportJob | null;
  /** 만드는 중(요청 직후 포함). */
  busy: boolean;
  pollFailed: boolean;
  downloading: boolean;
  error: string | null;
  /** 알림 링크로 열린 작업이 있으면 true — 화면이 내보내기 줄을 펼치고 스크롤한다. */
  linked: boolean;
  start: (scopes: ExportScope[], format: ExportFormat) => Promise<void>;
  download: () => Promise<void>;
  retryPoll: () => void;
}

export function useExportJob(enabled: boolean): ExportJobApi {
  const { t } = useTranslation();
  const { state } = useArchiveApp();
  const userId = state.currentUser?.id ?? null;
  const errorText = useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      return key ? t(key) : t("auth.error.network");
    },
    [t],
  );
  const [linked, setLinked] = useState(() => enabled && exportIdFromUrl() !== null);
  // 알림 링크(?export=)가 우선, 없으면 이 브라우저에서 마지막으로 시작한 작업을 이어서 보여 준다.
  const [jobId, setJobIdState] = useState<string | null>(() =>
    enabled ? (exportIdFromUrl() ?? readLastExport(userId)) : null,
  );
  /** 저장해 둔 작업을 이어 보는 중인지 — 이어 보기는 pending/ready 만 보여 준다. */
  const resumedRef = useRef(enabled && !exportIdFromUrl() && jobId !== null);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pollFailed, setPollFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pollNonce, setPollNonce] = useState(0);
  const timer = useRef<number | null>(null);
  const setJobId = useCallback(
    (id: string | null) => {
      setJobIdState(id);
      writeLastExport(userId, id);
    },
    [userId],
  );

  // 이미 설정 화면에 있을 때 알림 링크로 내보내기 작업을 여는 경우.
  useEffect(() => {
    if (!enabled) return;
    return onAppEvent(OPEN_EXPORT_EVENT, (id) => {
      setError(null);
      setJob(null);
      setJobId(id);
      setLinked(true);
    });
  }, [enabled, setJobId]);

  useEffect(() => {
    if (!enabled || !jobId) return;
    let alive = true;
    let failures = 0;
    const poll = () => {
      apiGetExport(jobId)
        .then((next) => {
          if (!alive) return;
          failures = 0;
          setPollFailed(false);
          if (next.status === "failed") {
            // 실패한 작업은 이어 보기 대상이 아니다 — 저장한 id 를 지운다.
            writeLastExport(userId, null);
            if (resumedRef.current) {
              resumedRef.current = false;
              setJob(null);
              setJobIdState(null);
              return;
            }
          }
          resumedRef.current = false;
          setJob(next);
          if (next.status === "pending") timer.current = window.setTimeout(poll, POLL_MS);
        })
        .catch((e) => {
          if (!alive) return;
          if (isApiError(e) && (e.code === "EXPORT_EXPIRED" || e.code === "EXPORT_NOT_FOUND")) {
            // 작업이 끝났거나 사라졌다 — 추적을 멈춘다. 저장해 둔 작업을 이어 보던 중이면
            // 사용자가 지금 요청한 게 아니므로 안내 없이 저장 id 만 지운다.
            if (!resumedRef.current) setError(errorText(e));
            resumedRef.current = false;
            setJob(null);
            setJobId(null);
            return;
          }
          // 일시적 오류(네트워크·503)는 추적을 포기하지 않고 간격을 늘려 다시 본다.
          failures += 1;
          if (failures >= MAX_POLL_FAILURES) {
            setPollFailed(true);
            return;
          }
          timer.current = window.setTimeout(poll, POLL_MS * 2 ** failures);
        });
    };
    poll();
    return () => {
      alive = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [enabled, jobId, errorText, setJobId, pollNonce, userId]);

  const download = useCallback(async () => {
    if (!jobId) return;
    setDownloading(true);
    setError(null);
    try {
      const fresh = await apiGetExport(jobId);
      setJob(fresh);
      if (fresh.status === "ready" && fresh.downloadUrl) {
        // 로그인 헤더 없이 브라우저 이동(운영은 307 서명 URL). 주소는 기록·로그에 남기지 않는다.
        const href = resolveDownloadUrl(fresh.downloadUrl);
        if (!href) {
          setError(t("export.failed"));
          return;
        }
        // 숨긴 <a> 클릭으로 이동 — referrer 를 싣지 않는다(주소에 서명 토큰이 있음).
        const a = document.createElement("a");
        a.href = href;
        a.rel = "noopener noreferrer";
        a.referrerPolicy = "no-referrer";
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (e) {
      setError(errorText(e));
      if (isApiError(e) && (e.code === "EXPORT_EXPIRED" || e.code === "EXPORT_NOT_FOUND")) {
        setJob(null);
        setJobId(null);
      }
    } finally {
      setDownloading(false);
    }
  }, [jobId, errorText, setJobId, t]);

  const start = useCallback(
    async (scopes: ExportScope[], format: ExportFormat) => {
      setError(null);
      setJob(null);
      try {
        setJobId(await apiStartExport(scopes, format));
      } catch (e) {
        setError(errorText(e));
      }
    },
    [errorText, setJobId],
  );

  const busy = !pollFailed && (job?.status === "pending" || (jobId !== null && job === null && error === null));
  const retryPoll = useCallback(() => {
    setPollFailed(false);
    setPollNonce((n) => n + 1);
  }, []);

  return { job, busy, pollFailed, downloading, error, linked, start, download, retryPoll };
}
