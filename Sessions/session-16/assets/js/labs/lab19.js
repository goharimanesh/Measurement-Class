/**
 * آزمایشگاه ۱۹ — ضربان قلب بدون تماس (rPPG)
 * زنجیره: لندمارک چهره → ناحیه پوست (پیشانی + گونه‌ها) → میانگین RGB → GREEN یا CHROM → فیلتر → FFT → قله ← BPM
 * مفهوم: استخراج یک سیگنال بسیار ضعیف (تغییر رنگ کمتر از ۱٪) از نویز؛ SNR؛ مقایسه با مرجع
 */
import { bootLab, resample, removeMovingAvg, spectrum, peakIn, mean, std, fmt, toFa, dpx } from "../lab-core.js";

let off, octx, buf = { t: [], r: [], g: [], b: [] }, lastCalc = 0, sigChart, specChart, tblEl, result = null, prevNose = null, motion = 0;
const comps = [];   // {ref, est}

/* ناحیه‌ها: مستطیل‌هایی بر پایه لندمارک‌ها (مختصات نرمال‌شده) */
function rois(lms) {
  const fw = Math.hypot(lms[234].x - lms[454].x, lms[234].y - lms[454].y);
  const fc = { x: (lms[10].x + lms[151].x) / 2, y: (lms[10].y + lms[151].y) / 2 };
  const fh = Math.abs(lms[151].y - lms[10].y) * 0.8;
  const cs = fw * 0.13;
  return [
    { name: "پیشانی", x: fc.x - fw * 0.2, y: fc.y - fh / 2, w: fw * 0.4, h: fh },
    { name: "گونه راست", x: lms[50].x - cs / 2, y: lms[50].y - cs / 2, w: cs, h: cs },
    { name: "گونه چپ", x: lms[280].x - cs / 2, y: lms[280].y - cs / 2, w: cs, h: cs },
  ];
}

