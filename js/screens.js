// screens.js — profile, search, hashtag, notifications, saved, me, upload, auth
import { Editor } from './editor.js?v=1.6.2';
import { soundsOf, videoStats } from './analytics.js';
import { takePendingSound } from './sounds.js';
import { openMessages, messageUser } from './messages.js';
import { openAdminReports } from './reports.js';
import { openCompose } from './compose.js';
import { $, $$, h, esc, toast, timeAgo, fmtCount, avatarHTML, linkify, ICON, openSheet, closeSheet, spinner } from './ui.js';
import { LICENCES } from './store.js';
import { ctx } from './ctx.js';

const S = ctx.state;
const st = () => ctx.store;
const me = () => ctx.me;

/* ------------------------------------------------------------------ profile */
export function renderProfile(userId) {
  const store = st();
  const user = store.users.get(userId) || store.users.get(me().id);
  S.viewingUserId = user.id;
  const own = user.id === me().id;
  const body = $('#profile-body');
  $('#profile-title').textContent = own ? 'حسابي' : '@' + user.username;

  const vids = store.videos.byUser(user.id);
  const totalLikes = vids.reduce((n, v) => n + store.likes.count(v.id), 0);
  const following = store.follows.following(user.id);
  const followers = store.follows.followers(user.id);
  const isFollowing = store.follows.has(user.id);

  body.innerHTML = `
    <div class="profile-head">
      ${avatarHTML(user, 'pavatar')}
      <div class="pname">${esc(user.displayName || user.username)}</div>
      <div class="puser">@${esc(user.username)}</div>
      ${user.bio ? `<div class="pbio">${esc(user.bio)}</div>` : ''}
      <div class="pstats">
        <div class="pstat"><b>${fmtCount(following)}</b><span>يتابع</span></div>
        <div class="pstat"><b>${fmtCount(followers)}</b><span>متابع</span></div>
        <div class="pstat"><b>${fmtCount(totalLikes)}</b><span>إعجاب</span></div>
      </div>
      <div class="pactions">
        ${own
      ? `<button class="btn dark" id="p-edit">تعديل الملف</button>
             <button class="btn ghost icon-only" id="p-switch">تبديل الحساب</button>`
      : `<button class="btn ${isFollowing ? 'dark' : ''}" id="p-follow">${isFollowing ? 'متابَع' : 'متابعة'}</button>
             <button class="btn ghost icon-only" id="p-share">مشاركة</button>
             <button class="btn ghost icon-only" id="p-msg">رسالة</button>`}
      </div>
    </div>
    <div class="ptabs">
      <button class="ptab active" data-ptab="videos">فيديوهات ${vids.length ? '(' + vids.length + ')' : ''}</button>
      ${own ? '<button class="ptab" data-ptab="saved">محفوظات</button>' : ''}
    </div>
    <div id="p-grid-wrap"></div>`;

  const gridFor = (list) => {
    if (!list.length) return `<div class="grid-empty">${own ? 'لسه مفيش فيديوهات. ارفع أول فيديو من الزرار اللي تحت.' : 'مفيش فيديوهات لسه.'}</div>`;
    return `<div class="grid">${list.map(v => `
      <button class="grid-item" data-open-video="${v.id}">
        <img src="${esc(v.poster || '')}" alt="" loading="lazy">
        <span class="gi-views">${ICON.views}${fmtCount(v.views || 0)}</span>
      </button>`).join('')}</div>`;
  };

  const paint = (tab) => {
    const wrap = $('#p-grid-wrap');
    const list = tab === 'saved'
      ? store.saves.list().map(id => store.videos.get(id)).filter(Boolean)
      : vids;
    wrap.innerHTML = gridFor(list);
    wrap.querySelectorAll('[data-open-video]').forEach(el => el.addEventListener('click', () => {
      const listIds = list.map(v => v.id);
      const idx = listIds.indexOf(el.dataset.openVideo);
      ctx.fns.openFeedWith(list, Math.max(0, idx), 'profile');
    }));
  };
  paint('videos');

  body.querySelectorAll('[data-ptab]').forEach(b => b.addEventListener('click', () => {
    body.querySelectorAll('[data-ptab]').forEach(x => x.classList.toggle('active', x === b));
    paint(b.dataset.ptab);
  }));

  const msgBtn = $('#p-msg');
  if (msgBtn) msgBtn.addEventListener('click', () => messageUser(ctx.state.viewingUserId));
  const followBtn = $('#p-follow');
  if (followBtn) followBtn.addEventListener('click', async () => {
    const nowFollowing = await store.follows.toggle(user.id);
    toast(nowFollowing ? 'بقيت متابع @' + user.username : 'ألغيت المتابعة');
    renderProfile(user.id);
    ctx.fns.updateNotifBadge();
  });
  const editBtn = $('#p-edit');
  if (editBtn) editBtn.addEventListener('click', () => renderAuth('edit'));
  const switchBtn = $('#p-switch');
  if (switchBtn) switchBtn.addEventListener('click', () => renderAuth('accounts'));
  const shareBtn = $('#p-share');
  if (shareBtn) shareBtn.addEventListener('click', async () => {
    const url = location.origin + location.pathname + '#/u/' + user.username;
    if (navigator.share) { try { await navigator.share({ title: 'Flizzo', text: '@' + user.username + ' على Flizzo', url }); return; } catch { } }
    try { await navigator.clipboard.writeText(url); toast('رابط الحساب اتنسخ'); } catch { toast(url, 4000); }
  });
}

