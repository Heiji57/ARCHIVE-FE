/**
 * Auth 도메인 API 클라이언트.
 * 반환 타입은 기존 mock 과 동일한 Result 계약(LoginResult 등)을 따라 AppProvider 에서 깔끔히 교체된다.
 *
 * api.yaml 에 없는 기능(비밀번호 재설정/forgot-password)은 여기서 제공하지 않으며,
 * AppProvider 가 해당 흐름을 mock 으로 폴백한다. (CLAUDE.md §8 알려진 간극)
 */
import type {
  LoginResult,
  OAuthResult,
  RequestCodeResult,
  ResetPasswordResult,
  SignupInput,
  SignupResult,
  VerifyCodeResult,
} from "@/app/model/types";
import type { OAuthProvider, User } from "@/entities/user/model/types";
import { API_V2_BASE_URL } from "./config";
import { refreshAccessToken, request } from "./client";
import { ApiError } from "./errors";
import { toUser } from "./mappers";
import type { components } from "./schema";
import { setAccessToken } from "./tokenStore";

type TokenResponse = components["schemas"]["TokenResponse"];
type UserResponse = components["schemas"]["UserResponse"];
type UpdateProfileResponse = components["schemas"]["UpdateProfileResponse"];

async function fetchMe(opts?: {
  displayName?: string | null;
  oauthProvider?: OAuthProvider | null;
}): Promise<User> {
  const me = await request<UserResponse>("/auth/me");
  return toUser(me, opts);
}

// ─── 이메일 인증 (회원가입 흐름) ──────────────────────────────────────────────
// send/confirm 은 auth v2 를 사용한다 (body 는 v1 과 동일, 에러코드만 세분화).
// v1 코드(AUTH_TOKEN_INVALID)도 롤백 대비로 계속 처리한다.

