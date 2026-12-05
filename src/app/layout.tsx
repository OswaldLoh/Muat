import { ReticleDev } from './reticle-dev';
import type { Metadata } from "next";
import { Host_Grotesk, Instrument_Sans, Noto_Sans_SC } from "next/font/google";
import { LocaleProvider } from "@/presentation/i18n/provider";
import { getLocale, getT } from "@/presentation/i18n/server";
import { LOCALE_LABELS } from "@/presentation/i18n/locales";
import "./globals.css";

const display = Host_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const body = Instrument_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

/** Chinese glyphs: the Latin fonts above have none. Loaded in pieces by the browser, and only when Chinese text is on the page. */
const cjk = Noto_Sans_SC({
  variable: "--font-cjk",
  weight: ["400", "500", "700"],
  preload: false,
  display: "swap",
});

/**
 * The language comes from a cookie, so every page renders per request (the page is cheap and mostly client-side).
 * Without this, Cache Components rejects reading the cookie outside <Suspense>.
 */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("meta.title"), description: t("meta.description") };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={LOCALE_LABELS[locale].htmlLang} className={`${display.variable} ${body.variable} ${cjk.variable}`}>
      <body>
        {process.env.NODE_ENV === 'development' ? <ReticleDev /> : null}
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
