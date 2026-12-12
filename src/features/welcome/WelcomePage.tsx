import { useRef } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import {
  FeaturesSection,
  IncludedSection,
  MigrationSection,
  WhySection,
} from './components/ProductSections';
import { BannerSection, FaqSection, SafetySection } from './components/TrustSections';
import { useWelcomeEffects } from './useWelcomeEffects';
import './welcome.css';

/**
 * The public front page: what DevAPI Studio is, what it does, and how to start. It needs no
 * session and calls no API. Account actions go to the existing sign-in and register screens.
 */
export function WelcomePage() {
  const page = useRef<HTMLDivElement>(null);
  useWelcomeEffects(page);

  return (
    <div className="welcome-page" id="top" ref={page}>
      <a className="welcome-skip" href="#welcome-main">
        Skip to the main content
      </a>
      <Header />
      <main id="welcome-main">
        <Hero />
        <WhySection />
        <MigrationSection />
        <FeaturesSection />
        <IncludedSection />
        <SafetySection />
        <FaqSection />
        <BannerSection />
      </main>
      <Footer />
    </div>
  );
}
