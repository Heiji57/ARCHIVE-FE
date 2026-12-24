/**
 * 회고 인터뷰(questions 이벤트·메시지의 interview) 모양 확인.
 * 하나라도 틀리면 null — 같은 질문이 글로도 오므로 화면은 글로만 보인다.
 */
import type {
  AiInterviewAnswers,
  AiInterviewQuestion,
  AiInterviewRetro,
  AiRetroInterview,
  AiRetroInterviewReply,
} from "../model/types";

/** 답 하나의 최대 길이(api.yaml AiRetroInterviewReply.answers). 이보다 긴 보기는 골라도 보낼 수 없어 뺀다. */
export const ANSWER_MAX = 1000;

const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isType = (v: unknown): v is "daily" | "weekly" => v === "daily" || v === "weekly";

function parseRetro(raw: unknown): AiInterviewRetro | null {
  const r = obj(raw);
  if (!r || !isDate(r.date) || !isType(r.type)) return null;
  if (r.mode !== "create" && r.mode !== "edit") return null;
  return { date: r.date, type: r.type, mode: r.mode };
}

function parseQuestion(raw: unknown): AiInterviewQuestion | null {
  const q = obj(raw);
  if (!q || typeof q.id !== "string" || !q.id || !isDate(q.date) || !isType(q.type)) return null;
  if (typeof q.question !== "string" || !q.question) return null;
  if (q.kind !== "text" && q.kind !== "choice" && q.kind !== "scale") return null;
  return {
    id: q.id,
    date: q.date,
    type: q.type,
    section: typeof q.section === "string" ? q.section : "",
    question: q.question,
    kind: q.kind,
    options: Array.isArray(q.options) ? q.options.filter((o): o is string => typeof o === "string" && o.length <= ANSWER_MAX) : [],
  };
}

export function parseInterview(raw: unknown): AiRetroInterview | null {
  const i = obj(raw);
  if (!i || typeof i.id !== "string" || !i.id) return null;
  if (!Array.isArray(i.retros) || !Array.isArray(i.questions) || i.questions.length === 0) return null;
  const retros = i.retros.map(parseRetro);
  const questions = i.questions.map(parseQuestion);
  if (retros.includes(null) || questions.includes(null)) return null;
  return {
    id: i.id,
    round: typeof i.round === "number" ? i.round : 1,
    retros: retros as AiInterviewRetro[],
    questions: questions as AiInterviewQuestion[],
  };
}

export function parseInterviewReply(raw: unknown): AiRetroInterviewReply | null {
  const r = obj(raw);
  if (!r || typeof r.id !== "string" || !r.id) return null;
  const answers: AiInterviewAnswers = {};
  for (const [k, v] of Object.entries(obj(r.answers) ?? {})) {
    if (typeof v === "string" || typeof v === "number") answers[k] = v;
  }
  return { id: r.id, answers, skip: r.skip === true };
}
