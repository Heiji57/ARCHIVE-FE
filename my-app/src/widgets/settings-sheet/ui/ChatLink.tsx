import { useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import type { ChatProvider } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { ICON_STROKE } from "@/shared/ui/icons";
import { LEAD_MINUTES } from "../model/chatState";
import { useChat } from "../model/useChat";
import { DiscordMark, SlackMark } from "./brand";
import { Btn, MenuItem, MoreMenu, Seg, TimeInput, Toggle } from "./controls";
import { Row } from "./Row";
import { WhyModal } from "./WhyModal";

const NAMES: Record<ChatProvider, string> = { discord: "Discord", slack: "Slack" };

/** 메신저 연동 카드. 모양은 GitHub, Google Calendar 카드와 같다. */
export function ChatCard({ provider }: { provider: ChatProvider }) {
  const { t } = useTranslation();
  const chat = useChat();
  const [why, setWhy] = useState(false);
  const whyBtn = useRef<HTMLButtonElement>(null);
  const name = NAMES[provider];
  const icon = provider === "discord" ? <DiscordMark /> : <SlackMark />;
  const state = chat.state(provider);
  const account = chat.get(provider)?.accountName;
  const connected = state === "ok" || state === "blocked";
  const close = () => {
    setWhy(false);
    requestAnimationFrame(() => whyBtn.current?.focus());
  };
  return (
    <article className={`sxl1-c ${state === "blocked" ? "warn" : state === "ok" ? "ok" : "off"}`} aria-label={name}>
      <div className="sxl1-h">
        <span className="sxl-i">{icon}</span>
        <span className="sxl-nm">
          <b>{name}</b>
          {state === "blocked" ? (
            <span className="sxl-sl warn">
              <span className="sxn-w">{t("settingsSheet.warn")}</span>
              <span className="sxl-st1">{t("settingsSheet.chat.blocked")}</span>
              <button type="button" className="sxl-why" aria-haspopup="dialog" aria-expanded={why} ref={whyBtn} onClick={() => setWhy(true)}>
                {t("settingsSheet.link.why")}
              </button>
            </span>
          ) : (
            <span className={`sxl-sl ${state === "ok" ? "ok" : "off"}`}>
              {state === "checking"
                ? t("settingsSheet.link.checking")
                : state === "error"
                  ? t("settingsSheet.chat.loadFailed")
                  : state === "soon"
                    ? t("settingsSheet.chat.soon")
                    : state === "ok"
                      ? account
                        ? t("settingsSheet.chat.okAs", { name: account })
                        : t("settingsSheet.link.ok")
                      : t("settingsSheet.link.off")}
            </span>
          )}
        </span>
        {connected ? (
          <span className="sxl-more">
            <MoreMenu label={t("settingsSheet.link.menu", { name })} trigger={<MoreHorizontal size={16} strokeWidth={ICON_STROKE} aria-hidden="true" />} menuClassName="sxl-mm">
              <MenuItem title={t("settingsSheet.link.disconnect")} desc={t("settingsSheet.chat.disconnectD")} danger disabled={!!chat.busy} onClick={() => void chat.disconnect(provider)} />
            </MoreMenu>
          </span>
        ) : null}
      </div>
      <div className="sxl1-f">
        {state === "off" ? (
          <Btn kind="p" disabled={!!chat.busy} onClick={() => void chat.connect(provider)}>
            {t("settingsSheet.link.connect", { name })}
          </Btn>
        ) : state === "blocked" ? (
          <Btn kind="w" disabled={!!chat.busy} onClick={() => void chat.connect(provider)}>
            {t("settingsSheet.chat.reconnect", { name })}
          </Btn>
        ) : state === "ok" ? (
          <Btn kind="q" disabled={!!chat.busy} onClick={() => void chat.sendNow(provider)}>
            {t("settingsSheet.chat.sendNow")}
          </Btn>
        ) : state === "error" ? (
          <Btn kind="q" onClick={chat.reload}>
            {t("common.retry")}
          </Btn>
        ) : null}
      </div>
      {why && state === "blocked" ? (
        <WhyModal
          icon={icon}
          title={t("settingsSheet.chat.blocked")}
          copy="chat"
          act={t("settingsSheet.chat.reconnect", { name })}
          onClose={close}
          onAct={() => {
            close();
            void chat.connect(provider);
          }}
        />
      ) : null}
    </article>
  );
}

export function DcScheduleRow() {
  const { t } = useTranslation();
  const chat = useChat();
  const c = chat.get("discord");
  if (!c?.connected) return null;
  const title = t("settingsSheet.row.dcSchedule.t");
  return (
    <Row id="dcSchedule" title={title} desc={t("settingsSheet.row.dcSchedule.d")}>
      <span className="sx-tr">
        {c.schedule.enabled ? (
          <Seg
            value={String(c.schedule.leadMinutes)}
            label={t("settingsSheet.chat.lead")}
            options={LEAD_MINUTES.map((n) => [String(n), n ? t("settingsSheet.chat.leadN", { n }) : t("settingsSheet.chat.lead0")] as const)}
            onChange={(v) => {
              const leadMinutes = LEAD_MINUTES.find((n) => String(n) === v);
              if (leadMinutes !== undefined) chat.update("discord", { schedule: { leadMinutes } });
            }}
          />
        ) : null}
        <Toggle on={c.schedule.enabled} label={title} onChange={(enabled) => chat.update("discord", { schedule: { enabled } })} />
      </span>
    </Row>
  );
}

export function DcFreeSlotRow() {
  const { t } = useTranslation();
  const chat = useChat();
  const c = chat.get("discord");
  if (!c?.connected) return null;
  const title = t("settingsSheet.row.dcFreeSlot.t");
  return (
    <Row id="dcFreeSlot" title={title} desc={t("settingsSheet.row.dcFreeSlot.d")}>
      <Toggle on={c.freeSlot.enabled} label={title} onChange={(enabled) => chat.update("discord", { freeSlot: { enabled } })} />
    </Row>
  );
}

export function DcRetroRow() {
  const { t } = useTranslation();
  const chat = useChat();
  const c = chat.get("discord");
  if (!c?.connected) return null;
  const title = t("settingsSheet.row.dcRetro.t");
  return (
    <Row id="dcRetro" title={title} desc={t("settingsSheet.row.dcRetro.d")}>
      <span className="sx-tr">
        {c.retro.enabled ? <TimeInput value={c.retro.at} label={t("settingsSheet.chat.retroAt")} onChange={(at) => chat.update("discord", { retro: { at } })} /> : null}
        <Toggle on={c.retro.enabled} label={title} onChange={(enabled) => chat.update("discord", { retro: { enabled } })} />
      </span>
    </Row>
  );
}
