/**
 * AI 요약 만들기 제안을 적용한 뒤의 진행. 적용 응답은 "시작했다"일 뿐이라 SSE(GET /summaries/{id}/stream)로 기다린다.
 * 완료 알림은 서버가 보내므로 여기서는 토스트를 띄우지 않는다.
 */
import { useEffect, useRef, useState } from "react";
import { apiGetSummary, isApiError, streamSummary } from "@/shared/api";

/** late: 5분이 지나도 아직 만드는 중(실패가 아님). */
export type SummaryProgress = "making" | "done" | "failed" | "late";

/** 적용하고 이만큼은 스트림이 옛 상태를 줄 수 있다. */
export const FRESH_MS = 3000;
const MAX_RETRY = 3;
/** 오래 걸리면 이만큼마다 한 번만 본다. */
export const LATE_MS = 60_000;

export interface WatchDeps {
  stream: typeof streamSummary;
  /** 지금 상태. 요약이 없으면 null. */
  status: (id: string) => Promise<string | null>;
  now: () => number;
}

const realDeps: WatchDeps = {
  stream: streamSummary,
  status: (id) =>
    apiGetSummary(id)
      .then((s) => s.status)
      .catch((e: unknown) => {
        if (isApiError(e) && e.code === "RETRO_SUMMARY_NOT_FOUND") return null;
        throw e;
      }),
  now: () => Date.now(),
};

/**
 * 요약이 끝날 때까지 지켜본다. appliedAt 이 없으면(새로고침 뒤) GET 으로 지금 상태부터 본다.
 * 적용 직후 3초 안에 온 결과는 저장되기 전의 옛 상태일 수 있어 3초 뒤 GET 으로 다시 본다.
 * 돌려준 함수를 부르면 스트림과 타이머를 닫는다.
 */
export function watchSummary(
  id: string,
  appliedAt: number | null,
  onChange: (s: SummaryProgress | null) => void,
  deps: WatchDeps = realDeps,
): () => void {
  let stopped = false;
  let close: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retries = 0;
  let slow = false;

  const later = () => {
    if (stopped) return;
    timer = setTimeout(() => void check(), FRESH_MS);
  };
  /** 오래 걸린다고 알리고 드물게 다시 본다 — 끝나면 카드도 바뀌어야 한다. */
  const late = () => {
    if (stopped) return;
    slow = true;
    onChange("late");
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void check(true), LATE_MS);
  };
  const again = () => {
    // 연결이 자꾸 끊기면 계속 두드리지 않는다.
    if (stopped) return;
    if (slow || ++retries > MAX_RETRY) late();
    else later();
  };
  const settle = (s: SummaryProgress) => {
    if (stopped) return;
    if (appliedAt !== null && deps.now() - appliedAt < FRESH_MS) later();
    else onChange(s);
  };
  const open = () => {
    close?.();
    close = deps.stream(id, {
      onCompleted: () => settle("done"),
      onFailed: () => settle("failed"),
      onTimeout: () => void check(true),
      onError: again,
    });
  };
  const check = async (timedOut = false) => {
    let status: string | null;
    try {
      status = await deps.status(id);
    } catch {
      again();
      return;
    }
    if (stopped) return;
    if (status === "completed") onChange("done");
    else if (status === "failed") onChange("failed");
    else if (status === null) onChange(null);
    else if (timedOut) late();
    else {
      onChange("making");
      open();
    }
  };

  if (appliedAt === null) void check();
  else {
    onChange("making");
    open();
  }
  return () => {
    stopped = true;
    close?.();
    if (timer) clearTimeout(timer);
  };
}

/** 이 화면에서 방금 적용한 요약(id → 시각). 카드가 다시 그려져도 3초 규칙을 지키기 위해 카드 밖에 둔다. */
const recent = new Map<string, number>();
export const markSummaryApplied = (id: string) => void recent.set(id, Date.now());

/** 적용한 요약의 진행. id 가 없으면(적용 전) null. onDone 은 만드는 중이던 것이 끝났을 때만 한 번. */
export function useSummaryProgress(id: string | null, onSettled: (s: "done" | "failed") => void): SummaryProgress | null {
  const [state, setState] = useState<{ id: string; s: SummaryProgress | null } | null>(null);
  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  });
  useEffect(() => {
    if (!id) return;
    let making = false;
    return watchSummary(id, recent.get(id) ?? null, (s) => {
      setState({ id, s });
      if (s === "making" || s === "late") making = true;
      else if (making && (s === "done" || s === "failed")) {
        making = false;
        recent.delete(id);
        settledRef.current(s);
      }
    });
  }, [id]);
  return state && state.id === id ? state.s : null;
}
