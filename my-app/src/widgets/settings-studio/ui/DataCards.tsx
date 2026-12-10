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
import { OPEN_EXPORT_EVENT, onAppEvent } from "@/shared/lib/appEvents";
import { ConfirmModal, ServerOnlyNotice } from "@/shared/ui";

const PAGE_SIZE = 20;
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

  const load = useCallback(
    (p: number) => {
      apiListTrash({ page: p, size: PAGE_SIZE })
        .then(setData)
        .catch((e) => setError(errorText(e)));
    },
    [errorText],
  );

  useEffect(() => {
    load(page);
  }, [load, page]);

  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    setError(null);
    try {
      await fn();
      after?.();
      load(page);
    } catch (e) {
      setError(errorText(e));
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
    <div className="settings-card manage-list">
      <div className="manage-head">
        <div>
          <p className="setting-row-label">{t("trash.title")}</p>
          <p className="setting-row-desc">{t("trash.hint")}</p>
        </div>
        <button
          type="button"
          className="btn btn-utility"
          disabled={!data || data.items.length === 0}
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
          <button type="button" className="btn-icon" aria-label={t("trash.restore")} title={t("trash.restore")} onClick={() => restore(item)}>
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={t("trash.deleteForever")}
            title={t("trash.deleteForever")}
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
  const [jobId, setJobId] = useState<string | null>(exportIdFromUrl);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  // 이미 설정 화면에 있을 때 알림 링크로 내보내기 작업을 여는 경우.
  useEffect(
    () =>
      onAppEvent(OPEN_EXPORT_EVENT, (id) => {
        setError(null);
        setJob(null);
        setJobId(id);
      }),
    [],
  );

  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    const poll = () => {
      apiGetExport(jobId)
        .then((next) => {
          if (!alive) return;
          setJob(next);
          if (next.status === "pending") timer.current = window.setTimeout(poll, POLL_MS);
        })
        .catch((e) => {
          if (!alive) return;
          setError(errorText(e)); // EXPORT_EXPIRED(410)·EXPORT_NOT_FOUND 등
          setJob(null);
          setJobId(null);
        });
    };
    poll();
    return () => {
      alive = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [jobId, errorText]);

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

  const busy = job?.status === "pending" || (jobId !== null && job === null && error === null);

  return (
    <div className="settings-card manage-list">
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
          {/* 로그인 헤더 없이 브라우저 이동으로 받는다(운영은 307 서명 URL). 링크 미리보기 없음. */}
          <a
            className="btn btn-utility"
            href={resolveDownloadUrl(job.downloadUrl)}
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            {t("export.download")}
          </a>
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
