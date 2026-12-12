/**
 * Cloudflare Worker — `/api/*` 요청을 백엔드로 그대로 전달한다.
 *
 * 프런트는 항상 같은 origin 의 "/api/v1/..." 로 호출한다(개발은 vite proxy 가 하던 일).
 * 운영에서는 이 Worker 가 같은 일을 한다. 그래야 refresh 쿠키가 same-origin 으로 오가고,
 * OAuth 콜백(window.opener.postMessage)의 origin 이 프런트와 같아진다.
 *
 * `/api/*` 가 아닌 요청은 wrangler.jsonc 의 `assets.run_worker_first` 설정 때문에 이 Worker 를
 * 거치지 않고 정적 파일(dist)로 응답한다.
 */
interface Env {
  /** 백엔드 origin (끝에 / 없이). wrangler.jsonc 의 vars.API_ORIGIN */
  API_ORIGIN: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return new Response("Not Found", { status: 404 });
    }

    const target = new URL(url.pathname + url.search, env.API_ORIGIN);

    const headers = new Headers(request.headers);
    // 개발 proxy 와 같은 이유 — 압축된 SSE 는 블록 단위로 풀려 스트림 끝까지 버퍼링된다.
    headers.delete("accept-encoding");
    // 백엔드가 만든 절대 주소·쿠키가 프런트 도메인 기준이 되도록 원래 Host 를 알려 준다.
    headers.set("x-forwarded-host", url.host);
    headers.set("x-forwarded-proto", "https");

    const init = {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      // 요청 본문을 스트림 그대로 넘긴다(Workers 는 무시하지만 Node 같은 런타임은 요구한다).
      duplex: "half",
      // 백엔드의 307(내보내기 서명 URL)·302 는 브라우저가 직접 따라가야 한다.
      redirect: "manual",
    } as RequestInit;

    return fetch(new Request(target, init));
  },
};
