/**
 * 프로필(이름·사진)과 계정 삭제.
 *  - 사진: POST/DELETE /auth/me/avatar (png/jpeg/webp, 2MB 이하)
 *  - 이름: PATCH /auth/me { displayName }
 *  - 계정 삭제: DELETE /auth/me { confirm } — 403 AUTH_REAUTH_REQUIRED 면 다시 로그인 후 재시도
 */
import { useEffect, useRef, useState } from "react";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { apiErrorMessageKey } from "@/shared/api";
import { useTranslation } from "@/shared/lib/i18n";
import { ConfirmModal } from "@/shared/ui";
import { SettingRow } from "./SettingRow";

/** 재로그인 후 계정 삭제 다이얼로그를 다시 열기 위한 표시(세션 한정, 민감 정보 없음). */
const PENDING_DELETE_KEY = "archive.pendingAccountDelete";

function readPendingDelete(): boolean {
  try {
    return sessionStorage.getItem(PENDING_DELETE_KEY) === "1";
  } catch {
    return false;
  }
}

function writePendingDelete(on: boolean) {
  try {
    if (on) sessionStorage.setItem(PENDING_DELETE_KEY, "1");
    else sessionStorage.removeItem(PENDING_DELETE_KEY);
  } catch {
    /* 저장소 접근 불가 — 무시 */
  }
}

export function ProfileCard() {
  const { state, updateProfile, uploadAvatar, removeAvatar, deleteAccount, logout } =
    useArchiveApp();
  const { t } = useTranslation();
  const user = state.currentUser;
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(user?.displayName ?? "");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  // 계정 삭제 다이얼로그
  const [resumed] = useState(readPendingDelete);
  const [deleteOpen, setDeleteOpen] = useState(resumed);
  const [confirmText, setConfirmText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);

  useEffect(() => {
    // 재로그인해서 돌아왔으면 표시를 지운다(다이얼로그는 이미 열려 있다).
    if (resumed) writePendingDelete(false);
  }, [resumed]);

  if (!user) return null;

  const errorText = (code: string) => {
    const key = apiErrorMessageKey(code);
    return key ? t(key) : t("auth.error.network");
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError(null);
    const res = await uploadAvatar(file);
    setAvatarBusy(false);
    if (!res.ok) setAvatarError(errorText(res.code));
    if (fileRef.current) fileRef.current.value = "";
  };

  const onRemoveAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError(null);
    const res = await removeAvatar();
    setAvatarBusy(false);
    if (!res.ok) setAvatarError(errorText(res.code));
  };

  const closeDelete = () => {
    setDeleteOpen(false);
    setConfirmText("");
    setDeleteError(null);
    setNeedsReauth(false);
  };

  const onConfirmDelete = async () => {
    if (needsReauth) {
      // 다시 로그인 → 로그인 후 설정에서 다이얼로그가 다시 열린다.
      writePendingDelete(true);
      logout();
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    const res = await deleteAccount(confirmText);
    setDeleteBusy(false);
    if (res.ok) return; // 로그아웃되어 화면이 바뀐다.
    if (res.code === "AUTH_REAUTH_REQUIRED") {
      setNeedsReauth(true);
      return;
    }
    setDeleteError(errorText(res.code));
  };

  const initial = user.displayName?.[0]?.toUpperCase() ?? "?";

  return (
    <>
      <SettingRow label={t("settings.profile.photo.label")} description={t("settings.profile.photo.hint")}>
        <div className="profile-avatar-row">
          {user.avatarUrl ? (
            // 서버가 준 주소(운영 CDN 절대 주소 / 개발 상대 경로)를 그대로 쓴다.
            <img className="profile-avatar-img" src={user.avatarUrl} alt="" />
          ) : (
            <span className="profile-avatar-img profile-avatar-fallback" aria-hidden="true">
              {initial}
            </span>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => void onPickFile(e.target.files?.[0])}
          />
          <button
            type="button"
            className="btn btn-utility"
            disabled={avatarBusy}
            onClick={() => fileRef.current?.click()}
          >
            {t("settings.profile.photo.upload")}
          </button>
          {user.avatarUrl ? (
            <button
              type="button"
              className="btn btn-utility"
              disabled={avatarBusy}
              onClick={() => void onRemoveAvatar()}
            >
              {t("settings.profile.photo.remove")}
            </button>
          ) : null}
        </div>
        {avatarError ? (
          <p className="setting-row-desc profile-error" role="alert">
            {avatarError}
          </p>
        ) : null}
      </SettingRow>

      <SettingRow label={t("settings.profile.name.label")} htmlFor="settings-display-name">
        <input
          id="settings-display-name"
          className="archive-input profile-name-input"
          value={name}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const next = name.trim();
            if (next && next !== user.displayName) updateProfile({ displayName: next });
            else setName(user.displayName);
          }}
        />
      </SettingRow>

      <SettingRow label={t("settings.profile.email.label")}>
        <span className="setting-row-desc">{user.email}</span>
      </SettingRow>

      <SettingRow
        label={t("settings.account.delete.label")}
        description={t("settings.account.delete.hint")}
      >
        <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
          {t("settings.account.delete.button")}
        </button>
      </SettingRow>

      <ConfirmModal
        open={deleteOpen}
        tone={needsReauth ? "default" : "danger"}
        title={
          needsReauth
            ? t("settings.account.delete.reauthTitle")
            : t("settings.account.delete.title")
        }
        message={
          needsReauth ? (
            <p style={{ margin: 0 }}>{t("settings.account.delete.reauthMessage")}</p>
          ) : (
            <div className="profile-delete-body">
              {resumed ? <p style={{ margin: 0 }}>{t("settings.account.delete.resumed")}</p> : null}
              <p style={{ margin: 0 }}>
                {t("settings.account.delete.message", { name: user.displayName, email: user.email })}
              </p>
              <input
                className="archive-input"
                autoFocus
                aria-label={t("settings.account.delete.inputLabel")}
                placeholder={user.email}
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
              {deleteError ? (
                <p className="profile-error" role="alert" style={{ margin: 0 }}>
                  {deleteError}
                </p>
              ) : null}
            </div>
          )
        }
        confirmLabel={
          needsReauth
            ? t("settings.account.delete.reauthAction")
            : t("settings.account.delete.confirm")
        }
        cancelLabel={t("common.cancel")}
        confirmDisabled={!needsReauth && (deleteBusy || confirmText.trim() === "")}
        onConfirm={() => void onConfirmDelete()}
        onCancel={closeDelete}
      />
    </>
  );
}
