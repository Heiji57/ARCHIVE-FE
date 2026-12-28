import { useEffect } from "react";
import {
  apiConnectChat,
  apiDisconnectChat,
  apiErrorMessageKey,
  apiListChatConnections,
  apiSendChatNow,
  apiUpdateChat,
  getSessionEpoch,
  isApiError,
  type ChatConnection,
  type ChatPatch,
  type ChatProvider,
} from "@/shared/api";
import { isLiveApi } from "@/shared/lib/serverFeatures";
import { isDemoMode } from "@/shared/lib/demoMode";
import { useTranslation } from "@/shared/lib/i18n";
import { applyPatch, chatCardState, mergePatch, type ChatCardState } from "./chatState";
import { createStore } from "./store";
import { useToast } from "./useToast";
import { createWriteQueue } from "./writeQueue";

interface ChatStore {
  /** 이 값을 읽은 로그인 세션. 계정이 바뀌면 옛 연결을 보이지 않는다. */
  epoch: number;
  load: "loading" | "ready" | "error";
  list: ChatConnection[];
  busy: null | "connect" | "send" | "disconnect";
}

const demoConnection = (provider: ChatProvider, on: boolean): ChatConnection => ({
  provider,
  available: provider === "discord",
  connected: on,
  status: on ? "ok" : "off",
  accountName: on ? "developer" : null,
  schedule: { enabled: true, leadMinutes: 10 },
  freeSlot: { enabled: true },
  retro: { enabled: true, at: "21:30" },
  lastSentAt: null,
});

const store = createStore<ChatStore>({ epoch: -1, load: "loading", list: [], busy: null });
const demoStore = createStore<ChatStore>({
  epoch: 0,
  load: "ready",
  list: [demoConnection("discord", false), demoConnection("slack", false)],
  busy: null,
});

const queue = createWriteQueue(getSessionEpoch);
/** 시각을 타자로 고칠 때 글자마다 보내지 않게 잠깐 모은다. */
const SAVE_DELAY = 500;
let waiting: { provider: ChatProvider; patch: ChatPatch; epoch: number; timer: number } | null = null;
/** 고칠 때마다 늘어난다. 그 전에 시작한 읽기가 새 값을 덮지 않게 한다. */
let edits = 0;

function flush(): void {
  if (!waiting) return;
  const { provider, patch, epoch, timer } = waiting;
  window.clearTimeout(timer);
  waiting = null;
  if (epoch === getSessionEpoch()) queue.push(() => apiUpdateChat(provider, patch));
}

async function reload(): Promise<void> {
  const epoch = getSessionEpoch();
  const seen = edits;
  if (store.get().epoch !== epoch) store.set({ epoch, load: "loading", list: [], busy: null });
  try {
    const list = await apiListChatConnections();
    if (epoch !== getSessionEpoch()) return;
    if (seen !== edits || waiting || queue.busy()) {
      window.setTimeout(() => void reload(), SAVE_DELAY); // 저장이 끝난 뒤의 값을 읽는다
      return;
    }
    store.set((s) => ({ ...s, load: "ready", list }));
  } catch {
    // 이미 보이는 값이 있으면 그대로 둔다(창을 다시 볼 때의 읽기 실패로 화면을 지우지 않는다).
    if (epoch === getSessionEpoch()) store.set((s) => (s.load === "ready" ? s : { ...s, load: "error" }));
  }
}

function useFail(): (error: unknown) => void {
  const { t } = useTranslation();
  const toast = useToast();
  return (error) => {
    const code = isApiError(error) ? error.code : typeof error === "string" ? error : "";
    const key = code === "popup-blocked" ? "auth.oauth.error.popupBlocked" : apiErrorMessageKey(code);
    toast("Discord", "warning", t(key ?? "settingsSheet.chat.failed"));
  };
}

