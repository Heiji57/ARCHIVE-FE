/** 앱 전역 debounce 기준값 (ms). 마지막 입력 후 이 시간이 지나면 API 전송. */
export const COALESCE_MS = 1500;

/**
 * 변경이 잦은 서버 쓰기(PATCH/PUT)를 키 단위로 모아 보내는 디바운스 코얼레싱 큐.
 *
 * 동작:
 *  - enqueue(key, patch): 같은 key 의 patch 를 머지(기본 shallow)하고 타이머를 리셋.
 *  - idle(delayMs) 경과 시 머지된 patch 를 send 로 1회 전송.
 *  - in-flight 중복 제거: 같은 key 전송이 진행 중이면, 그 사이 쌓인 patch 를
 *    완료 후 한 번 더 전송(최종 상태 보장).
 *  - flush/flushAll: 페이지 이탈·탭 숨김 시 즉시 전송해 유실 창을 최소화.
 *
 * UI 는 호출부에서 즉시 낙관적 업데이트하므로 이 큐는 "서버 전송"만 담당한다.
 */
export interface CoalescingQueue<P extends object> {
  enqueue(key: string, patch: P): void;
  /** 특정 key 의 대기 중 patch 를 즉시 전송. */
  flush(key: string): void;
  /** 모든 key 의 대기 중 patch 를 즉시 전송. */
  flushAll(): void;
  /** 특정 key 의 대기 중 patch 를 전송하지 않고 폐기. */
  cancel(key: string): void;
  /** key 에 아직 보내지 않았거나 보내는 중인 변경이 있는지. */
  isPending(key: string): boolean;
  /** isPending 이거나, 저장에 실패해 서버에 없는 변경이 남아 있는지 — 서버 값으로 덮으면 안 된다. */
  hasUnsaved(key: string): boolean;
  /**
   * 서버 값을 읽기 시작할 때 mark() 를 받아 두고, 읽은 뒤 changedSince 로 그사이 고쳤거나 저장이 끝났는지 본다.
   * 그랬다면 읽은 값이 화면의 글보다 옛것일 수 있다(저장이 이미 끝났으면 hasUnsaved 로는 알 수 없다).
   */
  mark(): number;
  changedSince(key: string, mark: number): boolean;
  /** 저장하지 않은 변경이 있거나 mark 뒤에 바뀐(고침·저장·취소) 모든 key. 지금 화면에 없는 것도 담는다. */
  heldSince(mark: number): string[];
  /** 서버가 id 를 바꿔 준 항목처럼, 큐 밖에서 새로워진 key 를 알린다. */
  touch(key: string): void;
  /** key 에 아직 보내지 않은(누적 중인) patch. 없으면 null. */
  peek(key: string): P | null;
  /**
   * 대기 중인 변경(앞서 저장에 실패한 것 포함)을 바로 보내고 전송이 모두 끝나기를 기다린다. 하나라도 실패하면 false.
   * 서버가 같은 항목을 바꾸기 전에(AI 제안 적용) 화면에서 고친 것을 먼저 저장해 두는 용도.
   */
  settle(key: string): Promise<boolean>;
}

interface Entry<P> {
  patch: P;
  timer: number | null;
  inflight: boolean;
  /** in-flight 동안 새 patch 가 쌓였는지. */
  dirty: boolean;
  /** settle 로 기다리는 쪽. 모두 끝나면 성공 여부를 알린다. */
  waiters: Array<(ok: boolean) => void>;
  /** 지금 보내고 있는 patch. */
  sending: P | null;
}

