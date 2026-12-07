import type { ExtractionStatus } from './types';

/** Why a value was not saved, to follow the variable's name. */
export const EXTRACTION_PROBLEM: Record<Exclude<ExtractionStatus, 'saved'>, string> = {
  not_found: 'was not found in this response.',
  not_simple:
    'points at an object, a list or null. Only a text, number or true/false can be saved.',
  too_long: 'is too long to save (the limit is 4096 characters).',
  no_environment: 'was not saved: choose an environment first.',
  limit: 'was not saved: the environment already has the most variables it can hold.',
  failed: 'could not be saved. Try again.',
};
