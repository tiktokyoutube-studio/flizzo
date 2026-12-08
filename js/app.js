// app.js — shell: boot, navigation, feed, comments/share/why sheets
import { $, $$, h, esc, toast, timeAgo, fmtCount, avatarHTML, linkify, ICON, openSheet, closeSheet, closeAllSheets, spinner } from './ui.js';
import { makeStore, LICENCES } from './store.js?v=1.5.1';
import { rank, followingFeed } from './recs.js';
import { ctx } from './ctx.js';
import { openSoundSheet } from './sounds.js';
import { openReport } from './reports.js';
import * as screens from './screens.js?v=1.5.1';

const S = ctx.state;
const screensEl = ['feed', 'profile', 'search', 'tag', 'notify', 'saved', 'me'];
let navStack = ['feed'];
let io = null;

/* --------------------------------------------------------------- utilities */
function show(name, { push = true } = {}) {
  for (const s of screensEl) $('#screen-' + s).classList.toggle('hidden', s !== name);
  const navMap = { feed: 'feed', search: 'search', saved: 'saved', profile: 'profile' };
  $$('#bottom-nav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.nav === navMap[name]));
  const showNav = ['feed', 'search', 'profile', 'saved'].includes(name);
  $('#bottom-nav').classList.toggle('hidden', !showNav);
  if (push && navStack[navStack.length - 1] !== name) navStack.push(name);
}
function back() {
  navStack.pop();
  const prev = navStack[navStack.length - 1] || 'feed';
  show(prev, { push: false });
  if (prev === 'feed') refreshFeed();
}

function updateNotifBadge() {
  const n = ctx.store.notifs.unread();
  const b = $('#notify-badge');
  b.textContent = n > 99 ? '99+' : String(n);
  b.classList.toggle('hidden', n === 0);
}

/* -------------------------------------------------------------------- feed */
function buildFeed() {
  const { store, me } = ctx;
  if (S.tab === 'following') {
    const vids = followingFeed(store.videos.list(), store, me.id);
    S.feedScores = new Map();
    return vids;
  }
  const ranked = rank(store.videos.list(), store, me.id);
  S.feedScores = new Map(ranked.map(r => [r.video.id, r]));
  return ranked.map(r => r.video);
}

function cardFor(v) {
  const { store, me } = ctx;
  const author = store.users.get(v.userId) || { username: '؟', displayName: '؟', color: '#333' };
  const liked = store.likes.has(v.id, me.id);
  const saved = store.saves.has(v.id, me.id);
  const following = store.follows.has(v.userId);
  const licence = v.licence || LICENCES.find(l => (v.src || '').includes(l.id));
  const card = h('article', { class: 'vcard', dataset: { id: v.id } });

  const video = h('video', {
    playsinline: '', 'webkit-playsinline': '', loop: '', muted: S.muted ? '' : null,
    preload: 'none', poster: v.poster || ''
  });
  video.muted = S.muted;

  card.append(video);
  card.append(h('div', { class: 'vshade' }));
  card.append(h('button', { class: 'vmute', 'aria-label': 'الصوت', html: S.muted ? ICON.soundOff : ICON.soundOn }));
  card.append(h('div', { class: 'vplay-hint', html: ICON.play }));

  const meta = h('div', { class: 'vmeta' });
  const userRow = h('div', { class: 'vuser' });
  userRow.innerHTML = avatarHTML(author) +
    `<div class="vname" data-open-profile="${author.id}">@${esc(author.username)}` +
    (following ? '' : `<button class="vfollow" data-follow="${author.id}">متابعة</button>`) + `</div>`;
  meta.append(userRow);
  const cap = h('p', { class: 'vcaption', html: linkify(v.caption || '') });
  meta.append(cap);
  const soundBtn = h('button', { class: 'vsound', html: `${ICON.music}<span>${esc(v.sound || 'الصوت الأصلي')}</span>` });
  soundBtn.addEventListener('click', (e) => { e.stopPropagation(); openSoundSheet(v.soundId || ('snd_' + v.id)); });
  meta.append(soundBtn);
  if (licence) {
    meta.append(h('div', { class: 'vlicence', html: `🎞️ ${esc(licence.title)} — ${esc(licence.licence)} (${esc(licence.author)})` }));
  }
  card.append(meta);

  const rail = h('div', { class: 'vrail' });
  const ring = h('div', { class: 'avatar-ring', 'data-open-profile': author.id });
  ring.innerHTML = avatarHTML(author) + (following ? '' : '<div class="plus">+</div>');
  rail.append(ring);

  const likeBtn = h('button', { class: 'rail-btn' + (liked ? ' liked' : ''), html: `${ICON.heart}<span>${fmtCount(store.likes.count(v.id))}</span>` });
  likeBtn.addEventListener('click', async (e) => { e.stopPropagation(); await doLike(v.id); });
  rail.append(likeBtn);

  const cBtn = h('button', { class: 'rail-btn', html: `${ICON.comment}<span>${fmtCount(store.comments.count(v.id))}</span>` });
  cBtn.addEventListener('click', (e) => { e.stopPropagation(); openComments(v.id); });
  rail.append(cBtn);

  const saveBtn = h('button', { class: 'rail-btn' + (saved ? ' saved' : ''), html: `${ICON.save}<span>${fmtCount(store.data.saves.filter(s => s.videoId === v.id).length)}</span>` });
  saveBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const nowSaved = await store.saves.toggle(v.id);
    saveBtn.classList.toggle('saved', nowSaved);
    saveBtn.querySelector('span').textContent = fmtCount(store.data.saves.filter(s => s.videoId === v.id).length);
    toast(nowSaved ? 'اتحفظ في المحفوظات' : 'اتشال من المحفوظات');
  });
  rail.append(saveBtn);

  const shBtn = h('button', { class: 'rail-btn', html: `${ICON.share}<span>${fmtCount((v.shares || 0))}</span>` });
  shBtn.addEventListener('click', (e) => { e.stopPropagation(); openShare(v.id); });
  rail.append(shBtn);

  const repBtn = h('button', { class: 'rail-btn', 'aria-label': 'بلاغ', html: `<svg viewBox="0 0 24 24"><path d="M6 3h2v18H6Zm3 1h10l-2 4 2 4H9Z"/></svg>` });
  repBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openReport('video', v.id, v.caption ? v.caption.slice(0, 60) : '@' + (author.username || ''));
  });
  rail.append(repBtn);

  if (S.tab === 'foryou' && S.feedOrigin === 'feed') {
    const whyBtn = h('button', { class: 'rail-btn', html: `<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-2h2Zm1.8-6.2-.9.9c-.6.6-.9 1.1-.9 2.3h-2c0-1.6.5-2.4 1.4-3.3l1-1c.3-.3.4-.7.4-1.1a2 2 0 1 0-4 0H8a4 4 0 1 1 8 0c0 .8-.3 1.5-.8 2.2Z"/></svg><span>ليه؟</span>` });
    whyBtn.addEventListener('click', (e) => { e.stopPropagation(); openWhy(v.id); });
    rail.append(whyBtn);
  }
  card.append(rail);

  const prog = h('div', { class: 'vprogress', html: '<i></i>' });
  card.append(prog);

  /* ---- playback + gestures ---- */
  video.addEventListener('timeupdate', () => {
    const d = video.duration || v.duration || 18;
    prog.firstChild.style.width = Math.min(100, (video.currentTime / d) * 100) + '%';
    if (!video.paused) {
      const t = performance.now();
      if (card._lastT) card._watch = (card._watch || 0) + (t - card._lastT);
      card._lastT = t;
      card._maxRatio = Math.max(card._maxRatio || 0, video.currentTime / d);
    }
  });
  video.addEventListener('play', () => { card._lastT = performance.now(); card.querySelector('.vplay-hint').classList.remove('show'); });
  video.addEventListener('pause', () => { card._lastT = 0; });
  video.addEventListener('error', () => {
    meta.append(h('div', { class: 'vlicence', text: 'الفيديو مش قابل للتشغيل على الجهاز ده' }));
  });

  let tapTimer = null, lastTap = 0;
  card.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('[data-open-profile]') || e.target.closest('.tag')) return;
    const now = Date.now();
    if (now - lastTap < 280) {           // double tap = like
      clearTimeout(tapTimer); lastTap = 0;
      heartBurst(e.clientX, e.clientY);
      doLike(v.id, true);
      return;
    }
    lastTap = now;
    tapTimer = setTimeout(() => {
      if (video.paused) { video.play().catch(() => { }); hint(ICON.pause); }
      else { video.pause(); hint(ICON.play); }
      function hint(icon) {
        const el = card.querySelector('.vplay-hint');
        el.innerHTML = icon; el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 420);
      }
    }, 200);
  });

  card.querySelector('.vmute').addEventListener('click', (e) => {
    e.stopPropagation();
    setMuted(!S.muted);
  });
  card.querySelectorAll('[data-open-profile]').forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation(); openProfile(el.dataset.openProfile);
  }));
  const followBtn = card.querySelector('[data-follow]');
  if (followBtn) followBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    await ctx.store.follows.toggle(author.id);
    toast('اتعمل متابعة لـ @' + author.username);
    refreshFeed();
  });
  card.querySelectorAll('.tag').forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation(); openTag(el.dataset.tag);
  }));

  card._video = video;
  return card;
}