export function createCoalescingQueue<P extends object>(opts: {
  delayMs: number;
  send: (key: string, merged: P) => Promise<unknown>;
  /** patch 병합 (기본: shallow Object.assign). */
  merge?: (prev: P, next: P) => P;
  onError?: (key: string, err: unknown) => void;
}): CoalescingQueue<P> {
  const { delayMs, send, onError } = opts;
  // 기본 병합: undefined 값은 "미변경"으로 보고 이전 값을 덮어쓰지 않는다.
  const defaultMerge = (prev: P, next: P): P => {
    const out = { ...(prev as object) } as Record<string, unknown>;
    for (const [k, v] of Object.entries(next)) {
      if (v !== undefined) out[k] = v;
    }
    return out as P;
  };
  const merge = opts.merge ?? defaultMerge;
  const entries = new Map<string, Entry<P>>();
  /** 저장에 실패해 서버에 없는 변경. 저절로 다시 보내지 않고 settle 때만 다시 보낸다. */
  const unsaved = new Map<string, P>();
  /** 고치거나 저장이 끝난 순서. */
  const touched = new Map<string, number>();
  let clock = 0;
  const touch = (key: string) => void touched.set(key, ++clock);
  const without = (patch: P, covered: object) =>
    Object.fromEntries(Object.entries(patch).filter(([k]) => !(k in covered))) as P;
  /** 새 값이 저장되면 같은 필드의 옛 실패는 잊는다. */
  const saved = (key: string, payload: P) => {
    const left = unsaved.get(key);
    if (!left) return;
    const rest = without(left, payload);
    if (Object.keys(rest).length > 0) unsaved.set(key, rest);
    else unsaved.delete(key);
  };

  const newEntry = (): Entry<P> => ({ patch: {} as P, timer: null, inflight: false, dirty: false, waiters: [], sending: null });

  const clearTimer = (e: Entry<P>) => {
    if (e.timer !== null) {
      window.clearTimeout(e.timer);
      e.timer = null;
    }
  };

  const dispatchSend = (key: string) => {
    const e = entries.get(key);
    if (!e) return;
    clearTimer(e);
    if (e.inflight) {
      // 이미 전송 중 — 완료 콜백이 dirty 를 보고 재전송한다.
      e.dirty = true;
      return;
    }
    const payload = e.patch;
    e.inflight = true;
    e.sending = payload;
    e.dirty = false;
    e.patch = {} as P; // 다음 사이클을 위해 누적 초기화
    void send(key, payload)
      .then(() => saved(key, payload))
      .catch((err) => {
        // 보내는 중에 cancel 한 것은 버린 값이다 — 남겨 두면 다음 settle 때 되살아난다.
        if (e.sending === payload) {
          const left = unsaved.get(key);
          unsaved.set(key, left ? merge(left, payload) : payload);
        }
        onError?.(key, err);
      })
      .finally(() => {
        touch(key);
        const cur = entries.get(key);
        if (!cur) return;
        cur.inflight = false;
        cur.sending = null;
        if (cur.dirty) {
          // 전송 중 쌓인 변경을 한 번 더 보낸다.
          dispatchSend(key);
        } else if (cur.timer === null) {
          entries.delete(key);
          for (const done of cur.waiters) done(!unsaved.has(key));
        }
      });
  };

  return {
    enqueue(key, patch) {
      touch(key);
      let e = entries.get(key);
      if (!e) {
        e = newEntry();
        entries.set(key, e);
      }
      e.patch = merge(e.patch, patch);
      if (e.inflight) {
        e.dirty = true;
        return;
      }
      clearTimer(e);
      e.timer = window.setTimeout(() => dispatchSend(key), delayMs);
    },
    flush(key) {
      const e = entries.get(key);
      if (e && (e.timer !== null || e.dirty)) dispatchSend(key);
    },
    flushAll() {
      for (const key of [...entries.keys()]) {
        const e = entries.get(key);
        if (e && (e.timer !== null || e.dirty)) dispatchSend(key);
      }
    },
    isPending(key) {
      const e = entries.get(key);
      return !!e && (e.inflight || e.timer !== null || e.dirty);
    },
    hasUnsaved(key) {
      return unsaved.has(key) || this.isPending(key);
    },
    mark: () => clock,
    touch,
    heldSince(mark) {
      const keys = new Set([...entries.keys(), ...unsaved.keys()]);
      for (const [key, at] of touched) if (at > mark) keys.add(key);
      return [...keys];
    },
    changedSince: (key, mark) => (touched.get(key) ?? 0) > mark,
    peek(key) {
      const e = entries.get(key);
      return e && Object.keys(e.patch).length > 0 ? e.patch : null;
    },
    settle(key) {
      let e = entries.get(key);
      const lost = unsaved.get(key);
      // 같은 필드의 새 값을 보내는 중이면 옛 값은 다시 보내지 않는다.
      const rest = lost && without(lost, e?.sending ?? {});
      const left = rest && Object.keys(rest).length > 0 ? rest : null;
      if (!e) {
        if (!left) return Promise.resolve(true);
        e = newEntry();
        entries.set(key, e);
      }
      const cur = e;
      if (left) cur.patch = merge(left, cur.patch);
      return new Promise((resolve) => {
        cur.waiters.push(resolve);
        if (left || cur.timer !== null) dispatchSend(key);
      });
    },
    cancel(key) {
      touch(key); // 지운 항목을 그 전에 읽은 응답이 되살리지 않게
      unsaved.delete(key);
      const e = entries.get(key);
      if (!e) return;
      clearTimer(e);
      if (!e.inflight) {
        entries.delete(key);
        for (const done of e.waiters) done(true);
      } else {
        e.patch = {} as P;
        e.dirty = false;
        e.sending = null;
      }
    },
  };
}
