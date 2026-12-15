/**
 * d06 — داشبورد ۶: مجسمه چوبی (Wooden Man) با Pose
 * ابزار اندازه‌گیری: PoseLandmarker (۳۳ نقطه) — محاسبه زاویه مفاصل از روی بردارهای استخوان
 * مفهوم اندازه‌گیری: عدم قطعیت زاویه و وزن‌دهی visibility
 *
 * زاویه هر مفصل از زاویه بین دو استخوان مجاور محاسبه می‌شود؛ چون ورودی این محاسبه
 * نقاط نویزدار مدل است، زاویه هم عدم قطعیت دارد. مدل pose برای هر نقطه یک
 * visibility (۰ تا ۱) می‌دهد که «وزن اعتماد» به آن نقطه است — امتیاز تطبیق با
 * تمرین هدف با وزن‌دهی به visibility محاسبه می‌شود.
 */

import {
  bootDashboard, drawSkeleton, drawPoints, POSE_CONNECTIONS, angleAt, clamp,
} from "../core.js";

let matchScore = 0;
let highScore = 0;
let holdTimer = 0;            // حفظ تطبیق ≥۸۰٪ به مدت ۱ ثانیه
let hudReady = false;

/* هدف تمرین: T-pose — بازوها افقی (زاویه شانه ۹۰) و آرنج‌ها صاف (۱۸۰) */
const TARGET = {
  shoulderL: 90, shoulderR: 90, elbowL: 175, elbowR: 175,
};
const TOL = 45; // تلورانس زاویه برای امتیاز کامل هر مفصل

bootDashboard(
  {
    title: "داشبورد ۶ — مجسمه چوبی با Pose",
    subtitle: "PoseLandmarker با ۳۳ نقطه — اندازه‌گیری زاویه مفاصل",
    keyConcept: "عدم قطعیت زاویه و وزن‌دهی visibility",
    conceptBody:
      "زاویه هر مفصل از دو بردار استخوانی مجاور محاسبه می‌شود، اما ورودی این محاسبه نقاط نویزدارِ " +
      "مدل است؛ پس خود زاویه هم توزیع دارد نه یک عدد قطعی. مدل برای هر نقطه یک visibility می‌دهد " +
      "(نقطه‌ای که پشت بدن پنهان است کم‌وزن‌تر می‌شود). امتیاز تطبیق با T-pose با وزن‌دهی به " +
      "visibility محاسبه می‌شود — دست‌ها را از دوربین پنهان کنید تا نقش وزن‌دهی را ببینید.",
    kind: "pose",
    storageKey: "d06_wooden",
    taskType: "Pose",
    metricLabel: "زاویه آرنج راست",
    eventLabels: { ok: "تطبیق موفق", saved: "ثبت زاویه" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, dt, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">هدف: حالت T-pose — بازوها افقی، آرنج‌ها صاف</span>
      <span class="chip">امتیاز تطبیق: <b id="hud-match">۰٪</b></span>
      <span class="chip ok">رکورد: <b id="hud-best">۰٪</b></span>
      <span class="chip warn">نگه‌داشتن ≥۸۰٪: <b id="hud-hold">۰.۰</b> / ۱.۰ ثانیه</span>`);
    hudReady = true;
  }

  const lms = res?.landmarks?.[0];
  if (lms) {
    drawSkeleton(ctx, lms, POSE_CONNECTIONS, { color: "#22d3ee", width: 4 });
    drawPoints(ctx, lms, { color: "#4f8cff", radius: 5 });

    /* محاسبه زاویه‌ها (بر حسب درجه) */
    const angles = {
      shoulderL: angleAt(lms[13], lms[11], lms[12]),   // زاویه شانه چپ
      shoulderR: angleAt(lms[14], lms[12], lms[11]),   // زاویه شانه راست
      elbowL: angleAt(lms[11], lms[13], lms[15]),      // زاویه آرنج چپ
      elbowR: angleAt(lms[12], lms[14], lms[16]),      // زاویه آرنج راست
    };

    /* امتیاز تطبیق با وزن‌دهی به visibility نقاط درگیر */
    const joints = [
      { key: "shoulderL", vis: visOf(lms, [13, 11, 12]) },
      { key: "shoulderR", vis: visOf(lms, [14, 12, 11]) },
      { key: "elbowL", vis: visOf(lms, [11, 13, 15]) },
      { key: "elbowR", vis: visOf(lms, [12, 14, 16]) },
    ];
    let wsum = 0, acc = 0;
    for (const j of joints) {
      const err = Math.abs(angles[j.key] - TARGET[j.key]);
      const s = clamp(1 - err / TOL, 0, 1);
      const w = Math.max(j.vis, 0.05); // وزن visibility (حداقل برای جلوگیری از صفر)
      acc += s * w;
      wsum += w;
      // برچسب زاویه کنار مفصل
      const p = lms[{ shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14 }[j.key]];
      ctx.save();
      ctx.font = "bold 16px Vazirmatn, Tahoma";
      ctx.fillStyle = err < TOL * 0.35 ? "#34d399" : "#fbbf24";
      ctx.textAlign = "center";
      ctx.fillText(`${angles[j.key].toFixed(0)}° (وزن ${j.vis.toFixed(2)})`, p.x * W, p.y * H - 14);
      ctx.restore();
    }
    matchScore = wsum > 0 ? acc / wsum : 0;
    highScore = Math.max(highScore, matchScore);

    /* ثبت رخداد تطبیق موفق */
    if (matchScore >= 0.8) {
      holdTimer += dt;
      if (holdTimer >= 1.0) {
        holdTimer = 0;
        logger.record({ confidenceAvg: visAvg(lms), metricValue: angles.elbowR, eventFlag: "ok" });
      }
    } else {
      holdTimer = Math.max(0, holdTimer - dt * 2);
    }

    document.getElementById("hud-match").textContent = toFa(Math.round(matchScore * 100)) + "٪";
    document.getElementById("hud-best").textContent = toFa(Math.round(highScore * 100)) + "٪";
    document.getElementById("hud-hold").textContent = holdTimer.toFixed(1);
  } else {
    ctx.save();
    ctx.font = "bold 24px Vazirmatn, Tahoma";
    ctx.fillStyle = "#f87171";
    ctx.textAlign = "center";
    ctx.fillText("بدن را داخل کادر قرار دهید", W / 2, H / 2);
    ctx.restore();
  }
}

function visOf(lms, ids) {
  const vs = ids.map((i) => lms[i]?.visibility ?? 1);
  return vs.reduce((a, b) => a + b, 0) / vs.length;
}
function visAvg(lms) {
  const vs = lms.map((l) => l.visibility ?? 1);
  return vs.reduce((a, b) => a + b, 0) / vs.length;
}
function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
