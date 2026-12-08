// compose.js — دويت وستيتش: تركيب حقيقي لملف واحد (canvas + MediaRecorder)
import { $, esc, toast, openSheet, closeSheet } from './ui.js';

const W = 720, H = 1280;

function cover(ctx2, el, x, y, w, h) {
  const vw = el.videoWidth || w, vh = el.videoHeight || h;
  if (!vw || !vh) return;
  const sc = Math.max(w / vw, h / vh);
  const dw = vw * sc, dh = vh * sc;
  ctx2.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 20000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) return false; await sleep(100); }
  return true;
};

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  return ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find(t => MediaRecorder.isTypeSupported(t)) || '';
}

export function openCompose(mode, video, onDone) {
  openSheet('sheet-compose');
  $('#compose-title').textContent = mode === 'duet' ? 'دويت' : 'ستيتش';
  const body = $('#compose-body');
  let secondUrl = null, camStream = null, busy = false;

  const stopCam = () => {
    if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
  };
  const cleanup = () => {
    stopCam();
    if (secondUrl) { URL.revokeObjectURL(secondUrl); secondUrl = null; }
  };
  $('#sheet-compose .sheet-head .icon-btn').addEventListener('click', cleanup, { once: true });

  const stage = (html) => { body.innerHTML = html; };

  const choose = (err = '') => {
    stage(`
      <div class="cmp-wrap">
        <video class="cmp-src" src="${esc(video.src)}" muted playsinline preload="metadata"></video>
        <p class="cmp-note">${mode === 'duet'
        ? 'الدويت: الفيديو الأصلي فوق، وتسجيلك تحت — الاتنين في ملف واحد.'
        : 'الستيتش: أول جزء من الفيديو الأصلي، وبعده تسجيلك — ملف واحد متصل.'}</p>
        ${err ? `<p class="cmp-err">${esc(err)}</p>` : ''}
        <button class="btn wide" id="cmp-cam">افتح الكاميرا وسجّل</button>
        <label class="btn dark wide" style="margin-top:8px">اختار فيديو من الجهاز
          <input type="file" accept="video/*" id="cmp-file" class="hidden">
        </label>
        <p class="rep-fine">بيتسجل بجودة ${W}×${H} ومدة أقصاها 15 ثانية عشان الملف يفضل صغير.</p>
      </div>`);
    $('#cmp-cam').addEventListener('click', async () => {
      try {
        camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 720, height: 1280 }, audio: true });
        run(camStream, null);
      } catch (e) {
        choose('الكاميرا مش متاحة على الجهاز ده. تقدر تختار فيديو من الجهاز.');
      }
    });
    $('#cmp-file').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      secondUrl = URL.createObjectURL(f);
      run(null, secondUrl);
    });
  };

  const run = async (stream, fileUrl) => {
    if (busy) return;
    busy = true;
    const mime = pickMime();
    if (!mime) { busy = false; choose('التسجيل مش مدعوم على المتصفح ده. جرّب من كروم أو من التطبيق.'); return; }
    stage(`
      <div class="cmp-wrap">
        <canvas id="cmp-canvas" class="cmp-canvas" width="${W}" height="${H}"></canvas>
        <div class="cmp-bar"><i id="cmp-prog"></i></div>
        <p class="cmp-note" id="cmp-state">بيجهّز...</p>
        <button class="btn ghost wide" id="cmp-stop" disabled>وقف التسجيل</button>
      </div>`);
    const canvas = $('#cmp-canvas');
    const c2 = canvas.getContext('2d');
    const setState = (t) => { const el = $('#cmp-state'); if (el) el.textContent = t; };

    const src = document.createElement('video');
    src.src = video.src; src.muted = true; src.playsInline = true; src.preload = 'auto';
    src.crossOrigin = 'anonymous';
    await new Promise((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      src.onloadeddata = fin; src.onerror = fin; setTimeout(fin, 8000);
    });
    const dur = Math.max(1, Math.min(src.duration || 8, 15));

    let second = null;
    if (fileUrl) {
      second = document.createElement('video');
      second.src = fileUrl; second.muted = true; second.playsInline = true; second.preload = 'auto';
      await new Promise((res) => {
        let done = false;
        const fin = () => { if (!done) { done = true; res(); } };
        second.onloadeddata = fin; second.onerror = fin; setTimeout(fin, 8000);
      });
    }
    if (stream) {
      second = document.createElement('video');
      second.srcObject = stream; second.muted = true; second.playsInline = true;
      await second.play().catch(() => { });
    }

    const out = canvas.captureStream(30);
    try {
      const sa = src.captureStream ? src.captureStream() : null;
      const at = sa && sa.getAudioTracks()[0];
      if (at) out.addTrack(at);
    } catch (e) { }
    if (stream) stream.getAudioTracks().forEach(t => { try { out.addTrack(t); } catch (e) { } });

    const rec = new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: 3000000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

    const finishRec = new Promise((resolve) => {
      rec.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    });

    const firstLen = mode === 'stitch' ? Math.min(4, dur) : dur;
    const secondLen = mode === 'stitch' ? Math.min(11, Math.max(2, (second && second.duration) || 8)) : 0;
    const total = mode === 'stitch' ? firstLen + secondLen : firstLen;

    src.currentTime = 0;
    await src.play().catch(() => { });
    rec.start(200);
    setState('بيسجّل...');
    $('#cmp-stop').disabled = false;

    let phase = 'a', stopped = false;
    const t0 = performance.now();
    const stop = () => { if (!stopped) { stopped = true; try { rec.stop(); } catch (e) { } } };
    $('#cmp-stop').addEventListener('click', stop);

    const draw = () => {
      c2.fillStyle = '#000';
      c2.fillRect(0, 0, W, H);
      if (mode === 'duet') {
        cover(c2, src, 0, 0, W, H / 2);
        if (second) cover(c2, second, 0, H / 2, W, H / 2);
        c2.fillStyle = 'rgba(255,255,255,.85)';
        c2.fillRect(0, H / 2 - 2, W, 4);
      } else {
        if (phase === 'a') cover(c2, src, 0, 0, W, H);
        else if (second) cover(c2, second, 0, 0, W, H);
      }
      const el = $('#cmp-prog');
      if (el) {
        const done = mode === 'stitch'
          ? (phase === 'a' ? Math.min(src.currentTime, firstLen) : firstLen + Math.min(second.currentTime || 0, secondLen))
          : Math.min(src.currentTime, dur);
        el.style.width = Math.min(100, (done / total) * 100) + '%';
      }
    };

    const loop = () => {
      if (stopped) return;
      draw();
      if (mode === 'stitch' && phase === 'a' && (src.ended || src.currentTime >= firstLen)) {
        phase = 'b';
        try { src.pause(); } catch (e) { }
        if (second) { try { second.currentTime = 0; } catch (e) { } second.play().catch(() => { }); }
      }
      const elapsed = (performance.now() - t0) / 1000;
      const over = mode === 'duet'
        ? (src.ended || src.currentTime >= dur)
        : (phase === 'b' && (second ? (second.ended || (second.currentTime || 0) >= secondLen) : true));
      if (over || elapsed > total + 2) { stop(); return; }
      requestAnimationFrame(loop);
    };

    if (mode === 'duet' && second) second.play().catch(() => { });
    requestAnimationFrame(loop);

    const blob = await finishRec;
    stopCam();
    busy = false;
    const secs = Math.max(1, Math.round((blob.size ? total : 0)));
    stage(`
      <div class="cmp-wrap">
        <video class="cmp-canvas" src="${URL.createObjectURL(blob)}" controls playsinline></video>
        <p class="cmp-note">الملف جاهز: ${(blob.size / 1048576).toFixed(1)} ميجا · ${secs} ثانية</p>
        <button class="btn wide" id="cmp-next">كمّل وانشر الفيديو</button>
        <button class="btn ghost wide" id="cmp-redo" style="margin-top:8px">أعيد التسجيل</button>
      </div>`);
    $('#cmp-redo').addEventListener('click', () => { cleanup(); choose(); });
    $('#cmp-next').addEventListener('click', () => {
      closeSheet('sheet-compose');
      cleanup();
      onDone({ blob, state: { duet: mode, composed: true }, duration: secs });
    });
  };

  choose();
}
