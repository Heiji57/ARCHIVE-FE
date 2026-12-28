/**
 * AI 제안 카드의 공통 틀(제목·경고·고르기·적용·되돌리기·오류). 종류별 본문은 ui/proposal/.
 *  - 경고 창은 provenance.confirmRequired 로만 정한다. tainted 만이면 카드 안 한 줄 안내.
 *  - GitHub 보내기·태그 합치기·요약 다시 만들기는 외부 데이터와 상관없이 늘 확인한다. 이유가 겹쳐도 창은 하나.
 *  - confirmUntrusted: true 는 외부 데이터 경고가 있는 창에서 사용자가 확인했을 때만 보낸다
 *    (409 AI_PROPOSAL_CONFIRM_REQUIRED 도 창을 띄울 뿐 자동으로 다시 보내지 않는다).
 *  - 모르는 종류는 요약 글과 새로고침 안내만 — 적용 버튼을 두지 않는다.
 *  - AI 글은 제목·이름은 일반 텍스트, summary·본문은 기본 서식만(링크·이미지·HTML 은 글자로).
 */
import { useRef, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { AiProposal, AiProposalKind } from "@/entities/ai/model/types";
import {
  apiApplyAiProposal,
  apiDismissAiProposal,
  apiErrorMessageKey,
  apiUndoAiProposal,
  confirmRequiredDetail,
  isApiError,
  summaryRetryAfter,
} from "@/shared/api";
import { useTranslation, type TranslationKey } from "@/shared/lib/i18n";
import { ConfirmModal } from "@/shared/ui";
import { Pet, useSteadyState, type PetState } from "@/widgets/pet";
import { setAct, useAct } from "../model/actStore";
import {
  appliedItems,
  applyKey,
  confirmPlan,
  doneKey,
  isDangerKind,
  provenanceNotice,
  strOf,
  summaryRange,
  summaryTexts,
  type ConfirmPlan,
} from "../model/proposal";
import { slotItems } from "../model/slots";
import { createKeyedStore } from "../model/keyedStore";
import { useSummaryProgress } from "../model/summaryProgress";
import { useProposalPicks } from "../model/proposalPicks";
import { useProposalSync, type SyncNote } from "../model/useProposalSync";
import { BasicMarkdown } from "./BasicMarkdown";
import { PlainText } from "./PlainText";
import { SlotLines } from "./SlotLines";
import { SlotList } from "./SlotList";
import type { BodyProps } from "./proposal/parts";
import { FolderMoveBody, RetroDeleteBody, RetroDraftBody, RetroEditBody, RetroPushBody } from "./proposal/RetroBody";
import { SummaryBody } from "./proposal/SummaryBody";
import { TagDeleteBody, TagRenameBody } from "./proposal/TagBody";
import { TodoDeleteBody, TodoPlainBody, TodoUpdateBody } from "./proposal/TodoBody";
import "./proposal.css";

const SOURCE_KEY: Record<string, TranslationKey> = {
  google_invite: "ai.provenance.source.google_invite",
  github: "ai.provenance.source.github",
  ai_commit: "ai.provenance.source.ai_commit",
  ai_tainted: "ai.provenance.source.ai_tainted",
  ai_derived: "ai.provenance.source.ai_derived",
  notification: "ai.provenance.source.notification",
  history: "ai.provenance.source.history",
  unattended: "ai.provenance.source.unattended",
};

const QUIET = new Set<AiProposalKind>(["add", "move", "retro_draft", "retro_edit"]);

/**
 * 화면을 서버에 맞추는 중인 제안. 다 맞출 때까지 되돌리기를 막는다 — 늦게 끝난 맞추기가 되돌린 것을 덮지 않게.
 * 답이 끝나면 카드가 자리를 옮겨 새로 그려지므로 카드 밖에 둔다.
 */
const syncStore = createKeyedStore<true>();
async function untilSynced(id: string, work: Promise<SyncNote>): Promise<SyncNote> {
  syncStore.set(id, true);
  try {
    return await work;
  } finally {
    syncStore.set(id, null);
  }
}

export interface ProposalCardProps {
  proposal: AiProposal;
  onChange: (next: AiProposal) => void;
  /** 그사이 바뀐 제안(STALE)에서 새 대화를 시작한다. */
  onStartNew: () => void;
  /** 다 만든 요약을 연 뒤 회고 화면으로 옮긴다. */
  onShowRetros: () => void;
  /** card: 빗금이 옆자리 — 대화 속에 틀 없이. table: AI 탭. 보이는 것과 동작은 같다. */
  variant?: "card" | "table";
}

export function ProposalCard({ proposal, onChange, onStartNew, onShowRetros, variant = "card" }: ProposalCardProps) {
  const { t, locale } = useTranslation();
  const { reloadEntry, requestFocus } = useArchiveApp();
  const sync = useProposalSync();
  const rootRef = useRef<HTMLElement>(null);
  const { selected, toggle } = useProposalPicks(proposal);
  const [sending, setSending] = useState(false);
  const syncing = syncStore.useValue(proposal.id) ?? false;
  const busy = sending || syncing;
  const act = useAct(proposal.id);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [note, setNote] = useState<SyncNote>(null);
  /** 경고 창 — 서버가 준 출처(409 details)가 있으면 그것을 보여 준다. */
  const [confirm, setConfirm] = useState<{ plan: ConfirmPlan; sources: string[]; flagged: number } | null>(null);

  const p = proposal.provenance;
  const { kind, status } = proposal;
  const pending = status === "pending";
  const multi = pending && kind !== null && proposal.items.length > 1;
  const chosen = proposal.items.filter((i) => selected.has(i.key));
  const compact = variant === "card";
  const notice = provenanceNotice(proposal);
  const applyLabel = applyKey(proposal, chosen);
  const doneLabel = doneKey(proposal);

  const summaryId =
    kind === "summary_generate" && status === "applied"
      ? (Object.values(proposal.applied ?? {}).find((a) => a.summaryId)?.summaryId ?? null)
      : null;
  const progress = useSummaryProgress(summaryId, () => {
    if (summaryId) void sync.afterSummary(summaryId);
  });

  const errorText = (e: unknown) => {
    if (!isApiError(e)) return t("auth.error.network");
    const key = apiErrorMessageKey(e.code);
    if (!key) return t("error.INTERNAL_ERROR");
    const wait = summaryRetryAfter(e);
    if (wait === null) return t(key);
    const when = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
      new Date(Date.now() + wait * 1000),
    );
    return `${t(key)} ${t("ai.summary.retryAt", { when })}`;
  };

  /**
   * 요청 하나를 보내는 동안의 공통 처리. 누른 버튼이 사라져도 키보드 위치를 카드에 남긴다.
   * doing 을 주면 캐릭터가 그 일을 하고, fn 이 false 를 돌려주거나 실패하면 도리도리한다.
   */
  const run = async (fn: () => Promise<boolean | void>, doing?: "act" | "undo") => {
    setSending(true);
    if (doing) setAct(proposal.id, doing);
    setError(null);
    setStale(false);
    setNote(null);
    const inside = rootRef.current?.contains(document.activeElement) || document.activeElement === document.body;
    try {
      const ok = await fn();
      if (doing) setAct(proposal.id, ok === false ? "fail" : "done");
      // 기다리는 사이 다른 곳(입력칸)으로 옮겼으면 뺏지 않는다.
      const at = document.activeElement;
      if (inside && (at === document.body || rootRef.current?.contains(at))) rootRef.current?.focus({ preventScroll: true });
    } catch (e) {
      const detail = isApiError(e) ? confirmRequiredDetail(e) : null;
      const plan = detail ? confirmPlan(proposal, chosen, true) : null;
      // 확인 창을 띄우는 것은 실패가 아니다.
      if (doing) setAct(proposal.id, detail && plan ? null : "fail");
      if (detail && plan)
        setConfirm({ plan, sources: detail.sources.length > 0 ? detail.sources : p.sources, flagged: detail.flagged });
      else if (isApiError(e) && e.code === "AI_PROPOSAL_STALE") setStale(true);
      else setError(errorText(e));
    } finally {
      setSending(false);
    }
  };

  const apply = (confirmUntrusted: boolean) =>
    run(async () => {
      if (!(await sync.settle(proposal, chosen))) {
        setError(t("ai.proposal.unsaved"));
        return false;
      }
      const next = await apiApplyAiProposal(proposal.id, {
        itemKeys: chosen.length === proposal.items.length ? undefined : chosen.map((i) => i.key),
        confirmUntrusted,
      });
      // 요약은 적용한 시각을 먼저 적어 둬야 카드가 진행을 바르게 읽는다 — 화면 맞추기를 먼저 시작한다.
      const synced = untilSynced(proposal.id, sync.afterApply(next));
      onChange(next);
      setNote(await synced);
    }, "act");

  const onApplyClick = () => {
    const plan = confirmPlan(proposal, chosen);
    if (plan) setConfirm({ plan, sources: p.sources, flagged: p.flagged });
    else void apply(false);
  };

  const undo = () =>
    run(async () => {
      if (!(await sync.settle(proposal, appliedItems(proposal)))) {
        setError(t("ai.proposal.unsaved"));
        return false;
      }
      const res = await apiUndoAiProposal(proposal.id);
      setSkipped(res.skipped);
      onChange(res.proposal);
      setNote(await untilSynced(proposal.id, sync.afterUndo(proposal, res.skipped)));
    }, "undo");

  const dismiss = () => run(async () => onChange(await apiDismissAiProposal(proposal.id)));

  /** 저장하거나 고친 회고. 빗금이는 다른 화면에서 쓰므로 바로 열어 볼 수 있게 한다. */
  const retroId =
    compact && status === "applied" && (kind === "retro_draft" || kind === "retro_edit")
      ? (appliedItems(proposal).map((i) => proposal.applied?.[i.key]?.entryId ?? i.entryId).find(Boolean) ?? null)
      : null;
  const openRetro = async () => {
    if (!retroId) return;
    await reloadEntry(retroId);
    requestFocus({ kind: "entry", entryId: retroId });
    onShowRetros();
  };

  const openSummary = async () => {
    if (!summaryId) return;
    await reloadEntry(summaryId, { summary: true });
    requestFocus({ kind: "entry", entryId: summaryId });
    onShowRetros();
  };

  /** 출처 문구. 경고 여부는 여기서 판단하지 않는다. unattended 는 별도 boolean 이라 끝에 붙인다. */
  const describeSources = (sources: string[]) => {
    const all = p.unattended && !sources.includes("unattended") ? [...sources, "unattended"] : sources;
    return all.length > 0
      ? t("ai.provenance.sources", { sources: all.map((s) => (SOURCE_KEY[s] ? t(SOURCE_KEY[s]) : s)).join(", ") })
      : t("ai.provenance.sourcesUnknown");
  };

  // ─── 제목·본문 ──────────────────────────────────────────────────────────────

  const title = () => {
    if (kind !== "summary_generate") return t(`ai.proposal.kind.${kind ?? "unknown"}`);
    const s = summaryTexts(proposal);
    const after = proposal.items[0]?.after;
    const from = strOf(after, "from");
    const to = strOf(after, "to");
    if (!from || !to) return t("ai.proposal.kind.summary_generate");
    return t(s.title, { range: summaryRange(s.type, from, to, locale), type: t(`ai.summary.type.${s.type}`) });
  };

  const bodyProps: BodyProps = { proposal, selected, toggleable: multi, busy, onToggle: toggle, compact };
  const body = () => {
    switch (kind) {
      case null:
        return <p className="pr-note">{t("ai.proposal.unknown")}</p>;
      case "add":
      case "move": {
        if (slotItems(proposal).length < proposal.items.length) return <TodoPlainBody {...bodyProps} />;
        const google = pending && proposal.items.some((i) => i.effects.includes("google_calendar"));
        return (
          <>
            {compact ? <SlotLines {...bodyProps} /> : <SlotList {...bodyProps} />}
            {google ? <p className="pr-meta">{t("ai.proposal.google.update")}</p> : null}
          </>
        );
      }
      case "todo_update":
        return <TodoUpdateBody {...bodyProps} />;
      case "todo_delete":
        return <TodoDeleteBody {...bodyProps} />;
      case "retro_draft":
        return <RetroDraftBody {...bodyProps} />;
      case "retro_edit":
        return <RetroEditBody {...bodyProps} />;
      case "retro_delete":
        return <RetroDeleteBody {...bodyProps} />;
      case "retro_push":
        return <RetroPushBody {...bodyProps} />;
      case "folder_move":
        return <FolderMoveBody {...bodyProps} />;
      case "tag_rename":
        return <TagRenameBody {...bodyProps} />;
      case "tag_delete":
        return <TagDeleteBody {...bodyProps} />;
      case "summary_generate":
        return <SummaryBody proposal={proposal} progress={progress} onOpen={() => void openSummary()} />;
    }
  };

  // ─── 아래 줄 ────────────────────────────────────────────────────────────────

  const applied = appliedItems(proposal);
  const undoable = status === "applied" && proposal.undoable;
  const resultText = () => {
    if (status === "dismissed") return t("ai.proposal.dismissed");
    if (status === "undone") return t("ai.proposal.undone");
    // 요약은 진행 문구가 결과를 대신한다. 되돌릴 수 없다는 안내는 적용 전 확인 창에서 이미 했다.
    if (!doneLabel) return kind === null ? t("ai.proposal.status.applied") : "";
    const tail = !undoable ? t("ai.proposal.notUndoable") : applied.some((i) => !i.undoable) ? t("ai.proposal.partUndoable") : "";
    return `${t(doneLabel, { n: applied.length })} ${tail}`.trim();
  };
  const result = pending ? "" : resultText();
  const skippedNames = proposal.items.filter((i) => skipped.includes(i.key)).map((i) => i.title);

  /** AI 탭: 적용하거나 되돌리는 동안 버튼 옆에 캐릭터가 나온다. 옆자리 패널은 머리줄 캐릭터가 대신한다. */
  const worker = !compact && act ? <CardWorker state={act} /> : null;

  /** 대화 안에서 내용만 봐도 무엇인지 아는 제안은 제목을 따로 쓰지 않는다. */
  const quiet = compact && kind !== null && QUIET.has(kind);

  return (
    <article
      ref={rootRef}
      tabIndex={-1}
      className={compact ? "pr" : "ag-res pr"}
      aria-label={quiet ? title() : undefined}
      data-compact={compact || undefined}
      data-kind={kind ?? "unknown"}
    >
      <header className="pr-h" hidden={quiet && !p.unattended}>
        {quiet ? null : <h3>{title()}</h3>}
        {p.unattended ? <span className="pr-badge">{t("ai.provenance.unattended")}</span> : null}
      </header>
      {proposal.summary ? <BasicMarkdown text={proposal.summary} className="pr-sum" /> : null}

      {pending && notice === "confirm" ? (
        <div className="pr-alert" role="note">
          <p>{t("ai.provenance.tainted")}</p>
          <p className="pr-meta">{describeSources(p.sources)}</p>
        </div>
      ) : null}
      {pending && notice === "note" ? <p className="pr-note">{t("ai.provenance.note")}</p> : null}
      {pending && p.flagged > 0 ? <p className="pr-meta">{t("ai.provenance.flagged", { n: p.flagged })}</p> : null}

      {body()}

      {pending && applyLabel ? (
        <div className="pr-foot">
          {worker}
          <button type="button" className="pr-b" disabled={busy} onClick={() => void dismiss()}>
            {t("ai.act.dismiss")}
          </button>
          <button
            type="button"
            className={isDangerKind(kind) ? "pr-b d" : "pr-b p"}
            disabled={busy || chosen.length === 0}
            onClick={onApplyClick}
          >
            {t(applyLabel, { n: chosen.length })}
          </button>
        </div>
      ) : null}
      {!pending && (result || undoable) ? (
        <div className="pr-foot">
          <p className="pr-msg" role="status">
            {result}
          </p>
          {worker}
          {undoable ? (
            <button type="button" className="pr-b" disabled={busy} onClick={() => void undo()}>
              {t("ai.act.undo")}
            </button>
          ) : null}
          {retroId ? (
            <button type="button" className="pr-b" disabled={busy} onClick={() => void openRetro()}>
              {t("ai.proposal.openRetro")}
            </button>
          ) : null}
        </div>
      ) : null}

      {skippedNames.length > 0 ? (
        <div className="pr-note" role="status">
          <PlainText text={t("ai.proposal.skippedNames", { names: skippedNames.join(", ") })} />
          {t(kind === "retro_delete" ? "ai.proposal.skippedReason.retro_delete" : "ai.proposal.skippedReason.edited")}
        </div>
      ) : null}
      {note ? (
        <p className="pr-note" role="status">
          {t(note === "kept" ? "ai.proposal.keptEdits" : "ai.proposal.lostEdits")}
        </p>
      ) : null}
      {stale ? (
        <div className="pr-foot" role="alert">
          <p className="pr-msg pr-err">{t("error.AI_PROPOSAL_STALE")}</p>
          <button type="button" className="pr-b" onClick={onStartNew}>
            {t("ai.newConversation")}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="pr-err" role="alert">
          {error}
        </p>
      ) : null}

      {confirm ? (
        <ApplyConfirm
          {...confirm}
          applyLabel={applyLabel ? t(applyLabel, { n: chosen.length }) : ""}
          sourceText={describeSources(confirm.sources)}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            // 외부 데이터 경고를 보고 확인했을 때만 true.
            void apply(confirm.plan.untrusted);
          }}
        />
      ) : null}
    </article>
  );
}

