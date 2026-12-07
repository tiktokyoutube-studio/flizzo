// ctx.js — shared mutable context so screens can talk to the shell without import cycles
export const ctx = {
  store: null,
  me: null,
  state: {
    tab: 'foryou',
    muted: true,
    feedVideos: [],
    feedScores: new Map(),
    feedOrigin: 'feed',
    currentVideoId: null,
    searchTab: 'videos',
    profileTab: 'videos',
    viewingUserId: null
  },
  fns: {}   // filled by app.js: goFeed, openProfile, openComments, ...
};
