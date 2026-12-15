/**
 * d07 — داشبورد ۷: گیج احساسات چهره
 * ابزار اندازه‌گیری: FaceLandmarker با ۴۶۸ نقطه کلیدی + شکل‌های ترکیبی چهره (blendshapes)
 * مفهوم اندازه‌گیری: اندازه‌گیری غیرمستقیم (کمیت مشتق‌شده)
 *
 * «احساسات» مستقیماً قابل اندازه‌گیری نیست؛ آنچه اندازه‌گیری می‌شود موقعیت گوشه‌های
 * دهان و ابروهاست و احساسات یک کمیت مشتق‌شده از این نقاط است — یک اندازه‌گیری غیرمستقیم
 * با یک مدل واسط (نگاشت هندسه به سه حالت خوشحال / خنثی / ناراحت).
 */

import { bootDashboard, drawPoints, FACE_KEY_POINTS, getBlendshape, avg, clamp } from "../core.js";

let mood = "خنثی";
let moodHistory = { "خوشحال": 0, "خنثی": 0, "ناراحت": 0 };
let hudReady = false;

bootDashboard(
  {
    title: "داشبورد ۷ — گیج احساسات چهره",
    subtitle: "FaceLandmarker با ۴۶۸ نقطه — نگاشت گوشه دهان/ابرو به سه حالت",
    keyConcept: "اندازه‌گیری غیرمستقیم (کمیت مشتق‌شده)",
    conceptBody:
      "هیچ سنسوری «شادی» را مستقیم نمی‌خواند؛ این داشبورد موقعیت هندسی چهره را اندازه می‌گیرد " +
      "(نمره لبخند و ابرو از blendshapes) و سپس با یک مدل واسط به سه حالت نگاشت می‌کند. هر خطای " +
      "کوچک در نقاط ۴۶۸گانه به خطای کمیت مشتق‌شده منتقل می‌شود — این دقیقاً ماهیت اندازه‌گیری " +
      "غیرمستقیم است.",
    kind: "face",
    storageKey: "d07_mood",
    taskType: "Face",
    metricLabel: "شاخص لبخند",
    eventLabels: { state: "تغییر حالت" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">لبخند بزنید، خنثی بمانید یا ابروها را گره بزنید</span>
      <span class="chip">شاخص لبخند: <b id="hud-smile">۰.۰۰</b></span>
      <span class="chip bad">شاخص اخم: <b id="hud-frown">۰.۰۰</b></span>
      <span class="chip">شمارش حالت‌ها — خوشحال: <b id="hud-h">۰</b> | خنثی: <b id="hud-n">۰</b> | ناراحت: <b id="hud-s">۰</b></span>`);
    hudReady = true;
  }

  const lms = res?.landmarks?.[0];
  if (!lms) {
    ctx.save();
    ctx.font = "bold 24px Vazirmatn, Tahoma";
    ctx.fillStyle = "#f87171";
    ctx.textAlign = "center";
    ctx.fillText("چهره داخل کادر نیست", W / 2, H / 2);
    ctx.restore();
    return;
  }

  /* کمیت‌های مستقیم: شکل‌های ترکیبی چهره */
  const smile = avg([getBlendshape(res, "mouthSmileLeft"), getBlendshape(res, "mouthSmileRight")]);
  const frown = avg([getBlendshape(res, "mouthFrownLeft"), getBlendshape(res, "mouthFrownRight")]) +
                avg([getBlendshape(res, "browDownLeft"), getBlendshape(res, "browDownRight")]) * 0.5;
  const happyIndex = smile - frown * 0.8;

  /* نگاشت به سه حالت (مدل واسط اندازه‌گیری غیرمستقیم) */
  const newMood = happyIndex > 0.32 ? "خوشحال" : happyIndex < -0.12 ? "ناراحت" : "خنثی";
  if (newMood !== mood) {
    mood = newMood;
    moodHistory[mood]++;
    logger.record({ confidenceAvg: 1, metricValue: happyIndex, eventFlag: "state" });
  }

  /* ترسیم زیرمجموعه نقاط چهره + گیج نیم‌دایره‌ای */
  drawPoints(ctx, lms, { color: "#22d3ee", radius: 2, indices: FACE_KEY_POINTS });
  drawGauge(ctx, W, H, happyIndex, mood);

  document.getElementById("hud-smile").textContent = smile.toFixed(2);
  document.getElementById("hud-frown").textContent = frown.toFixed(2);
  document.getElementById("hud-h").textContent = toFa(moodHistory["خوشحال"]);
  document.getElementById("hud-n").textContent = toFa(moodHistory["خنثی"]);
  document.getElementById("hud-s").textContent = toFa(moodHistory["ناراحت"]);
}

/** گیج نیم‌دایره‌ای از -1 (ناراحت) تا +1 (خوشحال) */
function drawGauge(ctx, W, H, idx, moodLabel) {
  const cx = W / 2, cy = H * 0.62, r = Math.min(W, H) * 0.24;
  const a0 = Math.PI, a1 = 0; // نیم‌دایره بالایی
  const ang = a0 - ((clamp(idx, -1, 1) + 1) / 2) * Math.PI;

  ctx.save();
  // قوس پس‌زمینه: سه بخش رنگی
  const sectors = [
    [-1, -0.12, "#f87171"], [-0.12, 0.32, "#93a4c3"], [0.32, 1, "#34d399"],
  ];
  for (const [lo, hi, color] of sectors) {
    const s = a0 - ((lo + 1) / 2) * Math.PI;
    const e = a0 - ((hi + 1) / 2) * Math.PI;
    ctx.beginPath();
    ctx.arc(cx, cy, r, s, e);
    ctx.strokeStyle = color + "66";
    ctx.lineWidth = 26;
    ctx.stroke();
  }
  // عقربه
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * (r - 14), cy - Math.sin(ang) * (r - 14));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  // برچسب حالت
  ctx.font = "bold 34px Vazirmatn, Tahoma";
  ctx.textAlign = "center";
  ctx.fillStyle = moodLabel === "خوشحال" ? "#34d399" : moodLabel === "ناراحت" ? "#f87171" : "#93a4c3";
  ctx.fillText(moodLabel, cx, cy + 46);
  ctx.restore();
}

function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
