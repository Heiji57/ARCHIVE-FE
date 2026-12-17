/**
 * AI 제안 카드 (지시서 5.3·7.2·7.3).
 *  - provenance.tainted → 경고 박스(출처 표시), flagged > 0 → "숨겼어요" 보조 문구, unattended → 예약 실행 표시
 *  - tainted 제안 적용은 처음부터 확인 다이얼로그 → 확인하면 confirmUntrusted: true
 *  - 409 AI_PROPOSAL_CONFIRM_REQUIRED 도 같은 다이얼로그로 처리(자동으로 true 를 붙여 재전송하지 않는다)
 *  - 409 AI_PROPOSAL_STALE → 다시 만들기 안내, 되돌리기 응답 skipped 표시
 *  - 모든 AI 글(summary·title·회고 초안)은 일반 텍스트
 */
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useTodayKey } from "@/app/providers/useToday";
import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import type { AiProposal, AiProposalItem } from "@/entities/ai/model/types";
import {
  apiApplyAiProposal,
  apiDismissAiProposal,
  apiErrorMessageKey,
  apiUndoAiProposal,
  confirmRequiredDetail,
  isApiError,
} from "@/shared/api";
import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { ConfirmModal } from "@/shared/ui";
import { slotItems } from "../model/slots";
import { PlainText } from "./PlainText";
import { SlotList } from "./SlotList";

const SOURCE_KEY: Record<string, TranslationKey> = {
  google_invite: "ai.provenance.source.google_invite",
  github: "ai.provenance.source.github",
  ai_tainted: "ai.provenance.source.ai_tainted",
  history: "ai.provenance.source.history",
  unattended: "ai.provenance.source.unattended",
};

/** after/before 객체에서 사람이 볼 만한 값만 한 줄로. 모두 텍스트로만 쓴다. */
function describeChange(obj: Record<string, unknown> | null): string {
  if (!obj) return "";
  const pick = (k: string) => (obj[k] == null ? null : String(obj[k]));
  const date = pick("date_key") ?? pick("dateKey");
  const start = pick("start_time") ?? pick("startTime");
  const end = pick("end_time") ?? pick("endTime");
  const time = start ? `${start}${end ? `–${end}` : ""}` : null;
  return [date, time].filter(Boolean).join(" ");
}

