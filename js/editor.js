// editor.js — محرر الفيديو الحقيقي: كل التعديلات بتتطبع في ملف واحد ناتج عبر canvas + MediaRecorder
import { $, $$, h, esc, toast, fmtCount, avatarHTML, ICON } from './ui.js';
import { ctx } from './ctx.js';

const W = 720, H = 1280;

export const FILTERS = [
  { id: 'none', label: 'بدون', css: 'none' },
  { id: 'warm', label: 'دافي', css: 'saturate(1.25) sepia(0.18) contrast(1.05)' },
  { id: 'cool', label: 'بارد', css: 'saturate(1.1) hue-rotate(-12deg) brightness(1.05)' },
  { id: 'gray', label: 'أبيض وأسود', css: 'grayscale(1) contrast(1.1)' },
  { id: 'vivid', label: 'حاد', css: 'saturate(1.5) contrast(1.15)' },
  { id: 'soft', label: 'هادي', css: 'saturate(0.85) brightness(1.08) contrast(0.95)' }
];

export const STICKERS = ['😂', '🔥', '❤️', '😮', '🎬', '✨', '👏', '😭'];
const POSITIONS = [
  { id: 'top', label: 'فوق' }, { id: 'middle', label: 'وسط' }, { id: 'bottom', label: 'تحت' }
];

