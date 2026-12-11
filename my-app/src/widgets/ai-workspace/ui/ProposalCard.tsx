/**
 * AI 제안 카드 (지시서 5.3·7.2·7.3).
 *  - provenance.tainted → 경고 박스(출처 표시), flagged > 0 → "숨겼어요" 보조 문구, unattended → 예약 실행 표시
 *  - tainted 제안 적용은 처음부터 확인 다이얼로그 → 확인하면 confirmUntrusted: true
 *  - 409 AI_PROPOSAL_CONFIRM_REQUIRED 도 같은 다이얼로그로 처리(자동으로 true 를 붙여 재전송하지 않는다)
 *  - 409 AI_PROPOSAL_STALE → 다시 만들기 안내, 되돌리기 응답 skipped 표시
 *  - 모든 AI 글(summary·title·회고 초안)은 일반 텍스트
 */
import { useArchiveApp } from "@/app/providers/useArchiveApp";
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
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { ConfirmModal } from "@/shared/ui";
import { PlainText } from "./PlainText";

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
}: {
  proposal: AiProposal;
  onChange: (next: AiProposal) => void;
  /** 다시 만들기·범위 제한 안내에서 새 대화를 시작한다. */
  onStartNew: () => void;
}) {
  const { t } = useTranslation();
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

      <ul className="ai-proposal-items">
        {proposal.items.map((item) => (
          <ItemRow
            key={item.key}
            item={item}
            kind={proposal.kind}
            selectable={pending && proposal.items.length > 1}
            checked={selected.has(item.key)}
            onToggle={() =>
              setSelected((cur) => {
                const next = new Set(cur);
                if (next.has(item.key)) next.delete(item.key);
                else next.add(item.key);
                return next;
              })
            }
          />
        ))}
      </ul>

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
    </article>
  );
}

