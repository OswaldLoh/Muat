"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { LOCALE_COOKIE, type Locale } from "./locales";
import { translator, type Translate } from "./translate";

type Value = { locale: Locale; t: Translate; setLocale: (locale: Locale) => void };

const LocaleContext = createContext<Value | null>(null);

/** Gives client components the language the server rendered with, and a way to change it. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const router = useRouter();
  const setLocale = useCallback(
    (next: Locale) => {
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      router.refresh();
    },
    [router],
  );
  const value = useMemo(() => ({ locale, t: translator(locale), setLocale }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n(): Value {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useI18n needs a LocaleProvider above it");
  return value;
}

/** `const t = useT()` in client components. */
export const useT = (): Translate => useI18n().t;
