import { useArchiveApp } from "@/app/providers/useArchiveApp";
import type { AiProposal, AiProposalItem } from "@/entities/ai/model/types";
import { RETRO_LIST_STALE_EVENT, emitAppEvent } from "@/shared/lib/appEvents";
import { useUserColors } from "@/shared/lib/userColors";
import { affectedRetros, affectedTodos, appliedItems, settleIds, strOf } from "./proposal";
import { markSummaryApplied } from "./summaryProgress";

/** 화면에 쓰던 글을 어떻게 했는지 — 카드에 한 줄로 알린다. */
export type SyncNote = "kept" | "lost" | null;

/** 제안을 적용·되돌린 뒤 화면 상태를 서버에 맞추는 일. 종류마다 다시 읽을 것이 다르다. */
export function useProposalSync() {
  const app = useArchiveApp();
  const colors = useUserColors();

  const retros = async (items: AiProposalItem[]): Promise<SyncNote> => {
    const kept = await app.refreshEntries(affectedRetros(items));
    emitAppEvent(RETRO_LIST_STALE_EVENT, "all");
    return kept.length > 0 ? "kept" : null;
  };
  const moveTo = async (items: AiProposalItem[], side: "before" | "after") => {
    // 새로 만든 폴더의 id 는 제안에 없다. 회고는 다시 읽으면 알지만 요약 응답에는 폴더가 없어, 이름이 하나뿐일 때 이름으로 찾는다.
    const isNew = (i: AiProposalItem) => side === "after" && !strOf(i.after, "folder_id");
    const isSummary = (id: string) => !!app.state.entries.find((e) => e.id === id)?.isSummary;
    const folders = items.some((i) => isNew(i) && i.entryId && isSummary(i.entryId))
      ? await app.loadAllFolders().catch(() => null)
      : null;
    await Promise.all(
      items.map((i) => {
        if (!i.entryId) return null;
        const folderId = strOf(i[side], "folder_id");
        if (isNew(i)) {
          if (!isSummary(i.entryId)) return app.reloadEntry(i.entryId);
          const same = (folders ?? []).filter((f) => f.name === strOf(i.after, "folder_name"));
          const top = same.filter((f) => f.parentFolderId === null); // 하위 폴더에 같은 이름이 있을 수 있다
          const made = top.length === 1 ? top[0] : same.length === 1 ? same[0] : null;
          if (made) app.patchEntriesLocal([i.entryId], { folderId: made.id });
          return null;
        }
        app.patchEntriesLocal([i.entryId], { folderId });
        return null;
      }),
    );
    emitAppEvent(RETRO_LIST_STALE_EVENT, "all");
  };

  return {
    /**
     * 적용·되돌리기 전에 그 대상에 대기 중인 자동 저장을 먼저 보낸다. 화면에서 고친 글이 있으면 서버가 "그사이 바뀜"으로
     * 막아 주므로 글을 잃지 않는다. 저장에 실패하면 false — 적용하지도 되돌리지도 않는다.
     */
    settle: (p: AiProposal, items: AiProposalItem[]): Promise<boolean> => {
      const tags = p.kind === "tag_rename" || p.kind === "tag_delete";
      const names = new Set(tags ? items.flatMap((i) => [strOf(i.before, "name"), strOf(i.after, "name")]) : []);
      const ids = settleIds(p, items);
      const tagged = tags ? app.state.todos.filter((x) => x.tags.some((g) => names.has(g))).map((x) => x.id) : [];
      return app.settleEdits({ todoIds: [...ids.todoIds, ...tagged], entryIds: ids.entryIds });
    },

    afterApply: async (p: AiProposal): Promise<SyncNote> => {
      const items = appliedItems(p);
      switch (p.kind) {
        case "add":
        case "move":
        case "todo_update":
        case "todo_delete":
          await app.refreshTodos(affectedTodos(items));
          return null;
        case "retro_draft":
        case "retro_edit":
          return retros(items);
        case "retro_delete": {
          const lost = app.dropEntries(items.flatMap((i) => (i.entryId ? [i.entryId] : [])));
          await retros(items);
          return lost ? "lost" : null;
        }
        case "tag_rename":
        case "tag_delete":
          for (const i of items) {
            const from = strOf(i.before, "name");
            const to = strOf(i.after, "name");
            if (from && (to || p.kind === "tag_delete")) app.applyTagChange(from, to);
          }
          colors.refresh();
          return null;
        case "folder_move":
          await moveTo(items, "after");
          return null;
        case "retro_push":
          await Promise.all(items.map((i) => (i.entryId ? app.reloadEntry(i.entryId) : null)));
          return null;
        case "summary_generate": {
          const id = Object.values(p.applied ?? {}).find((a) => a.summaryId)?.summaryId;
          if (id) {
            markSummaryApplied(id);
            // 만드는 동안 옛 글을 고치지 못하게 한다(편집기가 "만드는 중"을 보인다).
            app.patchEntriesLocal([id], { status: "in_progress" });
          }
          return null;
        }
        default:
          return null;
      }
    },

    /** skipped = 되돌리지 않은 항목 key. */
    afterUndo: async (p: AiProposal, skipped: string[]): Promise<SyncNote> => {
      const items = appliedItems(p);
      const undone = items.filter((i) => i.undoable && !skipped.includes(i.key));
      switch (p.kind) {
        case "add":
        case "move":
        case "todo_update":
        case "todo_delete":
          await app.refreshTodos(affectedTodos(items));
          return null;
        case "retro_draft":
        case "retro_edit":
        case "retro_delete":
          return retros(items);
        case "tag_rename":
          for (const i of [...undone].reverse()) {
            const from = strOf(i.before, "name");
            const to = strOf(i.after, "name");
            if (from && to) app.applyTagChange(to, from);
          }
          colors.refresh();
          return null;
        case "tag_delete":
          // 어느 할 일에 붙어 있었는지 모른다 — 서버에서 다시 읽는다.
          colors.refresh();
          await app.refreshAllTodos();
          return null;
        case "folder_move":
          await moveTo(undone, "before");
          return null;
        default:
          return null;
      }
    },

    /** 요약이 끝났다 — 새 글을 읽고 목록을 새로 고친다. */
    afterSummary: async (id: string) => {
      await app.reloadEntry(id, { summary: true });
      emitAppEvent(RETRO_LIST_STALE_EVENT, "all");
    },
  };
}
