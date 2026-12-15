/**
 * d09 — داشبورد ۹: شمارنده پلک (سبک دروغ‌سنج)
 * ابزار اندازه‌گیری: FaceLandmarker — شکل ترکیبی eyeBlink (فاصله پلک بالا/پایین)
 * مفهوم اندازه‌گیری: آستانه هیسترزیس برای جلوگیری از شمارش نادرست
 *
 * دو شمارنده هم‌زمان اجرا می‌شود:
 *   - شمارنده ساده (تک‌آستانه 0.35): با لرزش نمره حول آستانه، چندبار شمرده می‌شود!
 *   - شمارنده هیسترزیس (بسته >0.5، باز <0.25): هر پلک فقط یک‌بار.
 * اجرای جلسه ۳۰ ثانیه‌ای با دکمه شروع و نرخ پلک در دقیقه در پایان.
 */

import { bootDashboard, getBlendshape, avg } from "../core.js";

const SESSION_LEN = 30;         // طول جلسه (ثانیه)
const SIMPLE_TH = 0.35;         // آستانه تک‌سطحی شمارنده ساده
const CLOSE_TH = 0.50;          // آستانه بسته‌شدن در هیسترزیس
const OPEN_TH = 0.25;           // آستانه بازشدن در هیسترزیس

let session = null;             // {start, elapsed, running}
let blinkScore = 0, eyeState = "open";
let simpleCount = 0, simpleArmed = true, histCount = 0;
let hudReady = false;
let lastSimpleCount = 0, lastHistCount = 0;

