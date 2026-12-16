/** Replacement for exact midnight (12:00 AM) and date-only imports — Voyager-safe. */
export type MidnightTimePolicy = '12:01 AM' | '12:00 PM';

export const MIDNIGHT_TIME_POLICIES: MidnightTimePolicy[] = ['12:01 AM', '12:00 PM'];

export const DEFAULT_MIDNIGHT_TIME_POLICY: MidnightTimePolicy = '12:01 AM';

export const MIDNIGHT_TIME_POLICY_STORAGE_KEY = 'waitlist.midnightTimePolicy';
