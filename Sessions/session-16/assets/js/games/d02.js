/**
 * d02 — داشبورد ۲: پدال دست و توپ آجری
 * ابزار اندازه‌گیری: HandLandmarker — مرکز کف دست (میانگین نقاط ۰ و ۹) → موقعیت پدال
 * مفهوم اندازه‌گیری: تأخیر نمونه‌برداری و فیلتر هموارسازی (One Euro)
 *
 * نمایش آموزشی: موقعیت خام پدال (قرمز) و موقعیت فیلترشده (سبز) هم‌زمان رسم می‌شوند
 * تا کاربر اثر هموارسازی و تأخیر آن را مستقیم ببیند.
 */

import { bootDashboard, drawPoints, drawSkeleton, HAND_CONNECTIONS, OneEuroFilter, clamp } from "../core.js";

let filterOn = true;
let filterX, filterY;
let ball, bricks, score, lives, started;
let rawX = 0.5, filtX = 0.5, filterErr = 0;
let hudReady = false;
let logTimer = 0;

bootDashboard(
  {
    title: "داشبورد ۲ — پدال دست و توپ آجری",
    subtitle: "HandLandmarker — مرکز کف دست به‌عنوان ورودی پدال",
    keyConcept: "تأخیر نمونه‌برداری و فیلتر هموارسازی (One Euro)",
    conceptBody:
      "موقعیت خام کف دست در هر فریم با «تأخیر نمونه‌برداری» (حداقل یک دوره فریم، حدود ۳۳ میلی‌ثانیه در " +
      "۳۰ فریم بر ثانیه) به بازی می‌رسد و علاوه بر آن نویز دارد. فیلتر One Euro این نویز را هموار می‌کند " +
      "اما خودش تأخیر می‌افزاید. پدال قرمز موقعیت خام و پدال سبز موقعیت فیلترشده است — فاصله این دو، " +
      "«خطای فیلتر» است و در پنل ثبت اندازه‌گیری به‌عنوان metric_value ثبت می‌شود.",
    kind: "hand",
    storageKey: "d02_paddle",
    taskType: "Hand",
    metricLabel: "خطای فیلتر",
    eventLabels: { score: "امتیاز", miss: "باخت" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, fps, dt, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    initGame();
    setHud(`
      <label class="inline"><input type="checkbox" id="oe-toggle" checked> فیلتر One Euro فعال</label>
      <span class="chip">امتیاز: <b id="hud-score">۰</b></span>
      <span class="chip">جان: <b id="hud-lives">۳</b></span>
      <span class="chip">FPS: <b id="hud-fps">—</b></span>
      <span class="chip">تأخیر نمونه‌برداری ≈ <b id="hud-delay">—</b> ms</span>
      <span class="chip ok">خطای فیلتر: <b id="hud-err">—</b></span>`);
    document.getElementById("oe-toggle").addEventListener("change", (e) => { filterOn = e.target.checked; });
    hudReady = true;
  }

  /* موقعیت پدال از مرکز کف دست */
  let hand = null;
  if (res?.landmarks?.length) {
    hand = res.landmarks[0];
    drawSkeleton(ctx, hand, HAND_CONNECTIONS, { color: "#4f8cff88", width: 2 });
    drawPoints(ctx, hand, { color: "#4f8cff", radius: 3 });
    rawX = clamp((hand[0].x + hand[9].x) / 2, 0, 1); // مرکز کف دست
  }

  const now = performance.now() / 1000;
  filtX = filterOn && hand
    ? Filtered(rawX, now)
    : rawX;
  filterErr = Math.abs(rawX - filtX) * W; // خطای فیلتر بر حسب پیکسل

  const paddleH = 16, paddleW = W * 0.22;
  const paddleY = H - paddleH - 10;

  /* فیزیک توپ (بر اساس dt واقعی — مستقل از نرخ فریم) */
  if (started && ball) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < ball.r || ball.x > W - ball.r) ball.vx *= -1;
    if (ball.y < ball.r) ball.vy *= -1;

    // برخورد با آجرها
    for (const b of bricks) {
      if (b.alive &&
        ball.x > b.x && ball.x < b.x + b.w && ball.y > b.y && ball.y < b.y + b.h) {
        b.alive = false;
        ball.vy *= -1;
        score++;
        logger.record({ confidenceAvg: hand ? 1 : 0, metricValue: filterErr, eventFlag: "score" });
        if (bricks.every((x) => !x.alive)) initGame();
        break;
      }
    }

    // برخورد با پدال فیلترشده
    const px = filtX * W - paddleW / 2;
    if (ball.vy > 0 && ball.y + ball.r > paddleY &&
        ball.y + ball.r < paddleY + paddleH + 14 &&
        ball.x > px - 8 && ball.x < px + paddleW + 8) {
      ball.vy = -Math.abs(ball.vy);
      ball.vx += ((ball.x - (px + paddleW / 2)) / (paddleW / 2)) * 90; // زاویه برخورد
    }

    // از دست رفتن توپ
    if (ball.y > H + 20) {
      lives--;
      started = false;
      logger.record({ confidenceAvg: hand ? 1 : 0, metricValue: filterErr, eventFlag: "miss" });
      if (lives <= 0) { score = 0; lives = 3; }
    }
  }

  /* ترسیم */
  drawScene(ctx, W, H, paddleW, paddleH, paddleY);

  /* HUD زنده */
  document.getElementById("hud-score").textContent = toFa(score);
  document.getElementById("hud-lives").textContent = toFa(lives);
  document.getElementById("hud-fps").textContent = fps.toFixed(0);
  document.getElementById("hud-delay").textContent = ((1 / Math.max(fps, 1)) * 1000).toFixed(0);
  document.getElementById("hud-err").textContent = filterErr.toFixed(1) + " px";

  /* ثبت دوره‌ای داده برای نظارت (هر ۰٫۵ ثانیه یک فریم) */
  logTimer += dt;
  if (logTimer > 0.5 && hand) {
    logTimer = 0;
    logger.record({ confidenceAvg: 1, metricValue: filterErr, eventFlag: "" });
  }
}

