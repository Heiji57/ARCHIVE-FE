/**
 * Mock AI summary content factory. Replace with real API later (Gemini / Claude).
 */
import { emptySummaryText } from "@/entities/entry/lib/recapMarkdown";
import type { Locale } from "@/app/model/settings";
import type {
  JournalEntry,
  RetrospectiveType,
} from "@/entities/entry/model/types";
import type { SummaryKind } from "@/entities/summary/model/types";
import type { Todo } from "@/entities/todo/model/types";
import { createId } from "@/shared/lib/id";
import { translate, type TranslationKey } from "@/shared/lib/i18n";

const KIND_TO_TYPE: Record<SummaryKind, RetrospectiveType> = {
  weekly: "weekly",
  monthly: "monthly",
  yearly: "yearly",
};

const KIND_LABEL_KEY: Record<SummaryKind, TranslationKey> = {
  weekly: "summary.kind.weekly",
  monthly: "summary.kind.monthly",
  yearly: "summary.kind.yearly",
};

function summaryTitle(kind: SummaryKind, locale: Locale): string {
  return translate(locale, "summary.mock.title", {
    kind: translate(locale, KIND_LABEL_KEY[kind]),
  });
}

/** 서버가 만드는 요약과 같은 모양: 제목 줄, 한 문장, 섹션(docs/superpowers/specs/2026-12-29-retro-recap-design.md 1번). */
export function buildSummaryContent(
  kind: SummaryKind,
  todos: Todo[],
  entries: JournalEntry[],
  locale: Locale,
): string {
  const done = todos.filter((t) => t.status === "done").length;
  const written = entries.filter((e) => e.retroType === "daily" && e.content.trim());
  if (!done && !written.length) return emptySummaryText(locale);

  const lines = [
    `# ${translate(locale, `retro.rc.mock.title.${kind}`, { n: done })}`,
    translate(locale, "retro.rc.mock.sentence", { done, written: written.length }),
  ];
  if (written.length) {
    lines.push("", `## ${translate(locale, "summary.mock.highlights")}`);
    for (const e of written.slice(0, 5)) {
      const text = e.content.replace(/^#{1,6}\s.*$/gm, "").replace(/^\s*[-*+]\s+/gm, "").replace(/\s+/g, " ").trim();
      lines.push(`- ${e.title.trim() || e.dateKey} (${e.dateKey})`);
      if (text) lines.push(`  - ${text.slice(0, 80)}${text.length > 80 ? "…" : ""}`);
    }
  }
  return lines.join("\n");
}

export function buildSummaryEntry(
  kind: SummaryKind,
  /** 기간의 시작일과 끝일(서버의 period_start, period_end). */
  period: { start: string; end: string },
  todos: Todo[],
  entries: JournalEntry[],
  existing: JournalEntry | null,
  locale: Locale,
): JournalEntry {
  return {
    folderId: null,
    githubPush: null,
    ...existing,
    id: existing?.id ?? createId("entry"),
    dateKey: period.start,
    periodEnd: period.end,
    updatedAt: new Date().toISOString(),
    title: summaryTitle(kind, locale),
    synced: false,
    isSummary: true,
    status: "completed",
    retroType: KIND_TO_TYPE[kind],
    content: buildSummaryContent(kind, todos, entries, locale),
  };
}

export { KIND_TO_TYPE };
