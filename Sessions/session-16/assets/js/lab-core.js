/**
 * lab-core.js — هسته مشترک ۲۰ آزمایشگاه کاربردی جلسه ۱۶
 * درس سیستم‌های اندازه‌گیری و کنترل | دکتر مسعود گوهری منش
 *
 * زنجیره اندازه‌گیری در همه آزمایشگاه‌ها:
 *   دوربین یا فایل ویدیو  →  مدل(های) MediaPipe  →  کمیت مشتق‌شده  →  نمایش/نمودار  →  ثبت (localStorage/CSV)
 *
 * امکانات:
 *  - بارگذاری چند مدل هم‌زمان (hand, pose, poseFull, face, objdet, classifier, gesture, segmenter)
 *  - ورودی دوربین یا فایل ویدیو (برای تحلیل آفلاین، مثلاً ویدیوی اسلوموشن پرش)
 *  - رسم آینه‌ای روی Canvas به‌طوری که متن‌ها برعکس نشوند
 *  - کنترل‌ها (اسلایدر، سوییچ، منو، دکمه)، کاشی‌های خوانش و نمودار زنده (Chart.js)
 *  - ابزار پردازش سیگنال: FFT، بازنمونه‌برداری، حذف روند، پنجره هنینگ، رگرسیون خطی، آمار
 *  - حالت آزمون ?mock=1 با داده مصنوعی (برای توسعه بدون مدل)
 */

import { initLogger } from "./logger.js";
export { OneEuroFilter, angleAt, clamp, HAND_CONNECTIONS, POSE_CONNECTIONS } from "./geom.js";
import { clamp } from "./geom.js";

/* ============ نسخه و آدرس مدل‌ها ============ */
export const TV_VERSION = "1.4.0";
const TV = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TV_VERSION}`;
const G = "https://storage.googleapis.com/mediapipe-models";

const MODELS = {
  hand: { cls: "HandLandmarker", url: `${G}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
          opts: { numHands: 2, runningMode: "VIDEO" }, call: "detectForVideo" },
  pose: { cls: "PoseLandmarker", url: `${G}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
          opts: { numPoses: 1, runningMode: "VIDEO" }, call: "detectForVideo" },
  poseFull: { cls: "PoseLandmarker", url: `${G}/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task`,
          opts: { numPoses: 1, runningMode: "VIDEO" }, call: "detectForVideo" },
  face: { cls: "FaceLandmarker", url: `${G}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
          opts: { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true, runningMode: "VIDEO" },
          call: "detectForVideo" },
  objdet: { cls: "ObjectDetector", url: `${G}/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite`,
          opts: { scoreThreshold: 0.25, maxResults: 15, runningMode: "VIDEO" }, call: "detectForVideo" },
  classifier: { cls: "ImageClassifier", url: `${G}/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite`,
          opts: { maxResults: 8, runningMode: "IMAGE" }, call: "classify" },
  gesture: { cls: "GestureRecognizer", url: `${G}/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task`,
          opts: { numHands: 1, runningMode: "VIDEO" }, call: "recognizeForVideo" },
  segmenter: { cls: "ImageSegmenter", url: `${G}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`,
          opts: { outputConfidenceMasks: true, outputCategoryMask: false, runningMode: "VIDEO" }, call: "segmentForVideo" },
};
export const MODEL_LABEL = {
  hand: "Hand Landmarker", pose: "Pose Landmarker (lite)", poseFull: "Pose Landmarker (full)",
  face: "Face Landmarker", objdet: "Object Detector (EfficientDet-Lite0)",
  classifier: "Image Classifier (EfficientNet-Lite0)", gesture: "Gesture Recognizer",
  segmenter: "Image Segmenter (Selfie)",
};

const MOCK = new URLSearchParams(location.search).has("mock");
let mpModule = null, filesetPromise = null;
/** دسترسی به ماژول MediaPipe (برای ثابت‌های اتصال مثل FaceLandmarker.FACE_LANDMARKS_TESSELATION) */
export const getMP = () => mpModule;
/** تبدیل مختصات کلیک روی بوم به پیکسل بوم */
export function canvasPoint(canvas, ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * canvas.width, y: ((ev.clientY - r.top) / r.height) * canvas.height };
}

