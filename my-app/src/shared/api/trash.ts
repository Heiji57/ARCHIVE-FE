/**
 * 휴지통 API — GET /trash, POST /trash/{kind}/{id}/restore, DELETE /trash/{kind}/{id}, DELETE /trash.
 * 할 일·회고 삭제는 휴지통으로 가고 30일 뒤 자동 삭제된다.
 * 에러: TRASH_ITEM_NOT_FOUND, TRASH_KIND_INVALID, (되살리기) JOURNAL_ENTRY_ALREADY_EXISTS.
 */
import { request } from "./client";
import type { components } from "./schema";

type TrashListResponse = components["schemas"]["TrashListResponse"];

export type TrashKind = "todo" | "entry";

export interface TrashItem {
  kind: TrashKind;
  id: string;
  title: string;
  dateKey: string;
  deletedAt: string;
  purgeAt: string;
}

export interface TrashPage {
  items: TrashItem[];
  total: number;
  page: number;
  size: number;
}

export async function apiListTrash(params: {
  kind?: TrashKind;
  page?: number;
  size?: number;
} = {}): Promise<TrashPage> {
  const res = await request<TrashListResponse>("/trash", { query: params });
  // api.yaml 의 TrashItemResponse 필드가 모두 optional 로 정의돼 있어 빠진 항목은 버린다.
  const items = (res?.items ?? []).flatMap((it): TrashItem[] =>
    it.kind && it.id
      ? [
          {
            kind: it.kind,
            id: it.id,
            title: it.title ?? "",
            dateKey: it.dateKey ?? "",
            deletedAt: it.deletedAt ?? "",
            purgeAt: it.purgeAt ?? "",
          },
        ]
      : [],
  );
  return {
    items,
    total: res?.total ?? items.length,
    page: res?.page ?? params.page ?? 1,
    size: res?.size ?? params.size ?? items.length,
  };
}

export async function apiRestoreTrashItem(kind: TrashKind, id: string): Promise<void> {
  await request<unknown>(`/trash/${kind}/${encodeURIComponent(id)}/restore`, { method: "POST" });
}

export async function apiPurgeTrashItem(kind: TrashKind, id: string): Promise<void> {
  await request<unknown>(`/trash/${kind}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function apiEmptyTrash(): Promise<void> {
  await request<unknown>("/trash", { method: "DELETE" });
}
