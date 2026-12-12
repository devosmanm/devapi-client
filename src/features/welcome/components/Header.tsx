import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../../components/ThemeToggle';
import { useNavDisclosure } from '../../../lib/useNavDisclosure';
import { navLinks } from '../content';
import { stagger } from '../text';

export function Brand({ className = '' }: { className?: string }) {
  return (
    <a
      className={`welcome-brand ${className}`.trim()}
      href="#top"
      aria-label="DevAPI Studio, back to the top"
    >
      <span className="welcome-mark" aria-hidden="true">
        D
      </span>
      DevAPI Studio
    </a>
  );
}

/** Above this width the links sit in the header; at or below it they are in the menu. */
const DESKTOP_QUERY = '(min-width: 961px)';

export function Header() {
  const { open, close, toggle, rootRef, buttonRef, panelId } = useNavDisclosure(DESKTOP_QUERY);

  return (
    // The open state is a data attribute (not a class) so React never rewrites the classes the
    // page's scroll script adds to this element.
    <header ref={rootRef} className="welcome-header" data-menu-open={open}>
      <div className="welcome-wrap welcome-header-inner">
        <Brand />
        <nav className="welcome-nav" aria-label="Page sections">
          <span className="welcome-nav-pill" aria-hidden="true" />
          {navLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="welcome-actions">
          <ThemeToggle />
          <Link className="welcome-btn welcome-btn-ghost welcome-sign-in" to="/login">
            Sign in
          </Link>
          <Link className="welcome-btn welcome-btn-primary welcome-header-cta" to="/register">
            Create account
          </Link>
          <button
            ref={buttonRef}
            type="button"
            className="welcome-menu-button"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={toggle}
          >
            <span className="welcome-menu-bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>

      {/* The same links for small screens. Closed, it is inert, so it cannot be tabbed into. */}
      <div id={panelId} className="welcome-menu" inert={!open}>
        <div className="welcome-wrap">
          <nav className="welcome-menu-nav" aria-label="Page sections menu">
            {navLinks.map((link, index) => (
              <a key={link.href} href={link.href} style={stagger(index, 35)} onClick={close}>
                {link.label}
              </a>
            ))}
          </nav>
          <div className="welcome-menu-actions" style={stagger(navLinks.length, 35)}>
            <Link className="welcome-btn welcome-btn-secondary" to="/login" onClick={close}>
              Sign in
            </Link>
            <Link className="welcome-btn welcome-btn-primary" to="/register" onClick={close}>
              Create account
            </Link>
          </div>
        </div>
      </div>
      <div className="welcome-progress" aria-hidden="true" />
    </header>
  );
}
