import type { ChatConnection, ChatPatch, ChatProvider } from "@/shared/api";

export const LEAD_MINUTES = [0, 5, 10, 30] as const;
export type LeadMinutes = (typeof LEAD_MINUTES)[number];

/** 카드에 보일 상태. soon = 이 서버에서 아직 쓸 수 없음. */
export type ChatCardState = "checking" | "error" | "soon" | "off" | "ok" | "blocked";

export function chatCardState(load: "loading" | "ready" | "error", c: ChatConnection | undefined): ChatCardState {
  if (load === "loading") return "checking";
  if (load === "error") return "error";
  // 연결한 뒤 서버 설정이 빠져도 해제는 할 수 있어야 하므로 연결 여부를 먼저 본다.
  if (c?.connected) return c.status === "blocked" ? "blocked" : "ok";
  return c?.available ? "off" : "soon";
}

/** 두 변경을 하나로(같은 묶음 안에서도 필드 단위로 합친다). */
export function mergePatch(a: ChatPatch, b: ChatPatch): ChatPatch {
  const out: ChatPatch = { ...a };
  if (b.schedule) out.schedule = { ...a.schedule, ...b.schedule };
  if (b.freeSlot) out.freeSlot = { ...a.freeSlot, ...b.freeSlot };
  if (b.retro) out.retro = { ...a.retro, ...b.retro };
  return out;
}

export function applyPatch(list: ChatConnection[], provider: ChatProvider, p: ChatPatch): ChatConnection[] {
  return list.map((c) =>
    c.provider === provider
      ? { ...c, schedule: { ...c.schedule, ...p.schedule }, freeSlot: { ...c.freeSlot, ...p.freeSlot }, retro: { ...c.retro, ...p.retro } }
      : c,
  );
}
