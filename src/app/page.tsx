import { FAQ } from "@/presentation/landing/faq";
import { FitDemo } from "@/presentation/landing/fit-demo";
import { Header } from "@/presentation/landing/header";
import {
  Closing,
  Features,
  Footer,
  Hero,
  LogoCloud,
  Pricing,
  SellerProcess,
  Testimonials,
} from "@/presentation/landing/sections";

export default function LandingPage() {
  return (
    <>
      <Header />
      <main id="top">
        <Hero />
        <LogoCloud />
        <FitDemo />
        <Features />
        <Testimonials />
        <SellerProcess />
        <Pricing />
        <FAQ />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