/** 설정 시트가 열려 있는 동안 연결 상태를 읽는다. 동의 화면에서 돌아왔을 때(창 초점)도 다시 읽는다. */
export function useLoadChat(): void {
  const fail = useFail();
  useEffect(() => {
    queue.listen({
      onError: (e) => {
        fail(e);
        edits += 1;
        window.setTimeout(() => void reload(), 0); // 줄이 비워진 뒤 서버 값으로 되돌린다
      },
      onIdle: () => {},
    });
  });
  useEffect(() => {
    if (!isLiveApi()) return;
    const load = () => void reload();
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      flush();
    };
  }, []);
}

export interface Chat {
  busy: ChatStore["busy"];
  get(provider: ChatProvider): ChatConnection | undefined;
  state(provider: ChatProvider): ChatCardState;
  reload(): void;
  connect(provider: ChatProvider): Promise<void>;
  disconnect(provider: ChatProvider): Promise<void>;
  update(provider: ChatProvider, patch: ChatPatch): void;
  sendNow(provider: ChatProvider): Promise<void>;
}

export function useChat(): Chat {
  const { t } = useTranslation();
  const toast = useToast();
  const fail = useFail();
  const demo = isDemoMode();
  const live = store.use();
  const demoState = demoStore.use();
  const cur = demo ? demoState : live;
  const fresh = demo || cur.epoch === getSessionEpoch();
  const get = (p: ChatProvider) => (fresh ? cur.list.find((c) => c.provider === p) : undefined);

  const setBusy = (busy: ChatStore["busy"]) => store.set((s) => ({ ...s, busy }));
  /** 버튼 하나의 일을 하고 다시 읽는다. 그사이 계정이 바뀌었으면 아무것도 알리지 않는다. */
  const run = async (busy: NonNullable<ChatStore["busy"]>, work: () => Promise<string | null>) => {
    if (store.get().busy) return;
    const epoch = getSessionEpoch();
    setBusy(busy);
    try {
      const done = await work();
      if (done && epoch === getSessionEpoch()) toast(done, "success");
    } catch (e) {
      if (epoch === getSessionEpoch()) fail(e);
    } finally {
      if (epoch === getSessionEpoch()) {
        setBusy(null);
        await reload();
      }
    }
  };

  return {
    busy: cur.busy,
    get,
    state: (p) => chatCardState(fresh ? cur.load : "loading", get(p)),
    reload: () => {
      store.set((s) => ({ ...s, load: "loading" }));
      void reload();
    },
    async connect(p) {
      if (demo) {
        demoStore.set((s) => ({ ...s, list: s.list.map((c) => (c.provider === p ? demoConnection(p, true) : c)) }));
        toast(t("settingsSheet.link.connected"), "success");
        return;
      }
      await run("connect", async () => {
        const res = await apiConnectChat(p);
        if (res.ok) return t("settingsSheet.link.connected");
        if (res.error !== "popup-closed") fail(res.error);
        return null;
      });
    },
    async disconnect(p) {
      if (demo) {
        demoStore.set((s) => ({ ...s, list: s.list.map((c) => (c.provider === p ? demoConnection(p, false) : c)) }));
        toast(t("settingsSheet.chat.disconnected"));
        return;
      }
      if (waiting) window.clearTimeout(waiting.timer);
      waiting = null;
      await run("disconnect", async () => {
        await apiDisconnectChat(p);
        return t("settingsSheet.chat.disconnected");
      });
    },
    update(p, patch) {
      if (demo) {
        demoStore.set((s) => ({ ...s, list: applyPatch(s.list, p, patch) }));
        return;
      }
      edits += 1;
      store.set((s) => ({ ...s, list: applyPatch(s.list, p, patch) }));
      const prev = waiting?.provider === p && waiting.epoch === getSessionEpoch() ? waiting.patch : {};
      if (waiting?.provider === p) window.clearTimeout(waiting.timer);
      else flush();
      waiting = { provider: p, patch: mergePatch(prev, patch), epoch: getSessionEpoch(), timer: window.setTimeout(flush, SAVE_DELAY) };
    },
    async sendNow(p) {
      if (demo) {
        toast(t("settingsSheet.chat.sent"), "success");
        return;
      }
      await run("send", async () => {
        await apiSendChatNow(p);
        return t("settingsSheet.chat.sent");
      });
    },
  };
}
