import { FAQ } from "@/presentation/landing/faq";
import { FitDemo } from "@/presentation/landing/fit-demo";
import { HashScroll } from "@/presentation/landing/hash-scroll";
import { Header } from "@/presentation/landing/header";
import {
  About,
  Closing,
  Features,
  Footer,
  Hero,
  Pricing,
  QuoteBand,
  Testimonials,
} from "@/presentation/landing/sections";

export default function LandingPage() {
  return (
    <>
      <HashScroll />
      <Header />
      <main id="top">
        <Hero />
        <QuoteBand />
        <FitDemo />
        <Features />
        <Testimonials />
        <Pricing />
        <FAQ />
        <About />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
