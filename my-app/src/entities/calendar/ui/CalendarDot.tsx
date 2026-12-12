import { paletteColor } from "@/shared/lib/palette";
import { useTranslation } from "@/shared/lib/i18n";
import { useUserColors } from "@/shared/lib/userColors";

/**
 * 할 일이 속한 사용자 캘린더 색 점. calendarId null = 기본 캘린더.
 * 캘린더가 하나뿐이거나(구분할 필요 없음) 목록이 없으면(mock·로딩 중) 그리지 않는다.
 */
export function CalendarDot({ calendarId }: { calendarId: string | null | undefined }) {
  const { calendars } = useUserColors();
  const { t } = useTranslation();
  if (calendars.length < 2) return null;
  const cal =
    calendars.find((c) => c.id === calendarId) ?? calendars.find((c) => c.isDefault) ?? null;
  const color = paletteColor(cal?.color);
  if (!cal || !color) return null;
  return (
    <span
      className="calendar-dot"
      title={cal.isDefault ? t("calendars.defaultName") : cal.name}
      aria-hidden="true"
      style={{ background: color }}
    />
  );
}
