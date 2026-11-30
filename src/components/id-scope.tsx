import { createContext, useContext, type ReactNode } from 'react';

// With several request tabs mounted at once, element ids (label targets, aria-controls,
// aria-describedby) must not repeat. Each tab wraps its content in an IdScope; components ask
// useScopedId() for their ids. Outside any scope the ids are unchanged.

const Scope = createContext('');

export function IdScope({ scope, children }: { scope: string; children: ReactNode }) {
  return <Scope.Provider value={scope}>{children}</Scope.Provider>;
}

/** Returns a function that turns a plain id ("req-name") into one that is unique to this scope. */
export function useScopedId(): (name: string) => string {
  const scope = useContext(Scope);
  return (name) => (scope === '' ? name : `${scope}-${name}`);
}
