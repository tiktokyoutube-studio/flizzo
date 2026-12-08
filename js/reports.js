// reports.js — البلاغات: بلاغ عن فيديو/تعليق/مستخدم/رسالة + لوحة البلاغات (للأدمن بس)
import { $, esc, timeAgo, openSheet, closeSheet, toast, ICON } from './ui.js';
import { ctx } from './ctx.js';

const st = () => ctx.store;

const REASONS = ['محتوى غير مناسب', 'عنف أو إيذاء', 'حقوق نشر', 'سبام أو احتيال', 'تنمّر أو كراهية', 'سبب تاني'];
const TYPE_AR = { video: 'فيديو', comment: 'تعليق', user: 'مستخدم', message: 'رسالة' };

let target = null;
const sent = new Set();

export function openReport(type, id, label = '') {
  target = { type, id, label };
  if (sent.has(type + ':' + id)) { toast('بلّغت عن الحاجة دي قبل كده'); return; }
  $('#report-title').textContent = 'بلاغ عن ' + (TYPE_AR[type] || 'محتوى');
  const body = $('#report-body');
  body.innerHTML = `
    <div class="rep-target">${esc(label || ('رقم ' + String(id).slice(0, 8)))}</div>
    <div class="rep-chips">${REASONS.map((r, i) => `<button type="button" class="rep-chip" data-r="${i}">${esc(r)}</button>`).join('')}</div>
    <textarea id="report-note" class="rep-note" rows="2" placeholder="تفاصيل إضافية (اختياري)"></textarea>
    <button type="button" class="btn primary wide" id="report-send">إرسال البلاغ</button>
    <p class="rep-fine">البلاغ بيوصل للإدارة بس. صاحب المحتوى مش بيشوف مين بلّغ.</p>`;
  let picked = '';
  body.querySelectorAll('.rep-chip').forEach(b => b.addEventListener('click', () => {
    body.querySelectorAll('.rep-chip').forEach(x => x.classList.toggle('on', x === b));
    picked = REASONS[+b.dataset.r];
  }));
  $('#report-send').addEventListener('click', async () => {
    const note = $('#report-note').value.trim();
    const reason = [picked, note].filter(Boolean).join(' — ') || 'بلاغ';
    const btn = $('#report-send');
    btn.disabled = true;
    try {
      await st().reports.send(target.type, target.id, reason);
      sent.add(target.type + ':' + target.id);
      toast('البلاغ وصل. شكراً.');
      closeSheet('sheet-report');
    } catch (e) {
      toast(e.message || 'البلاغ مش راح، جرّب تاني');
      btn.disabled = false;
    }
  });
  openSheet('sheet-report');
}

let adminFilter = 'new';

export async function openAdminReports() {
  openSheet('sheet-admin');
  const body = $('#admin-body');
  body.innerHTML = `<div class="loading"><div class="spinner"></div><span>بيحمّل البلاغات...</span></div>`;
  let rows = [];
  try {
    rows = (await st().reports.list()) || [];
  } catch (e) {
    body.innerHTML = `<div class="hint">مش قادر أقرا البلاغات: ${esc(e.message || '')}</div>`;
    return;
  }
  const unhandled = rows.filter(r => !r.handled).length;
  $('#admin-sub').textContent = rows.length ? `${unhandled} جديد من ${rows.length} بلاغ` : 'مفيش بلاغات';
  const shown = adminFilter === 'new' ? rows.filter(r => !r.handled) : rows;
  body.innerHTML = `
    <div class="adm-tabs">
      <button class="adm-tab ${adminFilter === 'new' ? 'on' : ''}" data-f="new">جديد (${unhandled})</button>
      <button class="adm-tab ${adminFilter === 'all' ? 'on' : ''}" data-f="all">الكل (${rows.length})</button>
    </div>
    ${shown.length ? shown.map(r => `
      <div class="adm-row" data-id="${esc(r.id)}">
        <div class="adm-top">
          <span class="adm-badge">${esc(TYPE_AR[r.target_type] || r.target_type)}</span>
          <span class="adm-rep">@${esc(r.reporter || '؟')}</span>
          <span class="adm-time">${timeAgo(new Date(r.created_at).getTime())}</span>
        </div>
        <div class="adm-reason">${esc(r.reason || 'بدون سبب')}</div>
        <div class="adm-foot">
          <span class="adm-target">${esc(String(r.target_id).slice(0, 8))}</span>
          ${r.handled ? '<span class="adm-done">تم التعامل</span>' : `<button class="btn dark" data-handle="${esc(r.id)}">تم</button>`}
        </div>
      </div>`).join('') : `<div class="hint">${adminFilter === 'new' ? 'مفيش بلاغات جديدة. كل حاجة اتعاملت معاها.' : 'مفيش بلاغات لسه.'}</div>`}`;
  body.querySelectorAll('.adm-tab').forEach(b => b.addEventListener('click', () => { adminFilter = b.dataset.f; openAdminReports(); }));
  body.querySelectorAll('[data-handle]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try { await st().reports.setHandled(b.dataset.handle, true); toast('اتعلّم كـ تم'); openAdminReports(); }
    catch (e) { toast(e.message || 'مش راح'); b.disabled = false; }
  }));
}