function CardWorker({ state }: { state: PetState }) {
  return <Pet size={36} state={useSteadyState(state)} aria-hidden />;
}

/** 적용 전 확인 창. 물을 이유가 여럿이면 한 창에 모은다. */
function ApplyConfirm({
  plan,
  flagged,
  sourceText,
  applyLabel,
  onConfirm,
  onCancel,
}: {
  plan: ConfirmPlan;
  flagged: number;
  sourceText: string;
  applyLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const own = plan.push || plan.merge || plan.regenerate;
  return (
    <ConfirmModal
      open
      tone={plan.regenerate || plan.merge ? "danger" : "default"}
      title={t(
        plan.push
          ? "ai.confirm.title.retro_push"
          : plan.merge
            ? "ai.confirm.title.tag_merge"
            : plan.regenerate
              ? "ai.confirm.title.summary"
              : "ai.confirm.title",
      )}
      message={
        <div className="pr-confirm">
          {plan.push ? (
            <>
              <p>
                <PlainText text={plan.push.repository} inline />
                {plan.push.private !== null ? ` · ${t(plan.push.private ? "ai.proposal.push.private" : "ai.proposal.push.public")}` : ""}
              </p>
              {plan.push.private === false ? <strong>{t("ai.proposal.push.publicWarn")}</strong> : null}
              <p>{t("ai.proposal.push.noUndo")}</p>
            </>
          ) : null}
          {plan.merge ? <p>{t("ai.proposal.tag.merge")}</p> : null}
          {plan.regenerate ? (
            <>
              <p>{t("ai.confirm.summary.lost")}</p>
              {plan.regenerate.edited ? <strong>{t("ai.confirm.summary.edited")}</strong> : null}
            </>
          ) : null}
          {plan.untrusted ? (
            <div className={own ? "pr-confirm-ext" : "pr-confirm"}>
              <p>{t("ai.provenance.tainted")}</p>
              <p>{sourceText}</p>
              {flagged > 0 ? <p>{t("ai.provenance.flagged", { n: flagged })}</p> : null}
              {own ? null : <p>{t("ai.confirm.message")}</p>}
            </div>
          ) : null}
        </div>
      }
      confirmLabel={own ? applyLabel : t("ai.confirm.apply")}
      cancelLabel={t("common.cancel")}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
