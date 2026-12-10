import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../components/ThemeToggle';
import './landing.css';

const frictionPoints = [
  {
    title: 'Requests in too many places',
    before: 'Important calls disappear into notes, chats and old tabs.',
    after: 'Keep saved requests together in searchable collections and folders.',
  },
  {
    title: 'Environments edited by hand',
    before: 'Changing servers means changing the same address again and again.',
    after: 'Use variables in requests and switch between saved environments.',
  },
  {
    title: 'Answers checked from memory',
    before: 'Re-reading a response makes it easy to miss a change.',
    after: 'Keep request history and rerun a collection when you need to check it again.',
  },
  {
    title: 'Imports that need a second look',
    before: 'Moving an existing collection should not be a guessing game.',
    after: 'Import cURL or Postman data and review what the app can bring across.',
  },
];

const features = [
  {
    icon: 'request',
    title: 'Build and send requests',
    description:
      'Choose a method, URL, query parameters, headers, body and authentication. Inspect the response without leaving the workspace.',
    preview: 'GET  {{baseUrl}}/products',
    detail: 'Status · duration · headers · body',
  },
  {
    icon: 'organize',
    title: 'Keep work organized',
    description:
      'Save requests in collections and folders, open them in tabs, and use environments to reuse values across a project.',
    preview: 'Store API  /  Products  /  List',
    detail: 'Collections · folders · environments',
  },
  {
    icon: 'docs',
    title: 'Work with API documentation',
    description:
      'Import and export OpenAPI specifications, then read API reference documentation in the workspace.',
    preview: 'OpenAPI 3.1',
    detail: 'Import · review · reference · export',
  },
  {
    icon: 'history',
    title: 'Review and repeat',
    description:
      'Look back through request history or run a collection and see how each request went.',
    preview: '3 requests · 2 passed · 1 failed',
    detail: 'History · collection runner',
  },
];

const included: { group: string; rows: [string, string][] }[] = [
  {
    group: 'Build and inspect',
    rows: [
      ['Request builder', 'Common HTTP methods, parameters, headers, bodies and authentication.'],
      ['Response viewer', 'Status, duration, size, headers and a readable response body.'],
      ['Request history', 'Review previous requests and their responses.'],
    ],
  },
  {
    group: 'Organize and reuse',
    rows: [
      ['Collections and folders', 'Save related requests together and find them again.'],
      ['Environments', 'Reuse variables across requests and switch the selected environment.'],
      ['Imports', 'Bring in cURL commands and Postman Collection v2.1 files.'],
    ],
  },
  {
    group: 'Document and run',
    rows: [
      ['OpenAPI', 'Import, export and read OpenAPI 3.1 documentation.'],
      ['Collection runner', 'Run requests in a collection or folder and review the results.'],
    ],
  },
];

const safetyFeatures = [
  {
    icon: 'lock',
    title: 'Secrets are handled carefully',
    description:
      'Secret values are encrypted when stored, shown masked, and are not returned to the browser after saving.',
  },
  {
    icon: 'shield',
    title: 'Sending has boundaries',
    description:
      'Requests to loopback and private network addresses are blocked, with limits on how requests and responses are handled.',
  },
  {
    icon: 'person',
    title: 'Your workspace is private',
    description: 'Workspace ownership is checked by the server for protected data and actions.',
  },
];

const questions = [
  {
    question: 'What can I try before using my own API?',
    answer:
      'When the public trial is enabled, new accounts can send up to 20 requests during a 15-minute window to approved practice APIs such as JSONPlaceholder, httpbin and Postman Echo. Trial requests do not follow redirects.',
  },
  {
    question: 'Can I send requests to localhost or a private network?',
    answer:
      'No. Requests are sent by the server, so localhost, private networks and other restricted destinations are blocked.',
  },
  {
    question: 'Can I import a Postman collection?',
    answer:
      'Yes. Import a Postman Collection v2.1 file and review the imported items. Collection scripts are not run or saved.',
  },
  {
    question: 'What happens to saved secrets?',
    answer:
      'Secret values are encrypted before storage and masked in the app. After saving, the original value is not shown again; you can replace it.',
  },
  {
    question: 'Are my API documents public?',
    answer:
      'No. API documentation in the workspace is private; public documentation hosting is not part of this app.',
  },
];