/* ------------------------------------------------------------------- search */
let searchTimer = null;
export function renderSearch() {
  const input = $('#search-input');
  const paint = () => {
    const q = input.value.trim();
    const res = st().search(q);
    const wrap = $('#search-results');
    if (S.searchTab === 'videos') {
      wrap.innerHTML = res.videos.length ? `<div class="grid">${res.videos.map(v => `
        <button class="grid-item" data-open-video="${v.id}"><img src="${esc(v.poster || '')}" alt=""><span class="gi-views">${ICON.views}${fmtCount(v.views || 0)}</span></button>`).join('')}</div>`
        : `<div class="hint">مفيش فيديوهات بالكلمة دي</div>`;
    } else if (S.searchTab === 'users') {
      wrap.innerHTML = res.users.length ? res.users.map(u => `
        <div class="user-row" data-open-user="${u.id}">
          ${avatarHTML(u)}
          <div class="ur-main"><div class="ur-name">${esc(u.displayName)}</div><div class="ur-sub">@${esc(u.username)} · ${fmtCount(st().follows.followers(u.id))} متابع</div></div>
          <span style="color:#6d6d7a">${ICON.chevron}</span>
        </div>`).join('') : `<div class="hint">مفيش حسابات بالاسم ده</div>`;
    } else {
      wrap.innerHTML = res.tags.length ? res.tags.map(t => `
        <div class="tag-row" data-open-tag="${esc(t.tag)}">
          <div class="tag-ic">#</div>
          <div class="ur-main"><div class="ur-name">#${esc(t.tag)}</div><div class="ur-sub">${t.count} فيديو</div></div>
          <span style="color:#6d6d7a">${ICON.chevron}</span>
        </div>`).join('') : `<div class="hint">مفيش هاشتاجات</div>`;
    }
    wrap.querySelectorAll('[data-open-video]').forEach(el => el.addEventListener('click', () => {
      const list = res.videos;
      ctx.fns.openFeedWith(list, list.findIndex(v => v.id === el.dataset.openVideo), 'search');
    }));
    wrap.querySelectorAll('[data-open-user]').forEach(el => el.addEventListener('click', () => ctx.fns.openProfile(el.dataset.openUser)));
    wrap.querySelectorAll('[data-open-tag]').forEach(el => el.addEventListener('click', () => ctx.fns.openTag(el.dataset.openTag)));
  };
  input.oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(paint, 120); };
  $$('#search-tabs .search-tab').forEach(b => b.onclick = () => {
    S.searchTab = b.dataset.stab;
    $$('#search-tabs .search-tab').forEach(x => x.classList.toggle('active', x === b));
    paint();
  });
  paint();
  setTimeout(() => input.focus(), 120);
}

/* ---------------------------------------------------------------------- tag */
export function renderTag(tag) {
  const store = st();
  const vids = store.videosByTag(tag);
  $('#tag-title').textContent = '#' + tag;
  const body = $('#tag-body');
  body.innerHTML = `
    <div class="tag-head"><h2>#${esc(tag)}</h2><p>${vids.length} فيديو · ${fmtCount(vids.reduce((n, v) => n + (v.views || 0), 0))} مشاهدة</p></div>
    ${vids.length ? `<div class="grid">${vids.map(v => `
      <button class="grid-item" data-open-video="${v.id}"><img src="${esc(v.poster || '')}" alt=""><span class="gi-views">${ICON.views}${fmtCount(v.views || 0)}</span></button>`).join('')}</div>`
      : '<div class="grid-empty">مفيش فيديوهات بالهاشتاج ده</div>'}`;
  body.querySelectorAll('[data-open-video]').forEach(el => el.addEventListener('click', () => {
    ctx.fns.openFeedWith(vids, vids.findIndex(v => v.id === el.dataset.openVideo), 'tag');
  }));
}

