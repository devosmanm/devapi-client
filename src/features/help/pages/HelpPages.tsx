import { useState, type FormEvent } from 'react';
import { Navigate, NavLink, useNavigate, useParams } from 'react-router-dom';
import { Breadcrumbs } from '../../../components/Breadcrumbs';
import { TopicBody } from '../components/TopicBody';
import { findTopic, GROUPS, TOPICS, topicText, type Topic } from '../content';
import { SEARCH_MAX } from '../../../lib/limits';

/** "Help" opens straight on the first topic, with every other one in the list beside it. */
export function HelpIndexRedirect() {
  return <Navigate to={`/help/${(TOPICS[0] as Topic).id}`} replace />;
}

/** The groups with only the topics that mention every searched word. */
function search(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return GROUPS.map((group) => ({
    ...group,
    topics: group.topics.filter((topic) => {
      const haystack = topicText(topic);
      return words.every((word) => haystack.includes(word));
    }),
  })).filter((group) => group.topics.length > 0);
}

/** The search box and the list of topics. On a small screen the list is opened with a button. */
function TopicList() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const groups = search(query);
  const searching = query.trim() !== '';

  function openFirst(event: FormEvent) {
    event.preventDefault();
    const first = groups[0]?.topics[0];
    if (first) void navigate(`/help/${first.id}`);
  }

  return (
    <div className="w-full shrink-0 lg:sticky lg:top-0 lg:max-h-[calc(100vh-9rem)] lg:w-64 lg:self-start lg:overflow-y-auto lg:pr-1">
      <form role="search" onSubmit={openFirst}>
        <input
          type="search"
          aria-label="Search the help"
          maxLength={SEARCH_MAX}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search the help…"
          autoComplete="off"
          className="input input-sm w-full"
        />
      </form>
      <button
        type="button"
        aria-expanded={open || searching}
        onClick={() => setOpen((value) => !value)}
        className="btn btn-secondary btn-sm mt-2 lg:hidden"
      >
        {open || searching ? 'Hide topics' : 'All topics'}
      </button>
      <nav
        aria-label="Help topics"
        className={`mt-3 space-y-4 text-sm lg:block ${open || searching ? 'block' : 'hidden'}`}
      >
        {groups.length === 0 && <p className="text-fg-muted">Nothing found. Try another word.</p>}
        {groups.map((group) => (
          <div key={group.title} className="border-t border-line pt-3 first:border-t-0 first:pt-0">
            <h2 className="text-xs font-bold uppercase tracking-wider text-fg">{group.title}</h2>
            <ul className="mt-1.5 space-y-0.5 pl-1">
              {group.topics.map((topic) => (
                <li key={topic.id}>
                  <NavLink
                    to={`/help/${topic.id}`}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-md border-l-2 px-2 py-1 ${
                        isActive
                          ? 'border-brand-600 bg-brand-50 font-medium text-brand-700'
                          : 'border-transparent text-fg-secondary hover:bg-brand-50/70 hover:text-brand-700'
                      }`
                    }
                  >
                    {topic.title}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

/** One topic, with the search and the list of all topics beside it. */
export function HelpTopicPage() {
  const { topicId } = useParams();
  const topic = findTopic(topicId);

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:gap-8 lg:p-8">
      <TopicList />

      {!topic ? (
        <div className="min-w-0 flex-1">
          <div role="alert" className="notice notice-warning">
            <p>There is no help page with that name. Choose a topic from the list.</p>
          </div>
        </div>
      ) : (
        <article className="min-w-0 max-w-2xl flex-1 space-y-4">
          <Breadcrumbs items={[{ label: 'Help', to: '/help' }, { label: topic.title }]} />
          <h1 className="text-2xl font-semibold">{topic.title}</h1>
          <p className="text-fg-secondary">{topic.summary}</p>
          <TopicBody topic={topic} />
        </article>
      )}
    </main>
  );
}
