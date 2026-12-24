import { useSyncExternalStore } from "react";

/**
 * 화면 밖(메모리)에 id 별로 두는 값. 메시지를 다시 읽거나 자리를 옮겨 카드가 새로 그려져도 남고,
 * 빗금이와 AI 탭이 같은 값을 본다. 새로고침하면 사라진다.
 */
export function createKeyedStore<T>() {
  let all: Record<string, T> = {};
  const listeners = new Set<() => void>();
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };
  const set = (id: string, next: T | null): void => {
    const rest = { ...all };
    if (next === null) delete rest[id];
    else rest[id] = next;
    all = rest;
    for (const fn of listeners) fn();
  };
  const useValue = (id: string): T | undefined => useSyncExternalStore(subscribe, () => all[id]);
  return { set, useValue };
}
