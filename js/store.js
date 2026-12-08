// store.js — data layer. Two implementations behind one interface:
//   LocalStore  : IndexedDB on this device (default, works offline)
//   RemoteStore : shared server (accounts, videos, likes, comments on every device)
import { db, uid } from './db.js';

/* ------------------------------------------------------------------ seeds */
export const LICENCES = [
  { id: 'bbb', title: 'Big Buck Bunny', author: 'Blender Foundation', licence: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny_4K.webm' },
  { id: 'sintel', title: 'Sintel', author: 'Blender Foundation (Durian Open Movie)', licence: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Sintel_movie_4K.webm' },
  { id: 'tos', title: 'Tears of Steel', author: 'Blender Foundation (Mango Open Movie)', licence: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Tears_of_Steel_1080p.webm' },
  { id: 'ed', title: 'Elephants Dream', author: 'Orange Open Movie Team', licence: 'CC BY 2.5', url: 'https://commons.wikimedia.org/wiki/File:Elephants_Dream_(2006).webm' },
  { id: 'cam', title: 'Caminandes: Gran Dillama', author: 'Pablo Vazquez / Blender Foundation', licence: 'CC BY-SA 3.0', url: 'https://commons.wikimedia.org/wiki/File:Caminandes_-_Gran_Dillama_-_Blender_Foundation%27s_new_Open_Movie.webm' },
  { id: 'spring', title: 'Spring', author: 'Andy Goralczyk / Blender Foundation', licence: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:Spring_-_Blender_Open_Movie.webm' }
];

const HOUR = 3600e3, DAY = 24 * HOUR;

export function seedData() {
  const now = Date.now();
  const mk = (id, username, displayName, bio, emoji, color) =>
    ({ id, username, displayName, bio, emoji, color, createdAt: now - 30 * DAY, isSeed: true });

  const users = [
    mk('u_studio', 'flizzo.studio', 'Flizzo Studio', 'حساب تجريبي بينشر أفلام مفتوحة المصدر (Creative Commons) من Blender.', '🎬', '#ff2d55'),
    mk('u_nour', 'nour.cuts', 'نور', 'بعمل مونتاج لأفلام الأنيميشن. القصير أحلى ✂️', '🌙', '#22d3ee'),
    mk('u_hassan', 'hassan.edits', 'حسن', 'خيال علمي ومؤثرات. بحب المشاهد التقيلة.', '🎧', '#a78bfa'),
    mk('u_laila', 'laila.frames', 'ليلى', 'طبيعة وألوان وهدوء 🌿', '🌿', '#34d399')
  ];

  const V = (id, userId, file, caption, tags, hoursAgo, views, sound) => ({
    id, userId, src: 'videos/' + file, poster: 'videos/poster-' + file.replace('.mp4', '.jpg'),
    caption, tags, createdAt: now - hoursAgo * HOUR, duration: 18, views, sound
  });

  const videos = [
    V('v_bbb', 'u_studio', 'bbb-1.mp4', 'الأرنوب الكبير بيهرب من عصابته 😂 #أنيميشن #بليندر #كوميدي', ['أنيميشن', 'بليندر', 'كوميدي'], 26, 1284, 'الصوت الأصلي - Flizzo Studio'),
    V('v_sintel', 'u_nour', 'sintel-1.mp4', 'المشهد اللي كلنا بكينا عشانه 🔥 #سينتل #أنيميشن', ['سينتل', 'أنيميشن'], 20, 942, 'الصوت الأصلي - نور'),
    V('v_tos', 'u_hassan', 'tos-1.mp4', 'خيال علمي ومؤثرات في أمستردام 🤖 #خيال_علمي #مؤثرات', ['خيال_علمي', 'مؤثرات'], 14, 731, 'الصوت الأصلي - حسن'),
    V('v_ed', 'u_studio', 'ed-1.mp4', 'أول فيلم مفتوح المصدر من Blender (2006) 🎞️ #كلاسيك #بليندر', ['كلاسيك', 'بليندر'], 9, 388, 'الصوت الأصلي - Flizzo Studio'),
    V('v_cam', 'u_laila', 'cam-1.mp4', 'اللاما والبوبجاي… مفيش فايدة 😂 #لاما #كوميدي', ['لاما', 'كوميدي'], 5, 611, 'الصوت الأصلي - ليلى'),
    V('v_spring', 'u_laila', 'spring-1.mp4', 'الربيع والبنوتة والكلب 🌿 #طبيعة #أنيميشن', ['طبيعة', 'أنيميشن'], 2, 274, 'الصوت الأصلي - ليلى')
  ];

  const like = (id, videoId, userId, hoursAgo) => ({ id, videoId, userId, createdAt: now - hoursAgo * HOUR });
  const likes = [
    like('l1', 'v_bbb', 'u_nour', 25), like('l2', 'v_bbb', 'u_hassan', 24), like('l3', 'v_bbb', 'u_laila', 22),
    like('l4', 'v_sintel', 'u_studio', 19), like('l5', 'v_sintel', 'u_hassan', 18),
    like('l6', 'v_tos', 'u_nour', 13), like('l7', 'v_cam', 'u_nour', 4), like('l8', 'v_cam', 'u_studio', 3),
    like('l9', 'v_spring', 'u_nour', 1)
  ];

  const comments = [
    { id: 'c1', videoId: 'v_bbb', userId: 'u_nour', parentId: null, text: 'الفيلم ده من طفولتي 😭', createdAt: now - 24 * HOUR },
    { id: 'c2', videoId: 'v_bbb', userId: 'u_hassan', parentId: null, text: 'المونتاج نضيف جدًا', createdAt: now - 23 * HOUR },
    { id: 'c3', videoId: 'v_bbb', userId: 'u_studio', parentId: 'c1', text: 'نفس الإحساس 😄', createdAt: now - 22 * HOUR },
    { id: 'c4', videoId: 'v_sintel', userId: 'u_laila', parentId: null, text: 'سينتل أحلى فيلم أنيميشن مفتوح', createdAt: now - 17 * HOUR },
    { id: 'c5', videoId: 'v_cam', userId: 'u_nour', parentId: null, text: 'اللاما دي بتضحكني كل مرة 😂', createdAt: now - 4 * HOUR }
  ];
  const commentLikes = [{ id: 'cl1', commentId: 'c1', userId: 'u_laila', createdAt: now - 20 * HOUR }];
  const follows = [
    { id: 'f1', followerId: 'u_nour', followingId: 'u_studio', createdAt: now - 20 * DAY },
    { id: 'f2', followerId: 'u_hassan', followingId: 'u_studio', createdAt: now - 18 * DAY },
    { id: 'f3', followerId: 'u_laila', followingId: 'u_studio', createdAt: now - 12 * DAY },
    { id: 'f4', followerId: 'u_nour', followingId: 'u_laila', createdAt: now - 6 * DAY }
  ];

  return { users, videos, likes, comments, commentLikes, follows, saves: [], notifs: [], stats: [] };
}

/* -------------------------------------------------------------- local mode */
export class LocalStore {
  constructor() {
    this.mode = 'local';
    this.me = null;
    this.data = null;
    this._urls = new Map();
  }

  async ready() {
    await db.all('meta');
    const users = await db.all('users');
    if (!users.length) {
      const s = seedData();
      await db.bulk('users', s.users);
      await db.bulk('videos', s.videos);
      await db.bulk('likes', s.likes);
      await db.bulk('comments', s.comments);
      await db.bulk('commentLikes', s.commentLikes);
      await db.bulk('follows', s.follows);
    }
    await this.refresh();
    const meId = (await db.get('meta', 'me'))?.value;
    this.me = meId ? this.data.users.find(u => u.id === meId) || null : null;
    if (!this.me) {
      // first run on this device: join as a fresh account
      const existing = this.data.users.find(u => u.username === 'أنا');
      this.me = existing || await this.users.create({ username: 'أنا', displayName: 'أنا', emoji: '🙂', color: '#ff2d55', guest: true });
      await this.setMe(this.me);
    }
    return this;
  }

  async refresh() {
    const [users, videos, likes, comments, commentLikes, follows, saves, notifs, stats, events] = await Promise.all(
      ['users', 'videos', 'likes', 'comments', 'commentLikes', 'follows', 'saves', 'notifs', 'stats', 'events'].map(s => db.all(s))
    );
    this.data = { users, videos, likes, comments, commentLikes, follows, saves, notifs, stats, events };
  }

  async setMe(user) {
    this.me = user;
    await db.put('meta', { id: 'me', value: user?.id || null });
  }

  url(video) {
    if (!video) return '';
    if (video.src) return video.src;
    if (this._urls.has(video.id)) return this._urls.get(video.id);
    const blob = this._blobs?.get(video.id);
    if (!blob) return '';
    const u = URL.createObjectURL(blob);
    this._urls.set(video.id, u);
    return u;
  }

  async _ensureBlobs() {
    if (this._blobs) return;
    const rows = await db.all('blobs');
    this._blobs = new Map(rows.map(r => [r.id, r.blob]));
  }

  users = {
    list: () => this.data.users,
    get: (id) => this.data.users.find(u => u.id === id) || null,
    byUsername: (u) => this.data.users.find(x => x.username.toLowerCase() === String(u).toLowerCase()) || null,
    create: async ({ username, displayName, bio = '', emoji = '🙂', color }) => {
      const uname = String(username || '').trim().replace(/^@/, '');
      if (!uname) throw new Error('اكتب اسم المستخدم');
      if (this.data.users.some(u => u.username.toLowerCase() === uname.toLowerCase()))
        throw new Error('اسم المستخدم محجوز، جرّب اسم تاني');
      const colors = ['#ff2d55', '#22d3ee', '#a78bfa', '#34d399', '#fbbf24', '#f472b6'];
      const user = {
        id: uid('u'), username: uname, displayName: displayName || uname, bio,
        emoji: emoji || '🙂', color: color || colors[this.data.users.length % colors.length], createdAt: Date.now()
      };
      await db.put('users', user);
      this.data.users.push(user);
      return user;
    },
    update: async (id, patch) => {
      const u = this.data.users.find(x => x.id === id);
      Object.assign(u, patch);
      await db.put('users', u);
      return u;
    }
  };

  videos = {
    list: () => [...this.data.videos].sort((a, b) => b.createdAt - a.createdAt),
    get: (id) => this.data.videos.find(v => v.id === id) || null,
    byUser: (userId) => this.data.videos.filter(v => v.userId === userId).sort((a, b) => b.createdAt - a.createdAt),
    create: async ({ userId, blob, caption, tags = [], duration = 0, poster = '', licence = null, coverTime = 0, sound = 'الصوت الأصلي', soundId = null, edits = null, mime = '' }) => {
      const id = uid('v');
      const video = {
        id, userId, caption, tags, duration, poster, licence, coverTime, sound, soundId, edits, mime,
        createdAt: Date.now(), views: 0, local: true
      };
      if (blob) {
        await db.put('blobs', { id, blob });
        (this._blobs = this._blobs || new Map()).set(id, blob);
      }
      await db.put('videos', video);
      this.data.videos.push(video);
      return video;
    },
    remove: async (id) => {
      await db.del('videos', id); await db.del('blobs', id);
      this.data.videos = this.data.videos.filter(v => v.id !== id);
      const u = this._urls.get(id); if (u) { URL.revokeObjectURL(u); this._urls.delete(id); }
    },
    addView: async (id, extra = {}) => {
      const v = this.data.videos.find(x => x.id === id);
      if (!v) return;
      v.views = (v.views || 0) + 1;
      await db.put('videos', v);
      await this.persistEvent({ id: uid('e'), type: 'view', videoId: id, userId: this.me?.id || null, createdAt: Date.now(), ...extra });
    }
  };

  reports = {
    send: async (type, id, reason = '') => {
      const row = { id: uid('r'), reporterId: this.me?.id || null, targetType: type, targetId: id, reason, handled: false, createdAt: Date.now() };
      this.data.reports = this.data.reports || [];
      this.data.reports.push(row);
      try { await db.put('reports', row); } catch (e) { }
      return row;
    },
    isAdmin: async () => true,
    list: async () => (this.data.reports || []).slice().sort((a, b) => b.createdAt - a.createdAt).map(r => ({
      id: r.id, created_at: new Date(r.createdAt).toISOString(), target_type: r.targetType, target_id: r.targetId,
      reason: r.reason, handled: !!r.handled, reporter: (this.users.get(r.reporterId) || {}).username || 'أنا'
    })),
    setHandled: async (id, handled = true) => {
      const r = (this.data.reports || []).find(x => x.id === id);
      if (r) { r.handled = handled; try { await db.put('reports', r); } catch (e) { } }
      return true;
    }
  };

  async persistEvent(e) {
    this.data.events = this.data.events || [];
    if (!this.data.events.some(x => x.id === e.id)) this.data.events.push(e);
    await db.put('events', e);
  }

  likes = {
    count: (videoId) => this.data.likes.filter(l => l.videoId === videoId).length,
    has: (videoId, userId) => this.data.likes.some(l => l.videoId === videoId && l.userId === userId),
    byUser: (userId) => this.data.likes.filter(l => l.userId === userId).map(l => l.videoId),
    toggle: async (videoId) => {
      const me = this.me;
      const i = this.data.likes.findIndex(l => l.videoId === videoId && l.userId === me.id);
      if (i >= 0) { await db.del('likes', this.data.likes[i].id); this.data.likes.splice(i, 1); return false; }
      const like = { id: uid('l'), videoId, userId: me.id, createdAt: Date.now() };
      await db.put('likes', like); this.data.likes.push(like);
      await this._notify(this.videos.get(videoId)?.userId, 'like', videoId);
      return true;
    }
  };

  comments = {
    raw: (videoId) => this.data.comments.filter(c => c.videoId === videoId).sort((a, b) => a.createdAt - b.createdAt),
    count: (videoId) => this.data.comments.filter(c => c.videoId === videoId).length,
    likesCount: (commentId) => this.data.commentLikes.filter(l => l.commentId === commentId).length,
    likedByMe: (commentId) => this.data.commentLikes.some(l => l.commentId === commentId && l.userId === this.me?.id),
    add: async (videoId, text, parentId = null) => {
      const c = { id: uid('c'), videoId, userId: this.me.id, parentId, text: String(text).trim(), createdAt: Date.now() };
      if (!c.text) return null;
      await db.put('comments', c); this.data.comments.push(c);
      const owner = this.videos.get(videoId)?.userId;
      await this._notify(owner, parentId ? 'reply' : 'comment', videoId, c.id);
      if (parentId) {
        const parent = this.data.comments.find(x => x.id === parentId);
        if (parent && parent.userId !== owner) await this._notify(parent.userId, 'reply', videoId, c.id);
      }
      return c;
    },
    toggleLike: async (commentId) => {
      const i = this.data.commentLikes.findIndex(l => l.commentId === commentId && l.userId === this.me.id);
      if (i >= 0) { await db.del('commentLikes', this.data.commentLikes[i].id); this.data.commentLikes.splice(i, 1); return false; }
      const row = { id: uid('cl'), commentId, userId: this.me.id, createdAt: Date.now() };
      await db.put('commentLikes', row); this.data.commentLikes.push(row);
      return true;
    }
  };

  follows = {
    has: (userId) => this.data.follows.some(f => f.followerId === this.me?.id && f.followingId === userId),
    followers: (userId) => this.data.follows.filter(f => f.followingId === userId).length,
    following: (userId) => this.data.follows.filter(f => f.followerId === userId).length,
    listFollowing: (userId) => this.data.follows.filter(f => f.followerId === userId).map(f => f.followingId),
    toggle: async (userId) => {
      const i = this.data.follows.findIndex(f => f.followerId === this.me.id && f.followingId === userId);
      if (i >= 0) { await db.del('follows', this.data.follows[i].id); this.data.follows.splice(i, 1); return false; }
      const f = { id: uid('f'), followerId: this.me.id, followingId: userId, createdAt: Date.now() };
      await db.put('follows', f); this.data.follows.push(f);
      await this._notify(userId, 'follow');
      return true;
    }
  };

  saves = {
    has: (videoId) => this.data.saves.some(s => s.videoId === videoId && s.userId === this.me?.id),
    list: () => this.data.saves.filter(s => s.userId === this.me?.id).map(s => s.videoId),
    toggle: async (videoId) => {
      const i = this.data.saves.findIndex(s => s.videoId === videoId && s.userId === this.me.id);
      if (i >= 0) { await db.del('saves', this.data.saves[i].id); this.data.saves.splice(i, 1); return false; }
      const s = { id: uid('s'), videoId, userId: this.me.id, createdAt: Date.now() };
      await db.put('saves', s); this.data.saves.push(s);
      return true;
    }
  };

  notifs = {
    list: () => this.data.notifs.filter(n => n.userId === this.me?.id).sort((a, b) => b.createdAt - a.createdAt),
    unread: () => this.notifs.list().filter(n => !n.read).length,
    markRead: async () => {
      const mine = this.data.notifs.filter(n => n.userId === this.me?.id && !n.read);
      for (const n of mine) { n.read = true; await db.put('notifs', n); }
    }
  };

  stats = {
    get: (videoId) => this.data.stats.find(s => s.videoId === videoId && s.userId === this.me?.id) || null,
    all: () => this.data.stats.filter(s => s.userId === this.me?.id),
    record: async (videoId, watchMs, completion) => {
      const existing = this.data.stats.find(s => s.videoId === videoId && s.userId === this.me.id);
      const row = existing || { id: uid('st'), videoId, userId: this.me.id, watchMs: 0, completion: 0, notInterested: false, updatedAt: 0 };
      row.watchMs = Math.max(row.watchMs || 0, watchMs);
      row.completion = Math.max(row.completion || 0, completion);
      row.updatedAt = Date.now();
      if (existing) { Object.assign(existing, row); await db.put('stats', existing); }
      else { await db.put('stats', row); this.data.stats.push(row); }
    },
    setNotInterested: async (videoId, val = true) => {
      const existing = this.data.stats.find(s => s.videoId === videoId && s.userId === this.me.id);
      if (existing) { existing.notInterested = val; await db.put('stats', existing); }
      else {
        const row = { id: uid('st'), videoId, userId: this.me.id, watchMs: 0, completion: 0, notInterested: val, updatedAt: Date.now() };
        await db.put('stats', row); this.data.stats.push(row);
      }
    }
  };

  async _notify(userId, type, videoId = null, commentId = null) {
    if (!userId || !this.me || userId === this.me.id) return;
    const n = { id: uid('n'), userId, actorId: this.me.id, type, videoId, commentId, read: false, createdAt: Date.now() };
    await db.put('notifs', n);
    this.data.notifs.push(n);
  }

  search(q) {
    const s = String(q || '').trim().toLowerCase();
    const users = !s ? [] : this.data.users.filter(u =>
      u.username.toLowerCase().includes(s) || (u.displayName || '').toLowerCase().includes(s) || (u.bio || '').toLowerCase().includes(s));
    const videos = !s ? this.videos.list() : this.data.videos.filter(v =>
      (v.caption || '').toLowerCase().includes(s) || (v.tags || []).some(t => t.toLowerCase().includes(s)));
    const tagMap = new Map();
    for (const v of this.data.videos) for (const t of v.tags || []) tagMap.set(t, (tagMap.get(t) || 0) + 1);
    const tags = [...tagMap.entries()].filter(([t]) => !s || t.toLowerCase().includes(s))
      .map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
    return { users, videos, tags };
  }

  tags() {
    const m = new Map();
    for (const v of this.data.videos) for (const t of v.tags || []) m.set(t, (m.get(t) || 0) + 1);
    return [...m.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
  }

  videosByTag(tag) {
    return this.data.videos.filter(v => (v.tags || []).some(t => t.toLowerCase() === String(tag).toLowerCase()))
      .sort((a, b) => b.createdAt - a.createdAt);
  }
}

/* ------------------------------------------------------------- shared mode */
export class RemoteStore {
  constructor(apiBase) {
    this.mode = 'shared';
    this.base = apiBase.replace(/\/$/, '');
    this.token = localStorage.getItem('flizzo_token') || '';
    this.me = null;
    this.data = { users: [], videos: [], likes: [], comments: [], commentLikes: [], follows: [], saves: [], notifs: [], stats: [] };
  }

  async req(path, { method = 'GET', body, raw } = {}) {
    const headers = {};
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    if (body && !raw) headers['Content-Type'] = 'application/json';
    const res = await fetch(this.base + path, {
      method, headers, body: raw ? body : (body ? JSON.stringify(body) : undefined)
    });
    if (!res.ok) {
      let msg = 'خطأ في السيرفر (' + res.status + ')';
      try { msg = (await res.json()).error || msg; } catch (e) { }
      throw new Error(msg);
    }
    return res.status === 204 ? null : res.json();
  }

  async ready() {
    if (!this.token) return this;
    try {
      const snap = await this.req('/api/snapshot');
      this.applySnapshot(snap);
      this.me = snap.me;
    } catch (e) {
      this.token = ''; localStorage.removeItem('flizzo_token');
    }
    return this;
  }

  applySnapshot(snap) {
    this.data = {
      users: snap.users || [], videos: snap.videos || [], likes: snap.likes || [],
      comments: snap.comments || [], commentLikes: snap.commentLikes || [],
      follows: snap.follows || [], saves: snap.saves || [], notifs: snap.notifs || [], stats: snap.stats || []
    };
    if (snap.me) this.me = snap.me;
  }

  async refresh() { const snap = await this.req('/api/snapshot'); this.applySnapshot(snap); return snap; }

  async signup({ username, displayName, bio, emoji, color, password }) {
    const r = await this.req('/api/signup', { method: 'POST', body: { username, displayName, bio, emoji, color, password } });
    this.token = r.token; localStorage.setItem('flizzo_token', r.token);
    await this.refresh(); return this.me;
  }
  async login({ username, password }) {
    const r = await this.req('/api/login', { method: 'POST', body: { username, password } });
    this.token = r.token; localStorage.setItem('flizzo_token', r.token);
    await this.refresh(); return this.me;
  }
  async logout() { this.token = ''; localStorage.removeItem('flizzo_token'); this.me = null; }
  async setMe() { }

  url(video) { return video?.src || ''; }

  users = {
    list: () => this.data.users,
    get: (id) => this.data.users.find(u => u.id === id) || null,
    byUsername: (u) => this.data.users.find(x => x.username.toLowerCase() === String(u).toLowerCase()) || null,
    create: async () => { throw new Error('في الوضع المشترك، سجّل حساب من شاشة الحساب'); },
    update: async (id, patch) => { await this.req('/api/me', { method: 'PATCH', body: patch }); await this.refresh(); }
  };

  videos = {
    list: () => [...this.data.videos].sort((a, b) => b.createdAt - a.createdAt),
    get: (id) => this.data.videos.find(v => v.id === id) || null,
    byUser: (userId) => this.data.videos.filter(v => v.userId === userId).sort((a, b) => b.createdAt - a.createdAt),
    create: async ({ blob, caption, tags = [], duration = 0, poster = '', licence = null, coverTime = 0 }) => {
      const meta = await this.req('/api/videos', { method: 'POST', body: { caption, tags, duration, poster, licence, coverTime } });
      if (blob) await this.req('/api/videos/' + meta.id + '/blob', { method: 'PUT', raw: true, body: blob });
      await this.refresh();
      return this.videos.get(meta.id);
    },
    remove: async (id) => { await this.req('/api/videos/' + id, { method: 'DELETE' }); await this.refresh(); },
    addView: async (id) => { this.req('/api/videos/' + id + '/view', { method: 'POST' }).catch(() => { }); }
  };

  likes = {
    count: (videoId) => this.data.likes.filter(l => l.videoId === videoId).length,
    has: (videoId, userId) => this.data.likes.some(l => l.videoId === videoId && l.userId === userId),
    byUser: (userId) => this.data.likes.filter(l => l.userId === userId).map(l => l.videoId),
    toggle: async (videoId) => { const r = await this.req('/api/likes/toggle', { method: 'POST', body: { videoId } }); await this.refresh(); return r.liked; }
  };

  comments = {
    raw: (videoId) => this.data.comments.filter(c => c.videoId === videoId).sort((a, b) => a.createdAt - b.createdAt),
    count: (videoId) => this.data.comments.filter(c => c.videoId === videoId).length,
    likesCount: (commentId) => this.data.commentLikes.filter(l => l.commentId === commentId).length,
    likedByMe: (commentId) => this.data.commentLikes.some(l => l.commentId === commentId && l.userId === this.me?.id),
    add: async (videoId, text, parentId = null) => {
      const r = await this.req('/api/comments', { method: 'POST', body: { videoId, text, parentId } });
      await this.refresh(); return r;
    },
    toggleLike: async (commentId) => { const r = await this.req('/api/comments/toggle-like', { method: 'POST', body: { commentId } }); await this.refresh(); return r.liked; }
  };

  follows = {
    has: (userId) => this.data.follows.some(f => f.followerId === this.me?.id && f.followingId === userId),
    followers: (userId) => this.data.follows.filter(f => f.followingId === userId).length,
    following: (userId) => this.data.follows.filter(f => f.followerId === userId).length,
    listFollowing: (userId) => this.data.follows.filter(f => f.followerId === userId).map(f => f.followingId),
    toggle: async (userId) => { const r = await this.req('/api/follows/toggle', { method: 'POST', body: { userId } }); await this.refresh(); return r.following; }
  };

  saves = {
    has: (videoId) => this.data.saves.some(s => s.videoId === videoId && s.userId === this.me?.id),
    list: () => this.data.saves.filter(s => s.userId === this.me?.id).map(s => s.videoId),
    toggle: async (videoId) => { const r = await this.req('/api/saves/toggle', { method: 'POST', body: { videoId } }); await this.refresh(); return r.saved; }
  };

  notifs = {
    list: () => this.data.notifs.filter(n => n.userId === this.me?.id).sort((a, b) => b.createdAt - a.createdAt),
    unread: () => this.notifs.list().filter(n => !n.read).length,
    markRead: async () => { await this.req('/api/notifs/read', { method: 'POST' }); await this.refresh(); }
  };

  stats = {
    get: (videoId) => this.data.stats.find(s => s.videoId === videoId && s.userId === this.me?.id) || null,
    all: () => this.data.stats.filter(s => s.userId === this.me?.id),
    record: async (videoId, watchMs, completion) => { this.req('/api/stats', { method: 'POST', body: { videoId, watchMs, completion } }).catch(() => { }); },
    setNotInterested: async (videoId, val = true) => { this.req('/api/stats/not-interested', { method: 'POST', body: { videoId, value: val } }).catch(() => { }); }
  };

  search(q) {
    const s = String(q || '').trim().toLowerCase();
    const users = !s ? [] : this.data.users.filter(u =>
      u.username.toLowerCase().includes(s) || (u.displayName || '').toLowerCase().includes(s) || (u.bio || '').toLowerCase().includes(s));
    const videos = !s ? this.videos.list() : this.data.videos.filter(v =>
      (v.caption || '').toLowerCase().includes(s) || (v.tags || []).some(t => t.toLowerCase().includes(s)));
    const tags = this.tags().filter(t => !s || t.tag.toLowerCase().includes(s));
    return { users, videos, tags };
  }

  tags() {
    const m = new Map();
    for (const v of this.data.videos) for (const t of v.tags || []) m.set(t, (m.get(t) || 0) + 1);
    return [...m.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
  }

  videosByTag(tag) {
    return this.data.videos.filter(v => (v.tags || []).some(t => t.toLowerCase() === String(tag).toLowerCase()))
      .sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function makeStore() {
  const cfg = window.FLIZZO || {};
  let store;
  if (cfg.supabaseUrl && cfg.supabaseKey) {
    const mod = await import('./store-supabase.js?v=1.6.2');
    store = new mod.SupabaseStore(cfg);
  } else if (cfg.apiBase) store = new RemoteStore(cfg.apiBase);
  else store = new LocalStore();
  if (store instanceof LocalStore) await store._ensureBlobs();
  await store.ready();
  return store;
}