function Brand({ footer = false }: { footer?: boolean }) {
  return (
    <Link
      className="landing-brand"
      to="/"
      aria-label={footer ? 'DevAPI Studio, back to the top' : undefined}
    >
      <span className="landing-brand-mark" aria-hidden="true">
        D
      </span>
      <span>DevAPI Studio</span>
    </Link>
  );
}

function Icon({ name }: { name: string }) {
  let shape;
  switch (name) {
    case 'request':
      shape = <path d="m4 12 16-8-6 16-3-7z" />;
      break;
    case 'organize':
      shape = (
        <>
          <path d="m12 3 9 5-9 5-9-5z" />
          <path d="m3 13 9 5 9-5" />
          <path d="m3 17 9 5 9-5" />
        </>
      );
      break;
    case 'docs':
      shape = (
        <>
          <path d="M5 3h10l4 4v14H5z" />
          <path d="M15 3v5h5M8 12h8M8 16h8" />
        </>
      );
      break;
    case 'history':
      shape = (
        <>
          <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
          <path d="M3 3v5h5M12 7v5l3 2" />
        </>
      );
      break;
    case 'lock':
      shape = (
        <>
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
        </>
      );
      break;
    case 'shield':
      shape = (
        <>
          <path d="m12 3 8 3v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z" />
          <path d="m9 12 2 2 4-4" />
        </>
      );
      break;
    default:
      shape = (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </>
      );
  }

  return (
    <svg
      aria-hidden="true"
      className="landing-icon"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {shape}
    </svg>
  );
}

function SectionHeading({
  title,
  description,
  headingId,
}: {
  title: string;
  description?: string;
  headingId?: string;
}) {
  return (
    <div className="landing-section-heading" data-reveal>
      <h2 id={headingId}>{title}</h2>
      {description && <p>{description}</p>}
    </div>
  );
}