async function loadMP() {
  if (!mpModule) mpModule = await import(`${TV}/vision_bundle.mjs`);
  if (!filesetPromise) filesetPromise = mpModule.FilesetResolver.forVisionTasks(`${TV}/wasm`);
  return { mp: mpModule, fileset: await filesetPromise };
}

/** ساخت یک مدل و برگرداندن رابط یکسان run(source, ts) */
async function createModel(name, overrides = {}) {
  if (MOCK) {
    const { createMockModel } = await import("./mock.js");
    return createMockModel(name);
  }
  const spec = MODELS[name];
  if (!spec) throw new Error("مدل ناشناخته: " + name);
  const { mp, fileset } = await loadMP();
  const Cls = mp[spec.cls];
  const make = (delegate) => Cls.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: spec.url, delegate },
    ...spec.opts, ...overrides,
  });
  let task;
  try { task = await make("GPU"); }
  catch (e) { console.warn(name, "GPU ناموفق، CPU:", e); task = await make("CPU"); }

  let lastTs = -1;
  const run = (source, now = performance.now()) => {
    const ts = Math.max(Math.round(now), lastTs + 1);
    lastTs = ts;
    if (spec.call === "classify") return task.classify(source);
    if (spec.call === "segmentForVideo") {
      // ماسک را کپی و منابع WASM را آزاد می‌کنیم
      const r = task.segmentForVideo(source, ts);
      const m = r.confidenceMasks?.[0];
      const out = m ? { mask: m.getAsFloat32Array().slice(), w: m.width, h: m.height } : null;
      r.close();
      return out;
    }
    return task[spec.call](source, ts);
  };
  return { name, task, run, setOptions: (o) => task.setOptions(o) };
}

/* ============ ابزارهای عددی ============ */
export const toFa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
export const fmt = (v, d = 1) => (v === null || v === undefined || !isFinite(v) ? "—" : (+v).toFixed(d));
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
export function std(a) {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}
export const deg = (r) => (r * 180) / Math.PI;

/** فاصله پیکسلی دو لندمارک نرمال‌شده (x و y با عرض و ارتفاع جداگانه مقیاس می‌شوند) */
export const dpx = (a, b, W, H) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);
/** فاصله سه‌بعدی (برای worldLandmarks بر حسب متر) */
export const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
/** زاویه سه‌بعدی در رأس b (درجه) */
export function angle3(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
  const v = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const nu = Math.hypot(...u) || 1e-9, nv = Math.hypot(...v) || 1e-9;
  return deg(Math.acos(clamp(dot / (nu * nv), -1, 1)));
}
/** زاویه دوبعدی در فضای پیکسلی (W و H لازم است چون مختصات نرمال‌شده مقیاس جدا دارند) */
export function angle2px(a, b, c, W, H) {
  const u = [(a.x - b.x) * W, (a.y - b.y) * H], v = [(c.x - b.x) * W, (c.y - b.y) * H];
  const dot = u[0] * v[0] + u[1] * v[1];
  return deg(Math.acos(clamp(dot / ((Math.hypot(...u) || 1e-9) * (Math.hypot(...v) || 1e-9)), -1, 1)));
}

export class EMA {
  constructor(alpha = 0.2) { this.a = alpha; this.v = null; }
  update(x) { this.v = this.v === null ? x : this.v + this.a * (x - this.v); return this.v; }
  reset() { this.v = null; }
}

/** بافر زمانی با پنجره ثابت (ثانیه) */
export class TimeBuffer {
  constructor(windowSec = 10) { this.win = windowSec; this.t = []; this.v = []; }
  push(t, v) {
    this.t.push(t); this.v.push(v);
    while (this.t.length && t - this.t[0] > this.win) { this.t.shift(); this.v.shift(); }
  }
  clear() { this.t = []; this.v = []; }
  get span() { return this.t.length > 1 ? this.t[this.t.length - 1] - this.t[0] : 0; }
  get length() { return this.t.length; }
}

