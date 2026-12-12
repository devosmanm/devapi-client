import { Link } from 'react-router-dom';
import { AppPreview } from './AppPreview';

export function Hero() {
  return (
    <section className="welcome-hero" aria-labelledby="welcome-title">
      <div className="welcome-wrap">
        <p className="welcome-pill">
          <b>Free trial</b> Send up to 20 requests a day, when enabled
        </p>
        <h1 id="welcome-title">
          Build, send and test APIs <em>in one workspace</em>
        </h1>
        <p className="welcome-lead">
          Compose a request, read the answer, check it, and run the whole collection again when
          something changes. Nothing to install.
        </p>
        <div className="welcome-cta">
          <Link className="welcome-btn welcome-btn-primary welcome-btn-lg" to="/register">
            Create an account{' '}
            <span className="welcome-arrow" aria-hidden="true">
              →
            </span>
          </Link>
          <a className="welcome-btn welcome-btn-secondary welcome-btn-lg" href="#tools">
            See what’s inside
          </a>
        </div>
        <p className="welcome-fine">
          Create an account to start. During the trial, sending is limited to approved practice
          APIs.
        </p>
      </div>
      <div className="welcome-stage">
        <AppPreview />
      </div>
    </section>
  );
}
