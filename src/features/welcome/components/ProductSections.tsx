import { includedGroups, migrationFacts, migrationSteps, whyCards } from '../content';
import { WelcomeIcon } from '../icons';
import { cssVar, inlineCode, stagger } from '../text';
import { ChecksMini, EnvironmentMini, RequestMini, RunnerMini } from './FeatureMinis';
import { SectionHead } from './SectionHead';

export function WhySection() {
  return (
    <section className="welcome-section" id="why" aria-labelledby="why-title">
      <div className="welcome-wrap">
        <SectionHead
          id="why-title"
          title="Less hunting. More checking."
          intro="The everyday friction of working with APIs, and where it goes."
        />
        <ul className="welcome-why">
          {whyCards.map((card, index) => (
            <li className="welcome-card" key={card.title} data-reveal style={stagger(index, 90)}>
              <div className="welcome-icon">
                <WelcomeIcon name={card.icon} />
              </div>
              <h3>{card.title}</h3>
              <p className="welcome-pc is-bad">
                <WelcomeIcon name="x" />
                <span>
                  <span className="sr-only">The problem: </span>
                  {card.problem}
                </span>
              </p>
              <p className="welcome-pc is-good">
                <WelcomeIcon name="check" />
                <span>
                  <span className="sr-only">How it helps: </span>
                  {card.fix}
                </span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function MigrationSection() {
  return (
    <section className="welcome-section is-alt" id="migrate" aria-labelledby="migrate-title">
      <div className="welcome-wrap">
        <div className="welcome-panel" data-reveal>
          <SectionHead
            id="migrate-title"
            title="Bring your Postman collections with you"
            intro="Import a whole collection in three steps, and see exactly what came across."
          />
          <ol className="welcome-steps" data-reveal="none">
            {migrationSteps.map((step, index) => (
              <li key={step.title} style={cssVar('--i', index)}>
                <div className="welcome-step-dot">
                  <span className="welcome-step-num">{index + 1}</span>
                  {index === migrationSteps.length - 1 ? (
                    <WelcomeIcon name="check" className="welcome-step-check" />
                  ) : null}
                </div>
                <h3>{step.title}</h3>
                <p>{inlineCode(step.text)}</p>
              </li>
            ))}
          </ol>
          <ul className="welcome-facts-row" aria-label="What the import covers">
            {migrationFacts.map((fact) => (
              <li key={fact}>
                <WelcomeIcon name="check" />
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function FeaturesSection() {
  const cards = [
    {
      icon: 'send',
      title: 'Request builder',
      text: 'Choose the method, type the address, then add query parameters, headers, a body and authentication. See status, time, size and a readable body.',
      mini: <RequestMini />,
    },
    {
      icon: 'layers',
      title: 'Collections and environments',
      text: 'Group saved requests the way your project is organised and open several in tabs. Switch environments to point the same request at a different server.',
      mini: <EnvironmentMini />,
    },
    {
      icon: 'check-circle',
      title: 'Checks on every answer',
      text: 'Say what a good answer looks like: the status, a header, a value in the body. Each request then shows pass or fail, with the reason.',
      mini: <ChecksMini />,
    },
    {
      icon: 'play',
      title: 'Collection runner',
      text: 'Run a whole collection or folder in order, and see which requests passed, which failed and why. Run it again whenever something changes.',
      mini: <RunnerMini />,
    },
  ] as const;

  return (
    <section className="welcome-section" id="tools" aria-labelledby="tools-title">
      <div className="welcome-wrap">
        <SectionHead
          id="tools-title"
          title="Everything for a request, in one place"
          intro="Four tools that work together, from the first send to a repeatable run."
        />
        <ul className="welcome-feat">
          {cards.map((card, index) => (
            <li className="welcome-card" key={card.title} data-reveal style={stagger(index, 100)}>
              <div className="welcome-icon">
                <WelcomeIcon name={card.icon} />
              </div>
              <h3>{card.title}</h3>
              <p>{card.text}</p>
              {card.mini}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function IncludedSection() {
  let rowNumber = 0;
  return (
    <section className="welcome-section is-alt" id="included" aria-labelledby="included-title">
      <div className="welcome-wrap">
        <SectionHead
          id="included-title"
          title="What’s included"
          intro="The features you can use today, in plain words."
        />
        <div className="welcome-table-wrap" data-reveal>
          <table>
            <caption className="sr-only">
              Features of DevAPI Studio and what each one gives you
            </caption>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">What you get</th>
              </tr>
            </thead>
            {includedGroups.map((group) => (
              <tbody key={group.group}>
                <tr style={cssVar('--i', rowNumber++)}>
                  <th colSpan={2} scope="rowgroup">
                    {group.group}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.feature} style={cssVar('--i', rowNumber++)}>
                    <th scope="row">{row.feature}</th>
                    <td>{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </div>
    </section>
  );
}
