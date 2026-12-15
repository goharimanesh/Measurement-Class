/**
 * d04 — داشبورد ۴: برش میوه با حرکت دست
 * ابزار اندازه‌گیری: HandLandmarker — بردار جابجایی نوک اشاره (لندمارک ۸) بین فریم‌ها
 * مفهوم اندازه‌گیری: نویز تفاضلی در تخمین سرعت
 *
 * سرعت = |Δp| / Δt : تفاضل گرفتن از موقعیت نویزدار، نویز را بزرگ می‌کند.
 * HUD هم سرعت خام (نویزی) و هم سرعت هموارشده با EMA را نشان می‌دهد.
 */

import { bootDashboard, drawSkeleton, HAND_CONNECTIONS } from "../core.js";

let fruits = [];
let trail = [];               // مسیر نوک انگشت برای افکت تیغه
let prevTip = null, prevT = null;
let rawSpeed = 0, smoothSpeed = 0;
let score = 0;
let spawnTimer = 0;
let hudReady = false;
const SLICE_SPEED_TH = 0.55;  // آستانه سرعت برش (واحد نرمال‌شده بر ثانیه)

bootDashboard(
  {
    title: "داشبورد ۴ — برش میوه با حرکت دست",
    subtitle: "HandLandmarker — بردار جابجایی نوک اشاره بین فریم‌ها",
    keyConcept: "نویز تفاضلی در تخمین سرعت",
    conceptBody:
      "سرعت دست از تقسیم جابجایی بین دو فریم به فاصله زمانی آن دو فریم به‌دست می‌آید. موقعیت هر فریم " +
      "نویز کوچکی دارد و این نویز در تفاضل تقویت می‌شود؛ به‌خصوص وقتی دست تقریباً ساکن است، سرعت " +
      "اندازه‌گیری‌شده به‌جای صفر، عددی لرزان است. سرعت خام و سرعت هموارشده (EMA) را در مقایسه کنید.",
    kind: "hand",
    storageKey: "d04_slice",
    taskType: "Hand",
    metricLabel: "سرعت دست",
    eventLabels: { score: "برش موفق", miss: "میوه سقوط" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, dt, fps, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">دست را سریع روی میوه‌ها بکشید تا برش بخورند</span>
      <span class="chip">امتیاز: <b id="hud-score">۰</b></span>
      <span class="chip">سرعت خام (نویزی): <b id="hud-raw">۰.۰۰</b></span>
      <span class="chip ok">سرعت هموار (EMA): <b id="hud-sm">۰.۰۰</b></span>
      <span class="chip">FPS: <b id="hud-fps">—</b></span>`);
    hudReady = true;
  }

  /* سرعت نوک اشاره از بردار جابجایی بین فریم‌ها */
  let hand = res?.landmarks?.[0];
  if (hand) {
    drawSkeleton(ctx, hand, HAND_CONNECTIONS, { color: "#4f8cff", width: 2 });
    const tip = hand[8]; // نوک انگشت اشاره
    const t = performance.now() / 1000;
    if (prevTip && prevT && dt > 0) {
      rawSpeed = Math.hypot(tip.x - prevTip.x, tip.y - prevTip.y) / Math.max(dt, 1e-3);
      smoothSpeed = smoothSpeed * 0.85 + rawSpeed * 0.15; // EMA برای مقایسه
    }
    prevTip = { x: tip.x, y: tip.y };
    prevT = t;
    trail.push({ x: tip.x, y: tip.y, life: 0.35 });
  } else {
    prevTip = null;
    rawSpeed *= 0.9;
  }
  trail = trail.filter((p) => (p.life -= dt) > 0);

  /* تولید میوه‌ها */
  spawnTimer += dt;
  if (spawnTimer > 1.1) {
    spawnTimer = 0;
    fruits.push({
      x: W * (0.15 + Math.random() * 0.7),
      y: H + 30,
      vx: (Math.random() - 0.5) * 120,
      vy: -(380 + Math.random() * 140),
      r: 26 + Math.random() * 12,
      hue: Math.floor(Math.random() * 360),
      sliced: false,
      half: 0,
    });
  }

  /* فیزیک و برخورد */
  const tipNow = hand?.[8];
  for (const f of fruits) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += 500 * dt; // گرانش
    if (!f.sliced && tipNow && rawSpeed > SLICE_SPEED_TH) {
      const d = Math.hypot(tipNow.x * W - f.x, tipNow.y * H - f.y);
      if (d < f.r + 14) {
        f.sliced = true;
        f.half = 0.5;
        score++;
        logger.record({ confidenceAvg: 1, metricValue: rawSpeed, eventFlag: "score" });
      }
    }
  }
  // میوه‌های خارج‌شده
  fruits = fruits.filter((f) => {
    if (f.y > H + 60 && !f.sliced) {
      logger.record({ confidenceAvg: 1, metricValue: 0, eventFlag: "miss" });
      return false;
    }
    if (f.sliced) { f.half += dt * 2; return f.half < 1.2; }
    return true;
  });

  /* ترسیم */
  drawScene(ctx, W, H);

  /* HUD زنده */
  document.getElementById("hud-score").textContent = toFa(score);
  document.getElementById("hud-raw").textContent = rawSpeed.toFixed(2);
  document.getElementById("hud-sm").textContent = smoothSpeed.toFixed(2);
  document.getElementById("hud-fps").textContent = fps.toFixed(0);
}

function drawScene(ctx, W, H) {
  // میوه‌ها
  ctx.save();
  for (const f of fruits) {
    ctx.fillStyle = `hsl(${f.hue}, 72%, 58%)`;
    if (f.sliced) {
      // دو نیمه در حال جدا شدن
      const off = f.half * 30;
      ctx.beginPath(); ctx.arc(f.x - off, f.y, f.r * (1 - f.half * 0.3), 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(f.x + off, f.y, f.r * (1 - f.half * 0.3), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath(); ctx.arc(f.x - f.r * 0.3, f.y - f.r * 0.3, f.r * 0.25, 0, Math.PI * 2); ctx.fill();
    }
  }
  // مسیر تیغه (تریل نوک انگشت)
  for (const p of trail) {
    ctx.strokeStyle = `rgba(34,211,238,${p.life / 0.35})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(p.x * W, p.y * H, 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  // راهنمای سرعت
  ctx.font = "bold 22px Vazirmatn, Tahoma";
  ctx.textAlign = "center";
  ctx.fillStyle = rawSpeed > SLICE_SPEED_TH ? "#34d399" : "#93a4c3";
  ctx.fillText(
    rawSpeed > SLICE_SPEED_TH ? "⚡ سرعت کافی برای برش!" : "حرکت دست آهسته است — سریع‌تر بکشید",
    W / 2, H - 24
  );
  ctx.restore();
}

function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
