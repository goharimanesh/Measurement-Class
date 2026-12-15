/**
 * d11 — داشبورد ۱۱: چالش تعادل (ایستادن روی یک پا)
 * ابزار اندازه‌گیری: PoseLandmarker + تخمین مرکز جرم (COM) با نقاط کلیدی وزن‌دهی‌شده
 * مفهوم اندازه‌گیری: خطای مدل در تقریب مرکز جرم با نقاط کلیدی محدود
 *
 * COM واقعی از ۷۰+ نقطه اندازه‌گیری در آزمایشگاه سنجش می‌شود؛ اینجا با ۹ نقطه کلیدی و
 * وزن‌های تقریبی (اقتباس درس‌گونه از جدول Dempster) تخمین زده می‌شود — یعنی خود مدل یک
 * خطای سیستماتیک به اندازه‌گیری اضافه می‌کند که در «محدودیت مدل» بحث می‌شود.
 * سناریو: ۳۰ ثانیه ایستادن روی یک پا؛ منحنی جابجایی COM و انحراف معیار آن رسم می‌شود.
 */

import { bootDashboard, drawSkeleton, drawPoints, POSE_CONNECTIONS, clamp } from "../core.js";

const SESSION_LEN = 30;      // طول چالش (ثانیه)
const SWAY_LIMIT = 0.12;     // حداکثر انحراف COM از خط مبنا (نرمال‌شده) → باخت

/* وزن تقریبی نقاط کلیدی برای COM (مجموع = ۱) — تقریب درس‌گونه، نه مدل آنتروپومتریک دقیق */
const COM_WEIGHTS = [
  [0, 0.08],      // سر (تقریب با نقطه بینی)
  [11, 0.125], [12, 0.125],  // شانه‌ها
  [23, 0.14], [24, 0.14],    // لگن
  [13, 0.03], [14, 0.03],    // آرنج‌ها
  [15, 0.025], [16, 0.025],  // مچ‌ها
  [25, 0.11], [26, 0.11],    // زانوها
  [27, 0.03], [28, 0.03],    // مچ پا
];

let session = null;            // {elapsed, running, comX[], baseline}
let com = { x: 0.5, y: 0.5 };
let sway = 0;                  // انحراف معیار متحرک COM.x
let hudReady = false;

