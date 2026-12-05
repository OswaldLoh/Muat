import { en, type TranslationKey } from './dictionaries/en'
import { ms } from './dictionaries/ms'
import { zh } from './dictionaries/zh'
import type { Locale } from './locales'

const dictionaries: Record<Locale, Record<TranslationKey, string>> = { en, ms, zh }

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string

/** Text for `key` in `locale`, with `{name}` placeholders filled from `vars`. Falls back to English, never to a blank. */
export function translate(locale: Locale, key: TranslationKey, vars?: Record<string, string | number>): string {
  const text = dictionaries[locale][key] ?? en[key]
  return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text
}

export const translator = (locale: Locale): Translate => (key, vars) => translate(locale, key, vars)
