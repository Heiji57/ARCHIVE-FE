import { copyFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { enIntegration } from "./src/shared/lib/i18n/locales/integration/en";
import { koIntegration } from "./src/shared/lib/i18n/locales/integration/ko";
import {
  LEGAL_CONTACT_SECTION,
  LEGAL_SECTIONS,
  type LegalDoc,
} from "./src/widgets/auth/model/legalSections";

/**
 * Cloudflare Pages SPA fallback:
 * 파일을 찾지 못하면 404.html 을 서빙하므로,
 * index.html 을 404.html 로 복사해 모든 클라이언트 라우트가 앱을 로드하게 합니다.
 */
function cloudflareSpaFallback(): Plugin {
  return {
    name: "cloudflare-spa-fallback",
    closeBundle() {
      copyFileSync("dist/index.html", "dist/404.html");
    },
  };
}

/**
 * 공개 약관 페이지: dist/terms.html, dist/privacy.html (→ /terms, /privacy).
 *
 * Google OAuth 동의 화면·앱 인증은 로그인 없이 열리는 개인정보 처리방침 주소를 요구한다.
 * SPA 경로는 404.html 로 응답돼 상태 코드가 404 라서, 회원가입 창(TermsDialog)과 같은 문구로
 * 스크립트 없이 읽히는 정적 HTML 을 따로 만든다. 영어(심사용) 아래에 한국어를 함께 싣는다.
 */
function legalPages(): Plugin {
  let contact = "";
  const escape = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // 본문 속 Google 안내 주소(myaccount.google.com/…, developers.google.com/…)는 링크로.
  const linkify = (html: string) =>
    html.replace(
      /\b((?:[a-z0-9-]+\.)+google\.com\/[\w\-/.]*[\w/])/g,
      (url) => `<a href="https://${url}">${url}</a>`,
    );

  const render = (doc: LegalDoc) => {
    const titleKey = doc === "terms" ? "terms.tab.terms" : "terms.tab.privacy";
    const other: LegalDoc = doc === "terms" ? "privacy" : "terms";
    const otherKey = doc === "terms" ? "terms.tab.privacy" : "terms.tab.terms";
    const sections = [...LEGAL_SECTIONS[doc]];
    if (doc === "privacy" && contact) sections.push(LEGAL_CONTACT_SECTION);

    const block = (lang: "ko" | "en", dict: Record<string, string>) => `
<article lang="${lang}" id="${lang}">
  <h1>ARCHIVE ${escape(dict[titleKey])}</h1>
  ${sections
    .map(
      ([title, body], i) => `<section>
    <h2>${i + 1}. ${escape(dict[title])}</h2>
    <ul>${dict[body]
      .replace("{contact}", () => contact)
      .split("\n")
      .map((line) => `<li>${linkify(escape(line))}</li>`)
      .join("")}</ul>
  </section>`,
    )
    .join("\n  ")}
  <p class="meta">${escape(dict["terms.effective"])}</p>
</article>`;

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARCHIVE — ${escape(enIntegration[titleKey])} · ${escape(koIntegration[titleKey])}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
  :root { color-scheme: light dark; --fg: #1d1d1f; --muted: #6b6b70; --bg: #fafafa; --line: #e3e3e6; --link: #3b5bdb; }
  @media (prefers-color-scheme: dark) { :root { --fg: #ececef; --muted: #9a9aa2; --bg: #141416; --line: #2a2a2e; --link: #8ea2ff; } }
  body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.7 system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }
  nav { display: flex; flex-wrap: wrap; gap: 16px; font-size: 14px; padding-bottom: 16px; border-bottom: 1px solid var(--line); }
  a { color: var(--link); overflow-wrap: anywhere; }
  h1 { font-size: 24px; margin: 32px 0 8px; }
  h2 { font-size: 17px; margin: 24px 0 4px; }
  ul { padding-left: 20px; margin: 0; }
  .meta { color: var(--muted); font-size: 13px; margin-top: 24px; }
  article + article { margin-top: 48px; padding-top: 16px; border-top: 1px solid var(--line); }
</style>
</head>
<body>
<main>
  <nav>
    <a href="/">ARCHIVE</a>
    <a href="/${other}">${escape(enIntegration[otherKey])} · ${escape(koIntegration[otherKey])}</a>
    <a href="#ko">한국어</a>
  </nav>
  ${block("en", enIntegration)}
  ${block("ko", koIntegration)}
</main>
</body>
</html>
`;
  };

  return {
    name: "legal-pages",
    apply: "build",
    configResolved(config) {
      contact = (config.env.VITE_PRIVACY_CONTACT as string | undefined)?.trim() ?? "";
    },
    closeBundle() {
      for (const doc of ["terms", "privacy"] as const) {
        writeFileSync(`dist/${doc}.html`, render(doc));
      }
    },
  };
}

// 백엔드 주소 (dev 전용). VITE_API_PROXY_TARGET 로 override 가능.
const API_PROXY_TARGET =
  process.env.VITE_API_PROXY_TARGET ?? "http://localhost:8000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflareSpaFallback(), legalPages()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    // TypeScript 소스 파일(.ts/.tsx)을 컴파일된 .js 파일보다 우선 탐색한다.
    // src/ 에 이전 tsc 실행으로 생성된 .js 파일이 남아 있어도 올바른 소스가 로드된다.
    extensions: [".mts", ".ts", ".tsx", ".mjs", ".js", ".jsx", ".json"],
  },
  server: {
    // OAuth 콜백(window.opener.postMessage)의 targetOrigin 과 FE origin 이 같아야
    // 연결 완료 메시지가 부모 창에 전달된다. (origin 불일치 시 차단)
    // 백엔드가 허용하는 origin 을 http://localhost:5173 으로 맞춰야 OAuth 가 동작한다.
    port: 5173,
    strictPort: true,
    // HttpOnly refresh 쿠키를 same-origin 으로 다루기 위해 /api 를 백엔드로 프록시.
    // 프론트는 항상 "/api/v1/..." 상대경로로 호출 → CORS 회피 + 쿠키 자동 전송.
    proxy: {
      "/api": {
        target: API_PROXY_TARGET,
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          // 백엔드로 가는 요청에서 Accept-Encoding 을 제거한다.
          // Accept-Encoding 이 있으면 백엔드가 gzip 으로 응답할 수 있고,
          // gzip 은 블록 단위로 디코딩되므로 SSE 청크가 스트림 종료까지 버퍼링된다.
          proxy.on("proxyReq", (proxyReq) => {
            proxyReq.removeHeader("Accept-Encoding");
          });
        },
      },
      // 개발(로컬 저장)에서 백엔드가 주는 프로필 사진 주소 /static/avatars/… 를 백엔드로 넘긴다.
      // (운영은 CDN 절대 주소라 해당 없음)
      "/static": {
        target: API_PROXY_TARGET,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
