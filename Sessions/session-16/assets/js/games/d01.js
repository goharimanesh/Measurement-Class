/**
 * d01 — داشبورد ۱: سنگ کاغذ قیچی دستی (دو نفره)
 * ابزار اندازه‌گیری: HandLandmarker (۲۱ نقطه) + دسته‌بندی حرکت از روی وضعیت انگشت‌ها
 * مفهوم اندازه‌گیری: تأثیر آستانه اطمینان (confidence threshold) بر نتیجه داوری
 */

import {
  bootDashboard, drawPoints, drawSkeleton, HAND_CONNECTIONS,
} from "../core.js";

let threshold = 0.5;   // آستانه اطمینان قابل تنظیم توسط کاربر
let detected = {};     // دست‌های تشخیص‌داده‌شده در فریم جاری
let resultText = "هنوز داوری انجام نشده است — دو دست را جلوی دوربین بگیرید و «داوری» را بزنید";
let wins = { 1: 0, 2: 0, draw: 0 };
let hudReady = false;

bootDashboard(
  {
    title: "داشبورد ۱ — سنگ کاغذ قیچی دستی (دو نفره)",
    subtitle: "HandLandmarker با ۲۱ نقطه کلیدی و دسته‌بندی حرکت دست",
    keyConcept: "تأثیر آستانه اطمینان بر نتیجه داوری خودکار",
    conceptBody:
      "مدل دست برای هر فریم یک «امتیاز اطمینان» تولید می‌کند. با کشیدن اسلایدر آستانه، دست‌هایی که " +
      "امتیازشان کمتر از آستانه است قرمز و «ردشده» می‌شوند و در داوری شرکت نمی‌کنند. با پایین آوردن " +
      "آستانه، دست‌های مبهم و لرزان هم داوری می‌شوند (خطای اندازه‌گیری) و با بالا بردن آن، لحظات " +
      "واقعی هم ممکن است حذف شوند (کاهش حجم نمونه مؤثر). این همان نقش آستانه تصمیم‌گیری در " +
      "سیستم‌های اندازه‌گیری است.",
    kind: "hand",
    storageKey: "d01_rps",
    taskType: "Hand",
    metricLabel: "آستانه اطمینان",
    eventLabels: { p1: "امتیاز بازیکن ۱", p2: "امتیاز بازیکن ۲", draw: "مساوی", rejected: "ردشده" },
  },
  onFrame // این تابع در هر فریم صدا زده می‌شود
);

