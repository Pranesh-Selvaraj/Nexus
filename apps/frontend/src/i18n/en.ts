/**
 * English message catalogue (the source of truth).
 *
 * Keys are grouped by surface, not by component: `nav.` is the shell, `login.`
 * and `invite.` are the entry screens, `home.` the dashboard, `topic.` the
 * topic chrome and `common.` the words several screens share.
 *
 * This file is the only catalogue Nexus ships. Every other language is a
 * user-supplied locale pack served from `/locales` and validated against these
 * keys on load — see `i18n/index.ts` and ADR 0010. Adding a string here means a
 * pack may translate it; it never obliges anyone to.
 */
export const en = {
  common: {
    close: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    loading: 'Loading...',
    email: 'Email',
    password: 'Password',
    show: 'Show',
    hide: 'Hide',
    language: 'Language',
    languageHint: 'Applies to this device.',
  },
  nav: {
    home: 'Home',
    topics: 'Topics',
    notes: 'Notes',
    calendar: 'Calendar',
    settings: 'Settings',
    notifications: 'Notifications',
    signOut: 'Sign out',
    account: 'Account',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    resizeSidebar: 'Resize sidebar',
    yourTopics: 'Your topics',
    openMenu: 'Open menu',
    mainNavigation: 'Main',
    openPages: 'Open pages',
    search: 'Search',
    searchEverything: 'Search everything',
  },
  login: {
    headingSignIn: 'Sign in to Nexus',
    headingRegister: 'Create your Nexus account',
    subtitle: 'Sign in to your learning portal',
    subtitleRegister: 'Create an account to start learning',
    signIn: 'Sign in',
    createAccount: 'Create account',
    nameOptional: 'Your name',
    optional: 'optional',
    passwordHint: 'at least 8 characters',
    signingIn: 'Signing in…',
    creating: 'Creating account…',
    capsLock: 'Caps Lock is on',
    localAccount: 'This instance has one local account.',
    useLocalAccount: 'Use the local account',
    emailPlaceholder: 'you@example.com',
    namePlaceholder: 'Alex',
    toggleTabs: 'Sign in or create an account',
    alreadyHaveAccount: 'Already have an account?',
    noAccount: 'No account yet?',
    createOne: 'Create one',
    singleUserInstance: 'This is a single-user instance.',
    useEmail: 'Use {{email}}',
    registrationClosed:
      'Registration is closed on this instance. Ask whoever runs it to add your email.',
    openRegistrationWith: 'Owners can open registration with',
    footer: 'Self-hosted · your sources, your data',
    fallbackError: 'Something went wrong. Try again.',
  },
  notifications: {
    title: 'Notifications',
    markAllRead: 'Mark all read',
    unread: 'Unread',
    emptyTitle: 'You are all caught up',
    emptyHint:
      'Comments, study suggestions and sources that fail to index land here.',
    open: 'Open notification',
  },
  invite: {
    title: 'Join a Nexus topic',
    checking: 'Checking your invitation…',
    invitedAs: 'You were invited to “{{workspace}}” as a {{role}}',
    invitedAddress: 'Invited address',
    yourName: 'Your name',
    choosePassword: 'Choose a password',
    yourPassword: 'Your password',
    newAccountHint:
      'This creates your account and adds you to the topic in one step.',
    existingAccountHint:
      'This address already has an account. Enter its password to join the topic with it.',
    join: 'Join this topic',
    createAndJoin: 'Create account and join',
    joining: 'Joining…',
    expires: 'Invitation expires {{date}}',
    expired:
      'This invitation link has expired. Ask the topic owner for a new one.',
    revoked: 'This invitation was revoked by the topic owner.',
    used: 'This invitation has already been used. Sign in instead.',
    invalid: 'This invitation link is not valid',
  },
  home: {
    eyebrow: 'Learning portal',
    weekTitle: 'The week ahead',
    today: 'Today',
    planDue: 'waiting across',
    planClear:
      'Nothing is due — {{sources}} across {{threads}}, ready when you are.',
    planReviewed_one: 'You reviewed {{count}} card today.',
    planReviewed_other: 'You reviewed {{count}} cards today.',
    planHint: 'Pick a thread and continue where you stopped.',
    planWaiting:
      'Nothing is due. {{threads}} threads are waiting for a first source.',
    planEmpty: 'A blank weave — nothing is set up yet.',
    planEmptyHint: 'Create a topic, add a source or two, and ask it something.',
    planTitle: 'Today’s plan',
    proactiveLabel: 'Tutor suggestion',
    proactiveOpen: 'Open',
    proactiveDismiss: 'Dismiss',
    planLoading: 'Choosing your next step…',
    planError: 'Could not build your plan right now.',
    planRetry: 'Try again',
    planStartWith: 'Start with {{topic}}',
    planGoal: 'Goal · {{goal}}',
    sessionLength: 'Session length',
    startSession: 'Start session',
    whyThis: 'Why this?',
    whyThisTitle: 'Why this plan',
    whyThisFootnote:
      'The order comes from these signals, not from a language model. After you practise, the next plan is recalculated from what you actually did.',
    notNow: 'Not now',
    alsoWaiting: 'Also waiting',
    start: 'Start',
    pausedTitle: 'Plan paused',
    pausedUntil: 'Nothing new will be suggested until {{time}}.',
    resumeNow: 'Resume now',
    threads: 'Threads',
    allThreads: 'All threads',
    greetingMorning: 'Good morning',
    greetingAfternoon: 'Good afternoon',
    greetingEvening: 'Good evening',
    askTitle: 'Ask anything',
    askLabel: 'Ask a question about your sources',
    askPlaceholder: 'Ask anything about your sources…',
    askIn: 'Ask in',
    askSend: 'Open chat with this question',
    askNoProvider:
      'Nexus is not connected to a provider yet, so asking is unavailable.',
    askNoTopics:
      'Create a topic and add a source to ask anything grounded in it.',
    askNoSources:
      'None of your topics has a source yet. Add one to ask a grounded question.',
    openTopics: 'Open Topics',
    suggested: 'Suggested',
    suggestSummary: 'Summarise the key points',
    suggestSummaryHint: 'Get the core ideas from your sources',
    suggestExplain: 'Explain the hardest idea simply',
    suggestExplainHint: 'A clear explanation in plain language',
    suggestPractice: 'What should I practise next?',
    suggestPracticeHint: "Turn today's gaps into practice",
    scrollDashboard: 'Scroll for your dashboard',
    recentChats: 'Recent chats',
    title: 'What do you want to learn today?',
    subtitle:
      'Bring a book, a lecture, a web page or a picture. Ask questions, practise with exercises, and review what you want to remember — technology, languages, art, anything.',
    newTopic: 'New topic',
    createTopic: 'Create a topic',
    loading: 'Loading your learning...',
    overview: 'Learning overview',
    emptyTitle: 'Start your first topic',
    emptyBody:
      'A topic is a learning space: add your sources, then chat with them, build flashcards and quizzes, and practise until it sticks.',
    stats: {
      topics: 'Topics',
      topicsHint: 'learning spaces',
      sources: 'Sources',
      sourcesHint: 'documents and pages',
      dueNow: 'Due now',
      dueNowHint: 'cards to review',
      reviewedToday: 'Reviewed today',
      reviewedTodayHint: 'cards practised',
    },
  },
  topic: {
    tabs: {
      learn: 'Learn',
      practice: 'Practice',
      voice: 'Voice',
      language: 'Language',
    },
    learningModes: 'Learning modes',
    kindLabel: 'Topic type',
    allTopics: 'All topics',
    roleOwner: 'Owner',
    roleEditor: 'Editor',
    roleReadOnly: 'Read only',
    descriptionFallback: 'Ask, practise and review everything in this topic.',
    documents: 'Documents ({{count}})',
    showTrash: 'Show trash',
    hideTrash: 'Hide trash',
    sources: 'Sources',
    members: 'Members',
    share: 'Share',
    export: 'Export',
    delete: 'Delete',
    sourceCount_one: '{{count}} source',
    sourceCount_other: '{{count}} sources',
  },
  calendar: {
    title: 'Calendar',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    today: 'Today',
    topicFilter: 'Topic',
    allTopics: 'All topics',
    legendDue: 'due to review',
    legendStudied: 'studied',
    totals: '{{due}} due · {{reviewed}} reviewed this view',
    dayEmpty: 'Nothing scheduled and nothing reviewed on this day.',
    topicCounts: '{{due}} due · {{reviewed}} reviewed',
    review: 'Start review',
    statReviews: 'Reviews',
    statReviewsHint: 'in this view',
    statStudied: 'Time studied',
    statStudiedHint: 'recorded review time',
    statCards: 'Cards studied',
    statCardsHint: 'distinct cards',
    statRetention: 'Retention',
    statRetentionHint: 'rated good or easy',
    statDays: 'Active days',
    statDaysHint: 'with at least one review',
    cellStudied: 'studied',
    cellAgainHint: 'cards you rated Again',
    dayRecap: '{{studied}} studied · {{time}}',
    dayRecapNoTime: '{{studied}} studied',
    dayNothingStudied: 'nothing studied yet',
    studiedTitle: 'Studied',
    dueTitle: 'Due that day',
    topicRecap: '{{studied}} · {{time}}',
    dueCount_one: '{{count}} card due',
    dueCount_other: '{{count}} cards due',
    moreCards: '+{{count}} more',
  },
  settings: {
    title: 'Settings',
    breadcrumb: 'Breadcrumb',
    subtitle: 'Everything that shapes how Nexus answers, stores and speaks.',
    back: 'Back',
    search: 'Search settings',
    searchClear: 'Clear search',
    noResults: 'No settings match "{{query}}".',
    save: 'Save changes',
    saveShort: 'Save',
    saving: 'Saving…',
    reset: 'Reset all',
    resetConfirm: 'Confirm reset',
    test: 'Test connection',
    testing: 'Testing…',
    unsaved_one: '{{count}} unsaved change',
    unsaved_other: '{{count}} unsaved changes',
    usagePrices: {
      title: 'Prices',
      hint: 'USD per 1k tokens, as your provider bills them. Only used for the estimate above; leave 0 to show tokens only.',
    },
    usage: {
      scope: 'Answers from {{from}} to {{to}}, in your time zone.',
      answers: 'Answers',
      promptTokens: 'Prompt tokens',
      completionTokens: 'Completion tokens',
      cost: 'Est. cost',
      noPrice:
        'No price configured — set the two prices below to see an estimate.',
      perDay: 'Tokens per day',
      byTopic: 'By topic',
      empty: 'No answers with reported usage in this month yet.',
    },
    theme: {
      title: 'Theme',
      hint: 'Applies to this device. System follows the operating system’s light or dark setting.',
      dark: 'Dark',
      light: 'Light',
      system: 'System',
    },
    shortcuts: {
      title: 'Keyboard shortcuts',
      hint: 'These work anywhere in the app; the list is generated from the same table the handlers use.',
      openSettings: 'Open settings',
      toggleSidebar: 'Collapse or expand the sidebar',
      openPalette: 'Search topics, pages and actions',
      studyNow: 'Study now — start the next session',
      openShortcuts: 'Show this list',
      dialogHint:
        'In the command palette: ↑ ↓ to move, Enter to open, Esc to close.',
    },
    languageCard: 'Language and direction',
    languageCardHint:
      'Language packs installed on this instance. Choose the one this browser should use; a pack that declares a right-to-left script mirrors the layout.',
    navGroups: {
      workspace: 'Workspace',
      learning: 'Learning',
      interface: 'Interface',
    },
    sections: {
      models: {
        title: 'Models & providers',
        description:
          'Which endpoint answers questions, which one turns documents into vectors, and which models run.',
      },
      retrieval: {
        title: 'Search & retrieval',
        description:
          'How documents are split, what an answer retrieves, and how the sources are ranked.',
      },
      chat: {
        title: 'Chat & models',
        description:
          'The model and thinking effort used everywhere you ask, plus the shape of a reply.',
      },
      tutor: {
        title: 'Tutor & prompts',
        description:
          'The study plan, review pacing and the instructions Nexus follows.',
      },
      personalization: {
        title: 'Personalization',
        description: 'What the tutor remembers about you across every topic.',
      },
      vision: {
        title: 'Vision & OCR',
        description: 'How images and scanned documents become readable text.',
      },
      voice: {
        title: 'Voice & speech',
        description:
          'Dictation, read-aloud, corrections and how long recordings are kept.',
      },
      language: {
        title: 'Language learning',
        description:
          'The language you are studying and the level you start at.',
      },
      usage: {
        title: 'Usage & cost',
        description:
          'What the provider reported for answers this instance generated, and an estimate once prices are set.',
      },
      files: {
        title: 'Files & storage',
        description:
          'Upload limits, quota, trash retention and what is in use.',
      },
      jobs: {
        title: 'Background jobs',
        description:
          'The indexing queue behind every upload, and what to do when one fails.',
      },
      access: {
        title: 'Access & integrations',
        description:
          'Keys for scripts, session lifetime and outbound webhooks.',
      },
      notifications: {
        title: 'Notifications',
        description:
          'What lands in the bell, and the email digest that summarises it.',
      },
      appearance: {
        title: 'Appearance',
        description:
          'Theme, accent colour, reading comfort, motion, language and shortcuts for this browser.',
      },
      branding: {
        title: 'Branding',
        description:
          'The name this instance shows in the sidebar, the browser tab and outgoing messages.',
      },
      other: {
        title: 'Other',
        description:
          'Settings this version does not categorise yet. They still work.',
      },
    },
  },
  notFound: {
    title: 'Page not found',
    detail: 'Nothing lives at {{path}}.',
    backHome: 'Back to Home',
    conversationTitle: 'This conversation is not available',
    conversationDetail:
      'It may have been deleted, or it belongs to a topic you cannot open.',
  },
} as const;

/** A writable shape with the exact key structure of `en` (no literal values). */
type Widen<T> = {
  [K in keyof T]: T[K] extends string ? string : Widen<T[K]>;
};

export type Messages = Widen<typeof en>;
