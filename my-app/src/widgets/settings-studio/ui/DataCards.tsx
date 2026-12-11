/**
 * 데이터 관리 — 휴지통(GET /trash …)과 내보내기(POST /exports → 폴링 → 다운로드).
 * 서버 전용 기능 — mock/데모 모드에서는 안내만 보여 준다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useServerFeature } from "@/app/providers/useServerFeature";
import {
  apiEmptyTrash,
  apiErrorMessageKey,
  apiGetExport,
  apiListTrash,
  apiPurgeTrashItem,
  apiRestoreTrashItem,
  apiStartExport,
  isApiError,
  resolveDownloadUrl,
  type ExportFormat,
  type ExportJob,
  type ExportScope,
  type TrashItem,
  type TrashPage,
} from "@/shared/api";
import { LOCALE_TAG } from "@/shared/lib/date";
import { useTranslation } from "@/shared/lib/i18n";
import { OPEN_EXPORT_EVENT, OPEN_TRASH_EVENT, onAppEvent } from "@/shared/lib/appEvents";
import { ConfirmModal, ServerOnlyNotice } from "@/shared/ui";

const PAGE_SIZE = 20;
const MAX_POLL_FAILURES = 5;
const LAST_EXPORT_KEY = "archive.lastExport";

/** 진행 중·최근 내보내기 작업 id(사용자별). 화면에 다시 들어오면 이어서 보여 준다. */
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
const POLL_MS = 3000;

function useErrorText() {
  const { t } = useTranslation();
  return useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      return key ? t(key) : t("auth.error.network");
    },
    [t],
  );
}

function useFormatDate() {
  const { locale } = useTranslation();
  return useCallback(
    (iso: string) => {
      const d = new Date(iso);
      return Number.isNaN(d.getTime())
        ? iso
        : new Intl.DateTimeFormat(LOCALE_TAG[locale], { dateStyle: "medium" }).format(d);
    },
    [locale],
  );
}

// ─── 휴지통 ──────────────────────────────────────────────────────────────────

export function TrashCard() {
  const enabled = useServerFeature();
  const { t } = useTranslation();
  if (!enabled) return <ServerOnlyNotice message={t("integration.serverOnly")} />;
  return <TrashInner />;
}

