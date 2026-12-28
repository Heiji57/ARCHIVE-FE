const cache = new Map<string, Intl.DateTimeFormat>();

/**
 * 언어와 옵션이 같으면 이미 만든 Intl.DateTimeFormat 을 돌려준다.
 * 만드는 비용이 커서, 카드마다 새로 만들면 할 일이 많은 화면이 눈에 띄게 멈춘다.
 * 시간대를 안 주면 만들 때의 기기 시간대로 굳으므로, 기기 시간대가 바뀌면 새로 만든다.
 */
export function dtf(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const device = options.timeZone ? "" : new Date().getTimezoneOffset();
  const key = `${locale}|${device}|${JSON.stringify(options)}`;
  let format = cache.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    cache.set(key, format);
  }
  return format;
}
