import { useEffect, useId, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ModalDialog } from '../../../components/ModalDialog';
import { findTopic } from '../content';
import { TopicBody } from './TopicBody';

const TIP_WIDTH = 224; // px, the w-56 below
const EDGE = 8;

/**
 * The small "?" beside something that may need explaining. Pointing at it (or tabbing to it) shows
 * one sentence; clicking opens the full explanation in a pop-up, so the page and anything typed on
 * it stay as they are.
 *
 * The tooltip and pop-up are drawn over the whole page, so a narrow or scrolling area such as the
 * sidebar never cuts them off.
 */
export function HelpTip({ topic: topicId }: { topic: string }) {
  const id = useId();
  const [hint, setHint] = useState<{ top: number; left: number } | null>(null);
  const [open, setOpen] = useState(false);
  const shown = hint !== null;
  useEffect(() => {
    if (!shown) return;
    // The tooltip is placed once, so it goes away as soon as the page moves under it.
    const hide = () => setHint(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [shown]);
  const topic = findTopic(topicId);
  if (!topic) return null;

  /** Under the icon, moved left as needed to stay on screen. */
  function showHint(event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) {
    const icon = event.currentTarget.getBoundingClientRect();
    setHint({
      top: icon.bottom + 6,
      left: Math.max(EDGE, Math.min(icon.left, window.innerWidth - TIP_WIDTH - EDGE)),
    });
  }
  const hideHint = () => setHint(null);

  return (
    <span className="inline-flex align-middle">
      <button
        type="button"
        aria-label="More information"
        aria-describedby={hint ? id : undefined}
        aria-haspopup="dialog"
        onClick={() => {
          hideHint();
          setOpen(true);
        }}
        onMouseEnter={showHint}
        onMouseLeave={hideHint}
        // Not on focus: the pop-up gives focus back when it closes, which would leave the tooltip
        // on screen. The Tab key is released on whatever it moved to.
        onKeyUp={(event) => {
          if (event.key === 'Tab') showHint(event);
        }}
        onBlur={hideHint}
        onKeyDown={(event) => {
          if (event.key === 'Escape') hideHint();
        }}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-line-strong text-xs font-semibold normal-case text-fg-muted transition-colors hover:border-brand-600 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span aria-hidden>?</span>
      </button>
      {hint &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{ top: hint.top, left: hint.left }}
            className="pointer-events-none fixed z-50 w-56 rounded-md border border-line bg-surface p-2 text-left text-xs leading-snug text-fg shadow-md"
          >
            {topic.summary}
            <span className="mt-1 block font-medium text-brand-700">Click to read more</span>
          </span>,
          document.body,
        )}
      {open &&
        createPortal(
          <ModalDialog label={topic.title} role="dialog" wide top onDismiss={() => setOpen(false)}>
            <div className="text-left text-fg">
              <h2 className="text-lg font-semibold">{topic.title}</h2>
              <p className="mt-1 text-sm leading-6 text-fg-muted">{topic.summary}</p>
              <div className="mt-4 max-h-[55vh] overflow-y-auto pr-1">
                <TopicBody topic={topic} />
              </div>
              <div className="mt-4 border-t border-line pt-3">
                <Link
                  to={`/help/${topic.id}`}
                  onClick={() => setOpen(false)}
                  className="link text-sm"
                >
                  Open in Help
                </Link>
              </div>
            </div>
          </ModalDialog>,
          document.body,
        )}
    </span>
  );
}