/** بازنمونه‌برداری یکنواخت با درون‌یابی خطی (فریم‌های دوربین فاصله زمانی یکسان ندارند) */
export function resample(t, v, fs) {
  if (t.length < 2) return [];
  const out = [];
  const t0 = t[0], t1 = t[t.length - 1];
  let j = 0;
  for (let tt = t0; tt <= t1; tt += 1 / fs) {
    while (j < t.length - 2 && t[j + 1] < tt) j++;
    const a = (tt - t[j]) / ((t[j + 1] - t[j]) || 1e-9);
    out.push(v[j] + clamp(a, 0, 1) * (v[j + 1] - v[j]));
  }
  return out;
}
/** حذف روند خطی */
export function detrend(x) {
  const n = x.length; if (n < 2) return x.slice();
  const { a, b } = linreg(x.map((_, i) => i), x);
  return x.map((y, i) => y - (a * i + b));
}
/** حذف میانگین متحرک (فیلتر بالاگذر ساده) */
export function removeMovingAvg(x, win) {
  const out = []; let s = 0; const q = [];
  for (let i = 0; i < x.length; i++) {
    q.push(x[i]); s += x[i];
    if (q.length > win) s -= q.shift();
    out.push(x[i] - s / q.length);
  }
  return out;
}
export const hann = (n) => Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));

/** FFT رادیکس-۲ (ورودی حقیقی، صفرافزایی تا توان ۲). خروجی: {freqs, mag} تا fs/2 */
export function spectrum(x, fs, { window = true } = {}) {
  let N = 1; while (N < x.length) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N);
  const w = window ? hann(x.length) : null;
  let wsum = 0;
  for (let i = 0; i < x.length; i++) { const wi = w ? w[i] : 1; re[i] = x[i] * wi; wsum += wi; }
  // bit reversal
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  const freqs = [], mag = [];
  for (let k = 0; k <= N / 2; k++) {
    freqs.push((k * fs) / N);
    mag.push((2 * Math.hypot(re[k], im[k])) / (wsum || 1));
  }
  return { freqs, mag };
}
/** قله طیف در بازه [fmin, fmax] با درون‌یابی سهمی */
export function peakIn({ freqs, mag }, fmin, fmax) {
  let bi = -1, bv = -1;
  for (let i = 1; i < freqs.length - 1; i++) {
    if (freqs[i] < fmin || freqs[i] > fmax) continue;
    if (mag[i] > bv) { bv = mag[i]; bi = i; }
  }
  if (bi < 1) return null;
  const a = mag[bi - 1], b = mag[bi], c = mag[bi + 1];
  const p = (0.5 * (a - c)) / ((a - 2 * b + c) || 1e-12);
  const df = freqs[1] - freqs[0];
  return { f: freqs[bi] + clamp(p, -0.5, 0.5) * df, amp: b, index: bi };
}
/** رگرسیون خطی y = a x + b و ضریب تعیین */
export function linreg(x, y) {
  const n = x.length;
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  const a = sxy / (sxx || 1e-12), b = my - a * mx;
  const r2 = sxx && syy ? (sxy * sxy) / (sxx * syy) : NaN;
  return { a, b, r2 };
}
/** حل دستگاه نرمال حداقل مربعات کوچک (برای کالیبراسیون نگاه) — گاوس با محورگیری */
export function solve(A, b) {
  const n = A.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r) => r[n]);
}

/** بوق هشدار با WebAudio */
let audioCtx = null;
export function beep(freq = 880, ms = 180, vol = 0.15) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; g.gain.value = vol;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + ms / 1000);
  } catch { /* بی‌صدا */ }
}

