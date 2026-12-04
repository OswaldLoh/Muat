import { ReticleDev } from './reticle-dev';
import type { Metadata } from "next";
import { Host_Grotesk, Instrument_Sans } from "next/font/google";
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

export const metadata: Metadata = {
  title: "Muat — See it fit before you buy it",
  description:
    "Turn any sofa, table or wardrobe into a true-to-size 3D model and check it fits your room before you pay. Powered by Hi3D.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{process.env.NODE_ENV === 'development' ? <ReticleDev /> : null}{children}</body>
    </html>
  );
}
