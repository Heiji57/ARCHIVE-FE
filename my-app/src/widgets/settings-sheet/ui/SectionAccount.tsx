import { useEffect, useRef, useState } from "react";
import { clearPendingAccountDelete, hasPendingAccountDelete, markPendingAccountDelete } from "@/app/lib/pendingAccountDelete";
import { useArchiveApp } from "@/app/providers/useArchiveApp";
import { apiErrorMessageKey } from "@/shared/api";
import { isDemoMode } from "@/shared/lib/demoMode";
import { useTranslation } from "@/shared/lib/i18n";
import { useFeatureSource, useServerFeature } from "@/shared/lib/serverFeatures";
import { DEMO_PROFILE } from "../model/demo";
import { createStore } from "../model/store";
import { useToast } from "../model/useToast";
import { Btn } from "./controls";
import { Card, MoreRow, Row, Sub } from "./Row";
import type { RowViewProps } from "./rowTypes";

/** 데모 이름(화면 안 상태). 실제 모드는 currentUser.displayName 과 PATCH /auth/me. */
const demoName = createStore(DEMO_PROFILE.name);

function useProfileName(): [string, (v: string) => void] {
  const { state, updateProfile } = useArchiveApp();
  const demo = demoName.use();
  if (isDemoMode() && !state.currentUser) return [demo, (v) => demoName.set(v)];
  return [state.currentUser?.displayName ?? "", (v) => updateProfile({ displayName: v })];
}

export function NameRow() {
  const { t } = useTranslation();
  const toast = useToast();
  const { state, uploadAvatar, removeAvatar } = useArchiveApp();
  const avatar = useServerFeature("avatar");
  const photoSource = useFeatureSource("avatar");
  const user = state.currentUser;
  const [name, setName] = useProfileName();
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const commit = () => {
    const v = draft.trim();
    if (v && v !== name) setName(v);
    else setDraft(name);
  };
  const errorText = (code: string) => {
    const key = apiErrorMessageKey(code);
    return key ? t(key) : t("auth.error.network");
  };
  // 사진: POST/DELETE /auth/me/avatar (png/jpeg/webp, 2MB 이하). 데모는 서버가 없어 올리지 않는다.
  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    const res = await uploadAvatar(file);
    setBusy(false);
    if (!res.ok) toast(errorText(res.code), "warning");
    if (fileRef.current) fileRef.current.value = "";
  };
  const onRemove = async () => {
    setBusy(true);
    const res = await removeAvatar();
    setBusy(false);
    if (!res.ok) toast(errorText(res.code), "warning");
  };
  const live = photoSource === "live" && !!user;
  return (
    <Row
      id="name"
      wide
      title={avatar ? t("settingsSheet.row.name.t") : t("settingsSheet.acct.nameOnly")}
      desc={t("settingsSheet.row.name.d")}
    >
      <div className="sx-prof">
        <span className="sx-av" aria-hidden="true">
          {live && user?.avatarUrl ? (
            // 서버가 준 주소(운영 CDN 절대 주소 / 개발 상대 경로)를 그대로 쓴다.
            <img src={user.avatarUrl} alt="" />
          ) : (
            (draft.trim()[0] ?? "?").toUpperCase()
          )}
        </span>
        <input
          className="sx-in"
          value={draft}
          maxLength={30}
          aria-label={t("settingsSheet.acct.nameOnly")}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
        {avatar && live ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => void onPick(e.target.files?.[0])}
            />
            <Btn disabled={busy} onClick={() => fileRef.current?.click()}>
              {t("settingsSheet.acct.photo")}
            </Btn>
            {user?.avatarUrl ? (
              <Btn disabled={busy} onClick={() => void onRemove()}>
                {t("settings.profile.photo.remove")}
              </Btn>
            ) : null}
          </>
        ) : null}
        {avatar && !live ? <Btn onClick={() => toast(t("settingsSheet.soon"))}>{t("settingsSheet.acct.photo")}</Btn> : null}
      </div>
    </Row>
  );
}

export function EmailRow() {
  const { state } = useArchiveApp();
  const { t } = useTranslation();
  const user = state.currentUser;
  const demo = isDemoMode() && !user;
  const via = demo
    ? t("settingsSheet.acct.via.google")
    : user?.oauthProvider === "google"
      ? t("settingsSheet.acct.via.google")
      : user?.oauthProvider === "github"
        ? t("settingsSheet.acct.via.github")
        : t("settingsSheet.acct.via.email");
  return (
    <Row id="email" title={t("settingsSheet.row.email.t")} desc={via}>
      <span className="sx-val">{demo ? DEMO_PROFILE.email : (user?.email ?? "")}</span>
    </Row>
  );
}