function ItemRow({
  item,
  kind,
  selectable,
  checked,
  onToggle,
}: {
  item: AiProposalItem;
  kind: AiProposal["kind"];
  selectable: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const before = describeChange(item.before);
  const after = describeChange(item.after);
  const draft = kind === "retro_draft" ? item.after["content"] : undefined;
  return (
    <li className="ai-proposal-item">
      {selectable ? (
        <input type="checkbox" checked={checked} onChange={onToggle} aria-label={item.title} />
      ) : null}
      <div className="ai-proposal-item-body">
        <PlainText text={item.title} className="ai-proposal-item-title" />
        {before || after ? (
          <span className="manage-meta">
            {before ? `${before} → ` : ""}
            {after}
          </span>
        ) : null}
        {typeof draft === "string" ? <PlainText text={draft} className="ai-proposal-draft" /> : null}
        {item.clash.length > 0 ? (
          <span className="ai-proposal-clash">{t("ai.proposal.clash", { n: item.clash.length })}</span>
        ) : null}
      </div>
    </li>
  );
}

// ─── 표 모양(AI 탭, 시안 d-ai.html 결과 표) ─────────────────────────────────

const str = (o: Record<string, unknown> | null | undefined, ...keys: string[]): string | null => {
  for (const k of keys) {
    const v = o?.[k];
    if (typeof v === "string" && v) return v;
  }
  return null;
};

/** 시각: 서버는 UTC ISO(…T…Z) 또는 "HH:MM" — 화면에는 이 기기 시각 HH:MM. */
function clock(v: string | null): string | null {
  if (!v) return null;
  if (!v.includes("T")) return v.slice(0, 5);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function whenOf(o: Record<string, unknown> | null | undefined) {
  const start = clock(str(o, "start_time", "startTime"));
  const end = clock(str(o, "end_time", "endTime"));
  return { date: str(o, "date_key", "dateKey"), time: start ? (end ? `${start} ~ ${end}` : start) : null };
}

/** 적용·되돌리기로 바뀌었을 수 있는 날짜·할 일 — 화면의 할 일 상태를 다시 맞출 범위. */
function affected(p: AiProposal): { dateKeys: string[]; todoIds: string[] } {
  const dateKeys = new Set<string>();
  const todoIds = new Set<string>();
  for (const it of p.items) {
    for (const obj of [it.before, it.after]) {
      const d = obj?.["date_key"] ?? obj?.["dateKey"];
      if (typeof d === "string") dateKeys.add(d);
    }
    if (it.todoId) todoIds.add(it.todoId);
  }
  return { dateKeys: [...dateKeys], todoIds: [...todoIds] };
}

export function ProposalCard({
  proposal,
  onChange,
  onStartNew,
  variant = "card",
}: {
  proposal: AiProposal;
  onChange: (next: AiProposal) => void;
  /** 다시 만들기·범위 제한 안내에서 새 대화를 시작한다. */
  onStartNew: () => void;
  /**
   * card: 좁은 곳(빗금이 카드)용 목록. table: AI 탭 결과 표(시안 d-ai.html — 넣음/뺌, N개 추가).
   * 적용·확인·되돌리기 동작은 같다.
   */
  variant?: "card" | "table";
}) {
  const { t } = useTranslation();
  const todayKey = useTodayKey();
  const { refreshTodos, refreshDailyEntries } = useArchiveApp();
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(proposal.items.map((i) => i.key)),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [skipped, setSkipped] = useState<string[] | null>(null);
  /** 확인 다이얼로그 — 서버가 준 출처(409 details)가 있으면 그것을 보여 준다. */
  const [confirm, setConfirm] = useState<{ sources: string[]; flagged: number } | null>(null);

  const p = proposal.provenance;
  const pending = proposal.status === "pending";
  const allSelected = selected.size === proposal.items.length;

  const errorText = (e: unknown) => {
    const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
    return key ? t(key) : t("auth.error.network");
  };

  const apply = async (confirmUntrusted: boolean) => {
    setBusy(true);
    setError(null);
    setStale(false);
    try {
      const next = await apiApplyAiProposal(proposal.id, {
        itemKeys: allSelected ? undefined : [...selected],
        confirmUntrusted,
      });
      onChange(next);
      void refreshTodos(affected(next));
      // 회고 초안은 그 날짜의 일간 회고를 만들거나 바꾼다 — 회고 상태도 다시 읽는다.
      if (next.kind === "retro_draft") void refreshDailyEntries(affected(next).dateKeys);
    } catch (e) {
      const detail = isApiError(e) ? confirmRequiredDetail(e) : null;
      if (detail) {
        // 서버가 확인을 요구 — 같은 다이얼로그로 사용자에게 다시 묻는다.
        setConfirm({
          sources: detail.sources.length > 0 ? detail.sources : p.sources,
          flagged: detail.flagged,
        });
      } else if (isApiError(e) && e.code === "AI_PROPOSAL_STALE") {
        setStale(true);
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const onApplyClick = () => {
    if (p.tainted) setConfirm({ sources: p.sources, flagged: p.flagged });
    else void apply(false);
  };

  const undo = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiUndoAiProposal(proposal.id);
      setSkipped(res.skipped);
      onChange(res.proposal);
      void refreshTodos(affected(res.proposal));
      if (res.proposal.kind === "retro_draft") void refreshDailyEntries(affected(res.proposal).dateKeys);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await apiDismissAiProposal(proposal.id));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  /**
   * 출처 문구. sources 는 google_invite/github/ai_tainted/history 4가지, unattended 는 별도 boolean.
   * tainted 인데 출처가 비어 있으면 일반 문구로 안내한다(경고·확인 여부는 tainted 만으로 판단).
   */
  const describeSources = (sources: string[]) => {
    const all = p.unattended && !sources.includes("unattended") ? [...sources, "unattended"] : sources;
    return all.length > 0
      ? t("ai.provenance.sources", { sources: sourceLabels(all) })
      : t("ai.provenance.sourcesUnknown");
  };

  const sourceLabels = (sources: string[]) =>
    sources.map((s) => (SOURCE_KEY[s] ? t(SOURCE_KEY[s]) : s)).join(", ");

  const modal = (
    <ConfirmModal
      open={confirm !== null}
      icon={<ShieldAlert size={20} aria-hidden="true" />}
      title={t("ai.confirm.title")}
      message={
        <div className="profile-delete-body">
          <p style={{ margin: 0 }}>{t("ai.provenance.tainted")}</p>
          {confirm ? <p style={{ margin: 0 }}>{describeSources(confirm.sources)}</p> : null}
          {confirm && confirm.flagged > 0 ? (
            <p style={{ margin: 0 }}>{t("ai.provenance.flagged", { n: confirm.flagged })}</p>
          ) : null}
          <p style={{ margin: 0 }}>{t("ai.confirm.message")}</p>
        </div>
      }
      confirmLabel={t("ai.confirm.apply")}
      cancelLabel={t("common.cancel")}
      onConfirm={() => {
        setConfirm(null);
        // 사용자가 직접 확인했을 때만 confirmUntrusted: true 로 보낸다.
        void apply(true);
      }}
      onCancel={() => setConfirm(null)}
    />
  );

  // 날짜가 있는 추가·옮기기 제안은 "앞뒤 일정 사이에 끼우기"(시안 3안)로 보여 준다. 회고 초안은 표/목록.
  const slotted = proposal.kind !== "retro_draft" && slotItems(proposal).length > 0;
  const slots = (compact: boolean) => (
    <SlotList
      proposal={proposal}
      selected={selected}
      toggleable={pending && proposal.items.length > 1}
      busy={busy}
      onToggle={(key) => toggle(key)}
      compact={compact}
    />
  );

  const toggle = (key: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (variant === "table") {
    const isMove = proposal.kind === "move";
    const isRetro = proposal.kind === "retro_draft";
    const multi = pending && proposal.items.length > 1;
    const n = selected.size;
    const dayLabel = (d: string | null) => {
      if (!d) return "";
      const today = fromDateKey(todayKey);
      const rel: Record<string, TranslationKey> = {
        [toDateKey(addDays(today, -1))]: "ai.day.yesterday",
        [todayKey]: "ai.day.today",
        [toDateKey(addDays(today, 1))]: "ai.day.tomorrow",
        [toDateKey(addDays(today, 2))]: "ai.day.after",
      };
      return rel[d] ? t(rel[d]) : `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
    };
    const status =
      proposal.status === "pending"
        ? { cls: "wait", key: "ai.status.wait" as const }
        : proposal.status === "applied"
          ? { cls: "ok", key: "ai.status.ok" as const }
          : proposal.status === "dismissed"
            ? { cls: "", key: "ai.status.no" as const }
            : { cls: "", key: "ai.status.undone" as const };
    // 일부만 넣었으면 실제 적용된 수(서버 applied 키)로.
    const appliedN = proposal.appliedKeys?.length ?? proposal.items.length;
    const appliedMsg = isRetro
      ? t("ai.act.applied.retro")
      : isMove
        ? t("ai.act.applied.move", { n: appliedN })
        : t("ai.act.applied.todos", { n: appliedN });
    return (
      <div className="ag-res ai-res" data-tainted={p.tainted || undefined}>
        <div className="ag-res-h">
          <b>{isRetro ? t("ai.result.retro") : isMove ? t("ai.result.move") : t("ai.result.newTodos")}</b>
          <span>{t("ai.result.count", { n: proposal.items.length })}</span>
          {p.unattended ? <span className="ai-res-tag">{t("ai.provenance.unattended")}</span> : null}
          <span className={`ap-st ${status.cls}`}>{t(status.key)}</span>
        </div>
        <PlainText text={proposal.summary} className="ai-res-sum" />
        {p.tainted ? (
          <div className="ai-proposal-warning ai-res-warn" role="note">
            <ShieldAlert size={16} aria-hidden="true" />
            <div>
              <p>{t("ai.provenance.tainted")}</p>
              <p className="manage-meta">{describeSources(p.sources)}</p>
            </div>
          </div>
        ) : null}
        {p.flagged > 0 ? <p className="ai-res-note">{t("ai.provenance.flagged", { n: p.flagged })}</p> : null}

        {slotted ? slots(false) : (
          <table className="ap-tb">
            <thead>
              <tr>
                <th scope="col">{isRetro ? t("ai.result.retro") : t("ai.result.col.todo")}</th>
                <th scope="col">{t("ai.result.col.date")}</th>
                <th scope="col">{isRetro ? "" : t("ai.result.col.time")}</th>
                <th scope="col">
                  <span className="sr">{t("ai.result.col.include")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {proposal.items.map((item) => {
                const on = !pending || selected.has(item.key);
                const a = whenOf(item.after);
                const b = whenOf(item.before);
                const draft = isRetro ? item.after["content"] : undefined;
                const date =
                  isMove && b.date && b.date !== a.date ? `${dayLabel(b.date)} → ${dayLabel(a.date)}` : dayLabel(a.date);
                const time = isRetro
                  ? ""
                  : isMove && b.time !== a.time && b.time
                    ? `${b.time} → ${a.time ?? t("ai.result.allday")}`
                    : (a.time ?? t("ai.result.allday"));
                return (
                  <tr key={item.key} className={on ? "" : "off"}>
                    <td>
                      <PlainText text={item.title} className="ap-tt" />
                      {typeof draft === "string" ? <PlainText text={draft} className="ai-res-draft" /> : null}
                      {item.clash.length > 0 && pending ? (
                        <small className="ap-clash">{t("ai.proposal.clash", { n: item.clash.length })}</small>
                      ) : null}
                    </td>
                    <td>{date}</td>
                    <td>{time}</td>
                    <td>
                      {multi ? (
                        <button
                          type="button"
                          className="ap-tg"
                          aria-pressed={on}
                          disabled={busy}
                          aria-label={t(on ? "ai.result.toggle.exclude" : "ai.result.toggle.include", { title: item.title })}
                          onClick={() => toggle(item.key)}
                        >
                          {on ? t("ai.result.in") : t("ai.result.out")}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <div className="ap-act">
          {pending ? (
            <>
              <span className="ap-msg">{multi ? t("ai.act.hint") : ""}</span>
              <button type="button" className="ap-b" disabled={busy} onClick={() => void dismiss()}>
                {t("ai.act.dismiss")}
              </button>
              <button type="button" className="ap-b p" disabled={busy || n === 0} onClick={onApplyClick}>
                {isRetro ? t("ai.act.saveRetro") : isMove ? t("ai.act.move", { n }) : t("ai.act.add", { n })}
              </button>
            </>
          ) : proposal.status === "applied" ? (
            <>
              <span className="ap-msg">{appliedMsg}</span>
              <button type="button" className="ap-b" disabled={busy} onClick={() => void undo()}>
                {t("ai.act.undo")}
              </button>
            </>
          ) : (
            <span className="ap-msg">{t(status.key)}</span>
          )}
        </div>
        {stale ? (
          <div className="ap-act">
            <span className="ap-msg ai-res-err">{t("error.AI_PROPOSAL_STALE")}</span>
            <button type="button" className="ap-b" onClick={onStartNew}>
              {t("ai.newConversation")}
            </button>
          </div>
        ) : null}
        {skipped && skipped.length > 0 ? <p className="ai-res-note">{t("ai.proposal.skipped", { n: skipped.length })}</p> : null}
        {error ? (
          <p className="ai-res-note ai-res-err" role="alert">
            {error}
          </p>
        ) : null}
        {modal}
      </div>
    );
  }

  return (
    <article className="ai-proposal" data-tainted={p.tainted || undefined}>
      <header className="ai-proposal-head">
        <span className="manage-badge">{t(`ai.proposal.kind.${proposal.kind}`)}</span>
        <span className="manage-badge">{t(`ai.proposal.status.${proposal.status}`)}</span>
        {p.unattended ? <span className="manage-badge">{t("ai.provenance.unattended")}</span> : null}
      </header>
      <PlainText text={proposal.summary} className="ai-proposal-summary" />

      {p.tainted ? (
        <div className="ai-proposal-warning" role="note">
          <ShieldAlert size={16} aria-hidden="true" />
          <div>
            <p>{t("ai.provenance.tainted")}</p>
            <p className="manage-meta">{describeSources(p.sources)}</p>
          </div>
        </div>
      ) : null}
      {p.flagged > 0 ? (
        <p className="manage-meta">{t("ai.provenance.flagged", { n: p.flagged })}</p>
      ) : null}

      {slotted ? slots(true) : (
        <ul className="ai-proposal-items">
          {proposal.items.map((item) => (
            <ItemRow
              key={item.key}
              item={item}
              kind={proposal.kind}
              selectable={pending && proposal.items.length > 1}
              checked={selected.has(item.key)}
              onToggle={() => toggle(item.key)}
            />
          ))}
        </ul>
      )}

      <div className="manage-row">
        {pending ? (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || selected.size === 0}
              onClick={onApplyClick}
            >
              {allSelected ? t("ai.proposal.applyAll") : t("ai.proposal.applySelected", { n: selected.size })}
            </button>
            <button type="button" className="btn btn-utility" disabled={busy} onClick={() => void dismiss()}>
              {t("ai.proposal.dismiss")}
            </button>
          </>
        ) : null}
        {proposal.status === "applied" ? (
          <button type="button" className="btn btn-utility" disabled={busy} onClick={() => void undo()}>
            {t("common.undo")}
          </button>
        ) : null}
      </div>

      {stale ? (
        <div className="manage-row">
          <span className="profile-error">{t("error.AI_PROPOSAL_STALE")}</span>
          <button type="button" className="btn btn-utility" onClick={onStartNew}>
            {t("ai.newConversation")}
          </button>
        </div>
      ) : null}
      {skipped && skipped.length > 0 ? (
        <p className="manage-meta">{t("ai.proposal.skipped", { n: skipped.length })}</p>
      ) : null}
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}

      {modal}
    </article>
  );
}

