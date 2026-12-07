// recs.js — ترتيب تغذية "لك" بدرجة واضحة ومفهومة (مش ذكاء اصطناعي)
const DAY = 864e5;

function hash(str) {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
  return ((x >>> 0) % 1000) / 1000; // 0..1
}

// يجمع إشارات المستخدم الحقيقي: شاف كام، كمّل، عمل لايك، علّق، حفظ، شارك، متابعة
export function buildSignals(store, meId) {
  const stats = store.stats.all();
  const likedIds = new Set(store.likes.byUser(meId));
  const savedIds = new Set(store.saves.list());
  const followed = new Set(store.follows.listFollowing(meId));
  const myComments = store.data.comments.filter(c => c.userId === meId);

  const watched = new Map();   // videoId -> {watchMs, completion}
  for (const s of stats) watched.set(s.videoId, s);
  const commented = new Set(myComments.map(c => c.videoId));
  const notInterested = new Set(stats.filter(s => s.notInterested).map(s => s.videoId));

  // تفضيل الهاشتاجات: من التفاعل الحقيقي على فيديوهات فيها نفس الهاشتاج
  const tagAff = new Map();
  for (const v of store.data.videos) {
    const st = watched.get(v.id);
    let s = 0;
    if (likedIds.has(v.id)) s += 1.0;
    if (savedIds.has(v.id)) s += 0.8;
    if (commented.has(v.id)) s += 0.7;
    if (st) s += (st.completion || 0) * 0.6;
    if (s <= 0) continue;
    for (const t of v.tags || []) {
      const cur = tagAff.get(t) || { score: 0, n: 0 };
      tagAff.set(t, { score: cur.score + s, n: cur.n + 1 });
    }
  }
  // تفضيل المؤلف
  const authorAff = new Map();
  for (const v of store.data.videos) {
    const st = watched.get(v.id);
    let s = 0;
    if (likedIds.has(v.id)) s += 1.0;
    if (st) s += (st.completion || 0) * 0.5;
    if (s > 0) authorAff.set(v.userId, (authorAff.get(v.userId) || 0) + s);
  }
  return { likedIds, savedIds, followed, watched, commented, notInterested, tagAff, authorAff };
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function rank(videos, store, meId, opts = {}) {
  const sig = buildSignals(store, meId);
  const now = Date.now();
  const out = [];
  for (const v of videos) {
    if (sig.notInterested.has(v.id)) continue;

    // 1) توافق الهاشتاجات
    const tags = v.tags || [];
    let tagScore = 0;
    if (tags.length) {
      const vals = tags.map(t => {
        const a = sig.tagAff.get(t);
        return a ? clamp01(a.score / Math.max(1, a.n) / 1.2) : 0;
      });
      tagScore = vals.reduce((a, b) => a + b, 0) / tags.length;
    }
    const tagPart = tagScore * 2.0;

    // 2) المؤلف: متابعة أو تفاعل سابق
    let authorPart = 0;
    if (sig.followed.has(v.userId)) authorPart += 1.0;
    authorPart += clamp01((sig.authorAff.get(v.userId) || 0) / 2.5) * 0.5;

    // 3) جودة التفاعل العام للفيديو
    const likes = store.likes.count(v.id);
    const comments = store.comments.count(v.id);
    const saves = store.data.saves.filter(s => s.videoId === v.id).length;
    const views = Math.max(1, v.views || 1);
    const eng = clamp01(((likes + comments * 2 + saves * 1.5) / views) / 0.6);
    const engPart = eng * 1.5;

    // 4) الحداثة
    const ageDays = (now - v.createdAt) / DAY;
    const recPart = Math.exp(-Math.max(0, ageDays) / 5) * 1.2;

    // 5) لو شفته وكمّله، متكررش
    const st = sig.watched.get(v.id);
    const repeatPart = st && (st.completion || 0) >= 0.9 ? -0.8 : 0;

    // 6) تنويع صغير وثابت لكل فيديو
    const jitterPart = hash(v.id) * 0.25;

    const score = tagPart + authorPart + engPart + recPart + repeatPart + jitterPart;
    out.push({
      video: v, score,
      parts: [
        { key: 'tag', label: 'توافق الهاشتاجات', value: tagPart },
        { key: 'author', label: 'المؤلف (متابعة/تفاعل)', value: authorPart },
        { key: 'eng', label: 'تفاعل الناس مع الفيديو', value: engPart },
        { key: 'rec', label: 'حداثة الفيديو', value: recPart },
        { key: 'repeat', label: 'إنك كمّلته قبل كده', value: repeatPart },
        { key: 'jitter', label: 'تنويع', value: jitterPart }
      ],
      facts: { likes, comments, saves, views, completion: st?.completion || 0, followed: sig.followed.has(v.userId) }
    });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

export function followingFeed(videos, store, meId) {
  const followed = new Set(store.follows.listFollowing(meId));
  return videos.filter(v => followed.has(v.userId)).sort((a, b) => b.createdAt - a.createdAt);
}