/* -------------------------------------------------------------- notifications */
export function renderNotify() {
  const store = st();
  const list = store.notifs.list();
  const body = $('#notify-body');
  if (!list.length) {
    body.innerHTML = `<div class="hint">مفيش إشعارات لسه.<br><br>لما حد يعمل لايك أو تعليق على فيديو ليك، أو يتابعك، هتلاقي الإشعار هنا.<br><span style="font-size:12px;opacity:.7">في وضع الجهاز المحلي الإشعارات بتيجي من الحسابات التانية على نفس الجهاز.</span></div>`;
    return;
  }
  body.innerHTML = list.map(n => {
    const actor = store.users.get(n.actorId) || { username: '؟', color: '#333' };
    const v = n.videoId ? store.videos.get(n.videoId) : null;
    const text = n.type === 'like' ? 'عمل لايك على الفيديو بتاعك'
      : n.type === 'comment' ? 'علّق على الفيديو بتاعك'
        : n.type === 'reply' ? 'رد على تعليقك'
          : 'بدأ يتابعك';
    return `<div class="nrow ${n.read ? '' : 'unread'}" ${n.videoId ? `data-open-video="${n.videoId}"` : `data-open-user="${n.actorId}"`}>
      ${avatarHTML(actor)}
      <div class="nmain"><b>@${esc(actor.username)}</b> ${text}<div class="ntime">${timeAgo(n.createdAt)}</div></div>
      ${v ? `<img class="nthumb" src="${esc(v.poster || '')}" alt="">` : ''}
    </div>`;
  }).join('');
  body.querySelectorAll('[data-open-video]').forEach(el => el.addEventListener('click', () => {
    const v = store.videos.get(el.dataset.openVideo);
    if (v) ctx.fns.openFeedWith([v], 0, 'notify');
  }));
  body.querySelectorAll('[data-open-user]').forEach(el => el.addEventListener('click', () => ctx.fns.openProfile(el.dataset.openUser)));
  store.notifs.markRead().then(() => ctx.fns.updateNotifBadge());
}

/* -------------------------------------------------------------------- saved */
export function renderSaved() {
  const store = st();
  const vids = store.saves.list().map(id => store.videos.get(id)).filter(Boolean);
  const body = $('#saved-body');
  body.innerHTML = vids.length
    ? `<div class="grid">${vids.map(v => `
        <button class="grid-item" data-open-video="${v.id}"><img src="${esc(v.poster || '')}" alt=""><span class="gi-views">${ICON.views}${fmtCount(v.views || 0)}</span></button>`).join('')}</div>`
    : `<div class="hint">مفيش فيديوهات محفوظة.<br>دوس على أيقونة الحفظ في أي فيديو وهتلاقيه هنا.</div>`;
  body.querySelectorAll('[data-open-video]').forEach(el => el.addEventListener('click', () => {
    ctx.fns.openFeedWith(vids, vids.findIndex(v => v.id === el.dataset.openVideo), 'saved');
  }));
}

