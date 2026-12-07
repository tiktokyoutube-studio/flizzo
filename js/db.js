// db.js — minimal IndexedDB wrapper (local mode)
const DB_NAME = 'flizzo';
const DB_VERSION = 2;
export const STORES = ['users', 'videos', 'blobs', 'likes', 'comments', 'commentLikes', 'follows', 'saves', 'notifs', 'stats', 'meta', 'events'];

let dbp = null;
export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(store, mode = 'readonly') {
  const db = await openDB();
  return db.transaction(store, mode).objectStore(store);
}

function wrap(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const db = {
  async all(store) { return wrap((await tx(store)).getAll()); },
  async get(store, id) { return wrap((await tx(store)).get(id)); },
  async put(store, value) { return wrap((await tx(store, 'readwrite')).put(value)); },
  async del(store, id) { return wrap((await tx(store, 'readwrite')).delete(id)); },
  async clear(store) { return wrap((await tx(store, 'readwrite')).clear()); },
  async bulk(store, values) {
    const s = await tx(store, 'readwrite');
    await Promise.all(values.map(v => wrap(s.put(v))));
  }
};

export const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