bootDashboard(
  {
    title: "داشبورد ۹ — شمارنده پلک (سبک دروغ‌سنج)",
    subtitle: "FaceLandmarker — فاصله پلک بالا/پایین و شمارش ۳۰ ثانیه‌ای",
    keyConcept: "آستانه هیسترزیس برای جلوگیری از شمارش نادرست",
    conceptBody:
      "نمره پلک (از blendshapes) نویز دارد و حول یک آستانه لرزش می‌کند. شمارنده تک‌آستانه‌ای، هر " +
      "بار که نمره از آستانه عبور کند شمارش می‌کند و در یک پلک واقعی ممکن است چندبار بشمارد. راه‌حل " +
      "استاندارد، هیسترزیس است: بسته‌شدن با آستانه بالاتر (0.5) و بازشدن با آستانه پایین‌تر (0.25) — " +
      "بین این دو، سیستم به حالت قبلی وفادار می‌ماند. دو شمارنده را مقایسه کنید.",
    kind: "face",
    storageKey: "d09_blink",
    taskType: "Face",
    metricLabel: "نمره پلک",
    eventLabels: { blink: "پلک", session: "پایان جلسه" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, dt, fps, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">جلسه ۳۰ ثانیه‌ای — به دوربین نگاه کنید</span>
      <button class="btn small" id="session-btn">▶ شروع جلسه ۳۰ ثانیه‌ای</button>
      <span class="chip" id="timer-chip">زمان باقی‌مانده: <b>۳۰.۰</b></span>
      <span class="chip ok">هیسترزیس: <b id="hud-h">۰</b></span>
      <span class="chip bad">تک‌آستانه: <b id="hud-s">۰</b></span>
      <span class="chip">نمره پلک: <b id="hud-score">۰.۰۰</b></span>
      <span class="chip">FPS: <b id="hud-fps">—</b></span>`);
    document.getElementById("session-btn").addEventListener("click", startSession);
    hudReady = true;
  }

  /* محاسبه نمره پلک از blendshapes */
  blinkScore = avg([getBlendshape(res, "eyeBlinkLeft"), getBlendshape(res, "eyeBlinkRight")]);

  /* شمارنده ساده (تک‌آستانه) — قربانی نویز */
  if (simpleArmed && blinkScore > SIMPLE_TH) {
    simpleCount++;
    simpleArmed = false;
  } else if (!simpleArmed && blinkScore < SIMPLE_TH) {
    simpleArmed = true; // بدون هیسترزیس: هر عبور یک شمارش
  }

  /* شمارنده هیسترزیس — مقاوم به نویز */
  if (eyeState === "open" && blinkScore > CLOSE_TH) {
    eyeState = "closed";
    histCount++;
    logger.record({ confidenceAvg: 1, metricValue: blinkScore, eventFlag: "blink" });
  } else if (eyeState === "closed" && blinkScore < OPEN_TH) {
    eyeState = "open";
  }

  /* مدیریت جلسه ۳۰ ثانیه‌ای */
  if (session?.running) {
    session.elapsed += dt;
    const remain = Math.max(0, SESSION_LEN - session.elapsed);
    document.querySelector("#timer-chip b").textContent = remain.toFixed(1) + " ثانیه";
    if (session.elapsed >= SESSION_LEN) {
      session.running = false;
      logger.record({ confidenceAvg: 1, metricValue: histCount, eventFlag: "session" });
      drawResult(ctx, W, H, histCount, simpleCount);
    }
  }

  /* ترسیم وضعیت پلک و شاخص‌ها */
  drawStatus(ctx, W, H);

  document.getElementById("hud-h").textContent = toFa(histCount);
  document.getElementById("hud-s").textContent = toFa(simpleCount);
  document.getElementById("hud-score").textContent = blinkScore.toFixed(2);
  document.getElementById("hud-fps").textContent = fps.toFixed(0);
}

function startSession() {
  session = { elapsed: 0, running: true };
  simpleCount = 0; histCount = 0; simpleArmed = true; eyeState = "open";
  document.getElementById("session-btn").disabled = true;
  document.getElementById("session-btn").textContent = "در حال اندازه‌گیری…";
}

function drawStatus(ctx, W, H) {
  ctx.save();
  // نوار نمره پلک با دو آستانه هیسترزیس
  const bw = W * 0.55, bx = (W - bw) / 2, by = 40, bh = 22;
  ctx.fillStyle = "#0b0f1acc";
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = "#26334d";
  ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = "#4f8cff";
  ctx.fillRect(bx, by, bw * Math.min(blinkScore, 1), bh);
  // خطوط آستانه
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 3;
  for (const [th, label] of [[CLOSE_TH, "بسته > 0.5"], [OPEN_TH, "باز < 0.25"], [SIMPLE_TH, "تک‌آستانه 0.35"]]) {
    const x = bx + bw * th;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(x, by - 8);
    ctx.lineTo(x, by + bh + 8);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = th === SIMPLE_TH ? "#f87171" : "#fbbf24";
    ctx.font = "14px Vazirmatn, Tahoma";
    ctx.textAlign = "center";
    ctx.fillText(label, x, by - 14);
  }
  // وضعیت چشم
  ctx.font = "bold 30px Vazirmatn, Tahoma";
  ctx.fillStyle = eyeState === "closed" ? "#f87171" : "#34d399";
  ctx.textAlign = "center";
  ctx.fillText(
    eyeState === "closed" ? "😐 چشم بسته (هیسترزیس)" : "👁 چشم باز (هیسترزیس)",
    W / 2, by + bh + 50
  );
  ctx.restore();
}

function drawResult(ctx, W, H, hCount, sCount) {
  ctx.save();
  ctx.fillStyle = "rgba(11,15,26,0.85)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 40px Vazirmatn, Tahoma";
  ctx.textAlign = "center";
  ctx.fillText("نتیجه جلسه ۳۰ ثانیه‌ای", W / 2, H / 2 - 60);
  ctx.font = "bold 32px Vazirmatn, Tahoma";
  ctx.fillStyle = "#34d399";
  ctx.fillText(`شمارنده هیسترزیس: ${toFa(hCount)} پلک  (${(hCount * 2).toFixed(0)} در دقیقه)`, W / 2, H / 2);
  ctx.fillStyle = "#f87171";
  ctx.fillText(`شمارنده تک‌آستانه: ${toFa(sCount)} پلک  (${(sCount * 2).toFixed(0)} در دقیقه)`, W / 2, H / 2 + 50);
  ctx.fillStyle = "#e8eefc";
  ctx.font = "18px Vazirmatn, Tahoma";
  ctx.fillText("اختلاف این دو، هزینه نداشتن هیسترزیس است.", W / 2, H / 2 + 105);
  ctx.restore();
  document.getElementById("session-btn").disabled = false;
  document.getElementById("session-btn").textContent = "▶ شروع جلسه دوباره";
}

function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