/* ============ نمودار زنده (Chart.js) ============ */
const PALETTE = ["#22d3ee", "#fbbf24", "#f472b6", "#34d399", "#a78bfa", "#f87171", "#60a5fa", "#fb923c"];
export class LiveChart {
  /**
   * opts: { title, kind: "time"|"xy"|"bar"|"hbar", series:[{label,color}], ymin, ymax, ylabel, xlabel,
   *         windowSec, xmin, xmax, height }
   */
  constructor(host, opts = {}) {
    this.o = { kind: "time", windowSec: 10, height: 220, ...opts };
    const box = document.createElement("div");
    box.className = "chart-box";
    box.innerHTML = `<div class="chart-title">${opts.title || ""}</div><div class="chart-wrap" style="height:${this.o.height}px"><canvas></canvas></div>`;
    host.appendChild(box);
    this.box = box;
    const cv = box.querySelector("canvas");
    const kind = this.o.kind;
    const series = (opts.series || [{ label: "" }]).map((s, i) => ({
      label: s.label, data: [], borderColor: s.color || PALETTE[i % PALETTE.length],
      backgroundColor: (s.color || PALETTE[i % PALETTE.length]) + (kind === "bar" || kind === "hbar" ? "cc" : "33"),
      borderWidth: kind === "bar" || kind === "hbar" ? 0 : 2, pointRadius: s.points ? 3 : 0, tension: 0,
      showLine: s.showLine !== false, borderDash: s.dash || [], fill: false, spanGaps: true,
    }));
    const grid = { color: "rgba(147,164,195,0.12)" }, tick = { color: "#93a4c3", font: { family: "Vazirmatn", size: 11 } };
    const isBar = kind === "bar" || kind === "hbar";
    if (typeof Chart === "undefined") { box.querySelector(".chart-wrap").textContent = "Chart.js بارگذاری نشد"; this.chart = null; return; }
    this.chart = new Chart(cv, {
      type: isBar ? "bar" : "line",
      data: { labels: [], datasets: series },
      options: {
        animation: false, responsive: true, maintainAspectRatio: false, parsing: isBar ? true : false,
        indexAxis: kind === "hbar" ? "y" : "x", normalized: true,
        plugins: { legend: { display: series.length > 1 && !isBar, labels: { color: "#e8eefc", font: { family: "Vazirmatn" }, boxWidth: 12 } },
                   tooltip: { enabled: true } },
        scales: isBar ? {
          x: { grid, ticks: tick, min: kind === "hbar" ? this.o.ymin : undefined, max: kind === "hbar" ? this.o.ymax : undefined },
          y: { grid, ticks: { ...tick, autoSkip: false }, min: kind === "bar" ? this.o.ymin : undefined, max: kind === "bar" ? this.o.ymax : undefined },
        } : {
          x: { type: "linear", grid, ticks: tick, min: this.o.xmin, max: this.o.xmax,
               title: { display: !!this.o.xlabel, text: this.o.xlabel || "", color: "#93a4c3" } },
          y: { grid, ticks: tick, min: this.o.ymin, max: this.o.ymax,
               title: { display: !!this.o.ylabel, text: this.o.ylabel || "", color: "#93a4c3" } },
        },
      },
    });
    this.dirty = false;
    this.timer = setInterval(() => { if (this.dirty && this.chart) { this.chart.update("none"); this.dirty = false; } }, 100);
  }
  /** افزودن نقطه به سری زمانی: values آرایه هم‌طول سری‌ها (null = بدون داده) */
  push(t, values) {
    if (!this.chart) return;
    const ds = this.chart.data.datasets;
    values.forEach((v, i) => { if (ds[i] && v !== undefined) ds[i].data.push({ x: t, y: v === null ? NaN : v }); });
    const tmin = t - this.o.windowSec;
    ds.forEach((d) => { while (d.data.length && d.data[0].x < tmin) d.data.shift(); });
    this.chart.options.scales.x.min = Math.max(0, tmin);
    this.chart.options.scales.x.max = Math.max(t, this.o.windowSec);
    this.dirty = true;
  }
  /** جایگزینی کامل داده سری i با نقاط {x,y} */
  setXY(i, pts) { if (!this.chart) return; this.chart.data.datasets[i].data = pts; this.dirty = true; }
  setBars(labels, values, colors) {
    if (!this.chart) return;
    this.chart.data.labels = labels;
    this.chart.data.datasets[0].data = values;
    if (colors) this.chart.data.datasets[0].backgroundColor = colors;
    this.dirty = true;
  }
  setRange(axis, min, max) { if (!this.chart) return; this.chart.options.scales[axis].min = min; this.chart.options.scales[axis].max = max; this.dirty = true; }
  clear() { if (!this.chart) return; this.chart.data.datasets.forEach((d) => (d.data = [])); this.dirty = true; }
}

