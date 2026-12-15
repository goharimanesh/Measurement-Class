/**
 * core.js — هسته مشترک تمام داشبوردهای اندازه‌گیری
 * درس سیستم‌های اندازه‌گیری و کنترل — جلسه شانزدهم (MediaPipe)
 *
 * وظایف این ماژول:
 *  ۱) بارگذاری MediaPipe Tasks Vision از CDN رسمی (vision_bundle.mjs + wasm)
 *  ۲) ساخت HandLandmarker / PoseLandmarker / FaceLandmarker با runningMode="VIDEO"
 *  ۳) مدیریت دوربین و حلقه فریم (rAF) همراه با محاسبه FPS
 *  ۴) ابزارهای ترسیم نقاط کلیدی و اسکلت روی Canvas
 *  ۵) راه‌اندازی خودکار قالب داشبورد (bootDashboard)
 *
 * نکته عملکردی: استنتاج MediaPipe در این پروژه روی WASM/GPU delegate اجرا می‌شود؛
 * حلقه رندر از requestAnimationFrame استفاده می‌کند و تشخیص فقط زمانی انجام می‌شود
 * که فریم ویدیویی جدیدی رسیده باشد (video.currentTime تغییر کرده باشد) تا رشته اصلی
 * بلاک نشود. برای سناریوهای بسیار سنگین می‌توان استنتاج را به Web Worker منتقل کرد
 * (OffscreenCanvas)؛ در این پروژه برای سادگی و سازگاری، تشخیصِ شرطی‌شده به فریم
 * جدید کافی و بهینه است.
 */

import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  FaceLandmarker,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs";

import { initLogger } from "./logger.js";

/* ---------- ثابت‌ها ---------- */
export const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";

const MODEL_URLS = {
  hand: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  pose: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  face: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
};

export const COURSE_SHORT = "درس سیستم‌های اندازه‌گیری و کنترل — جلسه ۱۶ | دکتر مسعود گوهری منش";

/* اتصالات ۲۱ نقطه‌ای دست */
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],           // شست
  [0, 5], [5, 6], [6, 7], [7, 8],           // اشاره
  [5, 9], [9, 10], [10, 11], [11, 12],      // middle
  [9, 13], [13, 14], [14, 15], [15, 16],    // ring
  [13, 17], [17, 18], [18, 19], [19, 20],   // pinky
  [0, 17],                                   // کف دست
];

/* اتصالات ۳۳ نقطه‌ای بدن (زیرمجموعه رسم استاندارد) */
export const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [15, 17], [15, 19], [15, 21], [17, 19],
  [16, 18], [16, 20], [16, 22], [18, 20],
  [23, 25], [24, 26], [25, 27], [26, 28],
  [27, 29], [28, 30], [27, 31], [28, 32],
  [29, 31], [30, 32],
  [23, 27], [24, 28],
];

/* زیرمجموعه‌ای از نقاط چهره برای رسم مouth contour + ابروها (سبک‌تر از کل ۴۶۸ نقطه) */
export const FACE_KEY_POINTS = [
  61, 291, 13, 14, 0, 17,          // گوشه‌ها و مرکز دهان
  105, 334, 159, 145,              // ابروها و پلک‌ها
];

/* ---------- توابع کمکی ریاضی ---------- */
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** زاویه داخلی مفصل b بین دو استخوان a→b و b→c (بر حسب درجه) */
export function angleAt(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const m1 = Math.hypot(v1.x, v1.y) || 1e-6;
  const m2 = Math.hypot(v2.x, v2.y) || 1e-6;
  return (Math.acos(clamp(dot / (m1 * m2), -1, 1)) * 180) / Math.PI;
}

/**
 * فیلتر One Euro — فیلتر هموارسازی تطبیقی با تأخیر کم؛
 * برای نشان دادن مفهوم «فیلتر هموارسازی» در داشبورد پدال دست استفاده می‌شود.
 */
export class OneEuroFilter {
  constructor(freq = 30, minCutoff = 1.0, beta = 0.02, dCutoff = 1.0) {
    this.freq = freq; this.minCutoff = minCutoff;
    this.beta = beta; this.dCutoff = dCutoff;
    this.xPrev = null; this.dxPrev = 0; this.tPrev = null;
  }
  #alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(x, tSec) {
    if (this.xPrev === null) { this.xPrev = x; this.tPrev = tSec; return x; }
    const dt = Math.max(tSec - this.tPrev, 1e-4);
    const dx = (x - this.xPrev) / dt;
    const edx = this.dCutoff === null ? dx : this.dxPrev + this.#alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.xPrev + this.#alpha(cutoff, dt) * (x - this.xPrev);
    this.xPrev = out; this.dxPrev = edx; this.tPrev = tSec;
    return out;
  }
}

