import { z } from 'zod';
export const reviewRatingSchema = z.enum(['again', 'hard', 'good', 'easy']);
export type ReviewRating = z.infer<typeof reviewRatingSchema>;

export const deckDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string(),
  cardCount: z.number().int().nonnegative(),
  dueCount: z.number().int().nonnegative(),
  newCount: z.number().int().nonnegative(),
  /** Share of this deck's reviews rated Hard/Good/Easy in the last 30 days. */
  retention30d: z.number().min(0).max(1).nullable(),
  /** When the caller last reviewed a card in this deck. */
  lastReviewedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type DeckDTO = z.infer<typeof deckDTOSchema>;

/**
 * A card plus the caller's own scheduling state. The content (front/back,
 * suspension) is shared by the workspace; `dueAt`, `state`, `reps` and
 * `lapses` come from the caller's `card_states` row (Phase 11a, ADR 0008).
 */
export const flashcardDTOSchema = z.object({
  id: z.string().uuid(),
  deckId: z.string().uuid(),
  kind: z.enum(['qa', 'cloze']),
  front: z.string(),
  back: z.string(),
  dueAt: z.string(),
  state: z.number().int(),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  suspended: z.boolean(),
  createdAt: z.string(),
});
export type FlashcardDTO = z.infer<typeof flashcardDTOSchema>;

/** A due card plus the interval each rating would schedule (preview). */
export const dueCardSchema = flashcardDTOSchema.extend({
  deckName: z.string(),
  intervals: z.object({
    again: z.string(),
    hard: z.string(),
    good: z.string(),
    easy: z.string(),
  }),
});
export type DueCard = z.infer<typeof dueCardSchema>;

export const createDeckInputSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
});

export const deckIdSchema = z.object({ deckId: z.string().uuid() });

export const cardIdSchema = z.object({ cardId: z.string().uuid() });

export const createCardInputSchema = z.object({
  deckId: z.string().uuid(),
  front: z.string().trim().min(1).max(2000),
  back: z.string().trim().min(1).max(4000),
  kind: z.enum(['qa', 'cloze']).optional(),
  sourceChunkId: z.string().uuid().optional(),
  sourceMessageId: z.string().uuid().optional(),
});

export const updateCardInputSchema = z.object({
  cardId: z.string().uuid(),
  front: z.string().trim().min(1).max(2000).optional(),
  back: z.string().trim().min(1).max(4000).optional(),
  suspended: z.boolean().optional(),
});

export const generateCardsInputSchema = z
  .object({
    workspaceId: z.string().uuid(),
    deckId: z.string().uuid().optional(),
    documentId: z.string().uuid().optional(),
    text: z.string().trim().min(20).max(8000).optional(),
    count: z.number().int().min(1).max(30).default(8),
  })
  .refine((value) => value.documentId || value.text, {
    message: 'Provide a documentId or text to generate cards from',
  });

export const reviewCardInputSchema = z.object({
  cardId: z.string().uuid(),
  rating: reviewRatingSchema,
  durationMs: z.number().int().nonnegative().optional(),
});

