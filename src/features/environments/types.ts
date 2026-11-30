/** `id` is present for a variable the server already has; it is how a stored secret is kept. */
export type Variable = { id?: string; key: string; value: string; isSecret: boolean };

export type Environment = {
  id: string;
  name: string;
  variables: Required<Variable>[];
  createdAt: string;
  updatedAt: string;
};

export type EnvironmentSummary = {
  id: string;
  name: string;
  variableCount: number;
  updatedAt: string;
};

export const MAX_VARIABLES = 100;
export const MAX_VALUE_LENGTH = 4096;
