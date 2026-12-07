// messages.js — الرسائل: قائمة المحادثات + شات 1:1 (نص، إيموجي، مشاركة فيديو، قراءة، بلوك/كتم/بلاغ)
import { $, esc, timeAgo, avatarHTML, openSheet, closeSheet, toast, ICON } from './ui.js';
import { ctx } from './ctx.js';

const st = () => ctx.store;
const me = () => ctx.me;
let poll = null;
let view = { convId: null, menu: false };

const EMOJI = ['😂', '❤️', '🔥', '👏', '😮', '😢', '🙏', '✨'];

export async function openMessages(convId = null) {
  openSheet('sheet-msgs');
  const x = $('#msgs-close');
  if (x && !x.dataset.wired) {
    x.dataset.wired = '1';
    x.addEventListener('click', () => { stopPoll(); closeSheet('sheet-msgs'); });
  }
  if (convId) await openChat(convId);
  else await renderList();
}

export function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }

async function renderList() {
  view.convId = null;
  view.menu = false;
  const body = $('#msgs-body');
  body.innerHTML = `<div class="loading"><div class="spinner"></div><span>بيحمّل الرسائل...</span></div>`;
  let boot;
  try { boot = await st().msgs.boot(); } catch (e) { body.innerHTML = `<p class="muted" style="padding:16px">${esc(e.message)}</p>`; return; }
  const { convs, msgs } = boot;
  if (!convs.length) {
    body.innerHTML = `<div class="msgs-empty">
      <div class="me-ic">💬</div>
      <h3 style="margin:6px 0 4px">مفيش رسائل لسه</h3>
      <p class="muted">افتح حساب حد من التغذية ودوس «رسالة» عشان تبدأ محادثة.</p>
    </div>`;
    return;
  }
  const rows = convs.map(c => {
    const other = c.members.find(m => m.userId !== me().id);
    const u = other ? st().users.get(other.userId) : null;
    const list = msgs.filter(m => m.conversationId === c.id);
    const last = list[list.length - 1];
    const myRead = other ? 0 : 0;
    const mine = c.members.find(m => m.userId === me().id);
    const unread = list.filter(m => m.senderId !== me().id && Date.parse(m.createdAt) > Date.parse(mine?.lastReadAt || 0)).length;
    return { c, u, last, unread };
  }).sort((a, b) => Date.parse(b.last?.createdAt || 0) - Date.parse(a.last?.createdAt || 0));

  body.innerHTML = `<div class="msgs-list">
    ${rows.map(({ c, u, last, unread }) => `
      <button class="msg-row" data-conv="${esc(c.id)}">
        ${avatarHTML(u, 'msg-av')}
        <div class="msg-main">
          <div class="msg-top"><span class="msg-name">${esc(u ? u.displayName : 'محادثة')}</span>
            <span class="msg-time">${last ? timeAgo(Date.parse(last.createdAt)) : ''}</span></div>
          <div class="msg-last">${last ? (last.videoId ? '🎬 فيديو' : esc(last.body.slice(0, 46))) : 'ابدأ الكلام'}</div>
        </div>
        ${unread ? `<span class="msg-badge">${unread}</span>` : ''}
      </button>`).join('')}
  </div>`;
  body.querySelectorAll('[data-conv]').forEach(b => b.addEventListener('click', () => openChat(b.dataset.conv)));
}