async function doLike(videoId, forceLike = false) {
  const { store, me } = ctx;
  const wasLiked = store.likes.has(videoId, me.id);
  if (forceLike && wasLiked) return;
  await store.likes.toggle(videoId);
  const card = $(`.vcard[data-id="${videoId}"]`);
  if (card) {
    const btn = card.querySelector('.rail-btn');
    const nowLiked = store.likes.has(videoId, me.id);
    btn.classList.toggle('liked', nowLiked);
    btn.querySelector('span').textContent = fmtCount(store.likes.count(videoId));
  }
  updateNotifBadge();
}

function heartBurst(x, y) {
  const el = $('#heart-burst');
  el.style.left = (x - 48) + 'px';
  el.style.top = (y - 48) + 'px';
  el.innerHTML = ICON.heart;
  el.classList.remove('hidden');
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 800);
}

function setMuted(m) {
  S.muted = m;
  localStorage.setItem('flizzo_muted', m ? '1' : '0');
  $$('.vcard video').forEach(v => { v.muted = m; });
  $$('.vmute').forEach(b => { b.innerHTML = m ? ICON.soundOff : ICON.soundOn; });
}

function renderFeed() {
  const scroller = $('#feed-scroller');
  const vids = buildFeed();
  S.feedVideos = vids;
  scroller.innerHTML = '';
  const empty = $('#feed-empty');

  if (!vids.length) {
    empty.classList.remove('hidden');
    empty.innerHTML = S.tab === 'following'
      ? `<h3>لسه مش متابع حد</h3><p>اتفرج على "لك" واعمل متابعة للحسابات اللي تعجبك، وهتلاقي فيديوهاتهم هنا.</p><button class="btn" id="empty-go">روح على "لك"</button>`
      : `<h3>مفيش فيديوهات</h3><p>ارفع أول فيديو ليك من الزرار اللي تحت.</p>`;
    const go = $('#empty-go');
    if (go) go.addEventListener('click', () => { setTab('foryou'); });
    return;
  }
  empty.classList.add('hidden');
  const frag = document.createDocumentFragment();
  vids.forEach(v => frag.append(cardFor(v)));
  scroller.append(frag);
  attachObserver();
}

