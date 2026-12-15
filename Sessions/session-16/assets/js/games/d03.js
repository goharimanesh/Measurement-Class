/**
 * d03 — داشبورد ۳: پرتو انرژی دو دستی
 * ابزار اندازه‌گیری: HandLandmarker (دو دست) — حفظ وضعیت ۴ ثانیه
 * مفهوم اندازه‌گیری: دقت اندازه‌گیری «مدت زمان» با نوسان نرخ فریم
 *
 * تایمر شارژ با dt واقعی هر فریم پیش می‌رود؛ اگر نرخ فریم بیفتد، اندازه‌گیری
 * مدت‌زمان کج‌وکوله می‌شود — این دقیقاً همان بحث «مرجع زمانی» است.
 * HUD نشان‌دهنده نوسان dt در ۶۰ فریم آخر (jitter) است.
 */

import { bootDashboard, drawSkeleton, drawPoints, HAND_CONNECTIONS, dist } from "../core.js";

const HOLD_TARGET = 4.0;       // هدف: ۴ ثانیه حفظ وضعیت
const DIST_TH = 0.32;          // آستانه فاصله دو کف دست (نرمال‌شده)
let charge = 0;                // مدت نگه‌داشت تجمعی (ثانیه)
let beamFlash = 0;             // انیمیشن شلیک
let fireCount = 0;
let frameDts = [];             // برای محاسبه jitter
let hudReady = false;

bootDashboard(
  {
    title: "داشبورد ۳ — پرتو انرژی دو دستی",
    subtitle: "HandLandmarker با دو دست — شارژ پرتو با حفظ وضعیت ۴ ثانیه",
    keyConcept: "دقت اندازه‌گیری «مدت زمان» با نوسان نرخ فریم",
    conceptBody:
      "تایمر شارژ از جمع dt فریم‌ها ساخته می‌شود. اگر نرخ فریم بین ۳۰ و ۶۰ نوسان کند، همان ۴ ثانیهٔ " +
      "واقعی با خطایی در حد ده‌ها تا صدها میلی‌ثانیه اندازه‌گیری می‌شود. نوار «jitter» در بالای صفحه، " +
      "پراکندگی dt در ۶۰ فریم آخر را نشان می‌دهد — هرچه بزرگ‌تر، ساعتِ اندازه‌گیری نامطمئن‌تر.",
    kind: "hand",
    storageKey: "d03_beam",
    taskType: "Hand",
    metricLabel: "مدت نگه‌داشت (ثانیه)",
    eventLabels: { ok: "شلیک موفق", interrupted: "قطع شارژ" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, dt, fps, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">هدف: دو کف دست را نزدیک هم نگه دارید (${toFa(HOLD_TARGET)} ثانیه)</span>
      <span class="chip">FPS: <b id="hud-fps">—</b></span>
      <span class="chip bad">jitter (پراکندگی dt): <b id="hud-jit">—</b> ms</span>
      <span class="chip ok">شلیک موفق: <b id="hud-fire">۰</b></span>`);
    hudReady = true;
  }

  frameDts.push(dt);
  if (frameDts.length > 60) frameDts.shift();
  const jit = frameDts.length > 10
    ? (Math.max(...frameDts) - Math.min(...frameDts)) * 1000
    : 0;

  /* دو دست */
  const hands = res?.landmarks || [];
  hands.forEach((lms) => {
    drawSkeleton(ctx, lms, HAND_CONNECTIONS, { color: "#22d3ee", width: 3 });
    drawPoints(ctx, lms, { color: "#22d3ee", radius: 4 });
  });

  let holding = false;
  if (hands.length === 2) {
    const p1 = { x: (hands[0][0].x + hands[0][9].x) / 2, y: (hands[0][0].y + hands[0][9].y) / 2 };
    const p2 = { x: (hands[1][0].x + hands[1][9].x) / 2, y: (hands[1][0].y + hands[1][9].y) / 2 };
    const d = dist(p1, p2);
    holding = d < DIST_TH;

    // نمایش خط فاصله دو دست
    ctx.save();
    ctx.strokeStyle = holding ? "#34d399" : "#f87171";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(p1.x * W, p1.y * H);
    ctx.lineTo(p2.x * W, p2.y * H);
    ctx.stroke();
    ctx.font = "bold 20px Vazirmatn, Tahoma";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.textAlign = "center";
    ctx.fillText(`فاصله: ${d.toFixed(2)} ${holding ? "✓ در محدوده" : "✗ بیش از حد"}`,
      ((p1.x + p2.x) / 2) * W, ((p1.y + p2.y) / 2) * H - 20);
    ctx.restore();
  }

  /* منطق شارژ و شلیک */
  if (holding) {
    charge += dt;
    if (charge >= HOLD_TARGET) {
      beamFlash = 0.8;
      fireCount++;
      logger.record({ confidenceAvg: 1, metricValue: charge, eventFlag: "ok" });
      charge = 0;
    }
  } else {
    if (charge > 0.3) logger.record({ confidenceAvg: hands.length === 2 ? 1 : 0, metricValue: charge, eventFlag: "interrupted" });
    charge = Math.max(0, charge - dt * 1.5); // تخلیه سریع‌تر از شارژ
  }
  if (beamFlash > 0) beamFlash -= dt;

  /* ترسیم نوار شارژ و افکت پرتو */
  const barW = W * 0.6, barH = 26, bx = (W - barW) / 2, by = H - 70;
  ctx.save();
  ctx.fillStyle = "#0b0f1a";
  ctx.strokeStyle = "#26334d";
  ctx.lineWidth = 2;
  ctx.fillRect(bx, by, barW, barH);
  ctx.strokeRect(bx, by, barW, barH);
  const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  grad.addColorStop(0, "#22d3ee");
  grad.addColorStop(1, "#4f8cff");
  ctx.fillStyle = grad;
  ctx.fillRect(bx, by, barW * clamp01(charge / HOLD_TARGET), barH);
  ctx.fillStyle = "#e8eefc";
  ctx.font = "bold 18px Vazirmatn, Tahoma";
  ctx.textAlign = "center";
  ctx.fillText(`شارژ: ${charge.toFixed(2)} / ${HOLD_TARGET.toFixed(2)} ثانیه`, W / 2, by + barH + 24);

  if (beamFlash > 0) {
    ctx.fillStyle = `rgba(34,211,238,${beamFlash})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 44px Vazirmatn, Tahoma";
    ctx.fillText("⚡ پرتو شلیک شد! ⚡", W / 2, H / 2);
  }
  if (hands.length < 2) {
    ctx.fillStyle = "rgba(248,113,113,0.85)";
    ctx.font = "bold 24px Vazirmatn, Tahoma";
    ctx.fillText("دو دست را جلوی دوربین بگیرید", W / 2, H / 2);
  }
  ctx.restore();

  /* HUD زنده */
  document.getElementById("hud-fps").textContent = fps.toFixed(0);
  document.getElementById("hud-jit").textContent = jit.toFixed(1);
  document.getElementById("hud-fire").textContent = toFa(fireCount);
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
