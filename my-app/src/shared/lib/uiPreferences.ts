/**
 * 서버 설정의 uiPreferences(자유 object) 다루기.
 * PATCH /settings/general 은 보낸 키만 합치고 null 인 키를 지운다. 바뀐 키만 보내야
 * 다른 기기에서 바꾼 키를 옛 값으로 덮지 않는다.
 */
export type UiPreferences = Record<string, unknown>;

/** cur 를 next 로 만드는 데 필요한 키만. 없어진 키는 null. */
export function diffUiPreferences(cur: UiPreferences, next: UiPreferences): UiPreferences {
  const out: UiPreferences = {};
  for (const [k, v] of Object.entries(next)) if (JSON.stringify(v) !== JSON.stringify(cur[k])) out[k] = v;
  for (const k of Object.keys(cur)) if (!(k in next)) out[k] = null;
  return out;
}

/** 서버와 같은 규칙으로 patch 를 얹는다. */
export function applyUiPreferences(cur: UiPreferences, patch: UiPreferences): UiPreferences {
  const out: UiPreferences = { ...cur };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
}

/** 아직 보내지 않은 patch 끼리 합친다(null 도 그대로 남겨 서버에서 지워지게 한다). */
export function mergeSettingsPatch<P extends { uiPreferences?: UiPreferences }>(prev: P, next: P): P {
  const out = { ...prev } as Record<string, unknown>;
  for (const [k, v] of Object.entries(next)) if (v !== undefined) out[k] = v;
  if (prev.uiPreferences && next.uiPreferences) out.uiPreferences = { ...prev.uiPreferences, ...next.uiPreferences };
  return out as P;
}
