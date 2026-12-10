/**
 * 공통 fetch 래퍼.
 *  - baseURL 부착, Authorization Bearer 자동 첨부, credentials:"include"(쿠키 전송)
 *  - 공통 응답 래퍼({status,code,data}) 언래핑 → data 반환
 *  - status==="error" → ApiError(code) throw
 *  - 401 AUTH_TOKEN_EXPIRED → refresh 1회(single-flight) 후 원요청 재시도
 */
import { API_BASE_URL } from "./config";
import { ApiError, type ApiErrorDetail } from "./errors";
import { getAccessToken, setAccessToken } from "./tokenStore";

interface Envelope<T> {
  status: "success" | "accepted" | "error";
  code: string;
  data: T;
  details?: ApiErrorDetail[];
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Authorization 헤더 부착 여부 (기본 true) */
  auth?: boolean;
  /** 401 시 refresh 후 재시도 여부 (기본 true) */
  retryOn401?: boolean;
  /** 추가 쿼리스트링 */
  query?: Record<string, string | number | boolean | undefined>;
  /** base URL override (기본 API_BASE_URL). auth v2 엔드포인트는 API_V2_BASE_URL 을 넘긴다. */
  baseUrl?: string;
}

// ─── 세션 무효화(탈취 감지) 글로벌 핸들러 ────────────────────────────────────
// refresh token 재사용이 감지되면(AUTH_REFRESH_TOKEN_REUSE_DETECTED) 서버가 해당
// 사용자의 모든 세션을 폐기한다. client 는 앱 상태/라우터를 모르므로, AppProvider 가
// 핸들러를 등록해 강제 로그아웃 + 보안 경고 UX 를 수행한다. 자동 refresh 재시도는 금지.
let onSessionInvalidated: ((code: string) => void) | null = null;

export function setSessionInvalidatedHandler(
  fn: ((code: string) => void) | null,
): void {
  onSessionInvalidated = fn;
}

function buildUrl(
  path: string,
  query?: RequestOptions["query"],
  baseUrl: string = API_BASE_URL,
): string {
  const url = `${baseUrl}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined) params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function rawRequest<T>(path: string, opts: RequestOptions): Promise<T> {
  const { method = "GET", body, auth = true, query, baseUrl } = opts;

  const headers: Record<string, string> = {};
  // FormData(multipart, 예: 프로필 사진)는 브라우저가 boundary 를 붙인 Content-Type 을 직접 정한다.
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  const token = getAccessToken();
  if (auth && token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(buildUrl(path, query, baseUrl), {
    method,
    headers,
    credentials: "include",
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });

  const text = await res.text();
  let json: Envelope<T> | null = null;
  if (text) {
    try {
      json = JSON.parse(text) as Envelope<T>;
    } catch {
      json = null;
    }
  }

  // 비-OK 응답의 상세를 콘솔에 출력해 디버깅을 돕는다.
  // X-Request-ID 는 백엔드 로그와 대조하기 위한 값(문의 대응용).
  if (!res.ok) {
    const requestId = res.headers.get("X-Request-ID");
    console.error(
      `[ARCHIVE API] ${res.status} ${res.statusText} — ${method} ${path}` +
        (requestId ? ` (request-id: ${requestId})` : ""),
      json ?? text,
    );
  }

  if (!json) {
    if (res.ok) return undefined as T;
    throw new ApiError("HTTP_ERROR", res.status);
  }

  // FastAPI 기본 422 형식 `{"detail":[...]}` 을 ARCHIVE ApiError 로 변환한다.
  // 서버가 커스텀 예외 핸들러를 쓰지 않는 경우 이 분기가 잡는다.
  const raw = json as unknown as Record<string, unknown>;
  if (!("status" in raw) && Array.isArray(raw["detail"])) {
    const details = (raw["detail"] as Array<Record<string, unknown>>).map(
      (d) => ({
        field: String((d["loc"] as unknown[])?.slice(-1)[0] ?? ""),
        message: String(d["msg"] ?? d["message"] ?? ""),
      }),
    );
    throw new ApiError("VALIDATION_ERROR", res.status, details);
  }

  if (json.status === "error") {
    if (json.code === "AUTH_REFRESH_TOKEN_REUSE_DETECTED") {
      // 탈취 의심 → 로컬 토큰 즉시 폐기 + 앱에 강제 로그아웃 통지
      setAccessToken(null);
      onSessionInvalidated?.(json.code);
    }
    throw new ApiError(json.code, res.status, json.details ?? []);
  }
  return json.data;
}

// ─── refresh single-flight ──────────────────────────────────────────────────
let refreshInFlight: Promise<boolean> | null = null;

/** refresh 쿠키로 새 access token 발급. 동시 호출은 1회로 합쳐진다. */
export function refreshAccessToken(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = rawRequest<{ accessToken: string }>(
      "/auth/token/refresh",
      { method: "POST", auth: false, retryOn401: false },
    )
      .then((data) => {
        setAccessToken(data?.accessToken ?? null);
        return true;
      })
      .catch(() => {
        setAccessToken(null);
        return false;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

// ─── SSE (fetch + ReadableStream) ─────────────────────────────────────────────
// EventSource 는 Authorization 헤더를 못 싣기 때문에 fetch 로 직접 스트림을 읽는다.
// 반환 함수를 호출하면 구독을 중단한다. 스트림이 끝나면 onClose 가 호출된다(재연결은 호출자 몫).
export function streamSSE(
  path: string,
  onData: (data: unknown) => void,
  onClose?: () => void,
  /** 연결 실패(HTTP 오류·네트워크) 시. 사용자가 중단(abort)한 경우는 부르지 않는다. */
  onError?: (error: unknown) => void,
): () => void {
  const controller = new AbortController();

  const open = async (retried: boolean): Promise<void> => {
    const headers: Record<string, string> = {
      // gzip 압축 요청 제거 → SSE 청크가 버퍼링 없이 실시간으로 전달됨
      "Accept-Encoding": "identity",
    };
    const token = getAccessToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers,
      credentials: "include",
      signal: controller.signal,
    });

    if (res.status === 401 && !retried) {
      const ok = await refreshAccessToken();
      if (ok) return open(true);
    }
    if (!res.ok || !res.body) {
      // 봉투 응답이면 도메인 code 를 살린다(예: 404 AI_CONVERSATION_NOT_FOUND).
      let code = "SSE_ERROR";
      try {
        const j = (await res.json()) as { code?: unknown };
        if (typeof j?.code === "string") code = j.code;
      } catch {
        /* 본문 없음 */
      }
      throw new ApiError(code, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";
      for (const chunk of chunks) {
        const line = chunk.split("\n").find((l) => l.startsWith("data:"));
        if (!line) continue;
        try {
          onData(JSON.parse(line.slice(5).trim()));
        } catch {
          /* malformed event 무시 */
        }
      }
    }
  };

  void open(false)
    .catch((e: unknown) => {
      if (!controller.signal.aborted) onError?.(e);
    })
    .finally(() => {
      if (!controller.signal.aborted) onClose?.();
    });

  return () => controller.abort();
}

export async function request<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const retryOn401 = opts.retryOn401 ?? true;
  try {
    return await rawRequest<T>(path, opts);
  } catch (e) {
    if (
      retryOn401 &&
      e instanceof ApiError &&
      e.httpStatus === 401 &&
      e.code === "AUTH_TOKEN_EXPIRED"
    ) {
      const ok = await refreshAccessToken();
      if (ok) return rawRequest<T>(path, { ...opts, retryOn401: false });
    }
    throw e;
  }
}
