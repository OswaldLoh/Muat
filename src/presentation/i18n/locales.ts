/** Languages the interface is available in. English is the source; the others must define every key. */
export const LOCALES = ['en', 'ms', 'zh'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

/** Cookie holding the chosen language. Read on the server so the first paint is already translated. */
export const LOCALE_COOKIE = 'muat_lang'

/** Name of each language in its own language, for the switch. */
export const LOCALE_LABELS: Record<Locale, { short: string; name: string; htmlLang: string; dateLocale: string }> = {
  en: { short: 'EN', name: 'English', htmlLang: 'en', dateLocale: 'en-MY' },
  ms: { short: 'BM', name: 'Bahasa Melayu', htmlLang: 'ms', dateLocale: 'ms-MY' },
  zh: { short: '中文', name: '中文', htmlLang: 'zh-Hans', dateLocale: 'zh-Hans-MY' },
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** First supported language in an Accept-Language header ("ms-MY,ms;q=0.9,en;q=0.8"), else null. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  for (const part of (header ?? '').split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase()
    if (tag.startsWith('ms') || tag.startsWith('id')) return 'ms'
    if (tag.startsWith('zh')) return 'zh'
    if (tag.startsWith('en')) return 'en'
  }
  return null
}