/* ----------------------------------------------------------------------- me */
export function renderMe() {
  const store = st();
  const user = me();
  const body = $('#me-body');
  const srv = (window.FLIZZO && (window.FLIZZO.supabaseUrl || window.FLIZZO.apiBase)) || '';
  const mode = store.mode === 'shared'
    ? `مشترك — ${esc(String(srv).replace(/^https?:\/\//, ''))}`
    : 'محلي — البيانات على الجهاز ده بس';
  body.innerHTML = `
    <div class="me-card">
      ${avatarHTML(user)}
      <div style="flex:1"><div class="mname">${esc(user.displayName)}</div><div class="musub">@${esc(user.username)}</div></div>
      <button class="btn dark" id="me-edit">تعديل</button>
    </div>
    <div class="me-list">
      <button class="me-item" id="me-accounts"><div class="mi-t">تبديل الحساب<div class="mi-s">${store.mode === 'shared' ? 'تسجيل دخول / إنشاء حساب' : 'حسابات محفوظة على الجهاز'}</div></div><span class="chev">${ICON.chevron}</span></button>
      <button class="me-item" id="me-mode"><div class="mi-t">وضع البيانات<div class="mi-s">${mode}</div></div><span class="chev">${ICON.chevron}</span></button>
      <button class="me-item" id="me-msgs"><div class="mi-t">الرسائل<div class="mi-s">محادثاتك 1:1</div></div><span class="chev">${ICON.chevron}</span></button>
      <div id="me-admin-wrap"></div>
      <button class="me-item" id="me-analytics"><div class="mi-t">التحليلات<div class="mi-s">مشاهدات، لايكات، تعليقات، مشاركات، متوسط المشاهدة</div></div><span class="chev">${ICON.chevron}</span></button>
      <button class="me-item" id="me-licences"><div class="mi-t">تراخيص الفيديوهات<div class="mi-s">الفيديوهات التجريبية كلها مفتوحة المصدر</div></div><span class="chev">${ICON.chevron}</span></button>
      <button class="me-item" id="me-about"><div class="mi-t">عن Flizzo<div class="mi-s">الإصدار ${esc(window.FLIZZO.version)}</div></div><span class="chev">${ICON.chevron}</span></button>
    </div>
    <div class="me-foot">Flizzo · تطبيق فيديوهات قصيرة<br>البيانات في الوضع المحلي محفوظة على الجهاز ومش بتتمسح لما تقفل التطبيق.</div>`;

  $('#me-edit').addEventListener('click', () => renderAuth('edit'));
  $('#me-accounts').addEventListener('click', () => renderAuth('accounts'));
  $('#me-analytics').addEventListener('click', () => { openSheet('sheet-analytics'); renderAnalytics(); });
  $('#me-msgs').addEventListener('click', () => openMessages());
  (async () => {
    try {
      if (!(await st().reports.isAdmin())) return;
      let rows = [];
      try { rows = await st().reports.list(); } catch (e) { rows = []; }
      const n = rows.filter(r => !r.handled).length;
      const wrap = $('#me-admin-wrap');
      if (!wrap) return;
      wrap.innerHTML = `<button class="me-item" id="me-reports"><div class="mi-t">البلاغات${n ? ` <span class="adm-count">${n}</span>` : ''}<div class="mi-s">بلاغات المستخدمين — للإدارة بس</div></div><span class="chev">${ICON.chevron}</span></button>`;
      $('#me-reports').addEventListener('click', () => openAdminReports());
    } catch (e) { }
  })();
  $('#me-mode').addEventListener('click', () => {
    toast(store.mode === 'shared'
      ? 'متصل بسيرفر مشترك: نفس الحساب والفيديوهات على كل الأجهزة'
      : 'وضع محلي: البيانات على الجهاز ده. لتشغيل الوضع المشترك، لازم سيرفر Flizzo وضبط apiBase.', 5000);
  });
  $('#me-licences').addEventListener('click', () => {
    $('#auth-title').textContent = 'تراخيص الفيديوهات';
    $('#auth-body').innerHTML = `<div style="padding:14px 16px 26px">
      <p style="color:#9a9aa8;font-size:12.5px;margin:0 0 14px">كل الفيديوهات التجريبية أفلام مفتوحة المصدر من Blender Foundation، ومستخدمة هنا بالترخيص اللي جنب كل فيلم. المصدر: Wikimedia Commons.</p>
      ${LICENCES.map(l => `<div class="why-row" style="flex-direction:column;align-items:flex-start;gap:4px">
        <b>${esc(l.title)}</b>
        <span class="wv">${esc(l.author)} · ${esc(l.licence)}</span>
        <a href="${esc(l.url)}" target="_blank" rel="noopener" style="font-size:12px">المصدر والترخيص</a>
      </div>`).join('')}
    </div>`;
    openSheet('sheet-auth');
  });
  $('#me-about').addEventListener('click', () => {
    $('#auth-title').textContent = 'عن Flizzo';
    $('#auth-body').innerHTML = `<div style="padding:16px;color:#dcdce4;font-size:13.5px;line-height:1.8">
      <p>Flizzo تطبيق فيديوهات قصيرة: تغذية رأسية، لايكات، تعليقات، متابعة، رفع فيديو، بحث وهاشتاجات.</p>
      <p>ترتيب "لك" معادلة واضحة بتستخدم اللي بتعمله فعلاً في التطبيق (وقت المشاهدة، الإكمال، لايك، تعليق، حفظ، متابعة، الهاشتاجات، الحداثة). مفيش ذكاء اصطناعي مزعوم — تقدر تشوف التفاصيل من زرار "ليه؟" على أي فيديو.</p>
      <p>وضع البيانات الحالي: <b>${st().mode === 'shared' ? 'مشترك (سيرفر)' : 'محلي (على الجهاز)'}</b>.</p>
      <p style="color:#9a9aa8;font-size:12px">الإصدار ${esc(window.FLIZZO.version)}</p>
    </div>`;
    openSheet('sheet-auth');
  });
}

/* ------------------------------------------------------------------- upload */
let uploadState = { file: null, url: null, duration: 0, posters: [], cover: 0 };

export function renderUpload() {
  const body = $('#upload-body');
  uploadState = { file: null, url: null, duration: 0, posters: [], cover: 0 };
  body.innerHTML = `
    <div class="upload-pick">
      <div class="up-ic">${ICON.upload}</div>
      <h3 style="margin:0">اختار فيديو من الموبايل</h3>
      <p>MP4 أو WebM أو MOV — هيترفع ويتنشر على حسابك @${esc(me().username)}</p>
      <button class="btn" id="pick-video">اختار فيديو</button>
      <input type="file" id="video-file" accept="video/*" class="hidden">
    </div>`;
  $('#pick-video').addEventListener('click', () => $('#video-file').click());
  $('#video-file').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) startEdit(f);
  });
}

