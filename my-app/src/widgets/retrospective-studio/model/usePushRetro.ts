import { useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { JournalEntry } from "@/entities/entry/model/types";
import { integrationErrorMessageKey } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";

/** 회고를 GitHub push 저장소에 올린다. 연결과 저장소가 없거나 데모면 올릴 수 없다. */
export function usePushRetro(entry: JournalEntry) {
  const { t } = useTranslation();
  const { state, isDemo, updateEntry, pushRetrospective, pushNotification } = useArchiveApp();
  const canPush = !isDemo && state.github.status === "connected" && !!state.github.pushTargetRepositoryId;
  const [pushing, setPushing] = useState(false);
  const push = async () => {
    if (!canPush) return;
    setPushing(true);
    const r = await pushRetrospective(entry.retroType, entry.dateKey, entry.content);
    setPushing(false);
    if (r.ok) {
      updateEntry(entry.id, { synced: true });
      pushNotification("success", t("retro.editor.pushSuccess"), r.path, { category: "sync" });
    } else {
      const key = r.error ? integrationErrorMessageKey(r.error) : null;
      pushNotification("warning", t("retro.editor.pushFailed"), key ? t(key) : r.error ?? "", { category: "sync" });
    }
  };
  return { canPush, pushing, push };
}
