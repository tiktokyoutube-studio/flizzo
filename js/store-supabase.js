// store-supabase.js — الوضع المشترك الحقيقي على Supabase (REST + Storage + Auth)
// نفس شكل RemoteStore بالظبط، فمفيش أي تغيير في الواجهة.
import { RemoteStore } from './store.js';


const AUTH_AR = {
  invalid_credentials: 'الإيميل أو كلمة السر غلط',
  email_not_confirmed: 'لسه محتاج تأكد إيميلك — افتح الرسالة واضغط اللينك وبعدها سجّل الدخول',
  email_exists: 'الإيميل ده معمول بيه حساب قبل كده — استخدم «تسجيل الدخول»',
  user_already_exists: 'الإيميل ده معمول بيه حساب قبل كده — استخدم «تسجيل الدخول»',
  weak_password: 'كلمة السر ضعيفة — ٦ حروف على الأقل',
  over_email_send_rate_limit: 'بعتنالك رسائل كتير — استنى شوية وجرب تاني',
  same_password: 'كلمة السر الجديدة لازم تختلف عن القديمة'
};
function arErr(text, status) {
  try {
    const j = JSON.parse(text);
    const code = j.error_code || j.code;
    if (AUTH_AR[code]) return AUTH_AR[code];
    if (AUTH_AR[j.msg]) return AUTH_AR[j.msg];
    if (j.msg) return j.msg;
  } catch (e) { }
  return 'حصل خطأ (' + status + ') — جرب تاني';
}

const mapUser = (p) => ({
  id: p.id, username: p.username, displayName: p.display_name || p.username, bio: p.bio || '',
  emoji: p.emoji || '🙂', color: p.color || '#ff2d55', createdAt: Date.parse(p.created_at) || Date.now()
});
const mapVideo = (v, sounds) => ({
  id: v.id, userId: v.user_id, caption: v.caption || '', tags: v.tags || [], duration: Number(v.duration) || 0,
  poster: v.poster_url || '', src: v.storage_path || '', soundId: v.sound_id || null,
  sound: v.sound_id && sounds[v.sound_id] ? sounds[v.sound_id] : 'الصوت الأصلي',
  licence: v.licence || null, createdAt: Date.parse(v.created_at) || Date.now(), views: 0
});
const ms = (s) => Date.parse(s) || Date.now();

export class SupabaseStore extends RemoteStore {
  constructor(cfg) {
    super(cfg.supabaseUrl);
    this.mode = 'shared';
    this.base = cfg.supabaseUrl.replace(/\/$/, '');
    this.key = cfg.supabaseKey;
    this.session = null;
    this.commentLikes = false;   // بيتفعّل تلقائي لما جدول comment_likes يكون موجود
    this.sessionId = localStorage.getItem('flizzo_session_id') ||
      (() => { const s = 's_' + Math.random().toString(36).slice(2, 12); localStorage.setItem('flizzo_session_id', s); return s; })();
    this.data = { users: [], videos: [], likes: [], comments: [], commentLikes: [], follows: [], saves: [], notifs: [], stats: [], events: [], sounds: [] };
  }

  /* ---------------------------------------------------------------- transport */
  get token() { return this.session?.access_token || this.key; }
  set token(_v) { /* الوالد بيحط توكن نصّي — إحنا بنستخدم الجلسة بدله */ }