/* ---------------- محرر: كل التعديلات بتتحوّل لملف واحد حقيقي ---------------- */
function startEdit(file) {
  const body = $('#upload-body');
  if (uploadState.url) URL.revokeObjectURL(uploadState.url);
  const url = URL.createObjectURL(file);
  const pending = takePendingSound();
  uploadState = { file, url, duration: 0, posters: [], cover: 0, blob: null, sound: pending || null, edits: null };

  const sounds = soundsOf(st());
  body.innerHTML = `
    <div class="up-form">
      <div class="up-field">
        <label>الصوت</label>
        <select id="ed-sound-pick" class="ed-select">
          <option value="">الصوت الأصلي للفيديو</option>
          ${sounds.map(s => `<option value="${esc(s.id)}" ${pending && pending.id === s.id ? 'selected' : ''}>${esc(s.title)} — ${s.count} فيديو</option>`).join('')}
        </select>
      </div>
      <div id="ed-root"></div>
      <button class="btn ghost" id="up-cancel">اختار فيديو تاني</button>
    </div>`;
  $('#up-cancel').addEventListener('click', renderUpload);
  $('#ed-sound-pick').addEventListener('change', (e) => {
    const sid = e.target.value;
    uploadState.sound = sid ? soundsOf(st()).find(s => s.id === sid) : null;
    mountEditor();
  });
  mountEditor();
}

function mountEditor() {
  const root = $('#ed-root');
  root.innerHTML = '';
  const snd = uploadState.sound;
  const sound = snd ? { ...snd, audioUrl: st().url(st().videos.get(snd.videoId)) } : null;
  const ed = new Editor({
    videoUrl: uploadState.url,
    duration: uploadState.duration || 0,
    sound,
    onDone: (res) => toCaption(res)
  });
  ed.mount(root);
  uploadState.editor = ed;
}

export function startCompose(mode, video) {
  openCompose(mode, video, (res) => { openSheet('sheet-upload'); toCaption(res); });
}

async function posterFromBlob(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const v = document.createElement('video');
    v.src = url; v.muted = true; v.playsInline = true; v.preload = 'auto';
    let done = false;
    const finish = (val) => { if (done) return; done = true; URL.revokeObjectURL(url); resolve(val); };
    v.onloadeddata = () => { try { v.currentTime = 0.05; } catch (e) { finish(''); } };
    v.onseeked = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 360; c.height = 640;
        const c2 = c.getContext('2d');
        const vw = v.videoWidth || 360, vh = v.videoHeight || 640;
        const sc = Math.max(c.width / vw, c.height / vh);
        c2.fillStyle = '#000'; c2.fillRect(0, 0, c.width, c.height);
        c2.drawImage(v, (c.width - vw * sc) / 2, (c.height - vh * sc) / 2, vw * sc, vh * sc);
        finish(c.toDataURL('image/jpeg', 0.75));
      } catch (e) { finish(''); }
    };
    v.onerror = () => finish('');
    setTimeout(() => finish(''), 8000);
  });
}

async function toCaption(res) {
  uploadState.blob = res.blob;
  uploadState.edits = res.state;
  uploadState.duration = res.duration;
  const poster = await posterFromBlob(res.blob);
  uploadState.posters = poster ? [poster] : res.posters;
  uploadState.cover = 0;
  const body = $('#upload-body');
  const outUrl = URL.createObjectURL(res.blob);
  body.innerHTML = `
    <div class="up-form">
      <div class="up-preview"><video src="${outUrl}" controls playsinline></video></div>
      <div class="up-note">الملف النهائي جاهز: ${(res.blob.size / 1048576).toFixed(1)} ميجا · ${res.duration.toFixed(1)} ثانية${uploadState.sound ? ' · الصوت: ' + esc(uploadState.sound.title) : ''}</div>
      <div class="up-field">
        <label>الكابشن (اكتب #هاشتاجات)</label>
        <textarea id="up-caption" placeholder="اكتب حاجة عن الفيديو... #هاشتاج"></textarea>
      </div>
      <div class="up-status" id="up-status"></div>
      <div class="progress-line hidden" id="up-progress"><i></i></div>
      <button class="btn" id="up-publish">نشر الفيديو</button>
      <button class="btn ghost" id="up-back">رجوع للتعديل</button>
    </div>`;
  $('#up-publish').addEventListener('click', publish);
  $('#up-back').addEventListener('click', () => (uploadState.file ? startEdit(uploadState.file) : renderUpload()));
}

function startPreview(file) {
  const body = $('#upload-body');
  if (uploadState.url) URL.revokeObjectURL(uploadState.url);
  const url = URL.createObjectURL(file);
  uploadState = { file, url, duration: 0, posters: [], cover: 0 };
  body.innerHTML = `
    <div class="up-form">
      <div class="up-preview"><video src="${url}" id="up-video" playsinline muted></video></div>
      <div class="up-field">
        <label>غلاف الفيديو</label>
        <div class="cover-strip" id="cover-strip"><span style="color:#9a9aa8;font-size:12px">بيجهّز الغلاف...</span></div>
      </div>
      <div class="up-field">
        <label>الكابشن (اكتب #هاشتاجات)</label>
        <textarea id="up-caption" placeholder="اكتب حاجة عن الفيديو... #هاشتاج"></textarea>
      </div>
      <div class="up-status" id="up-status"></div>
      <div class="progress-line hidden" id="up-progress"><i></i></div>
      <button class="btn" id="up-publish" disabled>نشر الفيديو</button>
      <button class="btn ghost" id="up-cancel">اختار فيديو تاني</button>
    </div>`;

  const video = $('#up-video');
  video.addEventListener('loadedmetadata', () => {
    uploadState.duration = video.duration || 0;
    grabPosters(video, uploadState.duration);
  });
  $('#up-cancel').addEventListener('click', renderUpload);
  $('#up-caption').addEventListener('input', (e) => {
    $('#up-publish').disabled = !e.target.value.trim() && !uploadState.posters.length;
  });
  $('#up-publish').addEventListener('click', publish);
}