bootDashboard(
  {
    title: "داشبورد ۱۱ — چالش تعادل (ایستادن روی یک پا)",
    subtitle: "PoseLandmarker + تخمین مرکز جرم از نقاط کلیدی",
    keyConcept: "خطای مدل در تقریب مرکز جرم با نقاط کلیدی محدود",
    conceptBody:
      "مرکز جرم واقعی بدن در آزمایشگاه با نیروپلتفرم اندازه‌گیری می‌شود؛ این داشبورد آن را با فقط " +
      "۱۳ نقطه کلیدی و وزن‌های تقریبی تخمین می‌زند. تفاوت این تخمین با مقدار واقعی یک خطای مدل است " +
      "که به داده اضافه می‌شود — باز هم به‌عنوان عدم قطعیت سیستماتیک، مستقل از نویز تشخیص نقاط.",
    kind: "pose",
    storageKey: "d11_balance",
    taskType: "Pose",
    metricLabel: "نوسان COM (std)",
    eventLabels: { ok: "تعادل موفق", fail: "از تعادل خارج" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, dt, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <button class="btn small" id="start-balance">▶ شروع چالش ۳۰ ثانیه‌ای (یک پا)</button>
      <span class="chip warn">تایمر: <b id="hud-time">۳۰.۰</b> ثانیه</span>
      <span class="chip">نوسان COM (std): <b id="hud-sway">—</b></span>
      <span class="chip ok">امتیاز پایداری: <b id="hud-stab">—</b></span>
      <span class="chip">حالت: <b id="hud-mode">آماده</b></span>`);
    document.getElementById("start-balance").addEventListener("click", startSession);
    hudReady = true;
  }

  const lms = res?.landmarks?.[0];
  if (lms) {
    drawSkeleton(ctx, lms, POSE_CONNECTIONS, { color: "#22d3ee", width: 4 });
    drawPoints(ctx, lms, { color: "#4f8cff", radius: 5, indices: COM_WEIGHTS.map((w) => w[0]) });

    /* تخمین COM با وزن‌دهی نقاط (فقط نقاط با visibility کافی) */
    let wx = 0, wy = 0, wsum = 0;
    for (const [idx, w] of COM_WEIGHTS) {
      const p = lms[idx];
      const vis = p.visibility ?? 1;
      if (vis > 0.3) { wx += p.x * w; wy += p.y * w; wsum += w; }
    }
    if (wsum > 0.5) {
      com.x = wx / wsum;
      com.y = wy / wsum;
    }

    /* اجرای چالش */
    if (session?.running) {
      session.elapsed += dt;
      session.comX.push(com.x);

      // انحراف معیار متحرک روی ۵ ثانیه آخر
      const win = session.comX.slice(-Math.round(5 / Math.max(dt, 1e-3)));
      const mean = win.reduce((a, b) => a + b, 0) / win.length;
      sway = Math.sqrt(win.reduce((s, v) => s + (v - mean) ** 2, 0) / win.length);

      // خط مبنا = میانگین ۱ ثانیه اول
      if (session.elapsed < 1) session.baseline = com.x;

      const dev = Math.abs(com.x - session.baseline);
      if (dev > SWAY_LIMIT) {
        // از تعادل خارج شد
        session.running = false;
        logger.record({ confidenceAvg: visAvg(lms), metricValue: sway * 100, eventFlag: "fail" });
        setMode("باخت — از تعادل خارج شدید");
      } else if (session.elapsed >= SESSION_LEN) {
        session.running = false;
        logger.record({ confidenceAvg: visAvg(lms), metricValue: sway * 100, eventFlag: "ok" });
        setMode("موفق ✓ ۳۰ ثانیه تعادل کامل");
      }

      document.getElementById("hud-time").textContent =
        Math.max(0, SESSION_LEN - session.elapsed).toFixed(1);
    }

    /* امتیاز پایداری */
    const stability = clamp(100 - sway * 800, 0, 100);
    document.getElementById("hud-sway").textContent = (sway * 100).toFixed(1);
    document.getElementById("hud-stab").textContent = stability.toFixed(0) + "٪";
  }

  /* ترسیم منحنی COM و نشانگر */
  drawCom(ctx, W, H, lms, session);
}

function startSession() {
  session = { elapsed: 0, running: true, comX: [], baseline: 0.5 };
  sway = 0;
  setMode("در حال اندازه‌گیری — روی یک پا بایستید");
  document.getElementById("start-balance").disabled = true;
}

function setMode(text) {
  const el = document.getElementById("hud-mode");
  if (el) el.textContent = text;
  if (session && !session.running) {
    const btn = document.getElementById("start-balance");
    btn.disabled = false;
    btn.textContent = "▶ چالش دوباره";
  }
}

/** منحنی جابجایی COM.x در زمان + نقطه COM روی بدن + خط مبنای باخت */
function drawCom(ctx, W, H, lms, sess) {
  ctx.save();

  // نشانگر COM روی بدن
  ctx.beginPath();
  ctx.arc(com.x * W, com.y * H, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  ctx.font = "bold 15px Vazirmatn, Tahoma";
  ctx.fillStyle = "#fbbf24";
  ctx.fillText("COM", com.x * W + 16, com.y * H);

  // خط مبنا
  if (sess?.running) {
    ctx.strokeStyle = "#f87171";
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo((sess.baseline - SWAY_LIMIT) * W, 0);
    ctx.lineTo((sess.baseline - SWAY_LIMIT) * W, H);
    ctx.moveTo((sess.baseline + SWAY_LIMIT) * W, 0);
    ctx.lineTo((sess.baseline + SWAY_LIMIT) * W, H);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // منحنی COM.x در زمان (سمت چپ کادر)
  if (sess && sess.comX.length > 1) {
    const gw = W * 0.3, gh = H * 0.35, gx = 20, gy = H - gh - 20;
    ctx.fillStyle = "rgba(11,15,26,0.8)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "#26334d";
    ctx.strokeRect(gx, gy, gw, gh);
    const xs = sess.comX;
    const mn = Math.min(...xs), mx = Math.max(...xs);
    const span = Math.max(mx - mn, 0.02);
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.beginPath();
    xs.forEach((v, i) => {
      const px = gx + (i / xs.length) * gw;
      const py = gy + gh - ((v - mn) / span) * gh;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = "#93a4c3";
    ctx.font = "12px Vazirmatn, Tahoma";
    ctx.textAlign = "right";
    ctx.fillText("منحنی COM در زمان", gx + gw - 6, gy + 16);
  }
  ctx.restore();
}

function visAvg(lms) {
  const vs = lms.map((l) => l.visibility ?? 1);
  return vs.reduce((a, b) => a + b, 0) / vs.length;
}
function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