function attachObserver() {
  if (io) io.disconnect();
  const scroller = $('#feed-scroller');
  io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const card = entry.target;
      const video = card._video;
      if (!video) continue;
      if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
        S.currentVideoId = card.dataset.id;
        if (!video.src) {
          video.src = ctx.store.url(ctx.store.videos.get(card.dataset.id));
          video.load();
        }
        video.muted = S.muted;
        video.play().catch(() => { });
        ctx.store.videos.addView(card.dataset.id);
      } else {
        video.pause();
        saveWatch(card);
      }
    }
  }, { root: scroller, threshold: [0, 0.6, 1] });
  $$('.vcard', scroller).forEach(c => io.observe(c));
}

function saveWatch(card) {
  if (!card._watch || card._watch < 400) return;
  const d = card._video?.duration || 18;
  ctx.store.stats.record(card.dataset.id, Math.round(card._watch), Math.min(1, card._maxRatio || 0));
  card._watch = 0;
}

function setTab(tab) {
  S.tab = tab;
  S.feedOrigin = 'feed';
  $$('.feed-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  renderFeed();
  $('#feed-scroller').scrollTop = 0;
}

function refreshFeed() {
  const y = $('#feed-scroller').scrollTop;
  renderFeed();
  $('#feed-scroller').scrollTop = y;
  updateNotifBadge();
}

/* --------------------------------------------------------------- comments */
let commentVideoId = null;
let replyTo = null;

function openComments(videoId) {
  commentVideoId = videoId; replyTo = null;
  const v = ctx.store.videos.get(videoId);
  $('#comments-count').textContent = `${ctx.store.comments.count(videoId)} تعليق`;
  renderComments();
  $('#comment-input').placeholder = 'اكتب تعليق...';
  openSheet('sheet-comments');
}

function renderComments() {
  const { store, me } = ctx;
  const list = $('#comments-list');
  const rows = store.comments.raw(commentVideoId);
  const tops = rows.filter(c => !c.parentId);
  list.innerHTML = '';
  if (!rows.length) {
    list.append(h('div', { class: 'hint', text: 'مفيش تعليقات لسه. اكتب أول تعليق.' }));
  }
  const row = (c, isReply = false) => {
    const u = store.users.get(c.userId) || { username: '؟', color: '#333' };
    const liked = store.comments.likedByMe(c.id);
    const el = h('div', { class: 'comment' });
    el.innerHTML = avatarHTML(u) + `
      <div class="cmain">
        <div class="cmeta">@${esc(u.username)} · ${timeAgo(c.createdAt)}</div>
        <div class="ctext">${esc(c.text)}</div>
        <div class="cactions">
          ${store.commentLikes === false ? '' : `<button data-act="like" class="${liked ? 'cliked' : ''}">${liked ? '❤️' : '🤍'} ${store.comments.likesCount(c.id) || ''}</button>`}
          ${isReply ? '' : '<button data-act="reply">رد</button>'}
          ${c.userId === me.id ? '' : '<button data-act="report" aria-label="بلاغ">⚑</button>'}
        </div>
      </div>`;
    const lk = el.querySelector('[data-act="like"]');
    if (lk) lk.addEventListener('click', async () => {
      await store.comments.toggleLike(c.id); renderComments();
    });
    const rp = el.querySelector('[data-act="report"]');
    if (rp) rp.addEventListener('click', () => openReport('comment', c.id, (c.text || '').slice(0, 60)));
    const rb = el.querySelector('[data-act="reply"]');
    if (rb) rb.addEventListener('click', () => {
      replyTo = { id: c.id, name: u.username };
      $('#comment-input').placeholder = `رد على @${u.username}`;
      $('#comment-input').focus();
    });
    return el;
  };
  for (const c of tops) {
    const wrap = h('div', {});
    wrap.append(row(c));
    const replies = rows.filter(r => r.parentId === c.id);
    if (replies.length) {
      const box = h('div', { class: 'replies' });
      replies.forEach(r => box.append(row(r, true)));
      wrap.append(box);
    }
    list.append(wrap);
  }
}

async function submitComment(e) {
  e.preventDefault();
  const input = $('#comment-input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  $('#comment-send').disabled = true;
  await ctx.store.comments.add(commentVideoId, text, replyTo?.id || null);
  replyTo = null;
  input.placeholder = 'اكتب تعليق...';
  $('#comments-count').textContent = `${ctx.store.comments.count(commentVideoId)} تعليق`;
  renderComments();
  const card = $(`.vcard[data-id="${commentVideoId}"]`);
  if (card) card.querySelectorAll('.rail-btn')[1].querySelector('span').textContent = fmtCount(ctx.store.comments.count(commentVideoId));
  updateNotifBadge();
}

/* ------------------------------------------------------------------ share */
function openShare(videoId) {
  const v = ctx.store.videos.get(videoId);
  const author = ctx.store.users.get(v.userId);
  const url = location.origin + location.pathname + '#/v/' + videoId;
  const text = `${v.caption}\n@${author.username} على Flizzo`;
  const body = $('#share-body');
  const localNote = v.local || (v.src || '').startsWith('blob:')
    ? 'الفيديو ده مرفوع على جهازك، فالرابط بيفتح التطبيق بس ومش هيشغّل الفيديو عند حد تاني.'
    : (ctx.store.mode === 'local'
      ? 'أنت في وضع الجهاز المحلي: الرابط بيفتح التطبيق، لكن الحساب واللايكات محفوظين على الجهاز ده بس.'
      : 'الرابط بيفتح نفس الفيديو من نفس الحساب على أي جهاز.');
  body.innerHTML = `
    <div class="share-grid">
      <button class="share-item" data-share="copy"><span class="si-ic">${ICON.link}</span>نسخ الرابط</button>
      <button class="share-item" data-share="native"><span class="si-ic">${ICON.share}</span>مشاركة</button>
      <button class="share-item" data-share="whatsapp"><span class="si-ic">${ICON.comment}</span>واتساب</button>
      <button class="share-item" data-share="download"><span class="si-ic">${ICON.download}</span>تحميل</button>
    </div>
    <div class="cmp-actions">
      <button class="btn dark" id="sh-duet">دويت</button>
      <button class="btn dark" id="sh-stitch">ستيتش</button>
    </div>
    <div class="share-note">${esc(localNote)}</div>`;
  body.querySelector('#sh-duet').addEventListener('click', () => { closeSheet('sheet-share'); screens.startCompose('duet', v); });
  body.querySelector('#sh-stitch').addEventListener('click', () => { closeSheet('sheet-share'); screens.startCompose('stitch', v); });
  body.querySelector('[data-share="copy"]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); toast('الرابط اتنسخ'); }
    catch { toast('مش قادر أنسخ، اختار الرابط يدوي: ' + url, 4000); }
  });
  body.querySelector('[data-share="native"]').addEventListener('click', async () => {
    if (navigator.share) { try { await navigator.share({ title: 'Flizzo', text, url }); } catch { } }
    else toast('المشاركة مش متاحة على الجهاز ده');
  });
  body.querySelector('[data-share="whatsapp"]').addEventListener('click', () => {
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank');
  });
  body.querySelector('[data-share="download"]').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = ctx.store.url(v); a.download = 'flizzo-' + v.id + '.mp4'; a.click();
  });
  openSheet('sheet-share');
}

