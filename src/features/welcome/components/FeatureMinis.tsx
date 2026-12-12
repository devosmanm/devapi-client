import { cssVar } from '../text';

/**
 * Four small pictures for the feature cards. Each is one image for assistive technology and is
 * drawn from the same pieces as the app. Their motion starts when the card arrives
 * (`data-reveal="none"`: the card's own entrance is separate).
 */

export function RequestMini() {
  return (
    <div
      className="welcome-mini"
      role="img"
      aria-label="A POST request with an authorization header returns 201 Created."
      data-reveal="none"
    >
      <div className="welcome-bar">
        <span className="welcome-method is-post">POST</span>
        <span className="welcome-url">
          <span className="welcome-var">{'{{baseUrl}}'}</span>/cart
        </span>
        <span className="welcome-send">Send</span>
      </div>
      <div className="welcome-rows">
        <div>
          <span>Authorization</span>
          <span>Bearer ••••••••</span>
        </div>
        <div>
          <span>Content-Type</span>
          <span>application/json</span>
        </div>
      </div>
      <div className="welcome-res-meta welcome-mini-result">
        <span className="welcome-badge">201 Created</span>
        <span className="welcome-chip">Time: 142 ms</span>
      </div>
    </div>
  );
}

export function EnvironmentMini() {
  return (
    <div
      className="welcome-mini"
      role="img"
      aria-label="Environments named development, staging and production, with a base address and a masked secret token."
      data-reveal="none"
    >
      <div className="welcome-envs">
        <span className="is-on">development</span>
        <span>staging</span>
        <span>production</span>
      </div>
      <div className="welcome-rows is-sequenced">
        <div style={cssVar('--r', 0)}>
          <span>baseUrl</span>
          <span>https://dev.example.com</span>
        </div>
        <div style={cssVar('--r', 1)}>
          <span>token</span>
          <span>•••••••• (secret)</span>
        </div>
      </div>
    </div>
  );
}

export function ChecksMini() {
  return (
    <div
      className="welcome-mini"
      role="img"
      aria-label="Three checks on one answer: two passed and one failed."
      data-reveal="none"
    >
      <div className="welcome-checks is-sequenced">
        <div style={cssVar('--r', 0)}>
          <span>Status equals 201</span>
          <span className="welcome-badge">Passed</span>
        </div>
        <div style={cssVar('--r', 1)}>
          <span>Body.id exists</span>
          <span className="welcome-badge">Passed</span>
        </div>
        <div style={cssVar('--r', 2)}>
          <span>Header content-type</span>
          <span className="welcome-badge is-fail">Failed</span>
        </div>
      </div>
    </div>
  );
}

export function RunnerMini() {
  return (
    <div
      className="welcome-mini"
      role="img"
      aria-label="A collection run: three requests passed and one failed."
      data-reveal="none"
    >
      <div className="welcome-res-meta welcome-mini-result">
        <span className="welcome-badge">3 passed</span>
        <span className="welcome-badge is-fail">1 failed</span>
        <span className="welcome-chip">Time: 412 ms</span>
      </div>
      <div className="welcome-meter">
        <span style={cssVar('--m', 0)} />
        <span style={cssVar('--m', 1)} />
        <span className="is-fail" style={cssVar('--m', 2)} />
        <span style={cssVar('--m', 3)} />
      </div>
      <div className="welcome-checks is-sequenced">
        <div style={cssVar('--r', 0)}>
          <span>GET List products</span>
          <span className="welcome-badge">Passed</span>
        </div>
        <div style={cssVar('--r', 1)}>
          <span>POST Add to cart</span>
          <span className="welcome-badge">Passed</span>
        </div>
        <div style={cssVar('--r', 2)}>
          <span>GET Order status</span>
          <span className="welcome-badge is-fail">Failed</span>
        </div>
      </div>
    </div>
  );
}
