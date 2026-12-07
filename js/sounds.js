// sounds.js — مكتبة الأصوات: قائمة + صفحة صوت + استخدام الصوت في فيديو جديد
import { $, esc, fmtCount, timeAgo, avatarHTML, ICON, openSheet, closeSheet, toast } from './ui.js';
import { ctx } from './ctx.js';
import { soundsOf, soundVideos } from './analytics.js';

const st = () => ctx.store;
let pendingSound = null;
export const takePendingSound = () => { const p = pendingSound; pendingSound = null; return p; };
export const peekPendingSound = () => pendingSound;

function player(video, url) {
  const wrap = document.createElement('div');
  wrap.className = 'snd-player';
  wrap.innerHTML = `<video src="${esc(url)}" controls autoplay playsinline></video>
    <button class="snd-player-x">✕</button>`;
  wrap.querySelector('.snd-player-x').addEventListener('click', () => {
    wrap.querySelector('video').pause();
    wrap.remove();
  });
  document.body.appendChild(wrap);
}

export function openSoundSheet(soundId = null) {
  const x = $('#sounds-close');
  if (x && !x.dataset.wired) { x.dataset.wired = '1'; x.addEventListener('click', () => closeSheet('sheet-sounds')); }
  openSheet('sheet-sounds');
  render(soundId);
}

function render(soundId = null) {
  const body = $('#sounds-body');
  const title = $('#sounds-title');
  const store = st();
  if (!body) return;
  if (soundId) {
    const all = soundsOf(store);
    const snd = all.find(s => s.id === soundId);
    if (!snd) { body.innerHTML = `<p class="muted" style="padding:20px">الصوت ده مش موجود.</p>`; return; }
    if (title) title.textContent = 'صفحة الصوت';
    const vids = soundVideos(store, soundId);
    body.innerHTML = `
      <div class="snd-head">
        <div class="snd-cover">${ICON.music}</div>
        <div class="snd-meta">
          <div class="snd-title">${esc(snd.title)}</div>
          <div class="snd-sub">${fmtCount(vids.length)} فيديو بيستخدموا الصوت ده</div>
        </div>
      </div>
      <div class="snd-actions">
        <button class="btn small" id="snd-use">استخدم الصوت في فيديو</button>
        <button class="btn ghost small" id="snd-back">كل الأصوات</button>
      </div>
      <div class="snd-list">
        ${vids.length ? vids.map(v => {
      const u = store.users.get(v.userId);
      const url = store.url(v);
      return `<button class="snd-row" data-vid="${esc(v.id)}">
            <img src="${esc(v.poster || '')}" alt="">
            <div class="snd-row-main">
              <div class="snd-row-cap">${esc((v.caption || 'بدون كابشن').slice(0, 60))}</div>
              <div class="snd-row-sub">${esc(u?.displayName || 'مستخدم')} · ${fmtCount(v.views || 0)} مشاهدة</div>
            </div>
          </button>`;
    }).join('') : '<p class="muted" style="padding:12px">لسه مفيش فيديوهات بالصوت ده.</p>'}
      </div>`;
    $('#snd-back').addEventListener('click', () => render(null));
    $('#snd-use').addEventListener('click', () => {
      pendingSound = snd;
      closeSheet('sheet-sounds');
      const up = document.querySelector('[data-nav="upload"]') || $('#nav-upload') || $('#btn-upload');
      if (up) { up.click(); toast('اختار فيديو، الصوت «' + snd.title + '» هيتحط عليه'); }
      else toast('مش لاقي زرار الرفع');
    });
    body.querySelectorAll('.snd-row').forEach(b => b.addEventListener('click', () => {
      const v = store.videos.get(b.dataset.vid);
      if (v) player(v, store.url(v));
    }));
    return;
  }

  if (title) title.textContent = 'الأصوات';
  const list = soundsOf(store);
  body.innerHTML = `
    <p class="muted" style="padding:0 4px 10px;font-size:13px">كل صوت هنا مربوط بالفيديوهات اللي بتستعمله. دوس على صوت تشوف فيديوهاته أو تستخدمه في فيديو جديد.</p>
    <div class="snd-list">
      ${list.length ? list.map(s => `<button class="snd-row" data-sid="${esc(s.id)}">
          <div class="snd-cover sm">${ICON.music}</div>
          <div class="snd-row-main">
            <div class="snd-row-cap">${esc(s.title)}</div>
            <div class="snd-row-sub">${fmtCount(s.count)} فيديو</div>
          </div>
        </button>`).join('') : '<p class="muted" style="padding:12px">مفيش أصوات لسه.</p>'}
    </div>`;
  body.querySelectorAll('[data-sid]').forEach(b => b.addEventListener('click', () => render(b.dataset.sid)));
}