/* -------------------------------------------------------------------- why */
function openWhy(videoId) {
  const r = S.feedScores.get(videoId);
  const body = $('#why-body');
  if (!r) {
    body.innerHTML = `<div class="why-note">الفيديو ده ظهر من ترتيب المتابَعين (مش من خوارزمية "لك").</div>`;
    openSheet('sheet-why'); return;
  }
  const rows = r.parts.map(p => `<div class="why-row"><span>${esc(p.label)}</span><span class="wv">${p.value >= 0 ? '+' : ''}${p.value.toFixed(2)}</span></div>`).join('');
  body.innerHTML = rows +
    `<div class="why-total"><span>الدرجة النهائية</span><span>${r.score.toFixed(2)}</span></div>
     <div class="why-note">الدرجة دي محسوبة من إشارات حقيقية على الجهاز: كام شفت من الفيديو، كمّلته ولا لأ، لايك، تعليق، حفظ، متابعة، توافق الهاشتاجات، وحداثة الفيديو. مفيش نموذج ذكاء اصطناعي هنا — دي معادلة واضحة تقدر تشوفها في الكود (recs.js).</div>
     <div style="padding:0 16px 22px"><button class="btn ghost" id="not-interested" style="width:100%">مش مهتم بالفيديو ده</button></div>`;
  body.querySelector('#not-interested').addEventListener('click', async () => {
    await ctx.store.stats.setNotInterested(videoId, true);
    closeSheet('sheet-why');
    toast('تمام، مش هنعرضه تاني');
    renderFeed();
  });
  openSheet('sheet-why');
}

