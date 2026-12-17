# BE 작업 요청 — API 지연 원인 확인 결과와 후속 작업 (2026-12-16)

BE가 정리한 "Cloudflare 경유로 API가 느리다" 분석을 FE 쪽 코드와 실제 브라우저(Network)에서 다시
측정했다. 결론은 "프록시 때문에 느린 건 맞지만, A안(직접 호출)은 브라우저에서는 효과가 작고,
첫 화면을 가장 늦게 끝내는 건 서버 쪽 느린 엔드포인트 두 개"다.
**아래 블록을 그대로 복사해 ARCHIVE-BE 작업 세션에 붙여넣으면 된다.**

측정 조건: 한국 회선의 머신 한 대, 로그인된 Chrome, 2026-12-16. 비교 측정은 가짜 토큰으로
`GET /api/v1/auth/me`(401)만 호출했다(데이터 변경 없음). 느린 엔드포인트 두 개는 표본 1회다.

---

```
ARCHIVE 백엔드(이 저장소)에 API 지연 관련 확인·개선 작업을 요청할게. 네가 앞서 정리한
"Cloudflare 경유로 느려진다" 분석을 프론트엔드(ARCHIVE-FE)가 코드와 실제 브라우저 Network
측정으로 검증했고, 그 결과로 우선순위가 바뀌었어. 먼저 아래 사실을 반영해 줘.

## FE가 확인한 사실

1. 프록시 정체: Cloudflare Pages Functions / _redirects 가 아니라 **Cloudflare Workers
   (Static Assets + Worker)** 다. `wrangler.jsonc` 의 `run_worker_first: ["/api/*"]` 로
   `/api/*` 만 Worker 가 받아 `API_ORIGIN=https://archive-api.heijionline.com` 으로 그대로
   fetch 한다. Worker 는 `x-forwarded-host: archive.heijionline.com`, `x-forwarded-proto: https`
   를 붙이고 `accept-encoding` 을 지운다(SSE 버퍼링 방지).
2. 엣지 위치: 같은 회선에서 `www.cloudflare.com/cdn-cgi/trace` 는 `colo=ICN`(서울)인데
   `archive.heijionline.com/cdn-cgi/trace` 는 브라우저·curl 모두 `colo=KIX`(오사카)다.
   늘어나는 지연의 대부분은 **브라우저→일본 엣지 구간**이다. 백엔드를 안 거치는 정적 파일도
   연결 재사용 기준 약 88ms 걸리고, 엣지→Azure 구간 + Worker 는 20~30ms 수준이다.
   → **B안(Argo Smart Routing)은 엣지→서버 구간만 줄이므로 효과가 거의 없다. 진행하지 말아 줘.**
3. 연결 재사용 기준 요청당 지연(curl, 25회): 직접 p50 ≈ 47ms / Worker 경유 ≈ 110ms.
4. **브라우저에서는 A안(직접 호출)의 이득이 작다.** 앱은 `Authorization` 헤더를 붙이므로
   cross-origin 이 되면 매 요청에 OPTIONS preflight 가 붙고, preflight 캐시
   (`Access-Control-Max-Age: 600`)는 **URL 단위**다. 같은 브라우저에서 앱과 같은 fetch
   옵션으로 20회씩 잰 결과:
   - 프록시 경유: p50 112ms
   - 직접, 처음 부르는 URL(preflight 필요): p50 117ms  ← 프록시와 같음
   - 직접, 10분 안에 같은 URL 재호출(preflight 캐시): p50 60ms
   날짜·필터 쿼리가 바뀌는 요청(/entries, /todos 등)과 첫 방문에는 이득이 거의 없다.
   참고로 CORS 설정(allow-origin=https://archive.heijionline.com, allow-credentials=true,
   allow-headers=authorization)은 이미 되어 있고, archive-api 의 nginx 는 HTTP/1.1 로만
   응답한다(프록시 쪽은 h2/h3).
   → **A안은 보류한다.** 쿠키 Domain·OAuth origin·nginx HTTP/2 변경 비용에 비해 이득이 작다.
5. 실제 첫 화면 요청 흐름(프록시 경유, Resource Timing):
   ① POST /api/v1/auth/token/refresh            111ms
   ② GET  /api/v1/auth/me        (①이 끝난 뒤)    97ms
   ③ 10개 동시 (②가 끝난 뒤)      대부분 95~160ms, 단
        GET /api/v1/todos                       611ms
        GET /api/v2/github/connection           538ms
   같은 경로로 들어온 다른 요청은 약 100ms 이므로 이 두 개의 약 +450ms 는 **서버 처리 시간**으로
   보인다(표본 1회. 직후 다시 부른 /todos 는 107ms였다). 첫 화면을 가장 늦게 끝내는 건 이 둘이다.
   "401 ×4 → refresh → 재요청" 패턴은 새로 로드할 때는 나오지 않았다(FE 가 refresh 부터 하므로).
   사용 중 access token 이 만료될 때의 일로 보인다.

## 요청 작업 (우선순위 순)

### 작업 1. 느린 엔드포인트 두 개 원인 확인 (최우선)
- `GET /api/v1/todos`, `GET /api/v2/github/connection` 의 서버 처리 시간을 로그(또는 APM)로
  확인해 줘. 특히 "그날 첫 호출"이 느린지(콜드 캐시·커넥션 풀·지연 로딩), 매번 느린지 구분해 줘.
- `/v2/github/connection` 이 요청 안에서 GitHub API 를 동기로 호출하고 있다면, 연결 상태는 DB 에
  저장된 값으로 바로 응답하고 GitHub 확인은 캐시/백그라운드로 옮길 수 있는지 검토해 줘.
- `/todos` 는 FE 가 첫 화면에서 보내는 쿼리 그대로 느린 쿼리(N+1, 인덱스 누락 등)가 있는지 봐 줘.
- 결과(원인, 수정 전·후 수치)를 정리해서 알려 줘.

### 작업 2. `Server-Timing` 응답 헤더 추가 (작고 독립적)
- 모든 API 응답에 `Server-Timing: app;dur=<서버 처리 ms>` 를 붙여 줘(가능하면 `db;dur=` 도).
  Worker 는 헤더를 그대로 통과시키므로, FE 가 브라우저 Network/Resource Timing 에서
  "네트워크 vs 서버" 시간을 바로 나눠 볼 수 있다. 같은 origin 이라 `Timing-Allow-Origin` 은
  필요 없다.

### 작업 3. 첫 화면 순차 왕복 줄이기 (API 계약 변경 → 계획 승인 먼저)
- 지금 FE 는 refresh → me → 나머지 순서라 왕복이 세 번 이어진다. 아래 중 하나를 제안해 줘:
  (a) `POST /auth/token/refresh` 응답 `data` 에 `/auth/me` 와 같은 사용자 객체를 **추가 필드로**
      넣기(하위 호환). FE 는 이 필드가 있으면 /auth/me 를 건너뛴다.
  (b) 다른 방식이 더 낫다면 그 안.
- 계약 변경이므로 구현 전에 네 CLAUDE.md 의 계획 승인 절차대로 계획부터 보여 줘. api.yaml 도
  같이 갱신해 줘.

### 하지 말아 줄 것
- Argo / 서버 리전 이전(B, C안): 진행하지 않는다.
- A안(직접 호출)용 쿠키 Domain·SameSite 변경: 보류. 작업 1~3 결과를 보고 다시 판단한다.

## 지켜야 할 기존 규약
- 응답 래퍼 `{"status","code","data"}` 유지, 기존 필드 의미 변경 금지(추가만).
- refresh token rotation / 재사용 감지(AUTH_REFRESH_TOKEN_REUSE_DETECTED) 동작은 그대로 둔다.
```
