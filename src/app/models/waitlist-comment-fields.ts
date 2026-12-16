/** Applicant columns capped at {@link WAITLIST_COMMENT_MAX_LENGTH} in validation. */
export const WAITLIST_COMMENT_FIELD_KEYS = [
  'generalComment',
  'eventComment',
  ...Array.from({ length: 10 }, (_, i) => `comments.${i}`)
] as const;

export type WaitlistCommentFieldKey = (typeof WAITLIST_COMMENT_FIELD_KEYS)[number];