function grabPosters(video, duration) {
  const strip = $('#cover-strip');
  const canvas = document.createElement('canvas');
  canvas.width = 360; canvas.height = 640;
  const ctx2 = canvas.getContext('2d');
  const times = [0, 0.25, 0.5, 0.75, 0.95].map(p => Math.max(0, Math.min(duration - 0.1, duration * p)));
  const posters = [];
  let i = 0;
  const seekNext = () => {
    if (i >= times.length) {
      uploadState.posters = posters;
      strip.innerHTML = posters.map((p, idx) => `<button class="cover-thumb ${idx === 0 ? 'sel' : ''}" data-cover="${idx}"><img src="${p}" alt=""></button>`).join('');
      strip.querySelectorAll('[data-cover]').forEach(b => b.addEventListener('click', () => {
        uploadState.cover = Number(b.dataset.cover);
        strip.querySelectorAll('.cover-thumb').forEach(x => x.classList.toggle('sel', x === b));
      }));
      $('#up-publish').disabled = false;
      return;
    }
    video.currentTime = times[i];
    video.onseeked = () => {
      const vw = video.videoWidth, vh = video.videoHeight;
      const scale = Math.max(canvas.width / vw, canvas.height / vh);
      const dw = vw * scale, dh = vh * scale;
      ctx2.fillStyle = '#000';
      ctx2.fillRect(0, 0, canvas.width, canvas.height);
      ctx2.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      posters.push(canvas.toDataURL('image/jpeg', 0.72));
      i++; seekNext();
    };
  };
  seekNext();
}