bootLab({
  title: "آزمایشگاه ۱۹ — ضربان قلب بدون تماس (rPPG)",
  subtitle: "فوتوپلتیسموگرافی از راه دور: هر ضربان قلب، رنگ پوست را به مقدار بسیار کمی تغییر می‌دهد",
  models: ["face"],
  storageKey: "lab19_rppg", taskType: "Face", metricLabel: "ضربان (BPM)",
  eventLabels: { bpm: "تخمین ضربان", cmp: "مقایسه با مرجع" },
  readouts: [
    { key: "bpm", label: "ضربان تخمینی", unit: "BPM" }, { key: "snr", label: "نسبت سیگنال به نویز", unit: "dB" },
    { key: "fs", label: "نرخ نمونه‌برداری", unit: "Hz" }, { key: "fill", label: "پر شدن پنجره", unit: "%" },
    { key: "mot", label: "حرکت سر", unit: "px/frame" }, { key: "mae", label: "MAE در برابر مرجع", unit: "BPM" },
  ],
  concept: `<p>با هر ضربان، حجم خون در مویرگ‌های پوست کمی زیاد می‌شود و جذب نور (به‌ویژه سبز) تغییر می‌کند. دامنه این تغییر رنگ <b>کمتر از ۱٪</b> است،
  یعنی کسری از یک سطح خاکستری ۸ بیتی! راه استخراج آن، <b>میانگین‌گیری فضایی</b> روی هزاران پیکسل پوست (ناحیه‌هایی که با لندمارک‌ها تعیین می‌شوند)،
  سپس <b>فیلتر</b> در باند ضربان (۰٫۷ تا ۳٫۵ هرتز = ۴۲ تا ۲۱۰ ضربه در دقیقه) و یافتن قله طیف است. روش CHROM (de Haan و Jeanne, ۲۰۱۳) با ترکیب کانال‌های رنگ،
  اثر تغییر روشنایی و حرکت را کم می‌کند. چارچوب pyVHR نیز از MediaPipe برای انتخاب ناحیه پوست استفاده می‌کند.</p>
  <p class="callout warn">⚠ این آزمایشگاه صرفاً آموزشی است و ابزار پزشکی نیست. برای اندازه‌گیری مرجع از ساعت هوشمند یا پالس‌اکسیمتر استفاده کنید.</p>`,
  formula: `$$\\text{CHROM: }X=3\\tilde R-2\\tilde G,\\;Y=1.5\\tilde R+\\tilde G-1.5\\tilde B,\\;S=X_f-\\frac{\\sigma(X_f)}{\\sigma(Y_f)}Y_f,\\qquad \\text{BPM}=60\\cdot\\arg\\max_{f\\in[0.7,3.5]}|\\mathcal F\\{S\\}|$$`,
  steps: [
    "در نور ثابت و یکنواخت (ترجیحاً نور روز، بدون چراغ چشمک‌زن) بنشینید؛ پیشانی باید دیده شود.",
    "کاملاً بی‌حرکت بمانید و صحبت نکنید تا پنجره ۱۰ ثانیه‌ای پر شود.",
    "ضربان مرجع (از ساعت هوشمند یا شمردن نبض ۳۰ ثانیه × ۲) را وارد و «ثبت مقایسه» را بزنید.",
    "روش GREEN و CHROM را مقایسه کنید؛ سپس سر را حرکت دهید و افت SNR را ببینید.",
  ],
  exercises: [
    "با پنجره ۱۰ ثانیه‌ای، تفکیک‌پذیری فرکانسی بر حسب BPM چقدر است؟ درون‌یابی قله چطور کمک می‌کند؟",
    "چرا کانال سبز بیشترین سیگنال ضربان را دارد؟ (راهنما: طیف جذب هموگلوبین)",
    "پس از ۲۰ اسکوات (آزمایشگاه ۸)، افزایش ضربان را با این ابزار و با مرجع اندازه بگیرید.",
    "اثر نرخ فریم پایین (کمتر از ۱۵ fps) بر این اندازه‌گیری را با قضیه نایکوئیست بررسی کنید.",
  ],
  refs: [
    "Boccignone G. et al., pyVHR: a Python framework for remote photoplethysmography, PeerJ Comput. Sci. 8:e929 (2022). doi:10.7717/peerj-cs.929",
    "de Haan G., Jeanne V., Robust Pulse Rate From Chrominance-Based rPPG, IEEE Trans. Biomed. Eng. 60(10) (2013).",
    "Verkruysse W., Svaasand L. O., Nelson J. S., Remote plethysmographic imaging using ambient light, Optics Express 16(26) (2008).",
  ],
  setup(ui) {
    ui.select({ key: "method", label: "روش", value: "chrom", options: [{ value: "chrom", label: "CHROM (ترکیب رنگ)" }, { value: "green", label: "GREEN (کانال سبز)" }] });
    ui.slider({ key: "win", label: "طول پنجره", min: 6, max: 20, step: 1, value: 10, unit: "s" });
    ui.toggle({ key: "roi", label: "نمایش نواحی پوست", value: true });
    ui.number({ key: "ref", label: "ضربان مرجع", value: 72, step: 1, unit: "BPM" });
    ui.button("➕ ثبت مقایسه با مرجع", () => { if (result?.bpm) { comps.push({ ref: ui.v.ref, est: result.bpm, snr: result.snr }); render(); } });
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    sigChart = ui.chart({ title: "سیگنال نبض فیلترشده", kind: "xy", series: [{ label: "S(t)" }], xlabel: "s" });
    specChart = ui.chart({ title: "طیف (محور افقی: ضربه در دقیقه)", kind: "xy", series: [{ label: "طیف" }], xlabel: "BPM", xmin: 40, xmax: 210 });
    off = document.createElement("canvas"); octx = off.getContext("2d", { willReadFrequently: true });
    render();
  },
  onFrame(f) {
    const lms = f.res?.faceLandmarks?.[0];
    const { draw, W, H, ctx } = f;
    if (!lms) { draw.label("چهره دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    const R = rois(lms);
    if (f.isNew) {
      const sc = 320 / W; off.width = 320; off.height = Math.round(H * sc);
      octx.drawImage(f.video, 0, 0, off.width, off.height);
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (const r of R) {
        const x0 = Math.max(0, Math.floor(r.x * off.width)), y0 = Math.max(0, Math.floor(r.y * off.height));
        const w = Math.max(1, Math.floor(r.w * off.width)), h = Math.max(1, Math.floor(r.h * off.height));
        const d = octx.getImageData(x0, y0, Math.min(w, off.width - x0), Math.min(h, off.height - y0)).data;
        for (let i = 0; i < d.length; i += 4) {
          const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (y < 40 || y > 240) continue;   // حذف پیکسل‌های خیلی تیره/روشن
          sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++;
        }
      }
      if (n > 50) {
        buf.t.push(f.t); buf.r.push(sr / n); buf.g.push(sg / n); buf.b.push(sb / n);
        while (buf.t.length && f.t - buf.t[0] > f.v.win) ["t", "r", "g", "b"].forEach((k) => buf[k].shift());
      }
      const nose = lms[1];
      if (prevNose) motion = 0.8 * motion + 0.2 * dpx(nose, prevNose, W, H);
      prevNose = nose;
    }
    if (f.v.roi) R.forEach((r) => {
      const p = f.X({ x: f.mirror ? r.x + r.w : r.x, y: r.y });
      ctx.save(); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2 * draw.fs; ctx.strokeRect(p.x, p.y, r.w * W, r.h * H); ctx.restore();
    });

    const span = buf.t.length > 1 ? buf.t[buf.t.length - 1] - buf.t[0] : 0;
    if (f.t - lastCalc > 1 && span > 5) {
      lastCalc = f.t;
      const dts = buf.t.slice(1).map((t, i) => t - buf.t[i]);
      const fs = Math.min(30, 1 / (dts.slice().sort((a, b) => a - b)[Math.floor(dts.length / 2)] || 1 / 30));
      const norm = (a) => { const m = mean(a); return a.map((x) => x / m - 1); };
      const rr = resample(buf.t, norm(buf.r), fs), gg = resample(buf.t, norm(buf.g), fs), bb = resample(buf.t, norm(buf.b), fs);
      const hp = Math.round(fs * 1.2);
      const band = (x) => { const h = removeMovingAvg(x, hp).slice(hp); return h.map((v, i) => (h[i - 1] ?? v) * 0.25 + v * 0.5 + (h[i + 1] ?? v) * 0.25); };
      let S;
      if (f.v.method === "green") S = band(gg).map((v) => -v);
      else {
        const X = band(rr.map((r, i) => 3 * r - 2 * gg[i])), Y = band(rr.map((r, i) => 1.5 * r + gg[i] - 1.5 * bb[i]));
        const a = std(X) / (std(Y) || 1e-9); S = X.map((x, i) => x - a * Y[i]);
      }
      if (S.length > 32) {
        const sp = spectrum(S, fs);
        const pk = peakIn(sp, 0.7, 3.5);
        if (pk) {
          let sig = 0, tot = 0;
          sp.freqs.forEach((fr, i) => { if (fr < 0.7 || fr > 4) return; const p = sp.mag[i] ** 2; tot += p; if (Math.abs(fr - pk.f) < 0.12 || Math.abs(fr - 2 * pk.f) < 0.12) sig += p; });
          result = { bpm: pk.f * 60, snr: 10 * Math.log10(sig / Math.max(tot - sig, 1e-12)), fs };
          f.logger.record({ confidenceAvg: result.snr > 0 ? 1 : 0.3, metricValue: result.bpm, eventFlag: "bpm" });
        }
        sigChart.setXY(0, S.map((v, i) => ({ x: i / fs, y: v * 1000 })));
        specChart.setXY(0, sp.freqs.filter((fr) => fr >= 0.6 && fr <= 3.6).map((fr) => ({ x: fr * 60, y: sp.mag[sp.freqs.indexOf(fr)] })));
      }
    }
    const fill = Math.min(100, (span / f.v.win) * 100);
    if (fill < 95) draw.bar(W * 0.3, H - 40 * draw.fs, W * 0.4, 18 * draw.fs, fill / 100, "#f472b6", "بی‌حرکت بمانید؛ پنجره در حال پر شدن…");
    if (result) draw.label(`❤ ${result.bpm.toFixed(0)} BPM`, W / 2, 40 * draw.fs, { size: 30, bold: true, color: result.snr > 0 ? "#f472b6" : "#93a4c3" });
    f.ro.set("bpm", result ? fmt(result.bpm, 0) : "—", result && result.snr > 0 ? "ok" : "warn");
    f.ro.set("snr", result ? fmt(result.snr, 1) : "—", result ? (result.snr > 0 ? "ok" : "bad") : "");
    f.ro.set("fs", result ? fmt(result.fs, 1) : "—"); f.ro.set("fill", fmt(fill, 0));
    f.ro.set("mot", fmt(motion, 1), motion > 2 ? "bad" : "ok");
    f.ro.set("mae", comps.length ? fmt(mean(comps.map((c) => Math.abs(c.est - c.ref))), 1) : "—");
  },
});
function render() {
  tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>#</th><th>مرجع (BPM)</th><th>rPPG (BPM)</th><th>خطا</th><th>SNR (dB)</th></tr></thead><tbody>${
    comps.map((c, i) => `<tr><td>${toFa(i + 1)}</td><td class="num">${c.ref}</td><td class="num">${c.est.toFixed(1)}</td><td class="num">${(c.est - c.ref).toFixed(1)}</td><td class="num">${c.snr.toFixed(1)}</td></tr>`).join("") ||
    `<tr><td colspan="5">ضربان مرجع را وارد و ثبت کنید تا خطای این روش اندازه‌گیری شود.</td></tr>`}</tbody></table>`;
}
