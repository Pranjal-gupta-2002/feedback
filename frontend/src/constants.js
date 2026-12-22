/**
 * Global application constants — edit values here to update them across the app.
 */

const APP_NAME_PRIMARY = 'ForzaaCleat';
const APP_NAME_ACCENT = 'Review';
const APP_FULL_NAME = `${APP_NAME_PRIMARY} ${APP_NAME_ACCENT}`;

export const APP_CONFIG = {
  namePrimary: APP_NAME_PRIMARY,
  nameAccent: APP_NAME_ACCENT,
  fullName: APP_FULL_NAME,
  tagline: 'Shoe Hub',
  pageTitle: `${APP_FULL_NAME} - Feedback & Moderation Platform`,
  logoUrl: '/logo.jpg',
  profileLogoUrl: '/logo.jpg',
  csvPrefix: `${APP_NAME_PRIMARY.toLowerCase()}_analytics`,
  toastDurationMs: 4000,
  submitCloseDelayMs: 1500,
};

export const ROUTES = {
  HOME: '/',
  FEED: '/feed',
  MODERATION: '/moderation',
  ANALYTICS: '/analytics',
};

export const STAFF_CONFIG = {
  storageKey: 'pulse_staff_auth',
  tokenKey: 'forzacleat_staff_token',
  portalLabel: 'Staff Portal',
  activeLabel: 'Staff Active',
  sessionSubtitle: 'Moderator session',
  moderatorName: 'Staff Moderator',
};

export const REVIEW_LIMITS = {
  maxPhotos: 6,
  maxPhotoSizeMb: 10,
  imageMaxDimension: 1000,
  imageCompressionQuality: 0.8,
  minNameLength: 2,
  minFeedbackLength: 5,
};

export const PAGINATION = {
  feedPageSize: 6,
  queuePageSize: 8,
};

export const SEARCH_CONFIG = {
  debounceMs: 350,
  navbarPlaceholder: 'Search reviews...',
};

export const RATING_LABELS = {
  5: '5★ - Excellent',
  4: '4★ - Very Good',
  3: '3★ - Average',
  2: '2★ - Below Expectations',
  1: '1★ - Poor',
};

export const UI_TEXT = {
  feed: {
    calloutTitle: 'Tested footwear recently? Add your feedback',
    calloutSubtitle: `Share real-world feedback, ratings, and up to ${REVIEW_LIMITS.maxPhotos} photos.`,
    writeCta: 'Write a Review',
    writeModalCta: 'Write Review with Photos',
    headerBadge: 'Customer Ratings & Feed',
    headerSubtitle: 'Live Customer Aggregate',
    indicatorsTitle: 'Quality Indicators',
  },
  submitModal: {
    title: 'Write Feedback',
    subtitle: 'Share your name, rating, feedback, and photos.',
    submitCta: 'Submit Feedback',
  },
  queue: {
    badge: 'Moderation Pipeline',
    statusNote: 'Verification Active',
    title: 'Review Moderation Queue',
  },
  analytics: {
    badge: 'Live Telemetry',
    subtitle: 'Feedback & Rating Performance',
    title: 'Feedback Analytics',
    description: 'Real-time analytics on customer satisfaction, review intake velocity, and rating distribution.',
  },
};
