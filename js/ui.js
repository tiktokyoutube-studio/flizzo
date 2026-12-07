// ui.js — small DOM helpers + shared chrome
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function timeAgo(ts) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'دلوقتي';
  const m = Math.floor(s / 60);
  if (m < 60) return `من ${m} دقيقة`;
  const hrs = Math.floor(m / 60);
  if (hrs < 24) return `من ${hrs} ساعة`;
  const d = Math.floor(hrs / 24);
  if (d < 7) return `من ${d} يوم`;
  if (d < 30) return `من ${Math.floor(d / 7)} أسبوع`;
  if (d < 365) return `من ${Math.floor(d / 30)} شهر`;
  return `من ${Math.floor(d / 365)} سنة`;
}

export function fmtCount(n) {
  if (!n) return '0';
  if (n < 1000) return String(n);
  if (n < 1e6) return (n / 1000).toFixed(n < 1e4 ? 1 : 0).replace('.0', '') + 'K';
  return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
}

export function avatarHTML(user, cls = 'vavatar') {
  if (!user) return `<div class="${cls}" style="background:#333">?</div>`;
  const style = `background:${user.color || '#444'}`;
  const inner = user.avatar
    ? `<img src="${esc(user.avatar)}" alt="">`
    : esc(user.emoji || (user.displayName || user.username || '?').slice(0, 1));
  return `<div class="${cls}" style="${style}">${inner}</div>`;
}

let toastTimer = null;
export function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

export function openSheet(id) {
  const bd = $('#sheet-backdrop');
  bd.classList.remove('hidden');
  $('#' + id).classList.remove('hidden');
  document.body.dataset.sheet = id;
}
export function closeSheet(id) {
  $('#' + id).classList.add('hidden');
  const anyOpen = $$('.sheet').some(s => !s.classList.contains('hidden'));
  if (!anyOpen) $('#sheet-backdrop').classList.add('hidden');
  if (document.body.dataset.sheet === id) delete document.body.dataset.sheet;
}
export function closeAllSheets() {
  $$('.sheet').forEach(s => s.classList.add('hidden'));
  $('#sheet-backdrop').classList.add('hidden');
  delete document.body.dataset.sheet;
}

export function parseTags(text = '') {
  const tags = [];
  const re = /#([\p{L}\p{N}_]+)/gu;
  let m;
  while ((m = re.exec(text))) {
    const t = m[1].toLowerCase();
    if (!tags.includes(t)) tags.push(t);
  }
  return tags;
}

export function linkify(text = '') {
  return esc(text).replace(/#([\p{L}\p{N}_]+)/gu, (_, t) => `<span class="tag" data-tag="${esc(t.toLowerCase())}">#${esc(t)}</span>`);
}

export const ICON = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.7-9.4-9A5.6 5.6 0 0 1 12 6.2 5.6 5.6 0 0 1 21.4 12C19.5 16.3 12 21 12 21Z"/></svg>',
  comment: '<svg viewBox="0 0 24 24"><path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4V5a1 1 0 0 1 1-1Z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M14 3v4.2C7.8 8.4 4.2 12.3 3 19c2.6-3.4 5.9-5 11-5.2V18l7-7.5Z"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/></svg>',
  music: '<svg viewBox="0 0 24 24"><path d="M19 3v11.5A3.5 3.5 0 1 1 16.5 11V6.6L10 8.4v8.1A3.5 3.5 0 1 1 7.5 13V6.2Z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zm6 0h4v14h-4Z"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9h3l4-4v14l-4-4H4Zm10.5-2.1a6 6 0 0 1 0 10.2v-2.1a4 4 0 0 0 0-6Zm2.2-3.1a9.5 9.5 0 0 1 0 16.4v-2.2a7.3 7.3 0 0 0 0-12Z"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9h3l4-4v14l-4-4H4Zm11.3 1.1 1.4-1.4 2 2 2-2 1.4 1.4-2 2 2 2-1.4 1.4-2-2-2 2-1.4-1.4 2-2Z"/></svg>',
  views: '<svg viewBox="0 0 24 24"><path d="M12 5c5 0 9 4.5 9 7s-4 7-9 7-9-4.5-9-7 4-7 9-7Zm0 2.5A4.5 4.5 0 1 0 12 16.5 4.5 4.5 0 0 0 12 7.5Zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6Z"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 3 6 9h4v6h4V9h4ZM5 19h14v2H5Z"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M9 6l6 6-6 6-1.4-1.4L12.2 12 7.6 7.4Z"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1 1.4 1.4 1-1a3 3 0 0 1 4.2 4.2l-2 2a3 3 0 0 1-4.2 0Zm-2-2a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1-1.4-1.4-1 1A3 3 0 0 1 .4 14.4l2-2a3 3 0 0 1 4.2 0Z"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M11 3h2v9h4l-5 6-5-6h4Z"/><path d="M5 19h14v2H5Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M9 3h6l1 2h4v2H4V5h4Zm-3 6h12l-1 12H7Z"/></svg>'
};

export function spinner(text = 'بيحمّل...') {
  return `<div class="loading"><div class="spinner"></div><span>${esc(text)}</span></div>`;
}