function TrashInner() {
  const { t } = useTranslation();
  const { pushNotification } = useArchiveApp();
  const errorText = useErrorText();
  const formatDate = useFormatDate();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TrashPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<TrashItem | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [nonce, setNonce] = useState(0);

  // 알림 링크({kind:"trash"})로 들어오면 휴지통 카드로 스크롤하고 목록을 새로 읽는다.
  useEffect(() => {
    const scroll = () => cardRef.current?.scrollIntoView({ block: "center" });
    try {
      if (new URLSearchParams(window.location.search).get("trash")) scroll();
    } catch {
      /* 무시 */
    }
    return onAppEvent(OPEN_TRASH_EVENT, () => {
      scroll();
      setPage(1);
      setNonce((n) => n + 1);
    });
  }, []);

  const load = useCallback(
    (p: number) => {
      apiListTrash({ page: p, size: PAGE_SIZE })
        .then((res) => {
          // 마지막 페이지의 항목을 모두 되살리거나 지웠으면 앞 페이지로 옮긴다.
          if (res.items.length === 0 && p > 1) {
            setPage(Math.max(1, Math.ceil(res.total / PAGE_SIZE)));
            return;
          }
          setData(res);
        })
        .catch((e) => setError(errorText(e)));
    },
    [errorText],
  );

  useEffect(() => {
    load(page);
  }, [load, page, nonce]);

  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await fn();
      after?.();
      load(page);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = (item: TrashItem) =>
    void run(
      () => apiRestoreTrashItem(item.kind, item.id),
      () => {
        // 되살린 항목은 할 일·회고 화면에 들어갈 때 다시 조회되며 보인다.
        pushNotification("success", t("trash.restored"), item.title, { transient: true });
      },
    );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="settings-card manage-list" ref={cardRef}>
      <div className="manage-head">
        <div>
          <p className="setting-row-label">{t("trash.title")}</p>
          <p className="setting-row-desc">{t("trash.hint")}</p>
        </div>
        <button
          type="button"
          className="btn btn-utility"
          disabled={busy || !data || data.items.length === 0}
          onClick={() => setEmptyOpen(true)}
        >
          {t("trash.emptyAll")}
        </button>
      </div>
      {data === null ? <p className="setting-row-desc">{t("common.loading")}</p> : null}
      {data?.items.length === 0 ? <p className="setting-row-desc">{t("trash.empty")}</p> : null}
      {data?.items.map((item) => (
        <div key={`${item.kind}:${item.id}`} className="manage-row">
          <span className="manage-badge">{t(item.kind === "todo" ? "trash.kind.todo" : "trash.kind.entry")}</span>
          <span className="manage-title">{item.title || "—"}</span>
          <span className="manage-meta">{item.dateKey}</span>
          {item.purgeAt ? (
            <span className="manage-meta">{t("trash.purgeAt", { date: formatDate(item.purgeAt) })}</span>
          ) : null}
          <button type="button" className="btn-icon" aria-label={t("trash.restore")} title={t("trash.restore")} disabled={busy} onClick={() => restore(item)}>
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={t("trash.deleteForever")}
            title={t("trash.deleteForever")}
            disabled={busy}
            onClick={() => setPurgeTarget(item)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {totalPages > 1 ? (
        <div className="manage-row">
          <button type="button" className="btn btn-utility" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {t("trash.prev")}
          </button>
          <span className="manage-meta">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-utility"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            {t("trash.next")}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
      <ConfirmModal
        open={purgeTarget !== null}
        tone="danger"
        title={t("trash.deleteForeverTitle")}
        message={t("trash.deleteForeverMessage", { title: purgeTarget?.title ?? "" })}
        confirmLabel={t("trash.deleteForever")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          const target = purgeTarget;
          setPurgeTarget(null);
          if (target) void run(() => apiPurgeTrashItem(target.kind, target.id));
        }}
        onCancel={() => setPurgeTarget(null)}
      />
      <ConfirmModal
        open={emptyOpen}
        tone="danger"
        title={t("trash.emptyAllTitle")}
        message={t("trash.emptyAllMessage")}
        confirmLabel={t("trash.emptyAll")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          setEmptyOpen(false);
          void run(() => apiEmptyTrash());
        }}
        onCancel={() => setEmptyOpen(false)}
      />
    </div>
  );
}

// ─── 내보내기 ────────────────────────────────────────────────────────────────

/** 알림 링크({kind:"export", id})로 들어오면 ?export=<id> 로 그 작업을 이어서 보여 준다. */
function exportIdFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("export");
  } catch {
    return null;
  }
}

export function ExportCard() {
  const enabled = useServerFeature();
  const { t } = useTranslation();
  if (!enabled) return <ServerOnlyNotice message={t("integration.serverOnly")} />;
  return <ExportInner />;
}

function ExportInner() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const formatDate = useFormatDate();
  const [scopes, setScopes] = useState<ExportScope[]>(["retro", "todo"]);
  const [format, setFormat] = useState<ExportFormat>("md");
  const { state } = useArchiveApp();
  const userId = state.currentUser?.id ?? null;
  // 알림 링크(?export=)가 우선, 없으면 이 브라우저에서 마지막으로 시작한 작업을 이어서 보여 준다.
  const [jobId, setJobIdState] = useState<string | null>(
    () => exportIdFromUrl() ?? readLastExport(userId),
  );
  /** 저장해 둔 작업을 이어 보는 중인지 — 이어 보기는 pending/ready 만 보여 준다. */
  const resumedRef = useRef(!exportIdFromUrl() && jobId !== null);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pollFailed, setPollFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pollNonce, setPollNonce] = useState(0);
  const timer = useRef<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const setJobId = useCallback(
    (id: string | null) => {
      setJobIdState(id);
      writeLastExport(userId, id);
    },
    [userId],
  );

  // 알림 링크로 들어왔으면 내보내기 카드로 스크롤한다.
  useEffect(() => {
    if (exportIdFromUrl()) cardRef.current?.scrollIntoView({ block: "center" });
  }, []);

  // 이미 설정 화면에 있을 때 알림 링크로 내보내기 작업을 여는 경우.
  useEffect(
    () =>
      onAppEvent(OPEN_EXPORT_EVENT, (id) => {
        setError(null);
        setJob(null);
        setJobId(id);
        cardRef.current?.scrollIntoView({ block: "center" });
      }),
    [setJobId],
  );

  useEffect(() => {
    if (!jobId) return;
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
  }, [jobId, errorText, setJobId, pollNonce, userId]);

  /** downloadUrl 은 24시간 서명 URL — 누를 때마다 GET /exports/{id} 로 새 주소를 받아 이동한다. */
  const download = async () => {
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
  };

  const toggleScope = (s: ExportScope) =>
    setScopes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const start = async () => {
    setError(null);
    setJob(null);
    try {
      setJobId(await apiStartExport(scopes, format));
    } catch (e) {
      setError(errorText(e));
    }
  };

  const busy =
    !pollFailed &&
    (job?.status === "pending" || (jobId !== null && job === null && error === null));

  return (
    <div className="settings-card manage-list" ref={cardRef}>
      <div>
        <p className="setting-row-label">{t("export.title")}</p>
        <p className="setting-row-desc">{t("export.hint")}</p>
      </div>
      <div className="manage-row">
        {(["retro", "todo", "ai"] as const).map((s) => (
          <label key={s} className="manage-check">
            <input type="checkbox" checked={scopes.includes(s)} onChange={() => toggleScope(s)} />
            {t(`export.scope.${s}`)}
          </label>
        ))}
        <div className="setting-seg" role="group" aria-label={t("export.format")}>
          {(["md", "json"] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="setting-seg-btn"
              data-active={format === f}
              aria-pressed={format === f}
              onClick={() => setFormat(f)}
            >
              {f.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={scopes.length === 0 || busy}
          onClick={() => void start()}
        >
          {t("export.start")}
        </button>
      </div>
      {busy ? <p className="setting-row-desc">{t("export.pending")}</p> : null}
      {pollFailed ? (
        <div className="manage-row">
          <span className="profile-error">{t("export.pollFailed")}</span>
          <button
            type="button"
            className="btn btn-utility"
            onClick={() => {
              setPollFailed(false);
              setPollNonce((n) => n + 1);
            }}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : null}
      {job?.status === "failed" ? (
        <p className="profile-error" role="alert">
          {t("export.failed")}
        </p>
      ) : null}
      {job?.status === "ready" && job.downloadUrl ? (
        <div className="manage-row">
          <span className="setting-row-desc">
            {t("export.ready", { date: job.expiresAt ? formatDate(job.expiresAt) : "—" })}
          </span>
          <button
            type="button"
            className="btn btn-utility"
            disabled={downloading}
            onClick={() => void download()}
          >
            {t("export.download")}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