export function drawFrame(ctx2d, video, st) {
  ctx2d.save();
  ctx2d.fillStyle = '#000';
  ctx2d.fillRect(0, 0, W, H);
  const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
  const scale = Math.max(W / vw, H / vh);
  const dw = vw * scale, dh = vh * scale;
  const f = FILTERS.find(x => x.id === st.filter) || FILTERS[0];
  if (f.css !== 'none') ctx2d.filter = f.css;
  // خلفية مموّهة + الفيديو في النص (نفس شكل التغذية)
  ctx2d.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx2d.filter = 'none';

  if (st.text) {
    const size = st.textSize || 46;
    ctx2d.font = `700 ${size}px "Segoe UI", system-ui, "Noto Sans Arabic", Tahoma, sans-serif`;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    const y = st.textPos === 'top' ? H * 0.18 : st.textPos === 'middle' ? H * 0.5 : H * 0.82;
    const maxW = W * 0.86;
    const words = st.text.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx2d.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    lines.forEach((ln, i) => {
      const yy = y + (i - (lines.length - 1) / 2) * (size * 1.25);
      ctx2d.lineWidth = Math.max(4, size / 9);
      ctx2d.strokeStyle = 'rgba(0,0,0,.65)';
      ctx2d.strokeText(ln, W / 2, yy);
      ctx2d.fillStyle = st.textColor || '#fff';
      ctx2d.fillText(ln, W / 2, yy);
    });
  }

  if (st.sticker) {
    const size = 150;
    ctx2d.font = `${size}px "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    const pos = st.stickerPos || 'top';
    const x = pos === 'left' ? W * 0.22 : pos === 'right' ? W * 0.78 : W * 0.5;
    const y = pos === 'bottom' ? H * 0.72 : H * 0.3;
    ctx2d.fillText(st.sticker, x, y);
  }
  ctx2d.restore();
}

export class Editor {
  constructor({ videoUrl, duration, onDone, sound = null }) {
    this.videoUrl = videoUrl;
    this.duration = duration || 18;
    this.onDone = onDone;
    this.sound = sound;
    this.st = {
      start: 0, end: Math.min(this.duration, 15), speed: 1, filter: 'none',
      text: '', textColor: '#ffffff', textPos: 'bottom', textSize: 46,
      sticker: '', stickerPos: 'top', volume: 1, soundVolume: 0.8,
      splitAt: null, transition: 'fade'
    };
    this.rendering = false;
    this.raf = null;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `
      <div class="ed-wrap">
        <div class="ed-stage"><canvas id="ed-canvas" width="${W}" height="${H}"></canvas>
          <button class="ed-play" id="ed-play" aria-label="تشغيل/إيقاف">${ICON.play}</button>
        </div>
        <div class="ed-body">
          <div class="ed-timeline">
            <div class="ed-track" id="ed-track">
              <div class="ed-sel" id="ed-sel"></div>
              <div class="ed-split hidden" id="ed-split-mark"></div>
              <div class="ed-head" id="ed-head"></div>
            </div>
            <div class="ed-times"><span id="ed-start-lbl">0.0s</span><span id="ed-len">${(this.st.end - this.st.start).toFixed(1)}s</span><span id="ed-end-lbl">${this.st.end.toFixed(1)}s</span></div>
            <div class="ed-row">
              <label class="ed-mini">البداية <input type="range" id="ed-start" min="0" max="${this.duration}" step="0.1" value="0"></label>
              <label class="ed-mini">النهاية <input type="range" id="ed-end" min="0" max="${this.duration}" step="0.1" value="${this.st.end}"></label>
            </div>
            <div class="ed-row ed-chips">
              <button class="ed-chip" id="ed-split">قصّ لنصين ✂️</button>
              <button class="ed-chip" id="ed-unsplit">إلغاء القص</button>
              <select id="ed-transition" class="ed-select">
                <option value="fade">انتقال: تلاشي</option>
                <option value="none">انتقال: قطع</option>
              </select>
            </div>
          </div>

          <div class="ed-group"><div class="ed-label">السرعة</div>
            <div class="ed-chips" id="ed-speed">
              ${[0.5, 1, 1.5, 2].map(s => `<button class="ed-chip ${s === 1 ? 'on' : ''}" data-speed="${s}">${s}x</button>`).join('')}
            </div>
          </div>

          <div class="ed-group"><div class="ed-label">فلتر</div>
            <div class="ed-chips" id="ed-filters">
              ${FILTERS.map(f => `<button class="ed-chip ${f.id === 'none' ? 'on' : ''}" data-filter="${f.id}">${f.label}</button>`).join('')}
            </div>
          </div>

          <div class="ed-group"><div class="ed-label">نص على الفيديو</div>
            <input id="ed-text" class="ed-input" placeholder="اكتب نص يظهر على الفيديو" maxlength="80">
            <div class="ed-chips" id="ed-textpos">
              ${POSITIONS.map(p => `<button class="ed-chip ${p.id === 'bottom' ? 'on' : ''}" data-pos="${p.id}">${p.label}</button>`).join('')}
            </div>
            <div class="ed-chips" id="ed-colors">
              ${['#ffffff', '#ffd60a', '#ff2d55', '#22d3ee', '#000000'].map((c, i) => `<button class="ed-color ${i === 0 ? 'on' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}
            </div>
          </div>

          <div class="ed-group"><div class="ed-label">ستيكر</div>
            <div class="ed-chips" id="ed-stickers">
              <button class="ed-chip on" data-sticker="">بدون</button>
              ${STICKERS.map(s => `<button class="ed-chip" data-sticker="${s}">${s}</button>`).join('')}
            </div>
            <div class="ed-chips" id="ed-stickerpos">
              <button class="ed-chip on" data-spos="top">فوق</button>
              <button class="ed-chip" data-spos="left">شمال</button>
              <button class="ed-chip" data-spos="right">يمين</button>
              <button class="ed-chip" data-spos="bottom">تحت</button>
            </div>
          </div>

          <div class="ed-group"><div class="ed-label">الصوت</div>
            <label class="ed-mini">صوت الفيديو <input type="range" id="ed-vol" min="0" max="100" value="100"></label>
            ${this.sound ? `<label class="ed-mini">الصوت المختار (${esc(this.sound.title)}) <input type="range" id="ed-svol" min="0" max="100" value="80"></label>` : ''}
          </div>

          <div class="ed-group"><div class="ed-label">الغلاف</div>
            <div class="cover-strip" id="ed-cover"><span style="color:#9a9aa8;font-size:12px">بيجهّز...</span></div>
          </div>

          <div class="ed-status" id="ed-status"></div>
          <div class="progress-line hidden" id="ed-progress"><i></i></div>
          <button class="btn" id="ed-render">جهّز الفيديو النهائي</button>
        </div>
      </div>`;

    this.canvas = $('#ed-canvas');
    this.c2d = this.canvas.getContext('2d');
    this.video = document.createElement('video');
    this.video.src = this.videoUrl;
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';
    this.video.crossOrigin = 'anonymous';
    this.video.addEventListener('loadedmetadata', () => {
      this.duration = this.video.duration || this.duration;
      const s = $('#ed-start'), e = $('#ed-end');
      s.max = this.duration; e.max = this.duration;
      if (this.st.end > this.duration) { this.st.end = this.duration; e.value = this.duration; }
      this.draw();
      this.buildCoverStrip();
      this.syncTimeline();
    });
    this.video.addEventListener('seeked', () => this.draw());

    this.wire();
    this.video.load();
    this.draw();
  }

  draw() {
    if (this.video.readyState >= 2) drawFrame(this.c2d, this.video, this.st);
  }

  syncTimeline() {
    const d = this.duration || 1;
    const sel = $('#ed-sel');
    sel.style.right = (this.st.start / d) * 100 + '%';
    sel.style.width = ((this.st.end - this.st.start) / d) * 100 + '%';
    const mark = $('#ed-split-mark');
    if (this.st.splitAt && this.st.splitAt > this.st.start && this.st.splitAt < this.st.end) {
      mark.classList.remove('hidden');
      mark.style.right = (this.st.splitAt / d) * 100 + '%';
    } else mark.classList.add('hidden');
    $('#ed-start-lbl').textContent = this.st.start.toFixed(1) + 's';
    $('#ed-end-lbl').textContent = this.st.end.toFixed(1) + 's';
    $('#ed-len').textContent = ((this.st.end - this.st.start) / this.st.speed).toFixed(1) + 's';
  }

  buildCoverStrip() {
    const strip = $('#ed-cover');
    const times = [0, 0.25, 0.5, 0.75, 0.95].map(p => this.st.start + (this.st.end - this.st.start) * p);
    const thumbs = [];
    let i = 0;
    const c = document.createElement('canvas');
    c.width = 180; c.height = 320;
    const cc = c.getContext('2d');
    const next = () => {
      if (i >= times.length) {
        this.posters = thumbs;
        this.cover = this.cover || 0;
        strip.innerHTML = thumbs.map((p, idx) => `<button class="cover-thumb ${idx === this.cover ? 'sel' : ''}" data-cover="${idx}"><img src="${p}" alt=""></button>`).join('');
        strip.querySelectorAll('[data-cover]').forEach(b => b.addEventListener('click', () => {
          this.cover = Number(b.dataset.cover);
          strip.querySelectorAll('.cover-thumb').forEach(x => x.classList.toggle('sel', x === b));
        }));
        return;
      }
      const wasMuted = this.video.muted;
      this.video.muted = true;
      this.video.currentTime = times[i];
      this.video.onseeked = () => {
        cc.fillStyle = '#000'; cc.fillRect(0, 0, c.width, c.height);
        const vw = this.video.videoWidth, vh = this.video.videoHeight;
        const scale = Math.max(c.width / vw, c.height / vh);
        cc.drawImage(this.video, (c.width - vw * scale) / 2, (c.height - vh * scale) / 2, vw * scale, vh * scale);
        thumbs.push(c.toDataURL('image/jpeg', 0.7));
        this.video.muted = wasMuted;
        i++; next();
      };
    };
    next();
  }

  wire() {
    $('#ed-play').addEventListener('click', () => this.togglePreview());
    $('#ed-track').addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      const p = 1 - (e.clientX - r.left) / r.width;
      const t = Math.max(0, Math.min(this.duration, p * this.duration));
      this.video.currentTime = t;
      this.draw();
    });
    $('#ed-start').addEventListener('input', (e) => {
      this.st.start = Math.min(Number(e.target.value), this.st.end - 0.5);
      this.video.currentTime = this.st.start; this.syncTimeline();
    });
    $('#ed-end').addEventListener('input', (e) => {
      this.st.end = Math.max(Number(e.target.value), this.st.start + 0.5);
      this.syncTimeline();
    });
    $('#ed-split').addEventListener('click', () => {
      this.st.splitAt = this.video.currentTime;
      if (this.st.splitAt <= this.st.start || this.st.splitAt >= this.st.end) {
        this.st.splitAt = (this.st.start + this.st.end) / 2;
      }
      this.syncTimeline(); toast('اتقسم عند ' + this.st.splitAt.toFixed(1) + ' ثانية');
    });
    $('#ed-unsplit').addEventListener('click', () => { this.st.splitAt = null; this.syncTimeline(); });
    $('#ed-transition').addEventListener('change', (e) => { this.st.transition = e.target.value; });
    $$('#ed-speed .ed-chip').forEach(b => b.addEventListener('click', () => {
      this.st.speed = Number(b.dataset.speed);
      $$('#ed-speed .ed-chip').forEach(x => x.classList.toggle('on', x === b));
      this.syncTimeline();
    }));
    $$('#ed-filters .ed-chip').forEach(b => b.addEventListener('click', () => {
      this.st.filter = b.dataset.filter;
      $$('#ed-filters .ed-chip').forEach(x => x.classList.toggle('on', x === b));
      this.draw();
    }));
    $('#ed-text').addEventListener('input', (e) => { this.st.text = e.target.value; this.draw(); });
    $$('#ed-textpos .ed-chip').forEach(b => b.addEventListener('click', () => {
      this.st.textPos = b.dataset.pos;
      $$('#ed-textpos .ed-chip').forEach(x => x.classList.toggle('on', x === b));
      this.draw();
    }));
    $$('#ed-colors .ed-color').forEach(b => b.addEventListener('click', () => {
      this.st.textColor = b.dataset.color;
      $$('#ed-colors .ed-color').forEach(x => x.classList.toggle('on', x === b));
      this.draw();
    }));
    $$('#ed-stickers .ed-chip').forEach(b => b.addEventListener('click', () => {
      this.st.sticker = b.dataset.sticker;
      $$('#ed-stickers .ed-chip').forEach(x => x.classList.toggle('on', x === b));
      this.draw();
    }));
    $$('#ed-stickerpos .ed-chip').forEach(b => b.addEventListener('click', () => {
      this.st.stickerPos = b.dataset.spos;
      $$('#ed-stickerpos .ed-chip').forEach(x => x.classList.toggle('on', x === b));
      this.draw();
    }));
    $('#ed-vol').addEventListener('input', (e) => { this.st.volume = Number(e.target.value) / 100; });
    const sv = $('#ed-svol');
    if (sv) sv.addEventListener('input', (e) => { this.st.soundVolume = Number(e.target.value) / 100; });
    $('#ed-render').addEventListener('click', () => this.render());
  }

  togglePreview() {
    if (this.rendering) return;
    if (this.video.paused) {
      if (this.video.currentTime < this.st.start || this.video.currentTime >= this.st.end) this.video.currentTime = this.st.start;
      this.video.playbackRate = this.st.speed;
      this.video.play();
      $('#ed-play').innerHTML = ICON.pause;
      const loop = () => {
        this.draw();
        this.updateHead();
        if (this.video.currentTime >= this.st.end || this.video.paused) {
          this.video.pause(); $('#ed-play').innerHTML = ICON.play; return;
        }
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    } else {
      this.video.pause();
      $('#ed-play').innerHTML = ICON.play;
      cancelAnimationFrame(this.raf);
    }
  }

  updateHead() {
    const d = this.duration || 1;
    const head = $('#ed-head');
    if (head) head.style.right = (this.video.currentTime / d) * 100 + '%';
  }

  /* ------------------------------------------------ real render to a file */
  async render() {
    if (this.rendering) return;
    const st = this.st;
    const status = $('#ed-status');
    const prog = $('#ed-progress');
    const btn = $('#ed-render');
    if (st.end - st.start < 0.6) { status.textContent = 'اختار مدة أطول من نص ثانية'; status.classList.add('err'); return; }

    this.rendering = true;
    btn.disabled = true;
    status.classList.remove('err');
    status.textContent = 'بيجهّز الفيديو…';
    prog.classList.remove('hidden');

    let audioLost = false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ac = new AudioCtx();
    ac.resume().catch(() => { });

    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const c2 = canvas.getContext('2d');
    const stream = canvas.captureStream(30);

    // audio graph: video audio (gain) + optional chosen sound (gain)
    const vEl = document.createElement('video');
    vEl.src = this.videoUrl; vEl.playsInline = true; vEl.muted = false; vEl.crossOrigin = 'anonymous';
    await Promise.race([
      new Promise((res) => { vEl.onloadedmetadata = res; vEl.load(); }),
      new Promise(res => setTimeout(res, 4000))
    ]);
    const vSrc = ac.createMediaElementSource(vEl);
    const vGain = ac.createGain(); vGain.gain.value = st.volume;
    const dest = ac.createMediaStreamDestination();
    vSrc.connect(vGain).connect(dest);

    let sEl = null, sGain = null;
    if (this.sound && this.sound.audioUrl) {
      sEl = new Audio(this.sound.audioUrl);
      sEl.loop = true; sEl.crossOrigin = 'anonymous';
      const sSrc = ac.createMediaElementSource(sEl);
      sGain = ac.createGain(); sGain.gain.value = st.soundVolume;
      sSrc.connect(sGain).connect(dest);
      try { await sEl.play(); } catch (e) { }
    }
    // لو المتصفح مانع الصوت (مفيش لمسة حقيقية) منضيفش مسار صوت معلّق، وإلا التسجيل بيقف
    const audioOk = ac.state === 'running';
    if (audioOk) dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    else audioLost = true;

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ? 'video/webm;codecs=vp8,opus' : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3500000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise(res => { rec.onstop = res; });
    rec.start(200);

    const segs = st.splitAt && st.splitAt > st.start + 0.3 && st.splitAt < st.end - 0.3
      ? [[st.start, st.splitAt], [st.splitAt, st.end]]
      : [[st.start, st.end]];

    const totalOut = (st.end - st.start) / st.speed;
    const t0 = performance.now();

    const seekTo = (t) => new Promise((res) => {
      let done = false;
      const fin = () => { if (done) return; done = true; vEl.removeEventListener('seeked', fin); res(); };
      vEl.addEventListener('seeked', fin);
      setTimeout(fin, 800);
      try { vEl.currentTime = t; } catch (e) { fin(); }
    });

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < segs.length; i++) {
      const [a, b] = segs[i];
      vEl.playbackRate = st.speed;
      await seekTo(a);
      const played = await vEl.play().then(() => true).catch(() => false);
      if (!played) { vEl.muted = true; audioLost = true; await vEl.play().catch(() => { }); }
      await sleep(300);
      const moving = vEl.currentTime > a + 0.01;
      if (!moving) {
        // المتصفح رفض التشغيل التلقائي: نرسم فريم فريم بالسيك (الفيديو يطلع، الصوت بيضيع)
        vEl.pause();
        audioLost = true;
        for (let t = a; t < b; t += 1 / 30) {
          await seekTo(t);
          drawFrame(c2, vEl, st);
          const done = (t - st.start) / st.speed;
          prog.firstChild.style.width = Math.min(100, (done / totalOut) * 100) + '%';
        }
      } else {
        await new Promise((resolve) => {
          const tick = () => {
            if (!vEl.paused && vEl.currentTime < b - 0.02) {
              drawFrame(c2, vEl, st);
              if (st.transition === 'fade' && i < segs.length - 1) {
                const left = (b - vEl.currentTime) / st.speed;
                if (left < 0.35) { c2.fillStyle = `rgba(0,0,0,${1 - left / 0.35})`; c2.fillRect(0, 0, W, H); }
              }
              const done = (vEl.currentTime - st.start) / st.speed;
              prog.firstChild.style.width = Math.min(100, (done / totalOut) * 100) + '%';
              setTimeout(tick, 33);
            } else { vEl.pause(); resolve(); }
          };
          tick();
        });
      }
      if (st.transition === 'fade' && i < segs.length - 1) {
        c2.fillStyle = 'rgba(0,0,0,0.85)'; c2.fillRect(0, 0, W, H);
      }
    }

    await new Promise(r => setTimeout(r, 150));
    rec.stop();
    await stopped;
    try { vEl.pause(); } catch (e) { }
    if (sEl) { try { sEl.pause(); } catch (e) { } }
    try { ac.close(); } catch (e) { }
    const blob = new Blob(chunks, { type: 'video/webm' });
    prog.firstChild.style.width = '100%';
    status.textContent = `تم: ${(blob.size / 1048576).toFixed(1)} ميجا في ${((performance.now() - t0) / 1000).toFixed(0)} ثانية${audioLost ? ' (الصوت ما اشتغلش في المتصفح ده)' : ''}`;
    this.rendering = false;
    btn.disabled = false;
    if (this.onDone) this.onDone({ blob, posters: this.posters || [], cover: this.cover || 0, state: st, audioLost, duration: (st.end - st.start) / st.speed });
  }
}
