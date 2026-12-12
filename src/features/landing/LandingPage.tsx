import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useNavDisclosure } from '../../lib/useNavDisclosure';
import './landing.css';

// The trial numbers shown on this page. They repeat the server settings EXECUTION_TRIAL_MINUTES and
// EXECUTION_TRIAL_MAX_REQUESTS (defaults 15 and 20); change both together. The allowance renews
// every day, at 00:00 UTC.
const TRIAL_MINUTES = 15;
const TRIAL_REQUESTS = 20;

const featureCards = [
  {
    icon: 'request',
    title: 'Request builder',
    description:
      'Configure a method, URL, query parameters, headers, body and authentication (Bearer, Basic or API key) in one place.',
    flow: ['Method', 'Address', 'Send'],
  },
  {
    icon: 'response',
    title: 'Response viewer',
    description:
      'Inspect status, duration, size, headers and a readable response body after a request.',
    flow: ['Status', 'Headers', 'Body'],
  },
  {
    icon: 'organize',
    title: 'Collections and folders',
    description: 'Group related requests, find them again and open several in workspace tabs.',
    flow: ['Collection', 'Folder', 'Request'],
  },
  {
    icon: 'environment',
    title: 'Environments and variables',
    description:
      'Reuse request values across development and production without editing every URL.',
    flow: ['Variable', 'Environment', 'Request'],
  },
  {
    icon: 'check',
    title: 'Automatic checks',
    description:
      'Add checks for the status, the time, the body and the headers, and save a value from one response to use in the next request.',
    flow: ['Check', 'Pass', 'Fail'],
  },
  {
    icon: 'history',
    title: 'Import, history and runner',
    description:
      'Bring in cURL or Postman requests, look back at past results and run a whole collection or folder.',
    flow: ['Import', 'Review', 'Repeat'],
  },
];

const workflow = [
  {
    title: 'Create',
    description: 'Start a collection for a project and add a request.',
  },
  {
    title: 'Compose',
    description: 'Set the method, address and the details your API needs.',
  },
  {
    title: 'Send',
    description: 'Read the response status, timing, headers and body.',
  },
  {
    title: 'Organize',
    description: 'Save related requests and reuse environment values.',
  },
  {
    title: 'Repeat',
    description: 'Run a collection or folder and see which checks pass or fail.',
  },
];

const problemRows = [
  {
    problem: 'Requests live in notes, chats and old tabs.',
    solution: 'Collections and folders keep project requests together and searchable.',
    flow: ['Collection', 'Folder', 'Request'],
  },
  {
    problem: 'Every environment means editing addresses by hand.',
    solution: 'Use variables in a request and select the environment whose values you need.',
    flow: ['Variable', 'Environment', 'Send'],
  },
  {
    problem: 'Answers are checked by eye, every time.',
    solution:
      'Add automatic checks, then run a collection and see which requests passed or failed.',
    flow: ['Send', 'Check', 'Repeat'],
  },
  {
    problem: 'Tokens end up pasted where they should not be.',
    solution: 'Saved secrets are encrypted, masked and not returned to the browser.',
    flow: ['Secret', 'Encrypted', 'Masked'],
  },
];

const personas = [
  {
    id: 'developers',
    label: 'Developers',
    title: 'Check an endpoint while you build it',
    points: [
      'Compose a request and inspect its response without switching tools.',
      'Reuse development and production values with environments.',
      'Import a cURL command from the documentation you are reading.',
    ],
    sample: [
      ['GET', '{{baseUrl}}/users/1'],
      ['Environment', 'development'],
      ['Response', 'Status, duration and body'],
    ],
  },
  {
    id: 'qa-testers',
    label: 'QA testers',
    title: 'Make manual API checks repeatable',
    points: [
      'Keep related requests in a collection or folder.',
      'Add checks for status, time, body and headers, and run them across a collection.',
      'Look back at request history between runs: the result, time and size.',
    ],
    sample: [
      ['Collection', 'Shop API'],
      ['Run', '4 requests'],
      ['Report', 'Passed and failed checks'],
    ],
  },
  {
    id: 'learners',
    label: 'Learners',
    title: 'See how HTTP APIs behave',
    points: [
      'Try approved practice APIs when the deployment trial is enabled.',
      'See response status, headers and body together.',
      'Find plain-language help next to the workflow.',
    ],
    sample: [
      ['Request', 'GET /posts'],
      ['Response', 'Status · headers · body'],
      ['Next', 'Save it in a collection'],
    ],
  },
];

