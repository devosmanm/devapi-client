import { Link } from 'react-router-dom';
import { footerColumns } from '../content';
import { Brand } from './Header';

export function Footer() {
  return (
    <footer className="welcome-footer">
      <div className="welcome-wrap">
        <div className="welcome-foot-grid">
          <div>
            <Brand />
            <p>A web workspace for building, sending and testing HTTP API requests.</p>
          </div>
          {footerColumns.map((column) => (
            <div key={column.heading}>
              <h2>{column.heading}</h2>
              <ul>
                {column.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h2>Account</h2>
            <ul>
              <li>
                <Link to="/login">Sign in</Link>
              </li>
              <li>
                <Link to="/register">Create account</Link>
              </li>
            </ul>
          </div>
        </div>
        <p className="welcome-legal">© 2026 DevAPI Studio</p>
      </div>
    </footer>
  );
}
