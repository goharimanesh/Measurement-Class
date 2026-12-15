/**
 * d05 — داشبورد ۵: فشارسنج نیشگون (Pinch Strength Meter)
 * ابزار اندازه‌گیری: HandLandmarker — فاصله نوک شست (لندمارک ۴) و اشاره (لندمارک ۸)
 * مفهوم اندازه‌گیری: چرا نرمال‌سازی با اندازه کف دست لازم است
 *
 * فاصله خام بر حسب پیکسل با نزدیک/دور شدن دست به دوربین شدیداً تغییر می‌کند؛
 * تقسیم آن بر «اندازه کف دست» (فاصله مچ ۰ تا مفصل پایه انگشت میانی ۹) این
 * اثر پرسپکتیو را حذف می‌کند و یک کمیت مستقل از فاصله دوربین به دست می‌دهد.
 */

import { bootDashboard, drawSkeleton, drawPoints, HAND_CONNECTIONS, dist } from "../core.js";

let reps = 0;
let state = "open";            // open → closing → closed
let pinchRatio = 1;
let rawPx = 0, spanPx = 1;
let hudReady = false;
const CLOSED_TH = 0.30;        // نسبت کمتر از این = نیشگون کامل
const OPEN_TH = 0.90;          // نسبت بیشتر از این = باز

bootDashboard(
  {
    title: "داشبورد ۵ — فشارسنج نیشگون",
    subtitle: "HandLandmarker — فاصله نوک شست (۴) و نوک اشاره (۸)، نرمال‌شده با اندازه کف دست",
    keyConcept: "چرا نرمال‌سازی با اندازه کف دست لازم است",
    conceptBody:
      "فاصله نوک شست و اشاره بر حسب پیکسل، با تغییر فاصله دست تا دوربین (اثر پرسپکتیو) و اندازه " +
      "دست افراد تغییر می‌کند — یعنی کمیت خام قابل مقایسه نیست. برای همین، این فاصله بر «اندازه کف " +
      "دست» (فاصله مچ تا پایه انگشت میانی) تقسیم می‌شود تا یک نسبت بی‌بعد به دست آید. هر دو مقدار " +
      "خام و نرمال‌شده در نمایشگر زیر دیده می‌شوند؛ دست را نزدیک و دور کنید تا تفاوت را ببینید.",
    kind: "hand",
    storageKey: "d05_pinch",
    taskType: "Hand",
    metricLabel: "نسبت نیشگون",
    eventLabels: { rep: "نیشگون کامل" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">شست و اشاره را کامل به هم بچسبانید و باز کنید</span>
      <span class="chip">تعداد نیشگون: <b id="hud-reps">۰</b></span>
      <span class="chip bad">فاصله خام: <b id="hud-raw">—</b> px</span>
      <span class="chip ok">نسبت نرمال‌شده: <b id="hud-norm">—</b></span>
      <span class="chip">اندازه کف دست: <b id="hud-span">—</b> px</span>`);
    hudReady = true;
  }

  const hand = res?.landmarks?.[0];
  if (hand) {
    drawSkeleton(ctx, hand, HAND_CONNECTIONS, { color: "#34d399", width: 3 });
    drawPoints(ctx, hand, { color: "#4f8cff", radius: 3, indices: [4, 8, 0, 9] });

    /* محاسبه فاصله خام و نرمال‌شده */
    rawPx = dist(hand[4], hand[8]) * W;               // فاصله نوک‌ها بر حسب پیکسل
    spanPx = dist(hand[0], hand[9]) * W || 1;          // اندازه کف دست بر حسب پیکسل
    pinchRatio = dist(hand[4], hand[8]) / Math.max(dist(hand[0], hand[9]), 1e-4);

    /* خط اتصال نوک انگشتان با رنگ متناسب فشار */
    ctx.save();
    ctx.strokeStyle = pinchRatio < CLOSED_TH ? "#fbbf24" : "#22d3ee";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(hand[4].x * W, hand[4].y * H);
    ctx.lineTo(hand[8].x * W, hand[8].y * H);
    ctx.stroke();
    ctx.restore();

    /* شمارش تکرار با ماشین حالت (شروع از باز) */
    if (state === "open" && pinchRatio < CLOSED_TH) state = "closed";
    if (state === "closed" && pinchRatio > OPEN_TH) {
      state = "open";
      reps++;
      logger.record({ confidenceAvg: 1, metricValue: pinchRatio, eventFlag: "rep" });
    }
  }

  /* رسم گیج عمودی نسبت نیشگون */
  drawMeter(ctx, W, H, pinchRatio);

  document.getElementById("hud-reps").textContent = toFa(reps);
  document.getElementById("hud-raw").textContent = rawPx.toFixed(0);
  document.getElementById("hud-norm").textContent = pinchRatio.toFixed(2);
  document.getElementById("hud-span").textContent = spanPx.toFixed(0);
}

/** گیج عمودی: از بالا (باز 1.5) تا پایین (فشرده 0) */
function drawMeter(ctx, W, H, ratio) {
  const x = W - 70, h = H * 0.6, top = H * 0.2;
  ctx.save();
  ctx.fillStyle = "#0b0f1acc";
  ctx.fillRect(x - 24, top, 48, h);
  ctx.strokeStyle = "#26334d";
  ctx.strokeRect(x - 24, top, 48, h);
  // ناحیه فشرده
  const posOf = (r) => top + h * (1 - Math.min(r, 1.5) / 1.5);
  ctx.fillStyle = "rgba(251,191,36,0.25)";
  ctx.fillRect(x - 24, posOf(CLOSED_TH), 48, top + h - posOf(CLOSED_TH));
  // ستون فعلی
  const grad = ctx.createLinearGradient(0, top, 0, top + h);
  grad.addColorStop(0, "#22d3ee");
  grad.addColorStop(1, "#fbbf24");
  ctx.fillStyle = grad;
  ctx.fillRect(x - 20, posOf(ratio), 40, top + h - posOf(ratio));
  // خطوط آستانه
  ctx.strokeStyle = "#f87171";
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(x - 30, posOf(CLOSED_TH)); ctx.lineTo(x + 30, posOf(CLOSED_TH));
  ctx.moveTo(x - 30, posOf(OPEN_TH)); ctx.lineTo(x + 30, posOf(OPEN_TH));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#e8eefc";
  ctx.font = "bold 20px Vazirmatn, Tahoma";
  ctx.textAlign = "center";
  ctx.fillText("نیشگون", x, top - 14);
  ctx.fillText(ratio.toFixed(2), x, top + h + 26);
  ctx.restore();
}

function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
