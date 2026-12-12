import { useState } from 'react';
import { Link } from 'react-router-dom';
import { faqItems, publicApiNote, safetyCards, trialFacts } from '../content';
import { WelcomeIcon } from '../icons';
import { inlineCode, stagger } from '../text';
import { SectionHead } from './SectionHead';

export function SafetySection() {
  return (
    <section className="welcome-section" id="safety" aria-labelledby="safety-title">
      <div className="welcome-wrap">
        <SectionHead
          id="safety-title"
          title="Careful with your keys, and with other people’s servers"
          intro="An API tool handles tokens and talks to the internet for you. This one is built with that in mind."
        />
        <ul className="welcome-three">
          {safetyCards.map((card, index) => (
            <li className="welcome-card" key={card.title} data-reveal style={stagger(index, 90)}>
              <div className="welcome-icon">
                <WelcomeIcon name={card.icon} />
              </div>
              <h3>{card.title}</h3>
              <p>{card.text}</p>
            </li>
          ))}
        </ul>
        <div className="welcome-note" data-reveal>
          <h3>Made for public APIs</h3>
          <p>{inlineCode(publicApiNote)}</p>
        </div>
      </div>
    </section>
  );
}

/** One answer open at a time. The panel stays in the page (so it can slide) but is inert while closed. */
export function FaqSection() {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <section className="welcome-section is-alt" id="faq" aria-labelledby="faq-title">
      <div className="welcome-wrap">
        <SectionHead id="faq-title" title="Frequently asked questions" />
        <div className="welcome-faq" data-reveal>
          {faqItems.map((item) => {
            const isOpen = open === item.id;
            return (
              <div className={`welcome-faq-item${isOpen ? ' is-open' : ''}`} key={item.id}>
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${item.id}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${item.id}`}
                    onClick={() => setOpen(isOpen ? null : item.id)}
                  >
                    <span>{item.question}</span>
                    <span className="welcome-faq-mark" aria-hidden="true" />
                  </button>
                </h3>
                <div
                  id={`faq-a-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-q-${item.id}`}
                  className="welcome-faq-panel"
                  inert={!isOpen}
                >
                  <div>
                    <p>{inlineCode(item.answer)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function BannerSection() {
  return (
    <section className="welcome-section" aria-labelledby="banner-title">
      <div className="welcome-wrap">
        <div className="welcome-banner" data-reveal>
          <h2 id="banner-title">Ready to try your first request?</h2>
          <p>Create an account and press Send on a practice API.</p>
          <ul className="welcome-trial-facts" aria-label="Trial limits when the trial is enabled">
            {trialFacts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <div className="welcome-cta">
            <Link className="welcome-btn welcome-btn-light welcome-btn-lg" to="/register">
              Create an account{' '}
              <span className="welcome-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