/* کلاس فیلتر که بین فریم‌ها state حفظ می‌کند */
let euro = null;
function Filtered(x, t) {
  if (!euro) euro = new OneEuroFilter(30, 1.0, 0.02, 1.0);
  if (euro.xPrev === null || Math.abs(x - euro.xPrev) > 0.3) euro = new OneEuroFilter(30, 1.0, 0.02, 1.0); // دست عوض شد
  return euro.filter(x, t);
}

function initGame() {
  filterX = 0.5; filtX = 0.5;
  euro = null;
  ball = { x: 480, y: 400, r: 10, vx: 130, vy: -210 };
  bricks = [];
  const cols = 6, rows = 3, bw = 120, bh = 28, gap = 12;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      bricks.push({ x: c * (bw + gap) + 30, y: 40 + r * (bh + gap), w: bw, h: bh, alive: true, hue: 200 + r * 20 });
  score = 0; lives = 3; started = true;
}

function drawScene(ctx, W, H, paddleW, paddleH, paddleY) {
  // آجرها
  for (const b of bricks) {
    if (!b.alive) continue;
    ctx.fillStyle = `hsl(${b.hue}, 70%, 55%)`;
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  // پدال خام (قرمز) — فقط برای مشاهده اثر فیلتر
  ctx.fillStyle = "rgba(248,113,113,0.55)";
  ctx.fillRect(rawX * W - paddleW / 2, paddleY, paddleW, paddleH);
  // پدال فیلترشده (سبز) — پدال واقعی بازی
  ctx.fillStyle = "#34d399";
  ctx.fillRect(filtX * W - paddleW / 2, paddleY, paddleW, paddleH);
  // توپ
  if (ball) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = "#fbbf24";
    ctx.fill();
  }
  if (!started) {
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 30px Vazirmatn, Tahoma";
    ctx.textAlign = "center";
    ctx.fillText("توپ از دست رفت — برای ادامه کف دست را پشت توپ ببرید", W / 2, H / 2);
    // راه‌اندازی مجدد خودکار پس از ۱٫۵ ثانیه (فقط یک‌بار زمان‌بندی می‌شود)
    if (!restarting) {
      restarting = true;
      setTimeout(() => {
        ball = { x: filtX * W, y: H - 120, r: 10, vx: 120, vy: -230 };
        started = true;
        restarting = false;
      }, 1500);
    }
  }
}

let restarting = false;

function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
