/**
 * A picture of the app, built from the same pieces as the real screens (not a screenshot). It is
 * one image for assistive technology; its parts are decoration. The sequence it plays on load is
 * pure CSS: the Send button is pressed, a thin bar runs, then the answer and the checks appear.
 */
export function AppPreview() {
  return (
    <div
      className="welcome-window"
      role="img"
      aria-label="Illustration of the app: a GET request to a sample address returns 200 OK with a JSON body, and three checks pass."
    >
      <div className="welcome-window-bar">
        <i />
        <i />
        <i />
        <span>DevAPI Studio</span>
      </div>
      <div className="welcome-window-body">
        <div className="welcome-side">
          <b>Collections</b>
          <div>
            <span>▾ Shop API</span>
          </div>
          <div className="welcome-side-sub is-selected">
            <i>GET</i> List products
          </div>
          <div className="welcome-side-sub">
            <i className="is-post">POST</i> Add to cart
          </div>
          <div className="welcome-side-sub">
            <i>GET</i> Order status
          </div>
          <div>
            <span>▸ Auth</span>
          </div>
          <div className="welcome-env">
            Environment: <strong>development</strong>
          </div>
        </div>
        <div className="welcome-main">
          <div className="welcome-req-tabs">
            <span className="is-on">List products</span>
            <span>Add to cart</span>
            <span>Order status</span>
          </div>
          <div className="welcome-bar">
            <span className="welcome-method">GET</span>
            <span className="welcome-url">
              <span className="welcome-var">{'{{baseUrl}}'}</span>/posts/1
            </span>
            <span className="welcome-send">Send</span>
          </div>
          <div className="welcome-tabs-mock">
            <span>Params</span>
            <span>Headers</span>
            <span>Auth</span>
            <span>Body</span>
            <span className="is-on">Tests</span>
          </div>
          <div className="welcome-res">
            <span className="welcome-sending" />
            <div className="welcome-res-meta">
              <span className="welcome-badge">200 OK</span>
              <span className="welcome-chip">Time: 96 ms</span>
              <span className="welcome-chip">Size: 292 B</span>
            </div>
            <div className="welcome-res-grid">
              <pre className="welcome-json">
                {'{\n  '}
                <span className="k">&quot;userId&quot;</span>
                {': '}
                <span className="n">1</span>
                {',\n  '}
                <span className="k">&quot;id&quot;</span>
                {': '}
                <span className="n">1</span>
                {',\n  '}
                <span className="k">&quot;title&quot;</span>
                {': '}
                <span className="s">&quot;sunt aut facere&quot;</span>
                {'\n}'}
              </pre>
              <div className="welcome-checks">
                <div>
                  <span>Status equals 200</span>
                  <span className="welcome-badge">Passed</span>
                </div>
                <div>
                  <span>Body has “title”</span>
                  <span className="welcome-badge">Passed</span>
                </div>
                <div>
                  <span>Time under 500 ms</span>
                  <span className="welcome-badge">Passed</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
