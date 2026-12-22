import { adminRouter } from '../modules/settings/admin.router.js';
import { accountRouter } from '../modules/account/router.js';
import { sharingRouter } from '../modules/workspaces/sharing.router.js';
import { sharingEnabled } from '../modules/workspaces/feature.js';
import { apiKeyRouter } from '../modules/api-keys/router.js';
import { artifactsRouter } from '../modules/study/artifacts.router.js';
import { chatRouter } from '../modules/chat/router.js';
import { commentsRouter } from '../modules/collaboration/comments.router.js';
import { dashboardRouter } from '../modules/dashboard/router.js';
import { evaluationRouter } from '../modules/evaluation/router.js';
import { documentRouter } from '../modules/documents/router.js';
import { languageRouter } from '../modules/language/router.js';
import { membersRouter } from '../modules/workspaces/members.router.js';
import { notesRouter } from '../modules/study/notes.router.js';
import { packRouter } from '../modules/pack/router.js';
import { notificationsRouter } from '../modules/notifications/router.js';
import { promptsRouter } from '../modules/prompts/router.js';
import { quizRouter } from '../modules/study/quiz.router.js';
import { researchRouter } from '../modules/research/router.js';
import { teachbackRouter } from '../modules/teachback/router.js';
import { calendarRouter } from '../modules/study/calendar.router.js';
import { memoryRouter } from '../modules/memory/router.js';
import { searchRouter } from '../modules/search/router.js';
import { settingsRouter } from '../modules/settings/router.js';
import { shareRouter } from '../modules/workspaces/share.router.js';
import { storageRouter } from '../modules/settings/storage.router.js';
import { studyRouter } from '../modules/study/router.js';
import { tutorRouter } from '../modules/tutor/router.js';
import { visionRouter } from '../modules/vision/router.js';
import { voiceRouter } from '../modules/voice/router.js';
import { webhookRouter } from '../modules/webhooks/router.js';
import { workspaceRouter } from '../modules/workspaces/router.js';
import { automationsRouter } from '../modules/automations/router.js';
import { usageRouter } from '../modules/usage/router.js';
import { t } from '../platform/auth/context.js';
import { visionConfig } from '../modules/ingestion/vision.service.js';
import { getSetting } from '../modules/settings/settings.service.js';

export const appRouter = t.router({
  health: t.procedure.query(() => ({
    status: 'ok' as const,
    timestamp: new Date().toISOString(),
  })),
  /** Non-sensitive client configuration (available before login). */
  config: t.router({
    public: t.procedure.query(async () => ({
      appName: await getSetting('ui.appName'),
      maxUploadMb: Number(await getSetting('server.maxUploadMb')) || 25,
      // Image limits/capabilities must be known before the first upload; the
      // settings list itself is auth-gated.
      vision: await visionConfig(),
      // Drives whether the UI offers collaboration at all. The server still
      // enforces it; this only stops the app advertising what it cannot do.
      features: { sharing: await sharingEnabled() },
    })),
  }),
  admin: adminRouter,
  apiKey: apiKeyRouter,
  webhook: webhookRouter,
  storage: storageRouter,
  share: shareRouter,
  dashboard: dashboardRouter,
  members: membersRouter,
  comments: commentsRouter,
  pack: packRouter,
  workspace: workspaceRouter,
  search: searchRouter,
  memory: memoryRouter,
  automations: automationsRouter,
  usage: usageRouter,
  document: documentRouter,
  chat: chatRouter,
  study: studyRouter,
  tutor: tutorRouter,
  research: researchRouter,
  teachback: teachbackRouter,
  evaluation: evaluationRouter,
  calendar: calendarRouter,
  quiz: quizRouter,
  artifacts: artifactsRouter,
  notes: notesRouter,
  account: accountRouter,
  sharing: sharingRouter,
  prompts: promptsRouter,
  notifications: notificationsRouter,
  settings: settingsRouter,
  voice: voiceRouter,
  vision: visionRouter,
  language: languageRouter,
});

export type AppRouter = typeof appRouter;