async function publish() {
  const caption = $('#up-caption').value.trim();
  const btn = $('#up-publish');
  const status = $('#up-status');
  const prog = $('#up-progress');
  if (!uploadState.blob && !uploadState.file) return;
  btn.disabled = true;
  status.textContent = 'بيرفع...';
  status.classList.remove('err');
  prog.classList.remove('hidden');
  prog.firstChild.style.width = '35%';
  try {
    const tags = (caption.match(/#([\p{L}\p{N}_]+)/gu) || []).map(t => t.slice(1).toLowerCase());
    await st().videos.create({
      userId: me().id,
      blob: uploadState.blob || uploadState.file,
      caption,
      tags,
      duration: uploadState.duration,
      poster: uploadState.posters[uploadState.cover] || uploadState.posters[0] || '',
      coverTime: uploadState.duration * [0, .25, .5, .75, .95][uploadState.cover],
      licence: null,
      sound: uploadState.sound ? uploadState.sound.title : 'الصوت الأصلي',
      soundId: uploadState.sound ? uploadState.sound.id : null,
      edits: uploadState.edits,
      mime: uploadState.blob ? 'video/webm' : (uploadState.file.type || '')
    });
    prog.firstChild.style.width = '100%';
    status.textContent = 'اتنشر ✔';
    toast('الفيديو اتنشر');
    closeSheet('sheet-upload');
    S.tab = 'foryou'; S.feedOrigin = 'feed';
    $$('.feed-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === 'foryou'));
    ctx.fns.renderFeed();
    ctx.fns.show('feed');
  } catch (e) {
    status.textContent = 'فشل النشر: ' + e.message;
    status.classList.add('err');
    btn.disabled = false;
  }
}

/* --------------------------------------------------------------------- auth */
export function renderAuth(mode = 'accounts') {
  const store = st();
  const body = $('#auth-body');
  const title = $('#auth-title');

  const accountList = () => {
    const users = store.users.list();
    return `<div class="me-list" style="margin:12px 0 0">
      ${users.map(u => `<button class="acc-row ${u.id === me().id ? 'cur' : ''}" data-acc="${u.id}">
        ${avatarHTML(u)}
        <div class="ar-main"><div class="ar-n">${esc(u.displayName)}</div><div class="ar-s">@${esc(u.username)}</div></div>
        ${u.id === me().id ? '<span style="color:#ff2d55;font-size:12px">الحالي</span>' : '<span class="chev">' + ICON.chevron + '</span>'}
      </button>`).join('')}
    </div>`;
  };

  if (store.mode === 'shared') {
    title.textContent = 'الحساب';
    const linked = store.email || '';
    body.innerHTML = `
      <div class="auth-form">
        <p style="font-size:13px;color:#9a9aa8;margin:0 0 10px">انت داخل كضيف. الحساب ده شغال على طول، بس مربوط بالجهاز. لو عايز نفس الحساب على الموبايل واللابتوب، اربطه بإيميل وكلمة سر — فيديوهاتك ولايكاتك هتفضل معاك.</p>
        ${linked ? `<div class="up-note">الإيميل المرتبط: ${esc(linked)}</div>` : ''}
        <h3>${linked ? 'تغيير كلمة السر' : 'إنشاء حساب (بإيميلك وكلمة سر تختارها)'}</h3>
        ${linked ? '' : '<input id="a-email" type="email" placeholder="الإيميل" autocomplete="email">'}
        <input id="a-pass2" type="password" placeholder="كلمة سر (6 حروف على الأقل)" autocomplete="new-password">
        <div class="auth-err" id="a-err"></div>
        <button class="btn" id="a-link">${linked ? 'احفظ كلمة السر' : 'إنشاء الحساب'}</button>
        <h3 style="margin-top:16px">عندك حساب على جهاز تاني؟</h3>
        <input id="a-email2" type="email" placeholder="الإيميل" autocomplete="email">
        <input id="a-pass3" type="password" placeholder="كلمة السر" autocomplete="current-password">
        <button class="btn dark" id="a-login">تسجيل الدخول</button>
      </div>`;
    const err = (e) => { $('#a-err').textContent = e.message || String(e); };
    $('#a-link').addEventListener('click', async () => {
      const pass = $('#a-pass2').value;
      try {
        if (store.email) {
          await store.changePassword(pass);
          toast('كلمة السر اتغيرت');
        } else {
          const email = $('#a-email').value.trim();
          const r = await store.linkEmail(email, pass);
          toast(r.email_change_sent_at || r.confirmation_sent_at || r.new_email ? 'بعتنالك إيميل تأكيد على ' + (r.new_email || email) + ' — افتحه واضغط اللينك' : 'تم الربط');
        }
      } catch (e) { err(e); }
    });
    $('#a-login').addEventListener('click', async () => {
      try {
        await store.loginEmail($('#a-email2').value.trim(), $('#a-pass3').value);
        ctx.me = store.me; toast('أهلاً بيك'); closeSheet('sheet-auth'); refreshAll();
      } catch (e) { err(e); }
    });
    openSheet('sheet-auth');
    return;
  }

  /* local mode */
  if (mode === 'edit') {
    const u = me();
    title.textContent = 'تعديل الملف';
    body.innerHTML = `<div class="auth-form">
      <label style="font-size:12.5px;color:#9a9aa8">الاسم الظاهر</label>
      <input id="e-name" value="${esc(u.displayName || '')}">
      <label style="font-size:12.5px;color:#9a9aa8">اسم المستخدم</label>
      <input id="e-user" value="${esc(u.username || '')}">
      <label style="font-size:12.5px;color:#9a9aa8">نبذة</label>
      <textarea id="e-bio" style="min-height:70px">${esc(u.bio || '')}</textarea>
      <label style="font-size:12.5px;color:#9a9aa8">إيموجي الأفاتار</label>
      <input id="e-emoji" value="${esc(u.emoji || '🙂')}" maxlength="2" style="width:70px;text-align:center">
      <div class="auth-err" id="e-err"></div>
      <button class="btn" id="e-save">حفظ</button>
    </div>`;
    $('#e-save').addEventListener('click', async () => {
      const newName = $('#e-user').value.trim().replace(/^@/, '');
      const clash = store.users.list().find(x => x.id !== u.id && x.username.toLowerCase() === newName.toLowerCase());
      if (!newName || clash) { $('#e-err').textContent = clash ? 'الاسم ده مستخدم' : 'اكتب اسم مستخدم'; return; }
      await store.users.update(u.id, {
        displayName: $('#e-name').value.trim() || newName,
        username: newName,
        bio: $('#e-bio').value.trim(),
        emoji: $('#e-emoji').value.trim() || '🙂'
      });
      ctx.me = store.users.get(u.id);
      closeSheet('sheet-auth');
      toast('اتحفظ');
      refreshAll();
    });
    openSheet('sheet-auth');
    return;
  }

  title.textContent = 'الحسابات';
  body.innerHTML = `
    <div style="padding:12px 16px 0;color:#9a9aa8;font-size:12.5px">الحسابات دي محفوظة على الجهاز ده. بتقدر تبدّل بينهم وتشوف الإشعارات واللايكات من كل حساب.</div>
    ${accountList()}
    <div class="auth-form">
      <h3>حساب جديد</h3>
      <input id="n-user" placeholder="اسم المستخدم (بالإنجليزي أحسن)">
      <input id="n-name" placeholder="الاسم الظاهر">
      <input id="n-bio" placeholder="نبذة قصيرة (اختياري)">
      <div class="auth-err" id="n-err"></div>
      <button class="btn" id="n-create">إنشاء الحساب</button>
    </div>`;
  body.querySelectorAll('[data-acc]').forEach(el => el.addEventListener('click', async () => {
    const u = store.users.get(el.dataset.acc);
    await store.setMe(u);
    ctx.me = u;
    closeSheet('sheet-auth');
    toast('دخلت كـ @' + u.username);
    refreshAll();
  }));
  $('#n-create').addEventListener('click', async () => {
    try {
      const u = await store.users.create({
        username: $('#n-user').value.trim(),
        displayName: $('#n-name').value.trim() || $('#n-user').value.trim(),
        bio: $('#n-bio').value.trim()
      });
      await store.setMe(u);
      ctx.me = u;
      closeSheet('sheet-auth');
      toast('أهلاً @' + u.username);
      refreshAll();
    } catch (e) { $('#n-err').textContent = e.message; }
  });
  openSheet('sheet-auth');
}

function refreshAll() {
  ctx.fns.updateNotifBadge();
  ctx.fns.renderFeed();
  if (S.viewingUserId) renderProfile(S.viewingUserId);
}

export function init() { /* reserved */ }

/* --------------------------------------------------------------- analytics */
export function renderAnalytics() {
  const store = st();
  const user = me();
  const body = $('#analytics-body');
  if (!body) return;
  const closeBtn = $('#analytics-close');
  if (closeBtn && !closeBtn.dataset.wired) { closeBtn.dataset.wired = '1'; closeBtn.addEventListener('click', () => closeSheet('sheet-analytics')); }

  const mine = store.videos.byUser(user.id);
  const num = (x) => { const n = Number(x); return isFinite(n) ? n : 0; };
  const stat = (v) => {
    const s = v.stats;
    if (s) return {
      views: num(s.views), likes: num(s.likes), comments: num(s.comments), shares: num(s.shares),
      avgWatchMs: num(s.avg_watch_ms), completion: num(s.completion)
    };
    const loc = videoStats(store, v.id);
    return { views: loc.views, likes: loc.likes, comments: loc.comments, shares: loc.shares, avgWatchMs: loc.avgWatchMs, completion: loc.completion };
  };
  const rows = mine.map(v => ({ v, s: stat(v) }));
  const tot = rows.reduce((a, r) => ({
    views: a.views + r.s.views, likes: a.likes + r.s.likes, comments: a.comments + r.s.comments, shares: a.shares + r.s.shares,
    watch: a.watch + r.s.avgWatchMs * r.s.views, weight: a.weight + r.s.views, comp: a.comp + r.s.completion * r.s.views
  }), { views: 0, likes: 0, comments: 0, shares: 0, watch: 0, weight: 0, comp: 0 });
  const avgWatch = tot.weight ? tot.watch / tot.weight : 0;
  const completion = tot.weight ? tot.comp / tot.weight : 0;
  const mmss = (ms) => { const s = Math.round((ms || 0) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  body.innerHTML = `
    <div class="an-tot">
      <div class="an-cell"><b>${fmtCount(tot.views)}</b><span>مشاهدة</span></div>
      <div class="an-cell"><b>${fmtCount(tot.likes)}</b><span>لايك</span></div>
      <div class="an-cell"><b>${fmtCount(tot.comments)}</b><span>تعليق</span></div>
      <div class="an-cell"><b>${fmtCount(tot.shares)}</b><span>مشاركة</span></div>
      <div class="an-cell"><b>${mmss(avgWatch)}</b><span>متوسط المشاهدة</span></div>
      <div class="an-cell"><b>${Math.round(completion * 100)}%</b><span>نسبة الإكمال</span></div>
    </div>
    <div class="an-note">الأرقام دي من أحداث حقيقية (مشاهدات ووقت مشاهدة ومشاركات) متسجلة على السيرفر — مفيش أرقام مزوّقة.</div>
    <div class="an-list">
      ${rows.length ? rows.map(({ v, s }) => `
        <div class="an-row">
          <img src="${esc(v.poster || '')}" alt="">
          <div class="an-main">
            <div class="an-cap">${esc((v.caption || 'بدون كابشن').slice(0, 70))}</div>
            <div class="an-grid">
              <span>${fmtCount(s.views)} مشاهدة</span>
              <span>${fmtCount(s.likes)} لايك</span>
              <span>${fmtCount(s.comments)} تعليق</span>
              <span>${fmtCount(s.shares)} مشاركة</span>
              <span>${mmss(s.avgWatchMs)} متوسط</span>
              <span>${Math.round(s.completion * 100)}% إكمال</span>
            </div>
          </div>
        </div>`).join('') : '<p class="muted" style="padding:16px">لسه مفيش فيديوهات على حسابك — انشر فيديو والأرقام هتظهر هنا.</p>'}
    </div>`;
}
