/**
 * 사용자 캘린더(GET/POST /calendars, PATCH/DELETE /calendars/{id})와
 * 태그 관리(GET /todos/tags, PATCH/DELETE /todos/tags/{name}, PUT /todos/tags/order).
 * 서버 전용 기능 — mock/데모 모드에서는 안내만 보여 준다.
 */
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useServerFeature } from "@/app/providers/useServerFeature";
import {
  PALETTE_COLORS,
  type PaletteColor,
  type UserCalendar,
} from "@/entities/calendar/model/types";
import { paletteColor, tagColor } from "@/entities/todo/lib/tagColor";
import type { TagInfo } from "@/entities/todo/model/types";
import {
  apiCreateUserCalendar,
  apiDeleteTag,
  apiDeleteUserCalendar,
  apiErrorMessageKey,
  apiListTags,
  apiListUserCalendars,
  apiReorderTags,
  apiUpdateTag,
  apiUpdateUserCalendar,
  isApiError,
} from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { useUserColors } from "@/shared/lib/userColors";
import { ConfirmModal, ServerOnlyNotice } from "@/shared/ui";

/** api.yaml 캘린더 이름 최대 길이. */
const CALENDAR_NAME_MAX = 50;

function useErrorText() {
  const { t } = useTranslation();
  return useCallback(
    (e: unknown) => {
      const key = isApiError(e) ? apiErrorMessageKey(e.code) : null;
      return key ? t(key) : t("auth.error.network");
    },
    [t],
  );
}

