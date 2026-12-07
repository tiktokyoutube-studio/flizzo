// analytics.js — حِساب الأصوات والتحليلات من الداتا نفسها (شغال في الوضع المحلي والمشترك)
export function soundsOf(store) {
  const vids = store.data.videos || [];
  const map = new Map();
  for (const v of vids) {
    const id = v.soundId || ('snd_' + v.id);
    if (!map.has(id)) map.set(id, { id, title: v.sound || 'الصوت الأصلي', videoId: v.id, userId: v.userId, count: 0 });
    map.get(id).count++;
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export function soundVideos(store, id) {
  return (store.data.videos || [])
    .filter(v => (v.soundId || ('snd_' + v.id)) === id)
    .sort((a, b) => b.createdAt - a.createdAt);
}

const evs = (store) => (store.data.events || []);

export function videoStats(store, id) {
  const list = evs(store).filter(e => e.videoId === id);
  const views = list.filter(e => e.type === 'view');
  const timed = views.filter(e => typeof e.watchMs === 'number' && e.watchMs > 0);
  const v = (store.data.videos || []).find(x => x.id === id);
  return {
    views: views.length || v?.views || 0,
    likes: (store.data.likes || []).filter(l => l.videoId === id).length,
    comments: (store.data.comments || []).filter(c => c.videoId === id).length,
    shares: list.filter(e => e.type === 'share').length,
    saves: (store.data.saves || []).filter(s => s.videoId === id).length,
    avgWatchMs: timed.length ? timed.reduce((a, e) => a + e.watchMs, 0) / timed.length : 0,
    completion: views.length ? views.filter(e => e.completed).length / views.length : 0,
    measuredViews: timed.length
  };
}

export function accountStats(store, userId) {
  const vids = (store.data.videos || []).filter(v => v.userId === userId);
  const ids = new Set(vids.map(v => v.id));
  const list = evs(store).filter(e => ids.has(e.videoId));
  const views = list.filter(e => e.type === 'view');
  const timed = views.filter(e => typeof e.watchMs === 'number' && e.watchMs > 0);
  return {
    videos: vids.length,
    views: views.length,
    likes: (store.data.likes || []).filter(l => ids.has(l.videoId)).length,
    comments: (store.data.comments || []).filter(c => ids.has(c.videoId)).length,
    shares: list.filter(e => e.type === 'share').length,
    saves: (store.data.saves || []).filter(s => ids.has(s.videoId)).length,
    avgWatchMs: timed.length ? timed.reduce((a, e) => a + e.watchMs, 0) / timed.length : 0,
    completion: views.length ? views.filter(e => e.completed).length / views.length : 0
  };
}

export async function record(store, type, videoId, extra = {}) {
  if (!store || !store.data) return;
  const e = {
    id: 'e_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    type, videoId, userId: store.me?.id || null, createdAt: Date.now(), ...extra
  };
  if (!store.data.events) store.data.events = [];
  store.data.events.push(e);
  if (typeof store.persistEvent === 'function') { try { await store.persistEvent(e); } catch (_) { } }
  return e;
}

export const fmtMs = (ms) => (ms >= 1000 ? (ms / 1000).toFixed(1) + 'ث' : Math.round(ms) + 'م.ث');
