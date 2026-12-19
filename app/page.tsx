import { Header } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { Components, Footer, Install, OrigamiSvgSection, OrigamiText, Synth } from "@/components/landing/sections";

export default function HomePage() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
      >
        Skip to content
      </a>
      <Header />
      <main id="main" className="wrap frame">
        <Hero />
        <Components />
        <OrigamiText />
        <OrigamiSvgSection />
        <Synth />
        <Install />
      </main>
      <Footer />
    </>
  );
}
