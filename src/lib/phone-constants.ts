/**
 * BL-STAB-8c part 1 — the numbers of phone verification, importable by
 * screens (no Node modules here).
 */
export const PHONE_CODE_MINUTES = 10;
/** Codes sent per person per hour, and per number per day (a number is someone's phone: it must not be flooded). */
export const PHONE_SENDS_PER_HOUR = 3;
export const PHONE_SENDS_PER_NUMBER_PER_DAY = 5;
/** Wrong codes in 15 minutes before the step locks. */
export const PHONE_WRONG_CODES = 5;
