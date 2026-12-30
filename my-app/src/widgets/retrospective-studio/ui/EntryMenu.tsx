import { useState, type ReactNode } from "react";
import { Folder as FolderIcon, Plus, Search } from "lucide-react";
import type { JournalEntry } from "@/entities/entry/model/types";
import { useTranslation } from "@/shared/lib/i18n";
import { ICON_STROKE } from "@/shared/ui/icons";
import { useRetroStudio } from "../model/retroStudio";

/** ⋯ 메뉴: 폴더 옮기기(찾기 + 새 폴더), GitHub 저장. 일간 편집기와 리캡이 같이 쓴다. before 는 맨 위에 붙는 항목. */
export function EntryMenu({ entry, close, canPush, pushing, onPush, before }: { entry: JournalEntry; close: () => void; canPush: boolean; pushing: boolean; onPush: () => void; before?: ReactNode }) {
  const { t } = useTranslation();
  const s = useRetroStudio();
  const [q, setQ] = useState("");
  const opts: Array<{ id: string | null; name: string }> = [...s.folders.map((f) => ({ id: f.id as string | null, name: f.name })), { id: null, name: t("retro.cd.unfiled") }];
  const hits = opts.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()));
  const canCreate = q.trim() !== "" && !opts.some((o) => o.name === q.trim());
  const pick = (id: string | null) => {
    close();
    if (id !== entry.folderId) s.moveEntry(entry, id);
  };
  const create = async () => {
    const name = q.trim();
    close();
    const id = await s.createFolder(name);
    if (id) s.moveEntry(entry, id);
  };
  return (
    <>
      {before}
      {before ? <hr /> : null}
      <p className="rv-pop-h">{t("retro.ed.moveFolder")}</p>
      <label className="rv-fs">
        <Search size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
        <input
          value={q}
          placeholder={t("retro.ed.folderFind")}
          aria-label={t("retro.ed.folderFind")}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (hits[0]) pick(hits[0].id);
            else if (canCreate) void create();
          }}
        />
      </label>
      {hits.map((o) => (
        <button key={o.id ?? "none"} type="button" role="menuitemradio" aria-checked={(entry.folderId ?? null) === o.id} onClick={() => pick(o.id)}>
          <FolderIcon size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
          {o.name}
        </button>
      ))}
      {canCreate ? (
        <>
          <hr />
          <button type="button" role="menuitem" onClick={() => void create()}>
            <Plus size={13} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t("retro.ed.folderCreate", { name: q.trim() })}
          </button>
        </>
      ) : null}
      {canPush ? (
        <>
          <hr />
          <button type="button" role="menuitem" disabled={pushing} onClick={onPush}>
            {pushing ? t("retro.editor.pushing") : t("retro.ed.push")}
          </button>
        </>
      ) : null}
    </>
  );
}
