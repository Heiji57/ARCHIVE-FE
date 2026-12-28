import { USE_API } from "@/shared/api/config";
import { isDemoMode } from "./demoMode";

/**
 * 서버(api.yaml)에 아직 없는 기능 이름. 백엔드 요청 문서(docs/be-request-*.md)의 항목과 대응한다.
 * 실제 모드에서 false 인 기능의 UI 는 렌더하지 않는다(버튼이 404 를 부르지 않게).
 */
export type ServerFeature =
  | "ai"
  | "userCalendars"
  | "tagAdmin"
  | "trash"
  | "exports"
  | "accountDelete"
  | "avatar"
  | "settingsExt"
  | "notificationPrefs"
  | "topicStructured"
  | "overdueQuery"
  | "todoBatch"
  | "commitRange"
  | "searchScope"
  | "chat";

/**
 * 실제 모드(`VITE_USE_API=true`, 데모 아님)에서 각 기능이 서버에 있는지.
 * api.yaml 에 엔드포인트가 있고 shared/api 연동이 끝난 기능만 true 다.
 * 2026-12-14 통합: api.yaml 에 있는 14개 모두 연결했다(근거는 docs/superpowers/plans/2026-11-16-app-redesign-issues.md "통합").
 * 서버에 없는 기능이 생기면 여기 false 로 추가해 실제 모드에서 숨긴다.
 */
export const SERVER_FEATURES: Readonly<Record<ServerFeature, boolean>> = {
  ai: true,
  userCalendars: true,
  tagAdmin: true,
  trash: true,
  exports: true,
  accountDelete: true,
  avatar: true,
  settingsExt: true,
  notificationPrefs: true,
  topicStructured: true,
  overdueQuery: true,
  todoBatch: true,
  commitRange: true,
  searchScope: true,
  chat: true,
};

/**
 * 기능이 어디서 오는지.
 * - "demo": `?demo=true` — 데모 데이터와 화면 안 상태(서버 호출 없음).
 * - "live": 실제 모드 + 서버에 있음 — shared/api 로 서버 데이터를 읽고 쓴다.
 * - "off": 서버에 없거나 mock 모드(API 꺼짐) — UI 를 그리지 않는다.
 * 데모 데이터는 "demo" 일 때만 쓴다. "live" 에서 데모 데이터를 섞지 않는다.
 */
export type FeatureSource = "demo" | "live" | "off";

export function featureSource(feature: ServerFeature, opts: { demo: boolean; api?: boolean }): FeatureSource {
  if (opts.demo) return "demo";
  return (opts.api ?? true) && SERVER_FEATURES[feature] ? "live" : "off";
}

/** 데모 모드면 항상 true(데모 데이터로 보여 준다), 아니면 SERVER_FEATURES 값. */
export function isServerFeatureOn(feature: ServerFeature, opts: { demo: boolean; api?: boolean }): boolean {
  return featureSource(feature, { demo: opts.demo, api: opts.api ?? USE_API }) !== "off";
}

/** 컴포넌트에서 쓰는 형태. `?demo=true` 여부는 isDemoMode() 로 읽는다. */
export function useServerFeature(feature: ServerFeature): boolean {
  return useFeatureSource(feature) !== "off";
}

/** 기능의 출처("demo" | "live" | "off"). 데이터를 어디서 읽을지 갈라야 하는 화면이 쓴다. */
export function useFeatureSource(feature: ServerFeature): FeatureSource {
  return featureSource(feature, { demo: isDemoMode(), api: USE_API });
}

/** 서버 API 를 부를 수 있는 실제 모드인지(데모 아님 + `VITE_USE_API=true`). */
export function isLiveApi(): boolean {
  return USE_API && !isDemoMode();
}