export const dueCardsInputSchema = z.object({
  workspaceId: z.string().uuid(),
  deckId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

/** One day of review activity (last 14 days, oldest first). */
export const studyHistoryDaySchema = z.object({
  /** YYYY-MM-DD, UTC. */
  date: z.string(),
  reviews: z.number().int().nonnegative(),
  /** Reviews rated Hard/Good/Easy — what the retention figure is built from. */
  recalled: z.number().int().nonnegative(),
});
export type StudyHistoryDay = z.infer<typeof studyHistoryDaySchema>;

export const studyProgressSchema = z.object({
  totalCards: z.number().int().nonnegative(),
  dueNow: z.number().int().nonnegative(),
  newCards: z.number().int().nonnegative(),
  reviewsToday: z.number().int().nonnegative(),
  streakDays: z.number().int().nonnegative(),
  /** Share of reviews rated Hard/Good/Easy in the last 30 days (null when no data). */
  retention30d: z.number().min(0).max(1).nullable(),
  cardsAdded7d: z.number().int().nonnegative(),
  /** Reviews per day the learner set as a full day (study.dailyGoal). */
  dailyGoal: z.number().int().positive(),
  /** True when today's reviews reached the daily goal. */
  goalMet: z.boolean(),
  /** A streak exists from yesterday but today has no review yet. */
  streakAtRisk: z.boolean(),
  /** One missed day inside the run was bridged by a grace day. */
  streakGraceUsed: z.boolean(),
  /** The last 14 days, oldest first, zeros included. */
  history: z.array(studyHistoryDaySchema),
});
export type StudyProgress = z.infer<typeof studyProgressSchema>;

export const noteDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  title: z.string(),
  contentMd: z.string(),
  tags: z.array(z.string()),
  /** Number of workspace comments on this note (Phase 11a). */
  commentCount: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NoteDTO = z.infer<typeof noteDTOSchema>;

export const createNoteInputSchema = z.object({
  workspaceId: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  contentMd: z.string().max(20000).default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});

export const updateNoteInputSchema = z.object({
  noteId: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  contentMd: z.string().max(20000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});

export const noteIdSchema = z.object({ noteId: z.string().uuid() });

/**
 * Cross-topic notes surface (issue #136). Notes already belong to a workspace;
 * this is the query a reader needs to find their own thinking without
 * remembering which topic it was written in.
 */
export const allNotesInputSchema = z.object({
  /** Case-insensitive substring over the title and body. */
  query: z.string().trim().max(200).optional(),
  /** Restrict to one topic ("workspace" in the data model). */
  workspaceId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(500).default(200),
});
export type AllNotesInput = z.infer<typeof allNotesInputSchema>;

export const noteWithWorkspaceSchema = noteDTOSchema.extend({
  /** The topic this note belongs to, for grouping and navigation. */
  workspaceName: z.string(),
});
export type NoteWithWorkspace = z.infer<typeof noteWithWorkspaceSchema>;

export const highlightDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid().nullable(),
  messageId: z.string().uuid().nullable(),
  quotedText: z.string(),
  note: z.string().nullable(),
  color: z.string(),
  tags: z.array(z.string()),
  /** Number of workspace comments on this highlight (Phase 11a). */
  commentCount: z.number().int().nonnegative().default(0),
  /** Title of the source the passage came from, when it has one. */
  documentTitle: z.string().nullable().optional(),
  /** Page the passage sits on, so Notes can jump straight to it. */
  page: z.number().int().nullable().optional(),
  createdAt: z.string(),
});
export type HighlightDTO = z.infer<typeof highlightDTOSchema>;

export const createHighlightInputSchema = z.object({
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid().optional(),
  messageId: z.string().uuid().optional(),
  chunkId: z.string().uuid().optional(),
  quotedText: z.string().trim().min(1).max(8000),
  note: z.string().trim().max(2000).optional(),
  color: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});

export const updateHighlightInputSchema = z.object({
  highlightId: z.string().uuid(),
  note: z.string().trim().max(2000).optional(),
  color: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});

export const highlightIdSchema = z.object({
  highlightId: z.string().uuid(),
});

/**
 * Calendar of due work and recorded reviews (issue #138).
 *
 * Day buckets are computed in the caller's time zone, not UTC: "due today" in
 * UTC+5:30 must not start at 05:30 local. The client sends its IANA zone and
 * the server buckets with `AT TIME ZONE`, which also handles DST edges.
 */
export const calendarRangeInputSchema = z.object({
  /** First day, inclusive, as `YYYY-MM-DD`. */
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Last day, inclusive, as `YYYY-MM-DD`. Absent means `from`. */
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  workspaceId: z.string().uuid().optional(),
  /** IANA zone, e.g. `Europe/Berlin`. Invalid values fall back to UTC. */
  timeZone: z.string().max(64).optional(),
});
export type CalendarRangeInput = z.infer<typeof calendarRangeInputSchema>;

export const calendarDaySchema = z.object({
  date: z.string(),
  /** Cards whose next review falls on this day. */
  due: z.number().int().nonnegative(),
  /** Reviews actually recorded on this day. */
  reviewed: z.number().int().nonnegative(),
  /** Time spent reviewing this day (sum of recorded durations). */
  durationMs: z.number().int().nonnegative(),
  /** Reviews rated Again — the honest signal that the card was not known. */
  again: z.number().int().nonnegative(),
});
export type CalendarDay = z.infer<typeof calendarDaySchema>;

export const calendarMonthSchema = z.object({
  days: z.array(calendarDaySchema),
  totals: z.object({
    due: z.number().int().nonnegative(),
    reviewed: z.number().int().nonnegative(),
  }),
  /** Zone actually used (the fallback is visible, not silent). */
  timeZone: z.string(),
});
export type CalendarMonth = z.infer<typeof calendarMonthSchema>;

/** Per-topic breakdown for one day, with what was actually studied. */
export const calendarDayDetailSchema = z.object({
  date: z.string(),
  timeZone: z.string(),
  topics: z.array(
    z.object({
      workspaceId: z.string().uuid(),
      workspaceName: z.string(),
      due: z.number().int().nonnegative(),
      reviewed: z.number().int().nonnegative(),
      durationMs: z.number().int().nonnegative(),
      /** Ratings 1–4 → again / hard / good / easy. */
      ratings: z.object({
        again: z.number().int().nonnegative(),
        hard: z.number().int().nonnegative(),
        good: z.number().int().nonnegative(),
        easy: z.number().int().nonnegative(),
      }),
      /** The cards themselves, most recent first — what was studied. */
      cards: z.array(
        z.object({
          cardId: z.string().uuid(),
          front: z.string(),
          rating: z.number().int().min(1).max(4),
          durationMs: z.number().int().nonnegative().nullable(),
          reviewedAt: z.string(),
        }),
      ),
    }),
  ),
});
export type CalendarDayDetail = z.infer<typeof calendarDayDetailSchema>;

/** Range summary: the month at a glance, not another table of numbers. */
export const calendarSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  timeZone: z.string(),
  reviews: z.number().int().nonnegative(),
  /** Distinct cards touched in the range. */
  cardsStudied: z.number().int().nonnegative(),
  /** Total time spent reviewing. */
  durationMs: z.number().int().nonnegative(),
  /** Days with at least one review. */
  activeDays: z.number().int().nonnegative(),
  /** Share of reviews rated Good or Easy (null when nothing was reviewed). */
  retention: z.number().min(0).max(1).nullable(),
  /** Reviews still due inside the range. */
  due: z.number().int().nonnegative(),
  /** Busiest topics, by reviews. */
  topics: z.array(
    z.object({
      workspaceId: z.string().uuid(),
      workspaceName: z.string(),
      reviews: z.number().int().nonnegative(),
      durationMs: z.number().int().nonnegative(),
    }),
  ),
});
export type CalendarSummary = z.infer<typeof calendarSummarySchema>;
