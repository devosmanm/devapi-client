import { Fragment, type ReactNode } from 'react';
import type { Block, Topic } from '../content';

/** Turns the two marks of the help text into elements. Nothing is ever treated as HTML. */
function rich(value: string): ReactNode {
  // The captured marks land on the odd positions.
  return value.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
    if (part.startsWith('`')) {
      return (
        <code
          key={index}
          className="rounded border border-line bg-surface-subtle px-1 py-0.5 font-mono text-[0.9em] break-words text-fg"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return (
      <strong key={index} className="font-semibold text-fg">
        {part.slice(2, -2)}
      </strong>
    );
  });
}

/** A highlighted note: its name on one line, the words under it. */
function Callout({ title, tone, children }: { title: string; tone: string; children: ReactNode }) {
  return (
    <div className={`rounded-md border px-4 py-3 ${tone}`}>
      <p className="text-xs font-bold uppercase tracking-wider">{title}</p>
      <p className="mt-1 text-fg">{children}</p>
    </div>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'heading':
      return <h3 className="pt-3 text-base font-semibold text-fg">{block.text}</h3>;
    case 'text':
      return <p>{rich(block.text)}</p>;
    case 'steps':
      return (
        <ol className="space-y-2.5">
          {block.items.map((item, index) => (
            <li key={item} className="flex gap-3">
              <span
                aria-hidden
                className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700"
              >
                {index + 1}
              </span>
              <span className="min-w-0">{rich(item)}</span>
            </li>
          ))}
        </ol>
      );
    case 'list':
      return (
        <ul className="list-disc space-y-2 pl-5 marker:text-brand-600">
          {block.items.map((item) => (
            <li key={item}>{rich(item)}</li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="overflow-x-auto rounded-md border border-line">
          <table className="w-full text-left leading-6">
            <thead className="bg-surface-subtle">
              <tr>
                {block.head.map((cell) => (
                  <th
                    key={cell}
                    scope="col"
                    className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-fg"
                  >
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map(([first, second]) => (
                <tr key={first} className="border-t border-line align-top">
                  <th scope="row" className="px-3 py-2.5 font-semibold text-fg">
                    {first}
                  </th>
                  <td className="px-3 py-2.5">{rich(second)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'example':
      return (
        <figure>
          <figcaption className="mb-1 text-xs font-semibold text-fg-muted">
            {block.label}
          </figcaption>
          <pre className="overflow-x-auto rounded-md border border-line bg-surface-subtle px-3 py-2 font-mono text-[0.8125rem] leading-6 whitespace-pre-wrap break-all text-fg">
            {block.code}
          </pre>
        </figure>
      );
    case 'tip':
      return (
        <Callout title="Tip" tone="border-line bg-brand-50 text-brand-700">
          {rich(block.text)}
        </Callout>
      );
    case 'warning':
      return (
        <Callout title="Be careful" tone="notice-warning">
          {rich(block.text)}
        </Callout>
      );
  }
}

/** The text of one help topic, set for easy reading: short lines, open spacing, clear levels. */
export function TopicBody({ topic }: { topic: Topic }) {
  return (
    <div className="max-w-[65ch] space-y-4 text-[0.9375rem] leading-7 text-fg">
      {topic.blocks.map((block, index) => (
        <BlockView key={`${topic.id}-${index}`} block={block} />
      ))}
    </div>
  );
}
