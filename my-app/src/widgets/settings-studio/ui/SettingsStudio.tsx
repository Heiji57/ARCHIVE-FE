import type { ReactNode } from "react";
import type { AppSettings } from "@/app/model/settings";
import type { TranslationKey } from "@/shared/lib/i18n";
import { useTranslation } from "@/shared/lib/i18n";
import { AutoSummaryCard } from "./AutoSummaryCard";
import { AiSettingsCard } from "./AiSettingsCards";
import { CalendarCard } from "./CalendarCard";
import { ExportCard, TrashCard } from "./DataCards";
import { TagsCard, UserCalendarsCard } from "./CalendarsAndTagsCards";
import { GithubCard } from "./GithubCard";
import { LanguageCard } from "./LanguageCard";
import { NotificationsCard } from "./NotificationsCard";
import { ProfileCard } from "./ProfileCard";
import { RegionTimezoneCard } from "./RegionTimezoneCard";
import {
  NotificationPrefRows,
  WeekStartRow,
  WorkScheduleRows,
} from "./ScheduleSettingsCards";
import { SessionsCard } from "./SessionsCard";
import { TemplatesCard } from "./TemplatesCard";
import { TodoRangeCard } from "./TodoRangeCard";
import { WritingCard } from "./WritingCard";

function SettingsSection({
  label,
  hint,
  children,
}: {
  label: TranslationKey;
  hint: TranslationKey;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section className="settings-section">
      <div className="settings-section-head">
        <h2 className="settings-section-label">{t(label)}</h2>
        <p className="settings-section-hint">{t(hint)}</p>
      </div>
      {children}
    </section>
  );
}

export function SettingsStudio() {
  return (
    <div className="page settings-page">
      <SettingsSection label="settings.section.profile" hint="settings.group.profile.hint">
        <div className="settings-card settings-list">
          <ProfileCard />
        </div>
      </SettingsSection>

      <SettingsSection
        label="settings.section.preferences"
        hint="settings.group.preferences.hint"
      >
        <div className="settings-card settings-list">
          <LanguageCard />
          <RegionTimezoneCard />
          <WeekStartRow />
          <TodoRangeCard />
          <NotificationsCard />
        </div>
      </SettingsSection>

      <SettingsSection label="settings.section.work" hint="settings.group.work.hint">
        <div className="settings-card settings-list">
          <WorkScheduleRows />
        </div>
      </SettingsSection>

      <SettingsSection
        label="settings.section.notificationPrefs"
        hint="settings.group.notificationPrefs.hint"
      >
        <div className="settings-card settings-list">
          <NotificationPrefRows />
        </div>
      </SettingsSection>

      <SettingsSection
        label="settings.section.autoSummary"
        hint="settings.autoSummary.description"
      >
        <div className="settings-card settings-list">
          <AutoSummaryCard />
        </div>
      </SettingsSection>

      {/* 외부 서비스 연동 — 각 서비스를 독립 섹션으로 분리(풀 width). */}
      {/* 계정 구분(accountType)이 없어졌다 — GitHub 카드는 항상 보여 연결할 수 있게 한다. */}
      <SettingsSection
        label="settings.section.github"
        hint="settings.group.github.hint"
      >
        <GithubCard />
      </SettingsSection>

      <SettingsSection
        label="settings.section.calendar"
        hint="settings.group.calendar.hint"
      >
        <CalendarCard />
      </SettingsSection>

      <SettingsSection label="settings.section.calendars" hint="settings.group.calendars.hint">
        <UserCalendarsCard />
      </SettingsSection>

      <SettingsSection label="settings.section.tags" hint="settings.group.tags.hint">
        <TagsCard />
      </SettingsSection>

      <SettingsSection label="settings.section.ai" hint="settings.group.ai.hint">
        <AiSettingsCard />
      </SettingsSection>

      <SettingsSection label="settings.section.data" hint="settings.group.data.hint">
        <div className="data-cards">
          <TrashCard />
          <ExportCard />
        </div>
      </SettingsSection>

      <SettingsSection
        label="settings.section.security"
        hint="settings.group.security.hint"
      >
        <div className="settings-grid">
          <SessionsCard />
        </div>
      </SettingsSection>

      <SettingsSection
        label="settings.section.writing"
        hint="settings.group.writing.hint"
      >
        <div className="settings-card settings-list">
          <WritingCard />
        </div>
      </SettingsSection>

      <SettingsSection
        label="settings.section.templates"
        hint="settings.group.templates.hint"
      >
        <TemplatesCard />
      </SettingsSection>
    </div>
  );
}

export type { AppSettings };