/* ------------------------------------------------------------ navigation */
function openProfile(userId) {
  screens.renderProfile(userId);
  show('profile');
}
function openTag(tag) {
  screens.renderTag(tag);
  show('tag');
}
function openSearch() { screens.renderSearch(); show('search'); }
function openNotify() { screens.renderNotify(); show('notify'); }
function openSaved() { screens.renderSaved(); show('saved'); }
function openMe() { screens.renderMe(); show('me'); }
// زرار «المزيد» في هيدر البروفايل — كان مش مربوط بحاجة
$('#btn-profile-menu')?.addEventListener('click', openMe);

/* أي زرار فيه data-close-sheet يقفل الشيت بتاعه */
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-close-sheet]');
  if (c) closeSheet(c.dataset.closeSheet);
});
function openUpload() { screens.renderUpload(); openSheet('sheet-upload'); }
function openAuth() { screens.renderAuth(); openSheet('sheet-auth'); }

function openFeedWith(videos, index = 0, origin = 'other') {
  S.feedOrigin = origin;
  S.tab = origin === 'feed' ? S.tab : 'custom';
  $$('.feed-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === S.tab));
  show('feed');
  const scroller = $('#feed-scroller');
  S.feedVideos = videos;
  scroller.innerHTML = '';
  $('#feed-empty').classList.add('hidden');
  const frag = document.createDocumentFragment();
  videos.forEach(v => frag.append(cardFor(v)));
  scroller.append(frag);
  attachObserver();
  requestAnimationFrame(() => { scroller.scrollTop = index * scroller.clientHeight; });
}

/* ------------------------------------------------------------------- boot */
async function boot() {
  S.muted = localStorage.getItem('flizzo_muted') !== '0';
  ctx.store = await makeStore();
  ctx.me = ctx.store.me;
  ctx.fns = {
    openProfile, openTag, openComments, openShare, openWhy, openUpload, openAuth,
    openSearch, openNotify, openSaved, openMe, openFeedWith, refreshFeed, show, back,
    setTab, toast, updateNotifBadge, renderFeed
  };
  screens.init();

  // nav wiring
  $$('.feed-tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $$('#bottom-nav .nav-btn').forEach(b => b.addEventListener('click', () => {
    const n = b.dataset.nav;
    if (n === 'feed') { S.tab = 'foryou'; S.feedOrigin = 'feed'; $$('.feed-tab').forEach(x => x.classList.toggle('active', x.dataset.tab === 'foryou')); renderFeed(); show('feed'); }
    if (n === 'search') openSearch();
    if (n === 'saved') openSaved();
    if (n === 'profile') openProfile(ctx.me.id);
    if (n === 'upload') openUpload();
  }));
  $('#btn-notify').addEventListener('click', openNotify);
  $('#btn-search').addEventListener('click', openSearch);
  $$('[data-back]').forEach(b => b.addEventListener('click', back));
  $('#comments-close').addEventListener('click', () => closeSheet('sheet-comments'));
  $('#share-close').addEventListener('click', () => closeSheet('sheet-share'));
  $('#why-close').addEventListener('click', () => closeSheet('sheet-why'));
  $('#upload-close').addEventListener('click', () => closeSheet('sheet-upload'));
  $('#auth-close').addEventListener('click', () => closeSheet('sheet-auth'));
  $('#sheet-backdrop').addEventListener('click', closeAllSheets);
  $('#comment-form').addEventListener('submit', submitComment);
  $('#comment-input').addEventListener('input', (e) => { $('#comment-send').disabled = !e.target.value.trim(); });

  setTab('foryou');
  updateNotifBadge();

  // deep link #/v/<id>
  const m = location.hash.match(/#\/v\/([^&]+)/);
  if (m) {
    const v = ctx.store.videos.get(m[1]);
    if (v) openFeedWith([v], 0, 'other');
  }

  setTimeout(() => { $('#splash').classList.add('hide'); }, 650);
  setTimeout(() => $('#splash').remove(), 1400);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  boot().catch(err => {
    console.error(err);
    document.body.innerHTML = `<div style="padding:40px;color:#fff;font-family:sans-serif;direction:rtl">
      <h2>مشكلة في تشغيل Flizzo</h2><pre style="white-space:pre-wrap;color:#ff8a9b">${esc(err.message)}</pre></div>`;
  });
});
