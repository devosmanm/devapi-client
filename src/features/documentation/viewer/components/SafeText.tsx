import type { ReactNode } from 'react';
import { paragraphs, safeHttpUrl } from '../model/text';

// The only ways text from a specification reaches the screen. Both render it as a React text
// node, which the browser shows as characters: markup, scripts and attributes in the text are
// displayed, never run. Nothing in the viewer uses a raw-HTML property (a test checks the source).

/** Descriptions: plain paragraphs. Markdown formatting is shown as written, not interpreted. */
export function SafeText({
  text,
  className = '',
}: {
  text: string | undefined;
  className?: string;
}) {
  if (!text) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {paragraphs(text).map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line break-words">
          {paragraph}
        </p>
      ))}
    </div>
  );
}

/**
 * An address from the document. Only a plain http or https address becomes a link; anything else
 * ("javascript:", "data:", ...) is shown as text. Links open in a new tab and send no referrer.
 */
export function SafeLink({ url, children }: { url: string | undefined; children?: ReactNode }) {
  if (!url) return null;
  const href = safeHttpUrl(url);
  if (!href) return <span className="break-all">{children ?? url}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="link break-all">
      {children ?? url}
    </a>
  );
}
