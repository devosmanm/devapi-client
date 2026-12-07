import { Link } from 'react-router-dom';
import { useScopedId } from '../../../components/id-scope';
import type { ActiveEnvironment } from '../hooks/useEnvironments';
import { HelpTip } from '../../help';

/** Shows which environment is active and lets the user switch. The empty choice, shown as "Set environment", means no environment is used. */
export function EnvironmentSelector({ active }: { active: ActiveEnvironment }) {
  const sid = useScopedId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={sid('req-env')} className="field-label">
        Environment
      </label>
      <select
        id={sid('req-env')}
        value={active.id ?? ''}
        disabled={active.listLoading}
        onChange={(e) => active.choose(e.target.value === '' ? null : e.target.value)}
        className="input input-sm w-auto"
      >
        <option value="">Set environment</option>
        {active.summaries.map((environment) => (
          <option key={environment.id} value={environment.id}>
            {environment.name}
          </option>
        ))}
      </select>
      <Link to="/environments" className="link text-xs">
        Manage
      </Link>
      <HelpTip topic="environments" />
    </div>
  );
}