export function LogoutRow() {
  const { state, logout } = useArchiveApp();
  const { t } = useTranslation();
  // 데모(로그인 전)는 서버 로그아웃을 부르지 않고 로그인 화면으로(사용자 메뉴와 같게).
  if (isDemoMode() && !state.currentUser) {
    return (
      <Row id="logout" title={t("settingsSheet.row.logout.t")} desc={t("settingsSheet.acct.via.demo")}>
        <Btn onClick={() => window.location.assign("/login")}>{t("settingsSheet.acct.login")}</Btn>
      </Row>
    );
  }
  return (
    <Row id="logout" title={t("settingsSheet.row.logout.t")} desc={t("settingsSheet.row.logout.d")}>
      <Btn onClick={logout}>{t("settingsSheet.row.logout.t")}</Btn>
    </Row>
  );
}

export function DeleteRow({ force }: RowViewProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { state, deleteAccount, logout } = useArchiveApp();
  const source = useFeatureSource("accountDelete");
  const user = state.currentUser;
  const [name] = useProfileName();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  // 다시 로그인하고 돌아왔으면(이 계정의 표시가 있으면) 이 줄을 펼친 채로 이어서 진행한다.
  const [resumed] = useState(() => hasPendingAccountDelete(user?.id));
  useEffect(() => {
    if (resumed) clearPendingAccountDelete();
  }, [resumed]);
  if (source === "off") return null;
  const live = source === "live" && !!user;
  // 서버 확인 값: 표시 이름(그대로) 또는 이메일(대소문자 무시). 이름이 없는 계정은 이메일.
  const needEmail = live && user?.hasServerDisplayName === false;
  const target = needEmail ? (user?.email ?? "") : name;
  const errorText = (code: string) => {
    const key = apiErrorMessageKey(code);
    return key ? t(key) : t("auth.error.network");
  };
  const submit = async () => {
    if (!live) {
      // 데모는 서버가 없어 지우지 않는다.
      toast(t("settingsSheet.acct.delDemo"));
      setTyped("");
      return;
    }
    if (needsReauth) {
      // 최근 10분 안 로그인이 필요(403 AUTH_REAUTH_REQUIRED) — 다시 로그인한 뒤 이어서 삭제한다.
      if (user) markPendingAccountDelete(user.id);
      logout();
      return;
    }
    setBusy(true);
    setError(null);
    const res = await deleteAccount(typed.trim());
    setBusy(false);
    if (res.ok) return; // 로그아웃되어 화면이 바뀐다.
    if (res.code === "AUTH_REAUTH_REQUIRED") {
      setNeedsReauth(true);
      return;
    }
    setError(errorText(res.code));
  };
  return (
    <MoreRow id="delete" danger defaultOpen={force || resumed} title={t("settingsSheet.row.delete.t")} desc={t("settingsSheet.row.delete.d")}>
      <div className="sx-danger">
        {needsReauth ? (
          <p role="alert">
            <b>{t("settings.account.delete.reauthTitle")}</b> {t("settings.account.delete.reauthMessage")}
          </p>
        ) : (
          <label>
            <span>
              {resumed ? <>{t("settings.account.delete.resumed")} </> : null}
              {t("settingsSheet.acct.delA")} <b>{target}</b> {t("settingsSheet.acct.delB")}
              {live && !needEmail && user ? <> {t("settingsSheet.acct.delOr", { email: user.email })}</> : null}
            </span>
            <input className="sx-in" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
        {error ? (
          <p role="alert" className="sx-err">
            {error}
          </p>
        ) : null}
        <Btn kind="danger" disabled={busy || (!needsReauth && (live ? typed.trim() === "" : !name || typed !== name))} onClick={() => void submit()}>
          {needsReauth ? t("settings.account.delete.reauthAction") : t("settingsSheet.acct.delBtn")}
        </Btn>
      </div>
    </MoreRow>
  );
}

export function SectionAccount() {
  const { t } = useTranslation();
  const del = useServerFeature("accountDelete");
  return (
    <>
      <Card>
        <NameRow />
        <EmailRow />
        <LogoutRow />
      </Card>
      {del ? (
        <>
          <Sub>{t("settingsSheet.more")}</Sub>
          <Card>
            <DeleteRow />
          </Card>
        </>
      ) : null}
    </>
  );
}