  async api(path, { method = 'GET', body, prefer, single } = {}) {
    const headers = { apikey: this.key, Authorization: 'Bearer ' + this.token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    const res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    if (!res.ok) throw new Error('Supabase ' + res.status + ': ' + text.slice(0, 200));
    if (!text) return null;
    const json = JSON.parse(text);
    return single ? (Array.isArray(json) ? json[0] : json) : json;
  }

  async authReq(path, body) {
    const res = await fetch(this.base + path, {
      method: 'POST',
      headers: { apikey: this.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const text = await res.text();
    if (!res.ok) throw new Error(arErr(text, res.status));
    return JSON.parse(text);
  }

  saveSession(r) {
    this.session = {
      access_token: r.access_token, refresh_token: r.refresh_token, user: r.user,
      expires_at: Math.floor(Date.now() / 1000) + (r.expires_in || 3600)
    };
    localStorage.setItem('flizzo_sb_session', JSON.stringify(this.session));
  }

  async ensureSession() {
    const raw = localStorage.getItem('flizzo_sb_session');
    if (raw) { try { this.session = JSON.parse(raw); } catch (e) { this.session = null; } }
    if (this.session && this.session.expires_at * 1000 < Date.now() + 120000) {
      try {
        const r = await this.authReq('/auth/v1/token?grant_type=refresh_token', { refresh_token: this.session.refresh_token });
        this.saveSession(r);
      } catch (e) { this.session = null; localStorage.removeItem('flizzo_sb_session'); }
    }
    if (!this.session) {
      const r = await this.authReq('/auth/v1/signup', {});
      if (!r.access_token) throw new Error('مش قادر أفتح جلسة على السيرفر');
      this.saveSession(r);
    }
    return this.session;
  }

  get uid() { return this.session?.user?.id || null; }

  /* ------------------------------------------------------------------ boot */
  async ready() {
    await this.ensureSession();
    this.me = await this.loadMe();
    this.commentLikes = await this.api('/rest/v1/comment_likes?select=comment_id&limit=1')
      .then(() => true).catch(() => false);
    await this.refresh();
    return this;
  }

  /* ------------------------------------------------------- email + password */
  async linkEmail(email, password) {
    const res = await fetch(this.base + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: this.key, Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const text = await res.text();
    if (!res.ok) throw new Error(arErr(text, res.status));
    return JSON.parse(text);
  }

  async changePassword(password) {
    const res = await fetch(this.base + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: this.key, Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const text = await res.text();
    if (!res.ok) throw new Error(arErr(text, res.status));
    return JSON.parse(text);
  }

  async loginEmail(email, password) {
    const r = await this.authReq('/auth/v1/token?grant_type=password', { email, password });
    if (!r.access_token) throw new Error('الدخول فشل');
    this.saveSession(r);
    this.me = await this.loadMe();
    await this.refresh();
    return this.me;
  }

  get email() { return this.session?.user?.email || ''; }

  async loadMe() {
    for (let i = 0; i < 4; i++) {
      const rows = await this.api(`/rest/v1/profiles?id=eq.${this.uid}&select=*`);
      if (rows && rows.length) return mapUser(rows[0]);
      await new Promise(r => setTimeout(r, 400));
    }
    // البروفايل مش موجود (تريجر مش متفعّل؟) — نعمله بإيدينا
    const username = 'user_' + this.uid.slice(0, 8);
    const row = await this.api('/rest/v1/profiles', {
      method: 'POST', prefer: 'return=representation',
      body: { id: this.uid, username, display_name: username }
    });
    return mapUser(Array.isArray(row) ? row[0] : row);
  }

  async refresh() {
    const [profiles, videos, stats, likes, comments, follows, saves, notifs, sounds, clikes] = await Promise.all([
      this.api('/rest/v1/profiles?select=*&limit=300'),
      this.api('/rest/v1/videos?select=*&order=created_at.desc&limit=60'),
      this.api('/rest/v1/video_stats?select=video_id,views,likes,comments,shares'),
      this.api('/rest/v1/likes?select=user_id,video_id,created_at&limit=2000'),
      this.api('/rest/v1/comments?select=id,video_id,user_id,parent_id,body,created_at&order=created_at.asc&limit=300'),
      this.api('/rest/v1/follows?select=follower_id,following_id,created_at&limit=2000'),
      this.api('/rest/v1/saves?select=user_id,video_id,created_at&limit=1000'),
      this.api('/rest/v1/notifications?select=*&order=created_at.desc&limit=50'),
      this.api('/rest/v1/sounds?select=id,title&limit=200'),
      this.commentLikes ? this.api('/rest/v1/comment_likes?select=user_id,comment_id,created_at&limit=2000') : Promise.resolve([])
    ]);
    const snd = {};
    for (const s of sounds || []) snd[s.id] = s.title;
    const statMap = {};
    for (const s of stats || []) statMap[s.video_id] = s;
    const vids = (videos || []).map(v => {
      const out = mapVideo(v, snd);
      out.stats = statMap[v.id] || null;
      out.views = Number(statMap[v.id]?.views || 0);
      return out;
    });
    this.data = {
      users: (profiles || []).map(mapUser),
      videos: vids,
      likes: (likes || []).map(l => ({ id: l.user_id + '_' + l.video_id, videoId: l.video_id, userId: l.user_id, createdAt: ms(l.created_at) })),
      comments: (comments || []).map(c => ({ id: c.id, videoId: c.video_id, userId: c.user_id, parentId: c.parent_id, text: c.body, createdAt: ms(c.created_at) })),
      commentLikes: clikes.map(l => ({ id: l.user_id + '_' + l.comment_id, commentId: l.comment_id, userId: l.user_id, createdAt: ms(l.created_at) })),
      follows: (follows || []).map(f => ({ id: f.follower_id + '_' + f.following_id, followerId: f.follower_id, followingId: f.following_id, createdAt: ms(f.created_at) })),
      saves: (saves || []).map(s => ({ id: s.user_id + '_' + s.video_id, videoId: s.video_id, userId: s.user_id, createdAt: ms(s.created_at) })),
      notifs: (notifs || []).map(n => ({ id: n.id, userId: n.user_id, actorId: n.actor_id, type: n.type, videoId: n.video_id, commentId: n.comment_id, read: n.is_read, createdAt: ms(n.created_at) })),
      stats: [],
      events: this.data.events || [],
      sounds: sounds || []
    };
    return this.data;
  }

  /* ------------------------------------------------------------------- auth */
  async signup({ username, displayName, bio, emoji, color }) {
    const patch = { username, display_name: displayName || username };
    if (bio !== undefined) patch.bio = bio;
    if (emoji) patch.emoji = emoji;
    if (color) patch.color = color;
    const row = await this.api(`/rest/v1/profiles?id=eq.${this.uid}`, {
      method: 'PATCH', prefer: 'return=representation', body: patch
    });
    this.me = mapUser(Array.isArray(row) ? row[0] : row);
    await this.refresh();
    return this.me;
  }
  async login() { throw new Error('الحساب هنا تلقائي. لو عندك كود حساب من جهاز تاني، استخدم «دخول بكود».'); }
  async logout() { /* الحساب مربوط بالجهاز — مش بنمسح الجلسة عشان مايضيعش */ }
  async setMe(user) { if (user) this.me = user; }

  url(video) {
    if (!video) return '';
    const src = video.src || '';
    if (!src) return '';
    if (/^https?:/.test(src)) return src;
    return `${this.base}/storage/v1/object/public/videos/${src}`;
  }

  /* --------------------------------------------------------------- mutations */
  users = {
    list: () => this.data.users,
    get: (id) => this.data.users.find(u => u.id === id) || null,
    byUsername: (u) => this.data.users.find(x => x.username.toLowerCase() === String(u).toLowerCase()) || null,
    create: async () => { throw new Error('الحساب بيتعمل تلقائي — عدّل اسمك من حسابي'); },
    update: async (id, patch) => {
      const body = {};
      if (patch.displayName !== undefined) body.display_name = patch.displayName;
      if (patch.bio !== undefined) body.bio = patch.bio;
      if (patch.emoji !== undefined) body.emoji = patch.emoji;
      if (patch.color !== undefined) body.color = patch.color;
      if (patch.username !== undefined) body.username = patch.username;
      const row = await this.api(`/rest/v1/profiles?id=eq.${this.uid}`, { method: 'PATCH', prefer: 'return=representation', body });
      const me = mapUser(Array.isArray(row) ? row[0] : row);
      this.me = me;
      const i = this.data.users.findIndex(u => u.id === me.id);
      if (i >= 0) this.data.users[i] = me; else this.data.users.push(me);
      return me;
    }
  };

  videos = {
    list: () => [...this.data.videos].sort((a, b) => b.createdAt - a.createdAt),
    get: (id) => this.data.videos.find(v => v.id === id) || null,
    byUser: (userId) => this.data.videos.filter(v => v.userId === userId).sort((a, b) => b.createdAt - a.createdAt),
    create: async ({ caption, tags = [], duration = 0, poster = '', blob, licence = null, coverTime = 0, sound = null, soundId = null, mime = '' }) => {
      const id = (crypto.randomUUID ? crypto.randomUUID() : 'v_' + Date.now().toString(36));
      let storagePath = null;
      if (blob) {
        const ext = (blob.type || '').includes('webm') ? 'webm' : 'mp4';
        storagePath = `${this.uid}/${id}.${ext}`;
        const up = await fetch(`${this.base}/storage/v1/object/videos/${storagePath}`, {
          method: 'POST',
          headers: { apikey: this.key, Authorization: 'Bearer ' + this.token, 'Content-Type': blob.type || 'video/mp4', 'x-upsert': 'true' },
          body: blob
        });
        if (!up.ok) throw new Error('رفع الفيديو فشل (' + up.status + ')');
      }
      let posterUrl = poster;
      if (poster && poster.startsWith('data:')) {
        try {
          const pb = await (await fetch(poster)).blob();
          const pp = `${this.uid}/posters/${id}.jpg`;
          const up = await fetch(`${this.base}/storage/v1/object/videos/${pp}`, {
            method: 'POST',
            headers: { apikey: this.key, Authorization: 'Bearer ' + this.token, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
            body: pb
          });
          if (up.ok) posterUrl = `${this.base}/storage/v1/object/public/videos/${pp}`;
        } catch (e) { }
      }
      let sid = soundId && /^[0-9a-f-]{36}$/.test(soundId) ? soundId : null;
      if (!sid && sound && sound.title) {
        const found = await this.api('/rest/v1/sounds?select=id&title=eq.' + encodeURIComponent(sound.title) + '&limit=1');
        if (found && found.length) sid = found[0].id;
        else {
          const made = await this.api('/rest/v1/sounds', { method: 'POST', prefer: 'return=representation', body: { title: sound.title, owner_id: this.uid } });
          sid = (Array.isArray(made) ? made[0] : made)?.id || null;
        }
      }
      const row = await this.api('/rest/v1/videos', {
        method: 'POST', prefer: 'return=representation',
        body: {
          id, user_id: this.uid, caption: caption || '', tags, duration,
          storage_path: storagePath, poster_url: posterUrl || '', sound_id: sid, licence
        }
      });
      const v = mapVideo(Array.isArray(row) ? row[0] : row, {});
      if (sid) { const s = this.data.sounds.find(x => x.id === sid); if (s) v.sound = s.title; }
      this.data.videos.push(v);
      return v;
    },
    remove: async (id) => {
      const v = this.videos.get(id);
      await this.api(`/rest/v1/videos?id=eq.${id}`, { method: 'DELETE' });
      this.data.videos = this.data.videos.filter(x => x.id !== id);
      if (v && v.src && !/^https?:/.test(v.src)) {
        fetch(`${this.base}/storage/v1/object/videos/${v.src}`, { method: 'DELETE', headers: { apikey: this.key, Authorization: 'Bearer ' + this.token } }).catch(() => { });
      }
    },
    addView: async (id, extra = {}) => {
      const v = this.videos.get(id);
      if (v) v.views = (v.views || 0) + 1;
      this.api('/rest/v1/watch_events', {
        method: 'POST',
        body: { video_id: id, user_id: this.uid, session_id: this.sessionId, watch_ms: extra.watchMs || 0, completed: !!extra.completed }
      }).catch(() => { });
    }
  };

  likes = {
    count: (videoId) => this.data.likes.filter(l => l.videoId === videoId).length,
    has: (videoId, userId) => this.data.likes.some(l => l.videoId === videoId && l.userId === userId),
    byUser: (userId) => this.data.likes.filter(l => l.userId === userId).map(l => l.videoId),
    toggle: async (videoId) => {
      const i = this.data.likes.findIndex(l => l.videoId === videoId && l.userId === this.uid);
      if (i >= 0) {
        this.data.likes.splice(i, 1);
        await this.api(`/rest/v1/likes?user_id=eq.${this.uid}&video_id=eq.${videoId}`, { method: 'DELETE' });
        return false;
      }
      this.data.likes.push({ id: this.uid + '_' + videoId, videoId, userId: this.uid, createdAt: Date.now() });
      await this.api('/rest/v1/likes', { method: 'POST', body: { user_id: this.uid, video_id: videoId } });
      this._notify(this.videos.get(videoId)?.userId, 'like', videoId);
      return true;
    }
  };

  comments = {
    raw: (videoId) => this.data.comments.filter(c => c.videoId === videoId).sort((a, b) => a.createdAt - b.createdAt),
    count: (videoId) => this.data.comments.filter(c => c.videoId === videoId).length,
    likesCount: (commentId) => this.data.commentLikes.filter(l => l.commentId === commentId).length,
    likedByMe: (commentId) => this.data.commentLikes.some(l => l.commentId === commentId && l.userId === this.uid),
    add: async (videoId, text, parentId = null) => {
      const body = String(text || '').trim();
      if (!body) return null;
      const row = await this.api('/rest/v1/comments', {
        method: 'POST', prefer: 'return=representation',
        body: { video_id: videoId, user_id: this.uid, parent_id: parentId, body }
      });
      const r = Array.isArray(row) ? row[0] : row;
      const c = { id: r.id, videoId, userId: this.uid, parentId, text: body, createdAt: ms(r.created_at) };
      this.data.comments.push(c);
      const owner = this.videos.get(videoId)?.userId;
      this._notify(owner, parentId ? 'reply' : 'comment', videoId, c.id);
      if (parentId) {
        const parent = this.data.comments.find(x => x.id === parentId);
        if (parent && parent.userId !== owner) this._notify(parent.userId, 'reply', videoId, c.id);
      }
      return c;
    },
    toggleLike: async (commentId) => {
      if (!this.commentLikes) return false;
      const i = this.data.commentLikes.findIndex(l => l.commentId === commentId && l.userId === this.uid);
      if (i >= 0) {
        this.data.commentLikes.splice(i, 1);
        await this.api(`/rest/v1/comment_likes?user_id=eq.${this.uid}&comment_id=eq.${commentId}`, { method: 'DELETE' });
        return false;
      }
      this.data.commentLikes.push({ id: this.uid + '_' + commentId, commentId, userId: this.uid, createdAt: Date.now() });
      await this.api('/rest/v1/comment_likes', { method: 'POST', body: { user_id: this.uid, comment_id: commentId } });
      return true;
    }
  };

  follows = {
    has: (userId) => this.data.follows.some(f => f.followerId === this.uid && f.followingId === userId),
    followers: (userId) => this.data.follows.filter(f => f.followingId === userId).length,
    following: (userId) => this.data.follows.filter(f => f.followerId === userId).length,
    listFollowing: (userId) => this.data.follows.filter(f => f.followerId === userId).map(f => f.followingId),
    toggle: async (userId) => {
      const i = this.data.follows.findIndex(f => f.followerId === this.uid && f.followingId === userId);
      if (i >= 0) {
        this.data.follows.splice(i, 1);
        await this.api(`/rest/v1/follows?follower_id=eq.${this.uid}&following_id=eq.${userId}`, { method: 'DELETE' });
        return false;
      }
      this.data.follows.push({ id: this.uid + '_' + userId, followerId: this.uid, followingId: userId, createdAt: Date.now() });
      await this.api('/rest/v1/follows', { method: 'POST', body: { follower_id: this.uid, following_id: userId } });
      this._notify(userId, 'follow');
      return true;
    }
  };

  saves = {
    has: (videoId) => this.data.saves.some(s => s.videoId === videoId && s.userId === this.uid),
    list: () => this.data.saves.filter(s => s.userId === this.uid).map(s => s.videoId),
    toggle: async (videoId) => {
      const i = this.data.saves.findIndex(s => s.videoId === videoId && s.userId === this.uid);
      if (i >= 0) {
        this.data.saves.splice(i, 1);
        await this.api(`/rest/v1/saves?user_id=eq.${this.uid}&video_id=eq.${videoId}`, { method: 'DELETE' });
        return false;
      }
      this.data.saves.push({ id: this.uid + '_' + videoId, videoId, userId: this.uid, createdAt: Date.now() });
      await this.api('/rest/v1/saves', { method: 'POST', body: { user_id: this.uid, video_id: videoId } });
      return true;
    }
  };

  notifs = {
    list: () => this.data.notifs.filter(n => n.userId === this.uid).sort((a, b) => b.createdAt - a.createdAt),
    unread: () => this.notifs.list().filter(n => !n.read).length,
    markRead: async () => {
      this.data.notifs.filter(n => n.userId === this.uid && !n.read).forEach(n => { n.read = true; });
      this.api(`/rest/v1/notifications?user_id=eq.${this.uid}&is_read=eq.false`, { method: 'PATCH', body: { is_read: true } }).catch(() => { });
    }
  };

  stats = {
    get: () => null,
    all: () => [],
    record: async (videoId, watchMs, completion) => {
      this.api('/rest/v1/watch_events', {
        method: 'POST',
        body: { video_id: videoId, user_id: this.uid, session_id: this.sessionId, watch_ms: Math.round(watchMs || 0), completed: !!completion }
      }).catch(() => { });
    },
    setNotInterested: async () => { }
  };

  msgs = {
    boot: async () => {
      const [convs, msgs] = await Promise.all([
        this.api('/rest/v1/conversations?select=id,created_at,conversation_members(user_id,last_read_at)&order=created_at.desc&limit=50'),
        this.api('/rest/v1/messages?select=id,conversation_id,sender_id,body,video_id,created_at&order=created_at.asc&limit=300')
      ]);
      return {
        convs: (convs || []).map(c => ({
          id: c.id, createdAt: c.created_at,
          members: (c.conversation_members || []).map(m => ({ userId: m.user_id, lastReadAt: m.last_read_at }))
        })),
        msgs: (msgs || []).map(m => ({
          id: m.id, conversationId: m.conversation_id, senderId: m.sender_id,
          body: m.body, videoId: m.video_id, createdAt: m.created_at
        }))
      };
    },
    thread: async (convId) => {
      const rows = await this.api(`/rest/v1/messages?select=id,conversation_id,sender_id,body,video_id,created_at&conversation_id=eq.${convId}&order=created_at.asc&limit=200`);
      return (rows || []).map(m => ({ id: m.id, conversationId: m.conversation_id, senderId: m.sender_id, body: m.body, videoId: m.video_id, createdAt: m.created_at }));
    },
    send: async (convId, body, videoId = null) => {
      const row = await this.api('/rest/v1/messages', {
        method: 'POST', prefer: 'return=representation',
        body: { conversation_id: convId, sender_id: this.uid, body, video_id: videoId }
      });
      const m = Array.isArray(row) ? row[0] : row;
      return { id: m.id, conversationId: m.conversation_id, senderId: m.sender_id, body: m.body, videoId: m.video_id, createdAt: m.created_at };
    },
    markRead: (convId) => this.api(`/rest/v1/conversation_members?conversation_id=eq.${convId}&user_id=eq.${this.uid}`, {
      method: 'PATCH', body: { last_read_at: new Date().toISOString() }
    }),
    start: async (userId) => {
      const conv = await this.api('/rest/v1/rpc/start_conversation', { method: 'POST', body: { other: userId } });
      return typeof conv === 'string' ? conv : (conv && conv.id) || null;
    },
    block: (userId) => this.api('/rest/v1/blocks', { method: 'POST', prefer: 'return=minimal', body: { blocker_id: this.uid, blocked_id: userId } }),
    mute: (userId) => this.api('/rest/v1/mutes', { method: 'POST', prefer: 'return=minimal', body: { user_id: this.uid, muted_id: userId } }),
    report: (type, id, reason = '') => this.api('/rest/v1/reports', {
      method: 'POST', prefer: 'return=minimal',
      body: { reporter_id: this.uid, target_type: type, target_id: id, reason }
    })
  };

  reports = {
    send: (type, id, reason = '') => this.api('/rest/v1/reports', {
      method: 'POST', prefer: 'return=minimal',
      body: { reporter_id: this.uid, target_type: type, target_id: id, reason }
    }),
    isAdmin: async () => {
      const cfg = window.FLIZZO || {};
      const want = String(cfg.adminEmail || '').toLowerCase();
      const mine = String(this.email || '').toLowerCase();
      return !!want && !!mine && mine === want;
    },
    list: async () => (await this.api('/rest/v1/admin_reports?select=id,created_at,target_type,target_id,reason,handled,reporter&order=created_at.desc&limit=100')) || [],
    setHandled: async (id, handled = true) => {
      const rows = await this.api(`/rest/v1/reports?id=eq.${id}`, {
        method: 'PATCH', prefer: 'return=representation', body: { handled }
      });
      if (!Array.isArray(rows) || !rows.length) throw new Error('الحساب ده مش مسموح له يعدّل البلاغ');
      return rows[0];
    }
  };

  async persistEvent(e) {
    this.data.events = this.data.events || [];
    if (!this.data.events.some(x => x.id === e.id)) this.data.events.push(e);
    if (e.type === 'share' || e.type === 'save') {
      this.api('/rest/v1/analytics_events', { method: 'POST', body: { video_id: e.videoId, user_id: this.uid, type: e.type } }).catch(() => { });
    }
  }

  _notify(userId, type, videoId = null, commentId = null) {
    if (!userId || !this.uid || userId === this.uid) return;
    this.api('/rest/v1/notifications', {
      method: 'POST',
      body: { user_id: userId, actor_id: this.uid, type: type === 'reply' ? 'comment' : type, video_id: videoId, comment_id: commentId }
    }).catch(() => { });
  }
}
