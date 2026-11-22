import { useState } from "react";
import { FieldCapabilities, FieldConnection } from "./FieldShowcase";
import { Footer } from "./landing/components/Footer";
import { Header } from "./landing/components/Header";
import { VideoModal } from "./landing/components/VideoModal";
import { BRAND_FILM, DEMO_FILM, type Film } from "./landing/films";
import { AiSection } from "./landing/sections/AiSection";
import { AnywhereSection } from "./landing/sections/AnywhereSection";
import { ClosingSection } from "./landing/sections/ClosingSection";
import { HeroSection } from "./landing/sections/HeroSection";
import { IntroSection } from "./landing/sections/IntroSection";
import { LiveSection } from "./landing/sections/LiveSection";
import { SearchSection } from "./landing/sections/SearchSection";
import { SpecsSection } from "./landing/sections/SpecsSection";
import { UsesSection } from "./landing/sections/UsesSection";
import { useScrollReveal } from "./landing/useScrollReveal";
import "./App.css";

export default function App() {
  const [film, setFilm] = useState<Film | null>(null);

  function openBrandFilm() {
    setFilm(BRAND_FILM);
  }

  function openDemoFilm() {
    setFilm(DEMO_FILM);
  }

  function closeFilm() {
    setFilm(null);
  }

  useScrollReveal();

  return (
    <>
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <Header />
      <main id="main">
        <HeroSection onVideo={openBrandFilm} />
        <IntroSection />
        <SearchSection />
        <LiveSection onVideo={openDemoFilm} />
        <FieldConnection />
        <AiSection />
        <AnywhereSection />
        <UsesSection />
        <FieldCapabilities />
        <SpecsSection />
        <ClosingSection />
      </main>
      <Footer />
      {film && <VideoModal film={film} onClose={closeFilm} />}
    </>
  );
}
