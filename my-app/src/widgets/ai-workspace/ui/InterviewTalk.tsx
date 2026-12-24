import { useId, type ReactNode } from "react";
import { useTodayKey } from "@/app/providers/useToday";
import type { AiInterviewQuestion, AiMessage, AiRetroInterview } from "@/entities/ai/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { SCALE, answerOf, groupQuestions, interviewStatus } from "../model/interview";
import { isSettled, talkRows } from "../model/interviewTalk";
import type { InterviewTalkApi } from "../model/useInterviewTalk";
import { PlainText } from "./PlainText";
import { useRetroLabel } from "./useRetroLabel";
import "./proposal.css";
import "./interview-talk.css";

/**
 * 회고 질문을 대화로 그린다(빗금이, AI 탭). 질문은 글, 답은 내 말풍선으로 쌓인다.
 * 글 답은 아래 입력칸에서 적고, 보기·점수는 질문 아래 버튼으로 고른다. 상태는 useInterviewTalk.
 * 질문·보기는 AI 가 쓴 글이라 PlainText 로만 그린다.
 */
export function InterviewTalk({
  interview,
  messages,
  busy,
  talk,
  bubble,
}: {
  interview: AiRetroInterview;
  messages: AiMessage[];
  busy: boolean;
  /** 지금 답할 수 있는 질문 묶음의 상태. 다른 묶음의 것이면 쓰지 않는다. */
  talk: InterviewTalkApi | null;
  /** 내 말풍선 클래스 — 놓이는 대화의 것과 같게. */
  bubble: string;
}) {
  const { t } = useTranslation();
  const label = useRetroLabel();
  const todayKey = useTodayKey();
  const uid = useId();
  const status = interviewStatus(messages, interview.id);
  const live = status.kind === "open" && talk?.interview.id === interview.id ? talk : null;
  const { silent } = groupQuestions(interview);

  const answerText = (q: AiInterviewQuestion, a: string | number | null | undefined) =>
    a === null || a === undefined ? t("ai.talk.skipped") : q.kind === "scale" ? t("ai.interview.scale", { n: a }) : String(a);

  const note =
    silent.length > 0 ? (
      <p className="tk-note">{t("ai.interview.silent", { dates: silent.map((r) => label.short(r.date)).join(", ") })}</p>
    ) : null;

  /** 질문들. 답한 것은 답까지, 지금 묻는 것은 굵게. */
  const rows = (questions: AiInterviewQuestion[], after: (q: AiInterviewQuestion) => ReactNode, now?: AiInterviewQuestion | null) =>
    talkRows(interview, questions, todayKey).map(({ question: q, retro }) => (
      <div key={q.id} className="tk-row">
        {retro ? (
          <p className="tk-of">
            {label.retro(retro.date, retro.type)}
            {retro.mode === "edit" ? ` · ${t("ai.interview.edit")}` : ""}
          </p>
        ) : null}
        <div id={`${uid}${q.id}`} className={q === now ? "tk-q now" : "tk-q"}>
          <PlainText text={q.question} />
        </div>
        {after(q)}
      </div>
    ));

  if (status.kind === "answered") {
    const { reply } = status;
    // 전부 건너뛰었으면 묻지 못한 질문까지 늘어놓지 않는다.
    if (reply.skip)
      return (
        <div className="tk">
          {rows(interview.questions.slice(0, 1), () => (
            <p className={bubble}>{t("ai.talk.skippedAll")}</p>
          ))}
        </div>
      );
    return (
      <div className="tk">
        {note}
        {rows(interview.questions, (q) => (
          <p className={bubble}>{answerText(q, reply.answers[q.id])}</p>
        ))}
      </div>
    );
  }
  if (!live)
    return (
      <div className="tk">
        {rows(interview.questions, () => null)}
        {status.kind === "passed" ? <p className="tk-note">{t("ai.interview.passed")}</p> : null}
      </div>
    );

  const { current, draft } = live;
  // 다시 답하는 질문은 맨 아래에서 새로 묻는다 — 뒤 질문의 답은 그 위에 그대로 남는다.
  const past = interview.questions.filter((q) => isSettled(q, draft[q.id]));
  const left = interview.questions.length - past.length;

  const pill = (value: string, aria?: string) => (
    <button key={value} type="button" className="tk-pill" disabled={busy} aria-label={aria} onClick={() => live.answer(value)}>
      <PlainText text={value} inline />
    </button>
  );
  const ask = (q: AiInterviewQuestion) => {
    if (q !== current) {
      const a = draft[q.id]?.skipped ? null : answerOf(q, draft[q.id] ?? {});
      return (
        <button type="button" className={`${bubble} tk-mine`} disabled={busy} title={t("ai.talk.redo")} onClick={() => live.redo(q)}>
          {answerText(q, a)}
          <span className="sr"> {t("ai.talk.redo")}</span>
        </button>
      );
    }
    return (
      <div className="tk-pick" role="group" aria-labelledby={`${uid}${q.id}`}>
        {q.kind === "choice" ? [...new Set(q.options)].map((o) => pill(o)) : null}
        {q.kind === "scale" ? SCALE.map((n) => pill(String(n), t("ai.interview.scale", { n }))) : null}
        <span className="tk-skips">
          <button type="button" className="tk-skip" disabled={busy} onClick={live.skip}>
            {t("ai.talk.skip")}
          </button>
          {left > 1 ? (
            <button type="button" className="tk-skip" disabled={busy} onClick={live.skipAll}>
              {t(past.length > 0 ? "ai.talk.skipRest" : "ai.interview.skipAll")}
            </button>
          ) : null}
        </span>
      </div>
    );
  };

  return (
    <div className="tk">
      {note}
      {rows(current ? [...past, current] : past, ask, current)}
      {!current && busy ? <p className="tk-note">{t("ai.thinking")}</p> : null}
      {live.error ? (
        <p className="pr-err" role="alert">
          {live.error}
        </p>
      ) : null}
      {!current && !busy ? (
        <div className="pr-foot">
          <button type="button" className="pr-b p" onClick={live.submit}>
            {t(live.error ? "ai.talk.retry" : "ai.interview.submit")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
