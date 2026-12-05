import 'server-only'
import { cookies, headers } from 'next/headers'
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, localeFromAcceptLanguage, type Locale } from './locales'
import { translator, type Translate } from './translate'

/** The visitor's language: their saved choice, else their browser's, else English. */
export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value
  if (isLocale(saved)) return saved
  return localeFromAcceptLanguage((await headers()).get('accept-language')) ?? DEFAULT_LOCALE
}

/** Translator for server components. */
export async function getT(): Promise<Translate> {
  return translator(await getLocale())
}