async function openChat(convId) {
  view.convId = convId;
  const body = $('#msgs-body');
  body.innerHTML = `<div class="loading"><div class="spinner"></div><span>بيحمّل...</span></div>`;
  let boot;
  try { boot = await st().msgs.boot(); } catch (e) { body.innerHTML = `<p class="muted" style="padding:16px">${esc(e.message)}</p>`; return; }
  const conv = boot.convs.find(c => c.id === convId);
  const other = conv?.members.find(m => m.userId !== me().id);
  const u = other ? st().users.get(other.userId) : null;
  const list = boot.msgs.filter(m => m.conversationId === convId);

  body.innerHTML = `
    <div class="chat-head">
      <button class="icon-btn" id="chat-back" aria-label="رجوع">${ICON.chevron}</button>
      <div class="chat-who">${avatarHTML(u, 'msg-av')}<div><div class="msg-name">${esc(u ? u.displayName : 'محادثة')}</div><div class="msg-sub">@${esc(u ? u.username : '')}</div></div></div>
      <button class="icon-btn" id="chat-menu" aria-label="خيارات">⋯</button>
    </div>
    <div class="chat-menu hidden" id="chat-menu-box">
      <button data-act="mute">كتم الإشعارات</button>
      <button data-act="block">حجب المستخدم</button>
      <button data-act="report-user">بلاغ عن المستخدم</button>
    </div>
    <div class="chat-list" id="chat-list"></div>
    <div class="chat-emoji">${EMOJI.map(e => `<button data-emoji="${e}">${e}</button>`).join('')}</div>
    <form class="chat-form" id="chat-form">
      <input id="chat-input" placeholder="اكتب رسالة..." autocomplete="off" enterkeyhint="send">
      <button type="submit">إرسال</button>
    </form>`;

  const drawList = () => {
    const el = $('#chat-list');
    if (!el) return;
    el.innerHTML = list.length ? list.map(m => {
      const mine = m.senderId === me().id;
      const v = m.videoId ? st().videos.get(m.videoId) : null;
      return `<div class="bubble ${mine ? 'mine' : 'theirs'}">
        ${v ? `<div class="bubble-video" data-vid="${esc(v.id)}"><img src="${esc(v.poster || '')}" alt=""><span>${esc((v.caption || 'فيديو').slice(0, 40))}</span></div>` : ''}
        ${m.body ? `<div>${esc(m.body)}</div>` : ''}
        <div class="bubble-time">${timeAgo(Date.parse(m.createdAt))}</div>
        ${!mine ? `<button class="bubble-report" data-report="${esc(m.id)}" title="بلاغ">⚑</button>` : ''}
      </div>`;
    }).join('') : '<p class="muted" style="text-align:center;padding:20px">ابدأ المحادثة بأول رسالة</p>';
    el.scrollTop = el.scrollHeight;
  };
  drawList();
  st().msgs.markRead(convId).catch(() => { });

  $('#chat-back').addEventListener('click', () => { stopPoll(); renderList(); });
  $('#chat-menu').addEventListener('click', () => $('#chat-menu-box').classList.toggle('hidden'));
  $('#chat-menu-box').addEventListener('click', async (e) => {
    const act = e.target.dataset.act;
    if (!act || !other) return;
    $('#chat-menu-box').classList.add('hidden');
    try {
      if (act === 'mute') { await st().msgs.mute(other.userId); toast('اتكتم — مش هيوصلك إشعار منه'); }
      if (act === 'block') { await st().msgs.block(other.userId); toast('اتحجب — مش هيقدر يبعتلك ولا هتشوف محتواه'); }
      if (act === 'report-user') { await st().msgs.report('user', other.userId, 'بلاغ من المحادثة'); toast('البلاغ وصل'); }
    } catch (err) { toast(err.message); }
  });
  body.querySelectorAll('[data-emoji]').forEach(b => b.addEventListener('click', () => {
    const inp = $('#chat-input');
    inp.value = (inp.value || '') + b.dataset.emoji;
    inp.focus();
  }));
  $('#chat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('#chat-input');
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    try {
      const m = await st().msgs.send(convId, text);
      list.push(m);
      drawList();
    } catch (err) { toast(err.message); }
  });
  body.querySelectorAll('[data-report]').forEach(b => b.addEventListener('click', async () => {
    try { await st().msgs.report('message', b.dataset.report, 'بلاغ عن رسالة'); toast('البلاغ وصل'); }
    catch (err) { toast(err.message); }
  }));
  body.querySelectorAll('[data-vid]').forEach(b => b.addEventListener('click', () => {
    const v = st().videos.get(b.dataset.vid);
    if (!v) return;
    const w = document.createElement('div');
    w.className = 'snd-player';
    w.innerHTML = `<video src="${esc(st().url(v))}" controls autoplay playsinline></video><button class="snd-player-x">✕</button>`;
    w.querySelector('.snd-player-x').addEventListener('click', () => { w.querySelector('video').pause(); w.remove(); });
    document.body.appendChild(w);
  }));

  stopPoll();
  poll = setInterval(async () => {
    if (!view.convId) return;
    try {
      const fresh = await st().msgs.thread(convId);
      if (fresh.length !== list.length) {
        list.length = 0;
        fresh.forEach(m => list.push(m));
        drawList();
        st().msgs.markRead(convId).catch(() => { });
      }
    } catch (e) { }
  }, 12000);
}

export async function messageUser(userId) {
  try {
    const convId = await st().msgs.start(userId);
    await openMessages(convId);
  } catch (e) { toast(e.message || 'مش قادر أفتح محادثة'); }
}
