/** 통합검색(nav 빠른 이동용) 도메인 API. */
import type { JournalEntry } from "@/entities/entry/model/types";
import type { Todo } from "@/entities/todo/model/types";
import { request } from "./client";
import { toEntry, toTodo } from "./mappers";
import type { components } from "./schema";

type GlobalSearchResponse = components["schemas"]["GlobalSearchResponse"];

/** 검색 결과의 주제(GET /search 응답 topics). */
export interface TopicSearchHit {
  id: string;
  name: string;
  description: string;
}

export type SearchScope = "all" | "todo" | "retro" | "topic";

export interface GlobalSearchResult {
  todos: Todo[];
  entries: JournalEntry[];
  /** 서버 검색에만 있다(로컬 미리보기는 비어 있음). */
  topics?: TopicSearchHit[];
}

/**
 * GET /search — Todo + 회고 daily entry 통합검색(nav 빠른 이동용).
 * weekly/monthly/yearly 요약은 포함되지 않는다(entries 는 항상 isSummary=false).
 * 요약까지 포함한 검색은 회고록 목록의 `GET /entries/paginated?q=` 를 쓸 것.
 */
export async function apiGlobalSearch(
  q: string,
  limit?: number,
  scope: SearchScope = "all",
): Promise<GlobalSearchResult> {
  const res = await request<GlobalSearchResponse>("/search", {
    query: { q, limit, scope },
  });
  return {
    todos: Array.isArray(res?.todos) ? res.todos.map(toTodo) : [],
    entries: Array.isArray(res?.entries) ? res.entries.map(toEntry) : [],
    topics: Array.isArray(res?.topics)
      ? res.topics.map((x) => ({ id: x.id, name: x.name, description: x.description }))
      : [],
  };
}
