import { useEffect, useRef, useState } from "react";
import type { ExportFormat, ExportScope, TrashItem } from "@/shared/api";
import { LOCALE_TAG } from "@/shared/lib/date";
import { useTranslation } from "@/shared/lib/i18n";
import { useServerFeature } from "@/shared/lib/serverFeatures";
import { ConfirmModal } from "@/shared/ui";
import { useExportJob } from "../model/useExportJob";
import { useToast } from "../model/useToast";
import { useTrash } from "../model/useTrash";
import { Btn, RadioList } from "./controls";
import { Block, ListLine, MoreRow } from "./Row";
import type { RowViewProps } from "./rowTypes";

function useDateText() {
  const { locale } = useTranslation();
  return (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(LOCALE_TAG[locale], { dateStyle: "medium" }).format(d);
  };
}

/**
 * 내보내기(실제 모드): POST /exports → 폴링 → 내려받기. api.yaml 에는 기간 지정이 없어(scopes, format 뿐)
 * 데모의 "기간" 고르기는 여기서 그리지 않는다.
 */
export function ExportLive() {
  const { t } = useTranslation();
  const ai = useServerFeature("ai");
  const dateText = useDateText();
  const exp = useExportJob(true);
  const ref = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<Record<ExportScope, boolean>>({ retro: true, todo: true, ai: false });
  const [fmt, setFmt] = useState<ExportFormat>("md");
  const kinds = (["retro", "todo", "ai"] as const).filter((k) => ai || k !== "ai");
  const picked = kinds.filter((k) => pick[k]);

  // 알림 링크로 들어왔으면 이 블록으로 스크롤한다.
  useEffect(() => {
    if (exp.linked) ref.current?.scrollIntoView({ block: "center" });
  }, [exp.linked]);

  const fmtOpts = (["md", "json"] as const).map((v) => ({ value: v, label: t(`settingsSheet.exp.fmt.${v}`), desc: t(`settingsSheet.exp.fmt.${v}D`) }));
  const job = exp.job;
  return (
    <Block id="export" title={t("settingsSheet.row.export.t")} desc={t("export.hint")}>
      <div className="sxe" ref={ref}>
        <div className="sxe-pick" role="group" aria-label={t("settingsSheet.exp.pick")}>
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={pick[k]} onClick={() => setPick({ ...pick, [k]: !pick[k] })}>
              <b>{t(`settingsSheet.exp.${k}`)}</b>
              <small>{t(`settingsSheet.exp.${k}D`)}</small>
              <span>{pick[k] ? t("settingsSheet.exp.in") : t("settingsSheet.exp.out")}</span>
            </button>
          ))}
        </div>
        <div className="sxe-ds">
          <div className="sxe-d open">
            <div className="sxe-db" id="sxe-fmt">
              <RadioList value={fmt} options={fmtOpts} label={t("settingsSheet.exp.file")} onChange={setFmt} />
            </div>
          </div>
        </div>
        {exp.busy ? (
          <div className="sxe-f">
            <span className="sxe-s">{t("export.pending")}</span>
            <span className="sxl5-bar">
              <i />
            </span>
          </div>
        ) : job?.status === "ready" && job.downloadUrl ? (
          <div className="sxe-f">
            <span className="sxe-s">{t("export.ready", { date: job.expiresAt ? dateText(job.expiresAt) : "—" })}</span>
            <span className="sx-tr">
              <Btn disabled={picked.length === 0} onClick={() => void exp.start(picked, fmt)}>
                {t("settingsSheet.exp.remake")}
              </Btn>
              <Btn kind="p" disabled={exp.downloading} onClick={() => void exp.download()}>
                {t("export.download")}
              </Btn>
            </span>
          </div>
        ) : (
          <div className="sxe-f">
            <span className="sxe-s">{picked.length ? t("export.hint") : t("settingsSheet.exp.pickOne")}</span>
            <Btn kind="p" disabled={picked.length === 0} onClick={() => void exp.start(picked, fmt)}>
              {t("export.start")}
            </Btn>
          </div>
        )}
        {exp.pollFailed ? (
          <p className="sxe-err" role="alert">
            <span className="sxn-w e">{t("settingsSheet.err")}</span>
            {t("export.pollFailed")}{" "}
            <button type="button" className="sx-lnk" onClick={exp.retryPoll}>
              {t("common.retry")}
            </button>
          </p>
        ) : null}
        {job?.status === "failed" ? (
          <p className="sxe-err" role="alert">
            <span className="sxn-w e">{t("settingsSheet.err")}</span>
            {t("export.failed")}
          </p>
        ) : null}
        {exp.error ? (
          <p className="sxe-err" role="alert">
            <span className="sxn-w e">{t("settingsSheet.err")}</span>
            {exp.error}
          </p>
        ) : null}
      </div>
    </Block>
  );
}

