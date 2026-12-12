import type { CSSProperties, ReactNode } from 'react';

/** Shows `text between backticks` in the code font. Anything else is plain text. */
export function inlineCode(text: string): ReactNode[] {
  return text.split('`').map((part, index) =>
    index % 2 === 1 ? (
      <code key={index} className="welcome-code">
        {part}
      </code>
    ) : (
      part
    ),
  );
}

/** A reveal delay for the n-th item of a group, so items arrive one after another (at most 5 steps). */
export function stagger(index: number, step = 80): CSSProperties {
  return { '--d': `${Math.min(index, 5) * step}ms` } as CSSProperties;
}

/** A plain CSS variable on an element, e.g. the position of an item in an animated sequence. */
export function cssVar(name: `--${string}`, value: number): CSSProperties {
  return { [name]: value } as CSSProperties;
}