function onFrame(frame) {
  const { ctx, res, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <label class="inline">آستانه اطمینان:
        <input type="range" id="th-slider" min="0.1" max="0.9" step="0.05" value="${threshold}">
        <b id="th-val">${threshold.toFixed(2)}</b>
      </label>
      <button class="btn small" id="referee-btn">⚖ داوری این دست</button>
      <span class="chip" id="score-chip">برد بازیکن ۱: <b>۰</b> | برد بازیکن ۲: <b>۰</b> | مساوی: <b>۰</b></span>
      <span class="chip">دست‌های معتبر: <b id="live-count">۰</b></span>`);
    document.getElementById("th-slider").addEventListener("input", (e) => {
      threshold = parseFloat(e.target.value);
      document.getElementById("th-val").textContent = threshold.toFixed(2);
    });
    document.getElementById("referee-btn").addEventListener("click", () => referee(logger));
    hudReady = true;
  }

  /* ۱) تشخیص و دسته‌بندی دست‌ها */
  detected = {};
  if (res?.landmarks?.length) {
    const handScores = res.handednesses || res.handedness || [];
    res.landmarks.forEach((lms, i) => {
      const score = handScores[i]?.[0]?.score ?? 1;
      const side = handScores[i]?.[0]?.categoryName ?? "Hand";
      detected[i] = {
        score, side, lms,
        rejected: score < threshold,      // قاعده آستانه اطمینان
        gesture: classify(lms),
      };
    });
  }

  /* ۲) ترسیم: دست معتبر سبز، دست ردشده قرمز */
  ctx.save();
  ctx.font = "bold 22px Vazirmatn, Tahoma";
  ctx.textAlign = "center";
  Object.values(detected).forEach((h) => {
    const color = h.rejected ? "#f87171" : "#34d399";
    drawSkeleton(ctx, h.lms, HAND_CONNECTIONS, { color, width: 3 });
    drawPoints(ctx, h.lms, { color, radius: 4 });
    const p = h.lms[0];
    ctx.fillStyle = color;
    ctx.fillText(
      `${h.gesture.icon} ${h.side === "Left" ? "چپ" : "راست"} — اطمینان ${h.score.toFixed(2)}${h.rejected ? " (ردشده)" : ""}`,
      p.x * W, (p.y - 0.05) * H
    );
  });
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 26px Vazirmatn, Tahoma";
  ctx.fillText(resultText, W / 2, H - 18);
  ctx.restore();

  /* ۳) HUD زنده */
  const live = document.getElementById("live-count");
  if (live) live.textContent = toFa(Object.values(detected).filter((h) => !h.rejected).length);
}

/* ---------- دسته‌بندی ژست از روی نقاط کلیدی ---------- */
function countExtended(lms) {
  let n = 0;
  // چهار انگشت: نوک (8,12,16,20) بالاتر از مفصل میانی (6,10,14,18)
  for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
    if (lms[tip].y < lms[pip].y) n++;
  }
  // شست: فاصله نوک شست (4) تا پایه pinky (17) نسبت به مفصل 2 تا 17
  const dTip = Math.hypot(lms[4].x - lms[17].x, lms[4].y - lms[17].y);
  const dJoint = Math.hypot(lms[2].x - lms[17].x, lms[2].y - lms[17].y);
  if (dTip > dJoint * 1.15) n++;
  return n;
}

function classify(lms) {
  const n = countExtended(lms);
  if (n >= 4) return { name: "کاغذ", icon: "✋" };
  if (n >= 2) return { name: "قیچی", icon: "✌️" };
  return { name: "سنگ", icon: "✊" };
}

/* ---------- داوری دو نفره ---------- */
function referee(logger) {
  const hands = Object.values(detected);
  const accepted = hands.filter((h) => !h.rejected);
  if (accepted.length < 2) {
    resultText = "دو دست معتبر (سبز) لازم است — آستانه را پایین بیاورید یا دست‌ها را بهتر جلوی دوربین بگیرید.";
    logger.record({ confidenceAvg: 0, metricValue: threshold, eventFlag: "rejected" });
    return;
  }
  const [h1, h2] = accepted;
  const r1 = h1.gesture.name, r2 = h2.gesture.name;
  let who = 0;
  if (r1 !== r2) {
    const beats = { "سنگ": "قیچی", "قیچی": "کاغذ", "کاغذ": "سنگ" };
    who = beats[r1] === r2 ? 1 : 2;
  }
  const conf = (h1.score + h2.score) / 2;
  if (who === 0) {
    wins.draw++;
    resultText = "مساوی!";
    logger.record({ confidenceAvg: conf, metricValue: threshold, eventFlag: "draw" });
  } else {
    wins[who]++;
    resultText = `برد بازیکن ${who === 1 ? "۱" : "۲"} — ${who === 1 ? r1 : r2} بر ${who === 1 ? r2 : r1}`;
    logger.record({ confidenceAvg: conf, metricValue: threshold, eventFlag: "p" + who });
  }
  const chip = document.getElementById("score-chip");
  if (chip) chip.innerHTML = `برد بازیکن ۱: <b>${toFa(wins[1])}</b> | برد بازیکن ۲: <b>${toFa(wins[2])}</b> | مساوی: <b>${toFa(wins.draw)}</b>`;
}

function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
