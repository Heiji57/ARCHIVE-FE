import { useEffect, useRef, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { JournalEntry } from "@/entities/entry/model/types";
import { addDays, fromDateKey, toDateKey } from "@/shared/lib/date";
import { useLatestRef } from "@/shared/lib/useLatestRef";
import { useRetroStudio } from "../retroStudio";
import { AUTO_DAYS, latestSeen, pickAutoRecap } from "./seenRecaps";

const KINDS = ["weekly", "monthly", "yearly"] as const;

/**
 * 회고를 켰을 때 아직 확인하지 않은 회고 하나를 연다. 들어올 때 한 번만 고르고,
 * 이미 다른 회고를 열었으면(주소, 검색, 고르는 사이에 누름) 그만둔다.
 * 돌려주는 값: 이번 방문에 저절로 띄울 것이 없다고 정해졌는지(그때만 자동 정리를 물어본다).
 */
export function useAutoRecap(): boolean {
  const { state, settingsReady, focusTarget, loadEntriesPage } = useArchiveApp();
  const s = useRetroStudio();
  const [none, setNone] = useState(false);
  const done = useRef(false);
  const now = useLatestRef({ entries: state.entries, ui: state.settings.uiPreferences, busy: s.area !== "retro" || s.params.view === "editor" || focusTarget !== null, open: s.openEntry, today: s.today, load: loadEntriesPage });
  const inList = s.area === "retro";
  // 읽는 사이에 다른 화면으로 갔으면 열지 않는다.
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  useEffect(() => {
    if (done.current || !inList) return;
    if (now.current.busy) {
      done.current = true;
      return;
    }
    if (!settingsReady) return;
    done.current = true;
    const { today, load } = now.current;
    // 서버는 요약을 "기간이 겹치는지"로 거르므로, 끝난 날이 들어오게만 읽으면 된다.
    const from = toDateKey(addDays(fromDateKey(today), -AUTO_DAYS));
    const read = async (): Promise<JournalEntry[]> => {
      const pages = await Promise.all(KINDS.map((retroType) => load({ retroType, page: 1, size: 5, from, to: today })));
      return pages.some((p) => p === null) ? now.current.entries : pages.flatMap((p) => p?.items ?? []);
    };
    Promise.all([read(), latestSeen(now.current.ui)])
      .then(([entries, seen]) => {
        if (!here.current || now.current.busy) return;
        const hit = pickAutoRecap(entries, seen, today);
        if (hit) now.current.open(hit.id);
        else setNone(true);
      })
      // 못 읽었으면 조용히 넘어간다. 목록이 같은 오류를 이미 알린다.
      .catch(() => {});
  }, [inList, settingsReady, s.params.view, focusTarget, now]);

  return none;
}
