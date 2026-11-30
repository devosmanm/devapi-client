import { MAX_VALUE_LENGTH, MAX_VARIABLES, type Variable } from './types';

// The same rule as the server and the database: letters, digits, _ . - ; starts with a letter or _.
const NAME = /^[A-Za-z_][A-Za-z0-9_.-]{0,99}$/;

/** Problems keyed like the server's error details ("variables.2.key"), so both show in the same place. */
export function validateVariables(variables: Variable[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  if (variables.length > MAX_VARIABLES) {
    errors['variables'] = `At most ${MAX_VARIABLES} variables.`;
  }
  variables.forEach((variable, index) => {
    const key = variable.key.trim();
    if (key === '') errors[`variables.${index}.key`] = 'Name is required.';
    else if (!NAME.test(key)) {
      errors[`variables.${index}.key`] =
        'Use letters, digits, _ . and -, starting with a letter or _ (at most 100 characters).';
    } else if (seen.has(key)) {
      errors[`variables.${index}.key`] = 'This name is already used in this environment.';
    }
    seen.add(key);
    if (variable.value.length > MAX_VALUE_LENGTH) {
      errors[`variables.${index}.value`] = `At most ${MAX_VALUE_LENGTH} characters.`;
    }
  });
  return errors;
}