/* ============ ترسیم ============ */
export function makeDraw(ctx, f) {
  const fs = f.W / 960;
  return {
    point(p, r = 3, color = "#22d3ee") {
      const q = f.X(p); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(q.x, q.y, r * fs, 0, Math.PI * 2); ctx.fill();
    },
    line(a, b, color = "#4f8cff", w = 2, dash = null) {
      const p = f.X(a), q = f.X(b);
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w * fs; ctx.lineCap = "round";
      if (dash) ctx.setLineDash(dash.map((d) => d * fs));
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.restore();
    },
    conns(lms, conns, color = "#4f8cff", w = 2) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w * fs; ctx.lineCap = "round"; ctx.beginPath();
      for (const c of conns) {
        const a = lms[c.start ?? c[0]], b = lms[c.end ?? c[1]];
        if (!a || !b) continue;
        const p = f.X(a), q = f.X(b); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      }
      ctx.stroke(); ctx.restore();
    },
    /** متن با پس‌زمینه؛ (x,y) پیکسل */
    label(text, x, y, { color = "#e8eefc", bg = "rgba(11,15,26,0.75)", size = 15, align = "center", bold = false } = {}) {
      ctx.save();
      ctx.font = `${bold ? "bold " : ""}${Math.round(size * fs)}px Vazirmatn, Tahoma`;
      ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.direction = /[\u0600-\u06FF]/.test(text) ? "rtl" : "ltr";
      const w = ctx.measureText(text).width, h = size * fs * 1.5;
      const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
      if (bg) { ctx.fillStyle = bg; ctx.fillRect(x0 - 6 * fs, y - h / 2, w + 12 * fs, h); }
      ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore();
    },
    /** کمان زاویه در رأس b */
    arc(a, b, c, color = "#fbbf24", r = 34) {
      const A = f.X(a), B = f.X(b), C = f.X(c);
      const a1 = Math.atan2(A.y - B.y, A.x - B.x), a2 = Math.atan2(C.y - B.y, C.x - B.x);
      let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 3 * fs; ctx.beginPath();
      ctx.arc(B.x, B.y, r * fs, a1, a1 + d, d < 0); ctx.stroke(); ctx.restore();
    },
    /** نوار افقی پیشرفت در گوشه */
    bar(x, y, w, h, frac, color = "#4f8cff", text = "") {
      ctx.save(); ctx.fillStyle = "rgba(11,15,26,0.75)"; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
      ctx.strokeStyle = "#26334d"; ctx.strokeRect(x, y, w, h); ctx.restore();
      if (text) this.label(text, x + w / 2, y + h / 2, { bg: null, size: 13 });
    },
    fs,
  };
}

/* ============ راه‌انداز آزمایشگاه ============ */
/**
 * config: {
 *   id, title, subtitle, models:["face",...], storageKey, taskType, metricLabel, eventLabels,
 *   concept (HTML), formula (HTML/LaTeX), steps:[..] (روش کار), exercises:[..], refs:[..],
 *   readouts:[{key,label,unit}], drawVideo (پیش‌فرض true),
 *   setup(ui) — ساخت کنترل‌ها و نمودارها پیش از شروع
 *   onFrame(f) — در هر تیک
 * }
 */
