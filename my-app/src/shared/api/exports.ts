/**
 * 내보내기 API — POST /exports(202) → GET /exports/{id} 폴링 → downloadUrl 로 브라우저 이동.
 * 다운로드는 로그인 헤더 없이 downloadUrl 로 이동한다(운영은 서버가 저장소 서명 URL 로 307).
 * downloadUrl 에는 쿼리스트링 토큰이 실리므로 로그·분석 도구로 보내지 않는다(지시서 7.5).
 * 에러: EXPORT_IN_PROGRESS(409), EXPORT_DAILY_LIMIT(429), EXPORT_EXPIRED(410), EXPORT_NOT_FOUND, STORAGE_UNAVAILABLE(503).
 */
import { API_BASE_URL } from "./config";
import { request } from "./client";
import type { components } from "./schema";

type ExportResponse = components["schemas"]["ExportResponse"];

export type ExportScope = "retro" | "todo" | "ai";
export type ExportFormat = "md" | "json";
export type ExportStatus = "pending" | "ready" | "failed";

export interface ExportJob {
  id: string;
  status: ExportStatus;
  downloadUrl: string | null;
  expiresAt: string | null;
}

/** POST /exports → 작업 id. */
export async function apiStartExport(scopes: ExportScope[], format: ExportFormat): Promise<string> {
  const res = await request<{ id?: string }>("/exports", {
    method: "POST",
    body: { scopes, format },
  });
  if (!res?.id) throw new Error("EXPORT_ID_MISSING");
  return res.id;
}

/** GET /exports/{id}. 1시간 넘게 pending 이던 작업은 서버가 failed 로 내려 준다. */
export async function apiGetExport(id: string): Promise<ExportJob> {
  const res = await request<ExportResponse>(`/exports/${encodeURIComponent(id)}`);
  return {
    id: res.id ?? id,
    status: res.status ?? "pending",
    downloadUrl: res.downloadUrl ?? null,
    expiresAt: res.expiresAt ?? null,
  };
}

/**
 * downloadUrl 을 브라우저 이동용 절대/상대 주소로 만든다.
 * 서버가 `/api/v1/...` 처럼 경로만 주면 API 서버 origin 을 붙인다.
 */
export function resolveDownloadUrl(downloadUrl: string): string | null {
  try {
    const base = new URL(API_BASE_URL, window.location.href);
    const url = new URL(downloadUrl, base.origin);
    // http(s) 외(javascript:, data: 등)는 거부한다.
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