function ColorPicker({
  value,
  onChange,
  label,
}: {
  value: string | null;
  onChange: (c: PaletteColor) => void;
  label: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="palette-picker" role="radiogroup" aria-label={label}>
      {PALETTE_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={t(`palette.${c}`)}
          title={t(`palette.${c}`)}
          className="palette-swatch"
          data-active={value === c}
          style={{ background: paletteColor(c) ?? undefined }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}

// ─── 사용자 캘린더 ────────────────────────────────────────────────────────────

export function UserCalendarsCard() {
  const enabled = useServerFeature();
  const { t } = useTranslation();
  if (!enabled) return <ServerOnlyNotice message={t("integration.serverOnly")} />;
  return <UserCalendarsInner />;
}

function UserCalendarsInner() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [items, setItems] = useState<UserCalendar[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<UserCalendar | null>(null);
  const [busy, setBusy] = useState(false);
  const { refresh: refreshColors } = useUserColors();

  const load = useCallback(() => {
    apiListUserCalendars()
      .then((list) => setItems(list))
      .catch((e) => setError(errorText(e)));
  }, [errorText]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      load();
      refreshColors(); // 캘린더 뷰의 색 점·할 일 상세의 캘린더 선택도 갱신
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-card manage-list">
      {items === null ? <p className="setting-row-desc">{t("common.loading")}</p> : null}
      {items?.map((cal) => (
        <div key={cal.id} className="manage-row">
          <span className="manage-dot" style={{ background: paletteColor(cal.color) ?? undefined }} />
          {cal.isDefault ? (
            // 기본 캘린더는 서버 이름("default") 대신 번역된 이름을 보여 주고 이름은 바꾸지 않는다.
            <span className="manage-title">{t("calendars.defaultName")}</span>
          ) : (
            <input
              className="archive-input manage-name"
              defaultValue={cal.name}
              aria-label={t("calendars.name")}
              maxLength={CALENDAR_NAME_MAX}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== cal.name) void run(() => apiUpdateUserCalendar(cal.id, { name }));
                else e.target.value = cal.name;
              }}
            />
          )}
          {cal.isDefault ? <span className="manage-badge">{t("calendars.default")}</span> : null}
          <ColorPicker
            label={t("calendars.color")}
            value={cal.color}
            onChange={(color) => void run(() => apiUpdateUserCalendar(cal.id, { color }))}
          />
          <label className="manage-check">
            <input
              type="checkbox"
              checked={cal.pushToGoogle}
              onChange={(e) =>
                void run(() => apiUpdateUserCalendar(cal.id, { pushToGoogle: e.target.checked }))
              }
            />
            {t("calendars.pushToGoogle")}
          </label>
          <button
            type="button"
            className="btn-icon"
            aria-label={t("common.delete")}
            title={cal.isDefault ? t("error.CALENDAR_DEFAULT_UNDELETABLE") : t("common.delete")}
            disabled={cal.isDefault}
            onClick={() => setPendingDelete(cal)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <form
        className="manage-row"
        onSubmit={(e) => {
          e.preventDefault();
          const name = newName.trim();
          if (!name) return;
          void run(async () => {
            await apiCreateUserCalendar({ name });
            setNewName("");
          });
        }}
      >
        <input
          className="archive-input manage-name"
          placeholder={t("calendars.addPlaceholder")}
          value={newName}
          maxLength={CALENDAR_NAME_MAX}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="btn btn-utility" disabled={busy || !newName.trim()}>
          {t("calendars.add")}
        </button>
      </form>
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
      <ConfirmModal
        open={pendingDelete !== null}
        tone="danger"
        title={t("calendars.deleteTitle", { name: pendingDelete?.name ?? "" })}
        message={t("calendars.deleteMessage")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          const target = pendingDelete;
          setPendingDelete(null);
          if (target) void run(() => apiDeleteUserCalendar(target.id));
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

// ─── 태그 ────────────────────────────────────────────────────────────────────

export function TagsCard() {
  const enabled = useServerFeature();
  const { t } = useTranslation();
  if (!enabled) return <ServerOnlyNotice message={t("integration.serverOnly")} />;
  return <TagsInner />;
}

function TagsInner() {
  const { applyTagChange } = useArchiveApp();
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [items, setItems] = useState<TagInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TagInfo | null>(null);
  const { refresh: refreshColors } = useUserColors();
  /** 순서 저장 요청을 하나씩 보내기 위한 꼬리(연속 클릭 시 뒤 요청이 앞 요청을 앞지르지 않게). */
  const reorderChain = useRef<Promise<unknown>>(Promise.resolve());

  const load = useCallback(() => {
    apiListTags()
      .then(setItems)
      .catch((e) => setError(errorText(e)));
  }, [errorText]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      load();
      refreshColors(); // 태그 점·칩·대시보드 색도 갱신
    } catch (e) {
      setError(errorText(e));
    }
  };

  const move = (index: number, delta: number) => {
    if (!items) return;
    const prev = items;
    const next = [...items];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next); // 낙관적
    const names = next.map((x) => x.name);
    reorderChain.current = reorderChain.current
      .then(() => apiReorderTags(names))
      .catch((e: unknown) => {
        setItems(prev); // 실패하면 되돌리고 서버 순서로 다시 맞춘다
        setError(errorText(e));
        load();
      });
  };

  return (
    <div className="settings-card manage-list">
      {items === null ? <p className="setting-row-desc">{t("common.loading")}</p> : null}
      {items?.length === 0 ? <p className="setting-row-desc">{t("tags.empty")}</p> : null}
      {items?.map((tag, i) => (
        <div key={tag.name} className="manage-row">
          <span className="manage-dot" style={{ background: tagColor(tag.name, tag.color) }} />
          <input
            className="archive-input manage-name"
            defaultValue={tag.name}
            aria-label={t("tags.name")}
            maxLength={20}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== tag.name)
                void run(async () => {
                  await apiUpdateTag(tag.name, { name });
                  applyTagChange(tag.name, name); // 이 태그를 단 로컬 할 일도 새 이름으로
                });
              else e.target.value = tag.name;
            }}
          />
          <span className="manage-badge">{t("tags.count", { n: tag.count })}</span>
          <ColorPicker
            label={t("tags.color")}
            value={tag.color}
            onChange={(color) => void run(() => apiUpdateTag(tag.name, { color }))}
          />
          <button
            type="button"
            className="btn-icon"
            aria-label={t("tags.moveUp")}
            disabled={i === 0}
            onClick={() => move(i, -1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={t("tags.moveDown")}
            disabled={i === items.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown size={14} />
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={t("common.delete")}
            onClick={() => setPendingDelete(tag)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {error ? (
        <p className="profile-error" role="alert">
          {error}
        </p>
      ) : null}
      <ConfirmModal
        open={pendingDelete !== null}
        tone="danger"
        title={t("tags.deleteTitle", { name: pendingDelete?.name ?? "" })}
        message={t("tags.deleteMessage", { n: pendingDelete?.count ?? 0 })}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          const target = pendingDelete;
          setPendingDelete(null);
          if (target)
            void run(async () => {
              await apiDeleteTag(target.name);
              applyTagChange(target.name, null); // 로컬 할 일에서도 떼어 낸다
            });
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
