/**
 * 구조화 정리(TopicDigestResponse.structured) 보기.
 * AI 가 쓴 글이므로 모두 일반 텍스트로만 렌더링한다(마크다운·HTML·원격 이미지 금지 — 지시서 7.1).
 * 테마 색은 순서(t1, t2 …)로 팔레트에서 고른다. 근거는 sources 맵으로 현재 제목·상태를 보여 준다.
 */
import type { DigestSourceInfo, StructuredDigest } from "@/entities/topic/model/types";
import { paletteColor } from "@/entities/todo/lib/tagColor";
import { useTranslation } from "@/shared/lib/i18n";

const TODO_STATUS_KEY = {
  "not-start": "todo.col.notStart.ko",
  "in-progress": "todo.col.inProgress.ko",
  done: "todo.col.done.ko",
} as const;

export function StructuredDigestView({
  structured,
  sources,
  onOpenEntry,
}: {
  structured: StructuredDigest;
  sources: Record<string, DigestSourceInfo> | null | undefined;
  /** 근거 회고 열기(할 일 근거는 제목·상태만 보여 준다). */
  onOpenEntry?: (entryId: string) => void;
}) {
  const { t } = useTranslation();
  const statusLabel = (status: string) =>
    status in TODO_STATUS_KEY ? t(TODO_STATUS_KEY[status as keyof typeof TODO_STATUS_KEY]) : status;
  return (
    <div className="structured-digest">
      <p className="structured-digest-summary">{structured.summary}</p>
      {structured.themes.map((theme, i) => (
        <section key={theme.key} className="structured-digest-theme">
          <h4 className="structured-digest-theme-name">
            <span
              className="manage-dot"
              style={{ background: paletteColor(`c${(i % 8) + 1}`) ?? undefined }}
            />
            {theme.name}
          </h4>
          <p className="setting-row-desc">{theme.summary}</p>
          <ul className="structured-digest-items">
            {theme.items.map((item, j) => {
              const info = sources?.[item.source.id];
              return (
                <li key={`${item.source.id}-${j}`}>
                  <span className="manage-meta">{item.dateKey}</span> <span>{item.text}</span>{" "}
                  {info && info.kind === "entry" ? (
                    <button
                      type="button"
                      className="structured-digest-source"
                      onClick={() => onOpenEntry?.(item.source.id)}
                    >
                      {info.title || t("trash.kind.entry")}
                    </button>
                  ) : info ? (
                    <span className="structured-digest-source">
                      {info.title || t("trash.kind.todo")}
                      {info.status ? ` · ${statusLabel(info.status)}` : ""}
                    </span>
                  ) : sources ? (
                    <span className="manage-meta">{t("topic.digest.sourceGone")}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