export function bootLab(config) {
  const $ = (s) => document.querySelector(s);
  document.title = `${config.title} | جلسه ۱۶ — سیستم‌های اندازه‌گیری و کنترل`;
  $("#dash-title").textContent = config.title;
  $("#dash-sub").innerHTML = (config.subtitle || "") +
    `<span class="model-tags">${(config.models || []).map((m) => `<span class="badge concept">${MODEL_LABEL[m] || m}</span>`).join("")}</span>`;
  $("#concept-body").innerHTML = config.concept || "";
  $("#formula-body").innerHTML = config.formula || "";
  $("#steps-list").innerHTML = (config.steps || []).map((s) => `<li>${s}</li>`).join("");
  $("#exercise-list").innerHTML = (config.exercises || []).map((s) => `<li>${s}</li>`).join("");
  $("#refs-list").innerHTML = (config.refs || []).map((s) => `<li>${s}</li>`).join("") || "<li>—</li>";
  if (window.renderMathInElement) {
    try { window.renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\(", right: "\\)", display: false }] }); } catch {}
  } else {
    window.addEventListener("load", () => {
      try { window.renderMathInElement?.(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\(", right: "\\)", display: false }] }); } catch {}
    });
  }

  const logger = initLogger(config);

  /* ---- کاشی‌های خوانش ---- */
  const roHost = $("#readouts");
  const roMap = {};
  const baseRO = [...(config.readouts || []), { key: "_fps", label: "نرخ فریم", unit: "fps" }];
  roHost.innerHTML = baseRO.map((r) => `<div class="ro" data-k="${r.key}"><div class="ro-v">—</div><div class="ro-l">${r.label}${r.unit ? ` <small>(${r.unit})</small>` : ""}</div></div>`).join("");
  baseRO.forEach((r) => (roMap[r.key] = roHost.querySelector(`[data-k="${r.key}"]`)));
  const ro = {
    set(key, value, state = "") {
      const el = roMap[key]; if (!el) return;
      el.querySelector(".ro-v").textContent = value;
      el.classList.remove("ok", "warn", "bad"); if (state) el.classList.add(state);
    },
  };

  /* ---- کنترل‌ها ---- */
  const ctlHost = $("#controls");
  const chartHost = $("#charts");
  const v = {};
  const ui = {
    v,
    slider({ key, label, min, max, step = 1, value, unit = "", onInput }) {
      const el = document.createElement("label"); el.className = "ctl";
      el.innerHTML = `<span>${label}: <b>${value}</b> ${unit}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}">`;
      const inp = el.querySelector("input"), b = el.querySelector("b");
      v[key] = +value;
      inp.addEventListener("input", () => { v[key] = +inp.value; b.textContent = inp.value; onInput?.(v[key]); });
      ctlHost.appendChild(el); return inp;
    },
    number({ key, label, value, step = "any", unit = "", onChange }) {
      const el = document.createElement("label"); el.className = "ctl inline";
      el.innerHTML = `<span>${label}${unit ? ` (${unit})` : ""}</span><input type="number" step="${step}" value="${value}">`;
      const inp = el.querySelector("input"); v[key] = +value;
      inp.addEventListener("input", () => { v[key] = +inp.value; onChange?.(v[key]); });
      ctlHost.appendChild(el); return inp;
    },
    toggle({ key, label, value = false, onChange }) {
      const el = document.createElement("label"); el.className = "ctl inline toggle";
      el.innerHTML = `<input type="checkbox" ${value ? "checked" : ""}><span>${label}</span>`;
      const inp = el.querySelector("input"); v[key] = !!value;
      inp.addEventListener("change", () => { v[key] = inp.checked; onChange?.(v[key]); });
      ctlHost.appendChild(el); return inp;
    },
    select({ key, label, options, value, onChange }) {
      const el = document.createElement("label"); el.className = "ctl inline";
      el.innerHTML = `<span>${label}</span><select>${options.map((o) => `<option value="${o.value}">${o.label}</option>`).join("")}</select>`;
      const s = el.querySelector("select"); s.value = value ?? options[0].value; v[key] = s.value;
      s.addEventListener("change", () => { v[key] = s.value; onChange?.(v[key]); });
      ctlHost.appendChild(el); return s;
    },
    button(label, fn, cls = "") {
      const b = document.createElement("button"); b.className = `btn small ${cls}`; b.textContent = label;
      b.addEventListener("click", fn); ctlHost.appendChild(b); return b;
    },
    html(html, host = "controls") {
      const d = document.createElement("div"); d.innerHTML = html;
      (host === "charts" ? chartHost : host === "below" ? $("#below-stage") : ctlHost).appendChild(d); return d;
    },
    chart(opts) { return new LiveChart(chartHost, opts); },
  };
  config.setup?.(ui);

  /* ---- راه‌اندازی ---- */
  const status = $("#load-status");
  const video = $("#cam-video");
  const canvas = $("#lab-canvas");
  const ctx = canvas.getContext("2d");
  let models = {}, primary = null, stopLoop = null, paused = false, mirror = true;

  async function start(fileUrl = null) {
    const btn = $("#start-btn");
    btn.disabled = true; $("#file-btn").disabled = true;
    status.classList.remove("error");
    try {
      if (stopLoop) { stopLoop(); stopLoop = null; }
      if (video.srcObject) { video.srcObject.getTracks().forEach((t) => t.stop()); video.srcObject = null; }
      if (fileUrl) {
        status.textContent = "۱) بارگذاری فایل ویدیو…";
        video.src = fileUrl; video.loop = true; video.muted = true;
        await video.play(); mirror = false;
      } else {
        status.textContent = "۱) درخواست دسترسی دوربین…";
        video.removeAttribute("src");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false,
        });
        video.srcObject = stream; await video.play(); mirror = true;
      }
      await new Promise((r) => (video.videoWidth ? r() : (video.onloadedmetadata = r)));
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      $("#stage").style.aspectRatio = `${canvas.width} / ${canvas.height}`;

      const need = (config.models || []).filter((m) => !models[m]);
      for (let i = 0; i < need.length; i++) {
        status.textContent = `۲) بارگذاری مدل ${MODEL_LABEL[need[i]]} (${toFa(i + 1)} از ${toFa(need.length)}) از CDN…`;
        models[need[i]] = await createModel(need[i], config.modelOptions?.[need[i]]);
      }
      primary = config.primary === null ? null : models[config.primary || config.models?.[0]];
      status.textContent = `آماده ✓ — ورودی: ${fileUrl ? "فایل ویدیو" : "دوربین"} | ${canvas.width}×${canvas.height}`;
      btn.textContent = "🔄 راه‌اندازی دوباره دوربین";
      btn.disabled = false; $("#file-btn").disabled = false;
      $("#pause-btn").disabled = false; $("#snap-btn").disabled = false;
      stopLoop = loop();
    } catch (err) {
      console.error(err);
      status.classList.add("error");
      status.textContent = "خطا: " + (err?.message || err) +
        " — دوربین فقط روی https یا localhost کار می‌کند؛ مدل‌ها و کتابخانه‌ها از CDN بارگذاری می‌شوند (اینترنت لازم است).";
      btn.disabled = false; $("#file-btn").disabled = false; btn.textContent = "تلاش دوباره";
    }
  }

  const t0 = performance.now();
  function loop() {
    let running = true, lastVT = -1, prev = performance.now(), fps = 30, res = null;
    const fpsHist = [];
    const f = {
      video, canvas, ctx, models, logger, ro, ui, v,
      get W() { return canvas.width; }, get H() { return canvas.height; },
      get mirror() { return mirror; },
      X(p) { return { x: (mirror ? 1 - p.x : p.x) * canvas.width, y: p.y * canvas.height }; },
      /** مستطیل پیکسلی (مختصات ویدیو) → مستطیل روی بوم با درنظرگرفتن آینه */
      box(bb) {
        const x = mirror ? canvas.width - (bb.originX + bb.width) : bb.originX;
        return { x, y: bb.originY, w: bb.width, h: bb.height };
      },
      run(name, src = video) { return models[name]?.run(src, performance.now()); },
    };
    f.draw = makeDraw(ctx, f);
    function tick(now) {
      if (!running) return;
      const dt = Math.min((now - prev) / 1000, 0.25); prev = now;
      if (paused) { requestAnimationFrame(tick); return; }
      let isNew = false;
      if (video.readyState >= 2 && video.currentTime !== lastVT) {
        lastVT = video.currentTime; isNew = true;
        fpsHist.push(now); while (fpsHist.length && now - fpsHist[0] > 1000) fpsHist.shift();
        fps = fpsHist.length;
        if (primary) { try { res = primary.run(video, now); } catch (e) { console.warn("استنتاج:", e); } }
      }
      if (config.drawVideo !== false) {
        ctx.save();
        if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      Object.assign(f, { now, t: (now - t0) / 1000, dt, fps, res, isNew });
      try { config.onFrame?.(f); } catch (e) { console.error("onFrame:", e); }
      ro.set("_fps", fps.toFixed(0), fps < 15 ? "warn" : "");
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    return () => { running = false; };
  }

  $("#start-btn").addEventListener("click", () => start());
  $("#file-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) start(URL.createObjectURL(file));
  });
  $("#file-btn").addEventListener("click", () => $("#file-input").click());
  $("#pause-btn").addEventListener("click", (e) => {
    paused = !paused; e.target.textContent = paused ? "▶ ادامه" : "⏸ توقف";
    if (video.src && !video.srcObject) paused ? video.pause() : video.play();
  });
  $("#snap-btn").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${config.storageKey}_${Date.now()}.png`; a.click();
  });

  return { ui, logger, ro };
}