export async function apiRequestEmailCode(
  email: string,
): Promise<RequestCodeResult> {
  try {
    await request("/auth/email/verify/send", {
      method: "POST",
      auth: false,
      body: { email },
      baseUrl: API_V2_BASE_URL,
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) {
      switch (e.code) {
        case "AUTH_EMAIL_SEND_COOLDOWN":
        case "AUTH_TOKEN_INVALID": // v1: 쿨다운을 이 코드로 반환
          return { ok: false, error: "cooldown" };
        case "EMAIL_DELIVERY_FAILED":
          return { ok: false, error: "delivery-failed" };
      }
      if (e.httpStatus === 429) return { ok: false, error: "cooldown" };
    }
    // CACHE_UNAVAILABLE / INTERNAL_ERROR / 네트워크 오류 등
    return { ok: false, error: "unavailable" };
  }
}

export async function apiVerifyEmailCode(
  email: string,
  code: string,
): Promise<VerifyCodeResult> {
  try {
    await request("/auth/email/verify/confirm", {
      method: "POST",
      auth: false,
      body: { email, code: code.trim() },
      baseUrl: API_V2_BASE_URL,
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) {
      switch (e.code) {
        case "AUTH_EMAIL_CODE_EXPIRED":
          return { ok: false, error: "expired" };
        case "AUTH_EMAIL_CODE_ATTEMPTS_EXCEEDED":
          return { ok: false, error: "attempts-exceeded" };
        case "AUTH_EMAIL_CODE_INVALID":
        case "AUTH_TOKEN_INVALID": // v1: 오답/만료/시도초과를 모두 이 코드로 반환
        case "VALIDATION_ERROR":
          return { ok: false, error: "invalid-code" };
      }
    }
    // CACHE_UNAVAILABLE / INTERNAL_ERROR / 네트워크 오류 등
    return { ok: false, error: "unavailable" };
  }
}

// ─── 회원가입 / 로그인 ────────────────────────────────────────────────────────

export async function apiCompleteSignup(
  input: SignupInput,
): Promise<SignupResult> {
  try {
    const token = await request<TokenResponse>("/auth/register", {
      method: "POST",
      auth: false,
      body: {
        email: input.email,
        password: input.password,
        passwordConfirm: input.password,
        country: input.country,
        region: input.region,
      },
    });
    setAccessToken(token.accessToken);
    // displayName 은 클라 전용 보존 (API 미저장)
    const user = await fetchMe({ displayName: input.displayName });
    return { ok: true, user };
  } catch (e) {
    if (e instanceof ApiError && e.code === "USER_EMAIL_DUPLICATED") {
      return { ok: false, error: "already-registered" };
    }
    return { ok: false, error: "email-not-verified" };
  }
}

/** OAuth 신규 사용자 온보딩 완료 (onboarding_token 쿠키 사용). */
export async function apiCompleteOnboarding(input: {
  country: string;
  region: string | null;
  displayName?: string;
}): Promise<SignupResult> {
  try {
    const token = await request<TokenResponse>("/auth/oauth/onboarding", {
      method: "POST",
      auth: false, // onboarding_token 쿠키로 인증 (credentials:"include")
      body: { country: input.country, region: input.region },
    });
    setAccessToken(token.accessToken);
    const user = await fetchMe({ displayName: input.displayName });
    return { ok: true, user };
  } catch (e) {
    if (e instanceof ApiError && e.code === "USER_EMAIL_DUPLICATED") {
      return { ok: false, error: "already-registered" };
    }
    return { ok: false, error: "email-not-verified" };
  }
}

export async function apiLogin(
  email: string,
  password: string,
): Promise<LoginResult> {
  try {
    const token = await request<TokenResponse>("/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });
    setAccessToken(token.accessToken);
    const user = await fetchMe();
    return { ok: true, user };
  } catch {
    // API 는 보안상 자격증명 오류를 구분하지 않음 → invalid-credentials 로 통일
    return { ok: false, error: "invalid-credentials" };
  }
}

// ─── 비밀번호 재설정 (이메일 토큰 링크 방식) ──────────────────────────────────

/**
 * 비밀번호 재설정 메일 발송 요청.
 * 보안상 가입 여부와 무관하게 항상 성공 응답이므로 FE 도 항상 ok 로 처리한다.
 */
export async function apiRequestPasswordReset(email: string): Promise<void> {
  try {
    await request("/auth/password/reset/request", {
      method: "POST",
      auth: false,
      body: { email },
    });
  } catch {
    // enumeration 방지 — 실패해도 사용자에게 동일 안내
  }
}

/** 이메일로 받은 토큰 + 새 비밀번호로 재설정 확정. */
export async function apiConfirmPasswordReset(
  token: string,
  newPassword: string,
  newPasswordConfirm: string,
): Promise<ResetPasswordResult> {
  try {
    await request("/auth/password/reset/confirm", {
      method: "POST",
      auth: false,
      body: { token, newPassword, newPasswordConfirm },
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) {
      switch (e.code) {
        case "AUTH_PASSWORD_RESET_TOKEN_INVALID":
          return { ok: false, error: "token-invalid" };
        case "AUTH_PASSWORD_RESET_TOKEN_EXPIRED":
          return { ok: false, error: "token-expired" };
        case "AUTH_PASSWORD_RESET_NOT_ALLOWED":
          return { ok: false, error: "not-allowed" };
      }
    }
    return { ok: false, error: "unknown" };
  }
}

export async function apiLogout(): Promise<void> {
  try {
    await request("/auth/logout", { method: "POST", retryOn401: false });
  } catch {
    // 로그아웃 실패해도 클라 토큰은 비운다
  } finally {
    setAccessToken(null);
  }
}

export async function apiUpdateProfile(
  patch: Partial<Pick<User, "displayName">>,
): Promise<void> {
  const body: components["schemas"]["UpdateProfileRequest"] = {};
  if (patch.displayName !== undefined) body.displayName = patch.displayName;
  if (Object.keys(body).length === 0) return;
  // 에러는 호출 측(profileQueue.onError)에서 토스트로 표면화한다.
  // 응답은 { user } 만 — 예전처럼 accessToken 을 갈아끼우지 않는다.
  await request<UpdateProfileResponse>("/auth/me", { method: "PATCH", body });
}

/** 앱 시작 시 refresh 쿠키로 세션 복원. 성공하면 User, 실패하면 null. */
export async function apiRestoreSession(): Promise<User | null> {
  const ok = await refreshAccessToken();
  if (!ok) return null;
  try {
    return await fetchMe();
  } catch {
    return null;
  }
}

// ─── OAuth (팝업 + postMessage) ──────────────────────────────────────────────
// authorize / link-init 은 auth v2 로 시작한다. 콜백 URL 은 v1 그대로
// (/api/v1/auth/oauth/{provider}/callback — provider 에 등록된 값)이며, 콜백이
// 보내는 oauth_error 의 error 에 세분화된 코드가 올 수 있다 (oauthErrorMessageKey 참고).

interface OAuthMessage {
  type: "oauth_success" | "oauth_onboarding_required" | "oauth_error";
  access_token?: string;
  error?: string;
}

export function apiOAuthLogin(provider: OAuthProvider): Promise<OAuthResult> {
  return new Promise((resolve) => {
    const popup = window.open(
      `${API_V2_BASE_URL}/auth/oauth/${provider}/authorize`,
      "oauth",
      "width=520,height=640",
    );
    if (!popup) {
      resolve({ kind: "error", error: "popup-blocked" });
      return;
    }

    let settled = false;
    const finish = (result: OAuthResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", onMessage);
      window.clearInterval(closedTimer);
      resolve(result);
    };

    const onMessage = async (event: MessageEvent) => {
      const data = event.data as OAuthMessage | undefined;
      const looksOAuth =
        !!data &&
        typeof data === "object" &&
        (data.type === "oauth_success" ||
          data.type === "oauth_onboarding_required" ||
          data.type === "oauth_error");
      // 같은 origin(프록시) 에서 온 메시지만 신뢰
      if (event.origin !== window.location.origin) {
        if (looksOAuth) {
          console.warn(
            `[oauth-login] OAuth 메시지를 예상치 못한 origin(${event.origin})에서 수신해 무시함. ` +
              `기대 origin=${window.location.origin}. redirect_uri 설정을 확인하세요.`,
            data,
          );
        }
        return;
      }
      if (!looksOAuth) return;

      if (data.type === "oauth_success" && data.access_token) {
        setAccessToken(data.access_token);
        try {
          const user = await fetchMe({ oauthProvider: provider });
          finish({ kind: "success", user });
        } catch {
          finish({ kind: "error", error: "fetch-me-failed" });
        }
      } else if (data.type === "oauth_onboarding_required") {
        // onboarding_token 쿠키가 설정됨 → 국가 입력 단계로
        finish({ kind: "onboarding-required" });
      } else {
        finish({ kind: "error", error: data.error ?? "oauth-failed" });
      }
    };

    window.addEventListener("message", onMessage);

    // 팝업이 닫혔는데 oauth_success 메시지를 못 받았을 수 있다(전달 누락/타이밍).
    // 콜백이 refresh 쿠키를 이미 설정했다면 세션 복원으로 자동 로그인 처리한다
    // → 사용자가 새로고침하지 않아도 바로 서비스 화면으로 진입.
    let recovering = false;
    const closedTimer = window.setInterval(() => {
      if (recovering || !popup.closed) return;
      recovering = true;
      void (async () => {
        const restored = await apiRestoreSession();
        if (restored) finish({ kind: "success", user: restored });
        else finish({ kind: "error", error: "popup-closed" });
      })();
    }, 500);
  });
}

// ─── OAuth 계정 연결 (로그인 상태에서 provider 추가 연결) ──────────────────────

interface OAuthLinkMessage {
  type: "oauth_linked" | "oauth_error";
  provider?: string;
  error?: string;
}

/**
 * 이미 로그인된 사용자가 provider 계정을 연결한다 (POST init 패턴).
 *
 * 1. POST /auth/oauth/{provider}/link/init (Bearer) → { authorizeUrl }
 *    인증된 컨텍스트에서 state(link_user_id 바인딩)를 사전 발급받는다.
 * 2. 반환된 authorizeUrl 을 팝업으로 직접 연다 (provider 동의 화면).
 * 3. provider → 백엔드 callback → oauth_linked postMessage 로 결과 통지.
 *
 * (구 GET link/authorize 는 팝업 GET 이라 Bearer 헤더를 못 실어 폐기됨)
 */
export async function apiLinkOAuth(
  provider: OAuthProvider,
): Promise<{ ok: boolean; error?: string }> {
  // 1단계: 인증된 POST 로 authorize URL 발급
  let authorizeUrl: string;
  try {
    const init = await request<
      components["schemas"]["OAuthLinkInitResponse"]
    >(`/auth/oauth/${provider}/link/init`, {
      method: "POST",
      baseUrl: API_V2_BASE_URL,
    });
    authorizeUrl = init.authorizeUrl;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.code === "AUTH_OAUTH_ACCOUNT_ALREADY_LINKED")
        return { ok: false, error: "account-already-linked" };
      if (e.code === "AUTH_OAUTH_PROVIDER_ALREADY_LINKED")
        return { ok: false, error: "provider-already-linked" };
      if (e.code === "CACHE_UNAVAILABLE") return { ok: false, error: e.code };
    }
    return { ok: false, error: "init-failed" };
  }

  // 2단계: 팝업으로 provider 동의 화면 열기 + postMessage 수신
  return new Promise((resolve) => {
    const popup = window.open(authorizeUrl, "oauth-link", "width=600,height=700");
    if (!popup) {
      resolve({ ok: false, error: "popup-blocked" });
      return;
    }

    let settled = false;
    const finish = (result: { ok: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", onMessage);
      window.clearInterval(closedTimer);
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      const data = event.data as OAuthLinkMessage | undefined;
      const looksOAuth =
        !!data &&
        typeof data === "object" &&
        (data.type === "oauth_linked" || data.type === "oauth_error");
      // 보안: 같은 origin(프록시) 에서 온 메시지만 신뢰.
      if (event.origin !== window.location.origin) {
        // OAuth 콜백처럼 보이는데 origin 이 다르면 redirect_uri 설정 문제 → 진단 로그.
        if (looksOAuth) {
          console.warn(
            `[oauth-link] OAuth 메시지를 예상치 못한 origin(${event.origin})에서 수신해 무시함. ` +
              `기대 origin=${window.location.origin}. GitHub redirect_uri 가 ` +
              `FE 프록시 origin(/api/v1/auth/oauth/github/callback)과 일치하는지 확인하세요.`,
            data,
          );
        }
        return;
      }
      if (!looksOAuth) return;
      console.info("[oauth-link] 콜백 메시지 수신:", data);
      if (data.type === "oauth_linked") {
        finish({ ok: true });
      } else {
        finish({ ok: false, error: data.error ?? "oauth-failed" });
      }
    };

    window.addEventListener("message", onMessage);
    const closedTimer = window.setInterval(() => {
      if (popup.closed) finish({ ok: false, error: "popup-closed" });
    }, 500);
  });
}

// ─── 프로필 사진 · 계정 삭제 ───────────────────────────────────────────────────

/** 프로필 사진 허용 형식·크기 (api.yaml POST /auth/me/avatar). */
export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/**
 * POST /auth/me/avatar — multipart 필드 이름 `file`.
 * 413 은 인증 확인·봉투 응답보다 먼저(프록시 등에서) 나올 수 있어, 봉투 없는 413 도 AVATAR_TOO_LARGE 로 본다.
 */
export async function apiUploadAvatar(file: File): Promise<User> {
  const form = new FormData();
  form.append("file", file);
  try {
    const res = await request<UserResponse>("/auth/me/avatar", { method: "POST", body: form });
    return toUser(res);
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 413 && e.code !== "AVATAR_TOO_LARGE") {
      throw new ApiError("AVATAR_TOO_LARGE", 413);
    }
    throw e;
  }
}

/** DELETE /auth/me/avatar — 사진 지우기. */
export async function apiDeleteAvatar(): Promise<User> {
  const res = await request<UserResponse>("/auth/me/avatar", { method: "DELETE" });
  return toUser(res);
}

/**
 * DELETE /auth/me `{ confirm }` — 표시 이름(그대로) 또는 이메일(대소문자 무시).
 *  - 400 AUTH_DELETE_CONFIRM_MISMATCH / 403 AUTH_REAUTH_REQUIRED(최근 10분 안 실제 로그인 필요)
 *  - 403 은 자동 refresh 대상이 아니다(client 는 401 AUTH_TOKEN_EXPIRED 만 refresh — 그건 그대로 탄다).
 *  - 성공 204 + refresh 쿠키 삭제 → 호출측이 로그아웃 처리.
 */
export async function apiDeleteAccount(confirm: string): Promise<void> {
  await request<null>("/auth/me", {
    method: "DELETE",
    body: { confirm },
    // 만료 토큰(401 AUTH_TOKEN_EXPIRED)이면 refresh 후 재시도해야 403 AUTH_REAUTH_REQUIRED 판정으로 이어진다.
  });
  setAccessToken(null);
}