const safetyPoints = [
  {
    icon: 'lock',
    title: 'Secrets stay secret.',
    description:
      'Saved tokens and secret variables are encrypted, shown masked and never returned to your browser. History never keeps headers, bodies or query strings.',
  },
  {
    icon: 'response',
    title: 'Sign-in has safeguards.',
    description:
      'Confirm your email address and use an emailed code when two-step sign-in is enabled.',
  },
  {
    icon: 'shield',
    title: 'Not an open proxy.',
    description:
      'Requests to private, loopback and cloud metadata destinations are blocked, with limits on time and size.',
  },
  {
    icon: 'account',
    title: 'Your work is yours.',
    description:
      'Protected workspace actions are checked by the server, not just hidden in the page.',
  },
];

const helpTopics = [
  {
    title: 'Send your first request',
    description: 'Create a collection, add a request and inspect the response.',
  },
  {
    title: 'Import from cURL',
    description: 'Paste a command and review the request before sending it.',
  },
  {
    title: 'Environments and variables',
    description: 'Reuse values in one request across different environments.',
  },
];

const questions = [
  {
    question: 'What can I try during the public trial?',
    answer: `When the trial is enabled for this deployment, each account can send up to ${TRIAL_REQUESTS} requests a day, within a ${TRIAL_MINUTES}-minute window that starts with its first request of the day, to approved practice APIs such as JSONPlaceholder, httpbin and Postman Echo. The allowance starts again the next day, at 00:00 UTC. Trial requests do not follow redirects.`,
  },
  {
    question: 'Can I send requests to localhost or a private network?',
    answer:
      'No. Requests are sent by the server, so localhost, private networks and other restricted destinations are blocked.',
  },
  {
    question: 'Can I import a Postman collection?',
    answer:
      'Yes. Import a Postman Collection v2.1 file or a cURL command, then review the imported items. Collection scripts are not run or saved.',
  },
  {
    question: 'Why do I need to confirm my email address?',
    answer:
      'Email confirmation helps verify the address and lets the app send sign-in codes and password-reset links.',
  },
  {
    question: 'What happens to saved secrets?',
    answer:
      'Secret values are encrypted before storage and masked in the app. After saving, the original value is not shown again; you can replace it.',
  },
  {
    question: 'Does history keep my responses?',
    answer:
      'No. History keeps the method, the address without its query string, the result, the time and the size. It never keeps headers, bodies or query strings.',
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
    case 'response':
      shape = (
        <>
          <path d="M4 5h16M4 12h16M4 19h10" />
          <circle cx="18" cy="19" r="2" />
        </>
      );
      break;
    case 'organize':
      shape = (
        <>
          <path d="m12 3 9 5-9 5-9-5z" />
          <path d="m3 13 9 5 9-5M3 17l9 5 9-5" />
        </>
      );
      break;
    case 'environment':
      shape = (
        <>
          <path d="m12 3 9 5-9 5-9-5z" />
          <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
        </>
      );
      break;
    case 'check':
      shape = (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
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
    case 'account':
      shape = (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </>
      );
      break;
    default:
      shape = (
        <>
          <path d="M12 5v14M5 12h14" />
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
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {shape}
    </svg>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  headingId,
  align = 'center',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  headingId?: string;
  align?: 'center' | 'left';
}) {
  return (
    <div
      className={`landing-section-heading${align === 'left' ? ' landing-section-heading-left' : ''}`}
      data-reveal
    >
      {eyebrow && <p className="landing-eyebrow">{eyebrow}</p>}
      <h2 id={headingId}>{title}</h2>
      {description && <p className="landing-section-description">{description}</p>}
    </div>
  );
}

function ProductPreview() {
  return (
    <figure className="landing-preview">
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
              <span>Settings</span>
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
      <figcaption className="landing-caption">
        Illustration of a request and its response in DevAPI Studio.
      </figcaption>
    </figure>
  );
}

function RunReportPreview() {
  return (
    <figure className="landing-run-figure" data-reveal>
      <div className="landing-run-window" aria-hidden="true">
        <aside className="landing-run-sidebar">
          <b>Collections</b>
          <span className="landing-run-collection">⌄ Shop API</span>
          <span className="landing-run-item landing-run-item-active">
            <i>GET</i> List products
          </span>
          <span className="landing-run-item">
            <i className="landing-post">POST</i> Add to cart
          </span>
          <span className="landing-run-item">
            <i>GET</i> Order status
          </span>
          <span className="landing-run-item">▸ Auth</span>
        </aside>
        <div className="landing-run-content">
          <h3>Run: Shop API</h3>
          <div className="landing-run-summary">
            <span className="landing-run-success">3 passed</span>
            <span className="landing-run-failure">1 failed</span>
            <span>412 ms</span>
          </div>
          <ul className="landing-run-results">
            <li>
              <span>
                <i>GET</i> List products
              </span>
              <b className="landing-run-success">Passed</b>
            </li>
            <li>
              <span>
                <i className="landing-post">POST</i> Add to cart
              </span>
              <b className="landing-run-success">Passed</b>
            </li>
            <li>
              <span>
                <i>GET</i> Order status
              </span>
              <b className="landing-run-failure">Failed</b>
            </li>
            <li>
              <span>
                <i>GET</i> Health
              </span>
              <b className="landing-run-success">Passed</b>
            </li>
          </ul>
        </div>
      </div>
      <figcaption className="landing-caption">
        Example collection run with sample request names.
      </figcaption>
    </figure>
  );
}

function SafetyIllustration() {
  return (
    <svg
      aria-label="Illustration of protected API credentials and request safeguards"
      className="landing-side-illustration landing-safety-art"
      role="img"
      viewBox="0 0 480 300"
    >
      <defs>
        <linearGradient id="landing-shield-gradient" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#7773ff" />
          <stop offset="1" stopColor="#4d49b7" />
        </linearGradient>
      </defs>
      <circle cx="238" cy="151" r="132" fill="#171620" />
      <circle cx="238" cy="151" r="107" fill="none" stroke="#282633" strokeDasharray="3 9" />
      <rect
        x="28"
        y="72"
        width="296"
        height="170"
        rx="16"
        fill="#191824"
        stroke="#393644"
        strokeWidth="2"
      />
      <path d="M29 112h294" stroke="#393644" strokeWidth="2" />
      <circle cx="51" cy="92" r="4" fill="#7773ff" />
      <circle cx="66" cy="92" r="4" fill="#514f63" />
      <circle cx="81" cy="92" r="4" fill="#514f63" />
      <text x="104" y="96" fill="#b8b6c8" fontFamily="sans-serif" fontSize="11">
        ENVIRONMENT SECRET
      </text>
      <rect x="48" y="132" width="254" height="82" rx="9" fill="#0E0D16" stroke="#393644" />
      <text x="65" y="159" fill="#9a98aa" fontFamily="sans-serif" fontSize="11">
        API TOKEN
      </text>
      <text x="65" y="187" fill="#f5f4fa" fontFamily="monospace" fontSize="16" letterSpacing="2">
        ••••••••••••••
      </text>
      <g className="landing-safety-shield">
        <path
          d="m370 35 73 27v63c0 52-30 87-73 111-43-24-73-59-73-111V62z"
          fill="url(#landing-shield-gradient)"
          stroke="#aaa7ff"
          strokeWidth="2"
        />
        <path
          d="m337 124 22 22 45-49"
          fill="none"
          stroke="#fff"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="9"
        />
      </g>
      <circle cx="436" cy="219" r="22" fill="#171620" stroke="#393644" strokeWidth="2" />
      <path
        d="M436 211v17m-8-9h16"
        fill="none"
        stroke="#aaa7ff"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function QuestionsIllustration() {
  return (
    <svg
      aria-label="Illustration of frequently asked questions and help topics"
      className="landing-side-illustration landing-questions-art"
      data-reveal
      role="img"
      viewBox="0 0 420 360"
    >
      <circle cx="210" cy="180" r="158" fill="#171620" />
      <circle cx="210" cy="180" r="128" fill="none" stroke="#282633" strokeDasharray="3 9" />
      <rect
        x="64"
        y="48"
        width="276"
        height="258"
        rx="18"
        fill="#191824"
        stroke="#393644"
        strokeWidth="2"
      />
      <path d="M65 98h274" stroke="#393644" strokeWidth="2" />
      <circle cx="88" cy="74" r="4" fill="#7773ff" />
      <circle cx="103" cy="74" r="4" fill="#514f63" />
      <circle cx="118" cy="74" r="4" fill="#514f63" />
      <text x="83" y="129" fill="#9a98aa" fontFamily="sans-serif" fontSize="10" letterSpacing="1.5">
        DEVAPI HELP
      </text>
      <text x="83" y="160" fill="#f5f4fa" fontFamily="sans-serif" fontSize="18" fontWeight="700">
        Good to know
      </text>
      <rect x="82" y="179" width="240" height="38" rx="8" fill="#22212d" />
      <circle cx="101" cy="198" r="9" fill="#4d49b7" />
      <text x="98" y="202" fill="#fff" fontFamily="sans-serif" fontSize="11" fontWeight="700">
        ?
      </text>
      <path d="M120 195h132m-132 7h86" stroke="#b8b6c8" strokeLinecap="round" strokeWidth="3" />
      <path
        d="m298 194 5 5 9-10"
        fill="none"
        stroke="#56d39a"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <rect x="82" y="229" width="240" height="38" rx="8" fill="#22212d" />
      <circle cx="101" cy="248" r="9" fill="#4d49b7" />
      <text x="98" y="252" fill="#fff" fontFamily="sans-serif" fontSize="11" fontWeight="700">
        ?
      </text>
      <path d="M120 245h145m-145 7h103" stroke="#b8b6c8" strokeLinecap="round" strokeWidth="3" />
      <path
        d="m298 244 5 5 9-10"
        fill="none"
        stroke="#56d39a"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <g className="landing-question-bubble">
        <circle cx="350" cy="94" r="34" fill="#4d49b7" stroke="#aaa7ff" strokeWidth="2" />
        <path
          d="M341 86a10 10 0 1 1 17 7c-5 4-8 5-8 11m0 9v1"
          fill="none"
          stroke="#fff"
          strokeLinecap="round"
          strokeWidth="3"
        />
      </g>
      <circle cx="69" cy="281" r="14" fill="#0E0D16" stroke="#393644" strokeWidth="2" />
      <path
        d="m63 281 4 4 8-9"
        fill="none"
        stroke="#56d39a"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

const sectionLinks = [
  { href: '#features', label: 'Features' },
  { href: '#workflow', label: 'Workflow' },
  { href: '#who', label: 'Who it is for' },
  { href: '#safety', label: 'Safety' },
  { href: '#faq', label: 'Questions' },
];

/** Above this width the section links sit in the header; at or below it they are in the menu. */
const DESKTOP_QUERY = '(min-width: 961px)';

function LandingHeader() {
  const { open, close, toggle, rootRef, buttonRef, panelId } = useNavDisclosure(DESKTOP_QUERY);

  return (
    // The open state is a data attribute (not a class) so React never rewrites the classes the
    // page's scroll script adds to this element.
    <header ref={rootRef} className="landing-header" data-menu-open={open}>
      <div className="landing-header-inner">
        <Brand />
        <nav className="landing-nav" aria-label="Page sections">
          {sectionLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="landing-header-actions">
          <ThemeToggle />
          <Link className="landing-sign-in" to="/login">
            Sign in
          </Link>
          <Link className="landing-button landing-button-primary landing-header-cta" to="/register">
            Create account
          </Link>
          <button
            ref={buttonRef}
            type="button"
            className="landing-menu-button"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={toggle}
          >
            <span className="landing-menu-bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>

      {/* The same links for small screens. Closed, it is inert, so it cannot be tabbed into. */}
      <div id={panelId} className="landing-menu" inert={!open}>
        <div className="landing-container">
          <nav className="landing-menu-nav" aria-label="Page sections menu">
            {sectionLinks.map((link, index) => (
              <a
                key={link.href}
                href={link.href}
                style={{ '--i': index } as CSSProperties}
                onClick={close}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div
            className="landing-menu-actions"
            style={{ '--i': sectionLinks.length } as CSSProperties}
          >
            <Link className="landing-button landing-button-secondary" to="/login" onClick={close}>
              Sign in
            </Link>
            <Link className="landing-button landing-button-primary" to="/register" onClick={close}>
              Create account
            </Link>
          </div>
        </div>
      </div>
      <div className="landing-progress" aria-hidden="true" />
    </header>
  );
}

export function LandingPage() {
  const [activePersona, setActivePersona] = useState(0);
  const [openQuestion, setOpenQuestion] = useState<string | null>(null);
  const personaTabs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const page = document.querySelector<HTMLElement>('.landing-page');
    if (!page) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const revealElements = page.querySelectorAll<HTMLElement>('[data-reveal]');
    let observer: IntersectionObserver | undefined;
    if (!reduceMotion && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-visible');
            observer?.unobserve(entry.target);
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
      );
    }

    if (observer) {
      page.classList.add('landing-motion-ready');
      revealElements.forEach((element) => observer.observe(element));
    }

    const header = page.querySelector<HTMLElement>('.landing-header');
    const hero = page.querySelector<HTMLElement>('.landing-hero');
    const progress = page.querySelector<HTMLElement>('.landing-progress');
    const navLinks = Array.from(page.querySelectorAll<HTMLAnchorElement>('.landing-nav a'));
    const menuLinks = Array.from(page.querySelectorAll<HTMLAnchorElement>('.landing-menu-nav a'));
    const navSections = navLinks.flatMap((link) => {
      const section = page.querySelector<HTMLElement>(link.hash);
      return section ? [{ link, section }] : [];
    });

    const revealPassedElements = () => {
      if (!observer) return;
      revealElements.forEach((element) => {
        if (element.getBoundingClientRect().top > window.innerHeight) return;
        element.classList.add('is-visible');
        observer.unobserve(element);
      });
    };

    const updateScrollState = () => {
      header?.classList.toggle('is-scrolled', window.scrollY > 8);
      const heroBounds = hero?.getBoundingClientRect();
      header?.classList.toggle(
        'is-over-hero',
        Boolean(
          heroBounds &&
          heroBounds.bottom > (header?.offsetHeight ?? 0) &&
          heroBounds.top < window.innerHeight,
        ),
      );
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      progress?.style.setProperty(
        '--landing-progress',
        String(maxScroll > 0 ? Math.min(1, window.scrollY / maxScroll) : 0),
      );

      let activeHash = '';
      navSections.forEach(({ link, section }) => {
        const bounds = section.getBoundingClientRect();
        if (bounds.top <= 120 && bounds.bottom > 120) activeHash = link.hash;
      });
      [...navLinks, ...menuLinks].forEach((link) => {
        if (link.hash === activeHash) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };

    const handleScroll = () => {
      revealPassedElements();
      updateScrollState();
    };

    const revealForPrint = () => {
      revealElements.forEach((element) => element.classList.add('is-visible'));
    };

    updateScrollState();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);
    window.addEventListener('beforeprint', revealForPrint);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('beforeprint', revealForPrint);
      observer?.disconnect();
      page.classList.remove('landing-motion-ready');
    };
  }, []);

  const handlePersonaKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | undefined;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % personas.length;
    if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex + personas.length - 1) % personas.length;
    }
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = personas.length - 1;

    if (nextIndex === undefined) return;
    event.preventDefault();
    setActivePersona(nextIndex);
    personaTabs.current[nextIndex]?.focus();
  };

  const selectedPersona = personas[activePersona];
  if (!selectedPersona) {
    throw new Error('The active landing-page audience tab is out of range.');
  }

  return (
    <div className="landing-page" id="top">
      <a className="landing-skip" href="#landing-main">
        Skip to the main content
      </a>

      <LandingHeader />

      <main id="landing-main">
        <section className="landing-band landing-hero" aria-labelledby="landing-title">
          <svg
            aria-hidden="true"
            className="landing-hero-ribbons"
            focusable="false"
            preserveAspectRatio="xMidYMid slice"
            viewBox="0 0 1440 650"
          >
            <defs>
              <linearGradient id="landing-ribbon-gradient" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#a78bfa" stopOpacity=".02" />
                <stop offset=".4" stopColor="#a78bfa" stopOpacity=".32" />
                <stop offset="1" stopColor="#8062e8" stopOpacity=".12" />
              </linearGradient>
            </defs>
            <g
              className="landing-hero-ribbon-group"
              fill="none"
              stroke="url(#landing-ribbon-gradient)"
              strokeLinecap="round"
              strokeWidth="1.6"
            >
              <path d="M-80 95C170 195 280 65 520 145S855 250 1080 130 1335 45 1520 145" />
              <path d="M-80 175C160 275 290 145 530 220S860 325 1085 205 1340 125 1520 220" />
              <path d="M-80 255C165 355 295 225 540 300S865 400 1090 280 1345 205 1520 300" />
              <path d="M-80 335C170 435 305 305 545 380S875 480 1095 360 1350 285 1520 380" />
              <path d="M-80 415C175 515 310 385 555 460S885 555 1105 440 1355 365 1520 460" />
              <path d="M-80 495C180 590 320 465 565 540S895 630 1110 520 1360 445 1520 540" />
              <path d="M-80 575C185 665 325 545 575 615S905 700 1120 600 1365 525 1520 615" />
            </g>
          </svg>
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <h1 id="landing-title">
                Send requests.
                <br />
                <em>Trust the results.</em>
              </h1>
              <p className="landing-lead">
                DevAPI Studio is a web workspace for building, sending and testing HTTP API
                requests. Organize your work, inspect each response, add automatic checks and repeat
                a request when something changes.
              </p>
              <div className="landing-hero-actions">
                <Link
                  className="landing-button landing-button-primary landing-button-large"
                  to="/register"
                >
                  Create an account{' '}
                  <span className="landing-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
                <a
                  className="landing-button landing-button-secondary landing-button-large"
                  href="#workflow"
                >
                  See the workflow
                </a>
              </div>
              <p className="landing-hero-note">
                Nothing to install. When enabled for this deployment, you can try Send on approved
                practice APIs every day: up to {TRIAL_REQUESTS} requests in a {TRIAL_MINUTES}-minute
                window, renewed daily. Trial requests do not follow redirects.
              </p>
              <p className="landing-chips-label">What you can do</p>
              <ul className="landing-chips" aria-label="DevAPI Studio features">
                <li>Requests</li>
                <li>Collections</li>
                <li>Environments</li>
                <li>Automatic checks</li>
                <li>Collection runner</li>
                <li>Request history</li>
                <li>cURL and Postman import</li>
              </ul>
            </div>
            <ProductPreview />
          </div>
        </section>

        <section className="landing-section" id="features" aria-labelledby="features-heading">
          <div className="landing-container">
            <SectionHeading
              eyebrow="Features"
              headingId="features-heading"
              title="Six tools, one workspace"
              description="Compose a request, read the response and keep what you will need again."
            />
            <ul className="landing-feature-grid">
              {featureCards.map((feature) => (
                <li className="landing-card landing-feature-card" data-reveal key={feature.title}>
                  <span className="landing-card-icon">
                    <Icon name={feature.icon} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  <p className="landing-flow" aria-hidden="true">
                    {feature.flow.map((step) => (
                      <span key={step}>{step}</span>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          className="landing-section landing-band landing-workflow"
          id="workflow"
          aria-labelledby="workflow-heading"
        >
          <div className="landing-container">
            <SectionHeading
              align="left"
              eyebrow="The workflow"
              headingId="workflow-heading"
              title="One connected flow, from first request to repeatable work"
            />
            <ol className="landing-journey" data-reveal>
              {workflow.map((step, index) => (
                <li data-number={`0${index + 1}`} key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section" id="why" aria-labelledby="why-heading">
          <div className="landing-container">
            <SectionHeading
              eyebrow="Why use it"
              headingId="why-heading"
              title="Less hunting. More checking."
              description="Everyday API-work friction, and how one workspace helps."
            />
            <div className="landing-rows-heading" aria-hidden="true">
              <span />
              <span>The problem</span>
              <span>How DevAPI helps</span>
              <span>The flow</span>
            </div>
            <ol className="landing-rows">
              {problemRows.map((row, index) => (
                <li className="landing-problem-row" data-reveal key={row.problem}>
                  <span className="landing-row-number" aria-hidden="true">
                    {`0${index + 1}`}
                  </span>
                  <h3>{row.problem}</h3>
                  <p>{row.solution}</p>
                  <p className="landing-flow" aria-hidden="true">
                    {row.flow.map((step) => (
                      <span key={step}>{step}</span>
                    ))}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section landing-band" id="app" aria-labelledby="app-heading">
          <div className="landing-container landing-split">
            <div data-reveal>
              <p className="landing-eyebrow">In the app</p>
              <h2 className="landing-band-heading" id="app-heading">
                From scattered to organized
              </h2>
              <ul className="landing-ticks">
                <li>
                  <Icon name="organize" />
                  <span>
                    <strong>Every project in its place.</strong> Collections, folders and requests
                    in a tree you can search.
                  </span>
                </li>
                <li>
                  <Icon name="check" />
                  <span>
                    <strong>Every result in one report.</strong> Run a collection or folder and see
                    which requests passed or failed.
                  </span>
                </li>
                <li>
                  <Icon name="history" />
                  <span>
                    <strong>History without the secrets.</strong> See when each request ran, the
                    result, the time and the size. Headers, bodies and query strings are never kept.
                  </span>
                </li>
              </ul>
            </div>
            <RunReportPreview />
          </div>
        </section>

        <section className="landing-section" id="who" aria-labelledby="who-heading">
          <div className="landing-container">
            <SectionHeading
              eyebrow="Who it is for"
              headingId="who-heading"
              title="Built for the way you work"
            />
            <div className="landing-tabs-area" data-reveal>
              <div
                className="landing-tablist"
                role="tablist"
                aria-label="Choose who the app is for"
              >
                {personas.map((persona, index) => (
                  <button
                    aria-controls={`persona-panel-${persona.id}`}
                    aria-selected={activePersona === index}
                    className="landing-tab"
                    id={`persona-tab-${persona.id}`}
                    key={persona.id}
                    onClick={() => setActivePersona(index)}
                    onKeyDown={(event) => handlePersonaKeyDown(event, index)}
                    ref={(element) => {
                      personaTabs.current[index] = element;
                    }}
                    role="tab"
                    tabIndex={activePersona === index ? 0 : -1}
                    type="button"
                  >
                    {persona.label}
                  </button>
                ))}
              </div>
              <div
                aria-labelledby={`persona-tab-${selectedPersona.id}`}
                className="landing-persona-panel"
                id={`persona-panel-${selectedPersona.id}`}
                key={selectedPersona.id}
                role="tabpanel"
                tabIndex={0}
              >
                <div className="landing-persona-grid">
                  <div>
                    <h3>{selectedPersona.title}</h3>
                    <ul className="landing-ticks">
                      {selectedPersona.points.map((point) => (
                        <li key={point}>
                          <Icon name="response" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="landing-sample" aria-hidden="true">
                    {selectedPersona.sample.map(([label, value]) => (
                      <p key={label}>
                        <span>{label}</span>
                        <b>{value}</b>
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          className="landing-section landing-band landing-safety"
          id="safety"
          aria-labelledby="safety-heading"
        >
          <div className="landing-container landing-split landing-safety-grid">
            <div data-reveal>
              <p className="landing-eyebrow">Safety</p>
              <h2 className="landing-band-heading" id="safety-heading">
                Careful with your keys, and with other people's servers
              </h2>
              <p className="landing-safety-intro">
                An API tool handles tokens and sends requests on your behalf. The safeguards matter.
              </p>
              <ul className="landing-ticks">
                {safetyPoints.map((point) => (
                  <li key={point.title}>
                    <Icon name={point.icon} />
                    <span>
                      <strong>{point.title}</strong> {point.description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="landing-safety-visual" data-reveal>
              <SafetyIllustration />
              <aside className="landing-safety-note">
                <h3>Made for public APIs</h3>
                <p>
                  Requests are sent from our server, so they can reach approved APIs on the public
                  internet. Localhost and private-network destinations cannot be reached.
                </p>
              </aside>
            </div>
          </div>
        </section>

        <section className="landing-section" aria-labelledby="trial-heading">
          <div className="landing-container">
            <div className="landing-trial-banner" data-reveal>
              <div>
                <p className="landing-trial-eyebrow">A safe place to start</p>
                <h2 id="trial-heading">What could you try today?</h2>
                <p className="landing-trial-description">
                  When enabled for this deployment, you can try Send on approved public practice
                  APIs. The allowance renews every day at 00:00 UTC. Trial requests do not follow
                  redirects.
                </p>
                <ul className="landing-trial-facts" aria-label="Trial limits when enabled">
                  <li>Up to {TRIAL_REQUESTS} requests a day</li>
                  <li>{TRIAL_MINUTES}-minute window each day</li>
                  <li>Approved practice APIs</li>
                </ul>
              </div>
              <Link
                className="landing-button landing-button-light landing-button-large"
                to="/register"
              >
                Create an account{' '}
                <span className="landing-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
          </div>
        </section>

        <section
          className="landing-section landing-section-alt"
          id="help"
          aria-labelledby="help-heading"
        >
          <div className="landing-container">
            <SectionHeading
              eyebrow="Built-in help"
              headingId="help-heading"
              title="Learn it inside the app"
              description="Plain-language topics sit one click away, next to the thing you are doing."
            />
            <ul className="landing-help-grid">
              {helpTopics.map((topic) => (
                <li className="landing-help-card" data-reveal key={topic.title}>
                  <h3>{topic.title}</h3>
                  <p>{topic.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          className="landing-section landing-band landing-faq-section"
          id="faq"
          aria-labelledby="faq-heading"
        >
          <div className="landing-container landing-faq-layout">
            <div className="landing-faq-container">
              <SectionHeading eyebrow="Questions" headingId="faq-heading" title="Good to know" />
              <div className="landing-faq">
                {questions.map(({ question, answer }) => (
                  <details key={question} open={openQuestion === question}>
                    <summary
                      onClick={(event) => {
                        event.preventDefault();
                        setOpenQuestion((current) => (current === question ? null : question));
                      }}
                    >
                      {question}
                    </summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </div>
            <QuestionsIllustration />
          </div>
        </section>
      </main>

      <footer className="landing-footer landing-band">
        <div className="landing-container">
          <div className="landing-footer-grid">
            <div className="landing-footer-about">
              <Brand footer />
              <p>A web workspace for building, sending and testing HTTP API requests.</p>
            </div>
            <div>
              <h2>Product</h2>
              <a href="#features">Features</a>
              <a href="#workflow">Workflow</a>
              <a href="#who">Who it is for</a>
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