/* ---------- MediaPipe ---------- */
let visionPromise = null;

/** بارگذاری یک‌باره فایل‌های wasm از CDN رسمی */
export function getVision() {
  if (!visionPromise) visionPromise = FilesetResolver.forVisionTasks(WASM_URL);
  return visionPromise;
}

/**
 * ساخت لندمارکر مناسب با runningMode="VIDEO" (برای داشتن اطلاعات حرکت بین فریم‌ها)
 * kind: "hand" | "pose" | "face"
 */
export async function createLandmarker(kind) {
  const vision = await getVision();
  const base = {
    baseOptions: { modelAssetPath: MODEL_URLS[kind], delegate: "GPU" },
    runningMode: "VIDEO",
  };
  try {
    if (kind === "hand") {
      return await HandLandmarker.createFromOptions(vision, {
        ...base, numHands: 2,
      });
    }
    if (kind === "pose") {
      return await PoseLandmarker.createFromOptions(vision, { ...base, numPoses: 1 });
    }
    if (kind === "face") {
      return await FaceLandmarker.createFromOptions(vision, {
        ...base, numFaces: 1, outputFaceBlendshapes: true,
      });
    }
  } catch (err) {
    // اگر GPU delegate در این مرورگر در دسترس نبود، به CPU برمی‌گردیم
    console.warn("GPU delegate ناموفق؛ تلاش با CPU:", err);
    const cpu = { ...base, baseOptions: { ...base.baseOptions, delegate: "CPU" } };
    if (kind === "hand") return await HandLandmarker.createFromOptions(vision, { ...cpu, numHands: 2 });
    if (kind === "pose") return await PoseLandmarker.createFromOptions(vision, { ...cpu, numPoses: 1 });
    if (kind === "face") return await FaceLandmarker.createFromOptions(vision, { ...cpu, numFaces: 1, outputFaceBlendshapes: true });
  }
  throw new Error("نوع لندمارکر نامعتبر: " + kind);
}

/** دریافت جریان ویدیو از دوربین کاربر */
export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" },
    audio: false,
  });
  video.srcObject = stream;
  await new Promise((resolve) => {
    if (video.readyState >= 2 && video.videoWidth > 0) return resolve();
    video.onloadeddata = resolve;
  });
  await video.play();
  return stream;
}

/** میانگین اطمینان تشخیص؛ برای ستون confidence_avg پنل ثبت داده */
export function avgConfidence(res, kind) {
  try {
    if (!res) return 0;
    if (kind === "hand") {
      const scores = (res.handednesses || res.handedness || [])
        .map((h) => h?.[0]?.score).filter((s) => typeof s === "number");
      return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    }
    if (kind === "pose") {
      const lms = res.landmarks?.[0];
      if (!lms) return 0;
      const vis = lms.map((l) => l.visibility ?? 1);
      return vis.reduce((a, b) => a + b, 0) / vis.length;
    }
    if (kind === "face") {
      // مدل چهره امتیاز هر نقطه را منتشر نمی‌کند؛ اگر visibility موجود باشد از آن،
      // وگرنه با وجودِ تشخیص موفق، مقدار ۱ به‌عنوان اطمینان ثبت می‌شود.
      const lms = res.landmarks?.[0];
      if (!lms) return 0;
      const vis = lms.map((l) => l.visibility).filter((v) => typeof v === "number");
      return vis.length ? vis.reduce((a, b) => a + b, 0) / vis.length : 1;
    }
    return 0;
  } catch { return 0; }
}