function ProductPreview() {
  return (
    <div
      className="landing-preview"
      aria-label="Illustration of the DevAPI Studio request workspace"
    >
      <div className="landing-preview-window" aria-hidden="true">
        <div className="landing-window-bar">
          <span className="landing-window-dots">
            <i />
            <i />
            <i />
          </span>
          <span>DevAPI Studio</span>
          <span className="landing-window-workspace">Personal workspace</span>
        </div>
        <div className="landing-workspace">
          <aside className="landing-preview-sidebar">
            <span className="landing-preview-label">COLLECTIONS</span>
            <span className="landing-collection">⌄ Store API</span>
            <span className="landing-request landing-request-active">
              <b>GET</b> List products
            </span>
            <span className="landing-request">
              <b className="landing-post">POST</b> Add to cart
            </span>
            <span className="landing-request">
              <b>GET</b> Order status
            </span>
            <span className="landing-env">
              Environment <strong>Development</strong>
            </span>
          </aside>
          <div className="landing-preview-main">
            <div className="landing-request-tabs">
              <span className="landing-request-tab-active">List products</span>
              <span>Add to cart</span>
              <span>Order status</span>
            </div>
            <div className="landing-request-bar">
              <span className="landing-method">GET</span>
              <span className="landing-request-url">
                <i>{'{{baseUrl}}'}</i>/v1/products
              </span>
              <span className="landing-send">Send</span>
            </div>
            <div className="landing-config-tabs">
              <span>Params</span>
              <span>Headers</span>
              <span>Auth</span>
              <span>Body</span>
            </div>
            <div className="landing-response">
              <div className="landing-response-meta">
                <span className="landing-status">200 OK</span>
                <span>124 ms</span>
                <span>1.2 KB</span>
              </div>
              <div className="landing-code">
                <span>{'{'}</span>
                <span>
                  &nbsp;&nbsp;<i>"items"</i>: [
                </span>
                <span>
                  &nbsp;&nbsp;&nbsp;&nbsp;{'{'} <i>"id"</i>: <b>42</b>,
                </span>
                <span>
                  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<i>"name"</i>: <em>"Canvas backpack"</em>
                </span>
                <span>&nbsp;&nbsp;&nbsp;&nbsp;{'}'}</span>
                <span>&nbsp;&nbsp;]</span>
                <span>{'}'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="landing-preview-caption">A focused workspace for the full request lifecycle</p>
    </div>
  );
}

export function LandingPage() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>('.landing-page');
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!page || reduceMotion || !('IntersectionObserver' in window)) return;

    const revealElements = page.querySelectorAll<HTMLElement>('[data-reveal]');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -5% 0px' },
    );
    const revealPassedElements = () => {
      revealElements.forEach((element) => {
        if (element.getBoundingClientRect().top > window.innerHeight) return;
        element.classList.add('is-visible');
        observer.unobserve(element);
      });
    };

    page.classList.add('landing-motion-ready');
    revealElements.forEach((element) => observer.observe(element));
    window.addEventListener('scroll', revealPassedElements, { passive: true });
    window.addEventListener('resize', revealPassedElements);

    return () => {
      window.removeEventListener('scroll', revealPassedElements);
      window.removeEventListener('resize', revealPassedElements);
      observer.disconnect();
      page.classList.remove('landing-motion-ready');
    };
  }, []);

  return (
    <div className="landing-page" id="top">
      <a className="landing-skip" href="#landing-main">
        Skip to the main content
      </a>
      <header className="landing-header">
        <div className="landing-header-inner">
          <Brand />
          <nav className="landing-nav" aria-label="Page sections">
            <a href="#why">Why DevAPI</a>
            <a href="#features">Features</a>
            <a href="#included">What’s included</a>
            <a href="#safety">Safety</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="landing-header-actions">
            <ThemeToggle />
            <Link className="landing-sign-in" to="/login">
              Sign in
            </Link>
            <Link className="landing-button landing-button-primary" to="/register">
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main id="landing-main">
        <section className="landing-hero">
          <div className="landing-container">
            <div className="landing-hero-copy">
              <p className="landing-eyebrow">
                <span aria-hidden="true" /> API work, in one workspace
              </p>
              <h1>
                Build, send and understand APIs <span>in one workspace.</span>
              </h1>
              <p className="landing-lead">
                Compose a request, inspect the response, and keep the work organized so you can pick
                it up again when something changes.
              </p>
              <div className="landing-hero-actions">
                <Link
                  className="landing-button landing-button-primary landing-button-large"
                  to="/register"
                >
                  Create an account <span aria-hidden="true">→</span>
                </Link>
                <a
                  className="landing-button landing-button-secondary landing-button-large"
                  href="#features"
                >
                  Explore the features
                </a>
              </div>
              <p className="landing-hero-note">
                When the public trial is enabled, new accounts can try Send on approved practice
                APIs for 15 minutes, up to 20 requests.
              </p>
            </div>
            <ProductPreview />
          </div>
        </section>

        <section className="landing-section" id="why">
          <div className="landing-container">
            <SectionHeading
              title="Less hunting. More useful feedback."
              description="Keep the everyday parts of API work close together."
            />
            <ul className="landing-friction-grid">
              {frictionPoints.map((point) => (
                <li className="landing-card landing-friction-card" data-reveal key={point.title}>
                  <span className="landing-card-icon">
                    <Icon name="organize" />
                  </span>
                  <h3>{point.title}</h3>
                  <p className="landing-before">{point.before}</p>
                  <p className="landing-after">
                    <span aria-hidden="true">✓</span>
                    {point.after}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="landing-section landing-section-alt" id="migrate">
          <div className="landing-container">
            <div className="landing-migration">
              <SectionHeading
                title="Bring your existing requests along"
                description="Import a supported Postman collection or cURL command, then review the result."
              />
              <ol className="landing-steps" data-reveal>
                <li>
                  <span className="landing-step-number">1</span>
                  <h3>Export</h3>
                  <p>Save your Postman collection as Collection v2.1, or copy a cURL command.</p>
                </li>
                <li>
                  <span className="landing-step-number">2</span>
                  <h3>Import</h3>
                  <p>Choose the matching import action in DevAPI Studio and provide the input.</p>
                </li>
                <li>
                  <span className="landing-step-number">3</span>
                  <h3>Review</h3>
                  <p>Check what was added and what still needs your attention.</p>
                </li>
              </ol>
              <ul className="landing-import-notes" data-reveal>
                <li>Postman Collection v2.1</li>
                <li>cURL commands</li>
                <li>Imported scripts are never executed</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="landing-section" id="features">
          <div className="landing-container">
            <SectionHeading
              title="Everything around a request"
              description="Move from a single call to organized, repeatable API work."
            />
            <ul className="landing-feature-grid">
              {features.map((feature) => (
                <li className="landing-card landing-feature-card" data-reveal key={feature.title}>
                  <span className="landing-card-icon">
                    <Icon name={feature.icon} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  <div className="landing-feature-preview">
                    <span>{feature.preview}</span>
                    <small>{feature.detail}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="landing-section landing-section-alt" id="included">
          <div className="landing-container">
            <SectionHeading
              title="What’s included"
              description="A clear overview of the tools available in DevAPI Studio."
            />
            <div className="landing-table-wrap" data-reveal>
              <table className="landing-table">
                <thead>
                  <tr>
                    <th scope="col">Area</th>
                    <th scope="col">What you can do</th>
                  </tr>
                </thead>
                {included.map((group) => (
                  <tbody key={group.group}>
                    <tr className="landing-table-group">
                      <th colSpan={2} scope="rowgroup">
                        {group.group}
                      </th>
                    </tr>
                    {group.rows.map(([name, description]) => (
                      <tr key={name}>
                        <th scope="row">{name}</th>
                        <td>{description}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </div>
        </section>

        <section className="landing-section" id="safety">
          <div className="landing-container">
            <SectionHeading
              title="Careful with credentials and destinations"
              description="An API workspace handles sensitive values and sends requests on your behalf. The safeguards matter."
            />
            <ul className="landing-safety-grid">
              {safetyFeatures.map((feature) => (
                <li className="landing-card landing-safety-card" data-reveal key={feature.title}>
                  <span className="landing-card-icon">
                    <Icon name={feature.icon} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </li>
              ))}
            </ul>
            <div className="landing-safety-note" data-reveal>
              <strong>Designed for public APIs</strong>
              <p>
                Requests to localhost and private networks are intentionally unavailable. The trial
                is limited to approved practice API hosts.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="faq-heading"
          className="landing-section landing-section-alt"
          id="faq"
        >
          <div className="landing-container landing-faq-container">
            <SectionHeading headingId="faq-heading" title="Frequently asked questions" />
            <div className="landing-faq">
              {questions.map(({ question, answer }) => (
                <details data-reveal key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-cta-section">
          <div className="landing-container">
            <div className="landing-cta" data-reveal>
              <p className="landing-cta-kicker">Ready when you are</p>
              <h2>Make your next API check easier to repeat.</h2>
              <p>Create an account and start organizing your requests in one workspace.</p>
              <Link
                className="landing-button landing-button-light landing-button-large"
                to="/register"
              >
                Create an account <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container">
          <div className="landing-footer-grid">
            <div className="landing-footer-about">
              <Brand footer />
              <p>A web workspace for building, sending and documenting HTTP API requests.</p>
            </div>
            <div>
              <h2>Product</h2>
              <a href="#features">Features</a>
              <a href="#included">What’s included</a>
            </div>
            <div>
              <h2>Trust</h2>
              <a href="#safety">Safety</a>
              <a href="#faq">Questions</a>
            </div>
            <div>
              <h2>Account</h2>
              <Link to="/login">Sign in</Link>
              <Link to="/register">Create account</Link>
            </div>
          </div>
          <p className="landing-legal">© {new Date().getFullYear()} DevAPI Studio</p>
        </div>
      </footer>
    </div>
  );
}