/** 휴지통(실제 모드): GET /trash — 되살리기, 영구 삭제, 비우기. 30일 뒤 서버가 자동 삭제한다. */
export function TrashLive({ force }: RowViewProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const dateText = useDateText();
  const tr = useTrash(true);
  const [purgeTarget, setPurgeTarget] = useState<TrashItem | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const total = tr.data?.total ?? 0;
  const restore = async (item: TrashItem) => {
    if (await tr.restore(item)) toast(t("trash.restored"), "success", item.title);
  };
  return (
    <>
      <MoreRow
        id="trash"
        defaultOpen={force || tr.linked}
        title={t("settingsSheet.row.trash.t")}
        desc={t("trash.hint")}
        summary={tr.data ? t("settingsSheet.trash.n", { n: total }) : undefined}
      >
        {tr.data === null && !tr.error ? <p className="sx-val">{t("settingsSheet.loading")}</p> : null}
        {tr.data && tr.data.items.length === 0 ? <p className="sx-val">{t("trash.empty")}</p> : null}
        {tr.data && tr.data.items.length > 0 ? (
          <>
            <ul className="sx-list">
              {tr.data.items.map((item) => (
                <ListLine
                  key={`${item.kind}:${item.id}`}
                  title={item.title || "—"}
                  desc={[t(item.kind === "todo" ? "trash.kind.todo" : "trash.kind.entry"), item.dateKey, item.purgeAt ? t("trash.purgeAt", { date: dateText(item.purgeAt) }) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                >
                  <span className="sx-tr">
                    <Btn disabled={tr.busy} onClick={() => void restore(item)}>
                      {t("trash.restore")}
                    </Btn>
                    <Btn kind="danger" disabled={tr.busy} onClick={() => setPurgeTarget(item)}>
                      {t("trash.deleteForever")}
                    </Btn>
                  </span>
                </ListLine>
              ))}
            </ul>
            <div className="sx-tr">
              <Btn kind="danger" disabled={tr.busy} onClick={() => setEmptyOpen(true)}>
                {t("trash.emptyAll")}
              </Btn>
              {tr.totalPages > 1 ? (
                <>
                  <Btn disabled={tr.page <= 1} onClick={() => tr.setPage(tr.page - 1)}>
                    {t("trash.prev")}
                  </Btn>
                  <span className="sx-val">
                    {tr.page} / {tr.totalPages}
                  </span>
                  <Btn disabled={tr.page >= tr.totalPages} onClick={() => tr.setPage(tr.page + 1)}>
                    {t("trash.next")}
                  </Btn>
                </>
              ) : null}
            </div>
          </>
        ) : null}
        {tr.error ? (
          <p className="sxe-err" role="alert">
            {tr.error}
          </p>
        ) : null}
      </MoreRow>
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
          if (target) void tr.purge(target);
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
          void tr.empty();
        }}
        onCancel={() => setEmptyOpen(false)}
      />
    </>
  );
}