/* ---------- ترسیم ---------- */
export function drawPoints(ctx, lms, { color = "#22d3ee", radius = 4, indices = null } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  lms.forEach((p, i) => {
    if (indices && !indices.includes(i)) return;
    ctx.beginPath();
    ctx.arc(p.x * ctx.canvas.width, p.y * ctx.canvas.height, radius, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

export function drawSkeleton(ctx, lms, conns, { color = "#4f8cff", width = 3 } = {}) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  conns.forEach(([a, b]) => {
    if (!lms[a] || !lms[b]) return;
    ctx.beginPath();
    ctx.moveTo(lms[a].x * ctx.canvas.width, lms[a].y * ctx.canvas.height);
    ctx.lineTo(lms[b].x * ctx.canvas.width, lms[b].y * ctx.canvas.height);
    ctx.stroke();
  });
  ctx.restore();
}

/* ---------- حلقه فریم ---------- */
/**
 * حلقه‌ای که در هر تیک:
 *   - dt و FPS محاسبه می‌کند (برای بحث «نوسان نرخ فریم»)
 *   - فقط وقتی فریم ویدیویی جدید رسیده، detectForVideo اجرا می‌کند
 * onFrame آرگشانی با {now, dt, fps, res, isNew, video, canvas} دریافت می‌کند.
 * مقدار بازگشتی: تابع توقف.
 */
export function makeLoop({ video, landmarker, onFrame }) {
  let lastVideoTime = -1;
  let prev = performance.now();
  let fps = 30;
  let lastRes = null;
  let running = true;

  function tick(now) {
    if (!running) return;
    const dt = Math.min((now - prev) / 1000, 0.2);
    prev = now;
    fps = fps * 0.9 + (1 / Math.max(dt, 1e-4)) * 0.1;

    let isNew = false;
    if (landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      isNew = true;
      try { lastRes = landmarker.detectForVideo(video, now); }
      catch (err) { console.warn("خطای استنتاج:", err); }
    }
    onFrame({ now, dt, fps, res: lastRes, isNew });
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return () => { running = false; };
}

/* ---------- راه‌انداز داشبورد ---------- */
/**
 * bootDashboard: متن‌های جعبه اندازه‌گیری و پنل ثبت را تنظیم می‌کند، دکمه شروع را
 * به دوربین+مدل وصل می‌کند و حلقه فریم را با callback بازی اجرا می‌کند.
 *
 * config: { title, subtitle, keyConcept, conceptBody, kind, storageKey,
 *           taskType, metricLabel, eventLabels, dimVideo }
 * onReady(frame): frame = {now, dt, fps, res, isNew, video, canvas, ctx, landmarker, logger, setHud}
 */
export function bootDashboard(config, onFrameReady) {
  const $ = (s) => document.querySelector(s);

  document.title = `${config.title} | ${COURSE_SHORT}`;
  $("#dash-title").textContent = config.title;
  $("#dash-sub").textContent = config.subtitle || "";
  $("#key-sentence").textContent = `این بازی در واقع یک آزمایش اندازه‌گیری است: ${config.keyConcept}`;
  $("#concept-body").textContent = config.conceptBody || "";

  const logger = initLogger(config);
  const status = $("#load-status");

  $("#start-btn").addEventListener("click", async () => {
    const btn = $("#start-btn");
    btn.disabled = true;
    btn.textContent = "در حال بارگذاری…";
    status.classList.remove("error");
    try {
      status.textContent = "۱) درخواست دسترسی دوربین…";
      const video = $("#cam-video");
      await startCamera(video);

      const stage = $("#stage");
      stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
      const canvas = $("#game-canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      if (config.dimVideo) stage.classList.add("dim");

      let landmarker = null;
      if (config.kind) {
        status.textContent = "۲) بارگذاری مدل MediaPipe از CDN (چند ثانیه طول می‌کشد)…";
        landmarker = await createLandmarker(config.kind);
      }

      status.textContent = "آماده ✓ — دوربین فعال است.";
      btn.textContent = "دوربین و مدل فعال‌اند";

      const ctx = canvas.getContext("2d");
      const setHud = (html) => { $("#hud").innerHTML = html; };

      makeLoop({
        video, landmarker,
        onFrame: (f) => {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          onFrameReady({
            ...f, video, canvas, ctx, landmarker, logger, setHud,
          });
        },
      });
    } catch (err) {
      console.error(err);
      status.classList.add("error");
      status.textContent =
        "خطا در راه‌اندازی: " + (err?.message || err) +
        " — توجه: دسترسی دوربین فقط با اجرای پروژه از طریق سرور محلی (https یا localhost) کار می‌کند.";
      btn.disabled = false;
      btn.textContent = "تلاش دوباره";
    }
  });
}

/** خواندن شکل‌های ترکیبی چهره (blendshapes) به‌صورت راحت */
export function getBlendshape(res, name) {
  const cats = res?.faceBlendshapes?.[0]?.categories;
  if (!cats) return 0;
  const c = cats.find((x) => x.categoryName === name);
  return c ? c.score : 0;
}
export const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
