/**
 * d10 — داشبورد ۱۰: چالش سرعت دست (سبک ماشین‌تحریر)
 * ابزار اندازه‌گیری: HandLandmarker (نوک اشاره، لندمارک ۸) + زمان‌سنج واکنش
 * مفهوم اندازه‌گیری: تجزیه زنجیره اندازه‌گیری زمان واکنش
 *
 * زمان واکنش اندازه‌گیری‌شده = تولید هدف + تأخیر دوربین + استنتاج مدل +
 * منطق بازی + زمان حرکت فیزیکی دست. داشبورد این زنجیره را با مقادیر واقعی
 * (FPS اندازه‌گیری‌شده) تجزیه و نمایش می‌دهد.
 */

import { bootDashboard, drawSkeleton, drawPoints, HAND_CONNECTIONS, clamp } from "../core.js";

const N_TARGETS = 10;          // تعداد هدف در هر جلسه
const TARGET_TTL = 5;          // مدت نمایش هر هدف (ثانیه)
const TARGET_R = 0.075;        // شعاع هدف (نرمال‌شده)

let targets = [];              // {x, y, spawnT, ttl}
let session = null;            // {i, times[], misses}
let tipPrev = null;
let hudReady = false;
let best = null;

bootDashboard(
  {
    title: "داشبورد ۱۰ — چالش سرعت دست",
    subtitle: "HandLandmarker + زمان‌سنج واکنش — سبک ماشین‌تحریر",
    keyConcept: "تجزیه زنجیره اندازه‌گیری زمان واکنش",
    conceptBody:
      "«زمان واکنش» که این بازی نشان می‌دهد یک عدد واحد نیست؛ خروجی یک زنجیره است: تأخیر دوربین " +
      "(یک دوره فریم) + استنتاج مدل + منطق بازی + زمان حرکت فیزیکی دست. با مقایسه زمان کل با جمع " +
      "لحظه‌های زنجیره (که در HUD با FPS واقعی محاسبه می‌شود) می‌بینید هر حلقه چقدر به عدم قطعیت " +
      "کل اضافه می‌کند.",
    kind: "hand",
    storageKey: "d10_reaction",
    taskType: "Hand",
    metricLabel: "زمان واکنش (ms)",
    eventLabels: { hit: "اصابت", miss: "از دست رفت" },
  },
  onFrame
);

function onFrame(frame) {
  const { ctx, res, dt, fps, logger, setHud } = frame;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (!hudReady) {
    setHud(`
      <button class="btn small" id="start-session">▶ شروع جلسه (${toFa(N_TARGETS)} هدف)</button>
      <span class="chip">پیشرفت: <b id="hud-prog">۰/${toFa(N_TARGETS)}</b></span>
      <span class="chip ok">میانگین واکنش: <b id="hud-avg">—</b></span>
      <span class="chip warn">بهترین: <b id="hud-best">—</b></span>
      <span class="chip bad">از دست‌رفته: <b id="hud-miss">۰</b></span>
      <span class="chip">زنجیره: دوربین ≈ <b id="hud-cam">—</b>ms + مدل + منطق + حرکت دست</span>`);
    document.getElementById("start-session").addEventListener("click", startSession);
    hudReady = true;
  }

  const hand = res?.landmarks?.[0];
  const tip = hand?.[8];
  if (hand) {
    drawSkeleton(ctx, hand, HAND_CONNECTIONS, { color: "#4f8cff", width: 2 });
    drawPoints(ctx, hand, { color: "#22d3ee", radius: 4, indices: [8] });
  }

  /* مدیریت اهداف و زمان واکنش */
  const camDelay = (1 / Math.max(fps, 1)) * 1000; // تأخیر نمونه‌برداری دوربین (ms)
  if (session?.running) {
    const now = performance.now();
    // تولید هدف بعدی
    if (targets.length === 0) {
      if (session.i < N_TARGETS) {
        spawnTarget(W, H, now);
      } else {
        // پایان جلسه
        session.running = false;
        drawSummary(ctx, W, H, session);
        logger.record({
          confidenceAvg: 1,
          metricValue: avg(session.times),
          eventFlag: "ok",
        });
      }
    } else {
      const t = targets[0];
      if (now - t.spawnT > TARGET_TTL * 1000) {
        // هدف از دست رفت
        targets.shift();
        session.misses++;
        session.times.push(TARGET_TTL * 1000);
        logger.record({ confidenceAvg: hand ? 1 : 0, metricValue: TARGET_TTL * 1000, eventFlag: "miss" });
      }
    }
    // برخورد نوک اشاره
    if (tip && targets.length) {
      const t = targets[0];
      const d = Math.hypot(tip.x - t.x, tip.y - t.y);
      if (d < TARGET_R) {
        const rt = now - t.spawnT;
        targets.shift();
        session.i++;
        session.times.push(rt);
        best = best === null ? rt : Math.min(best, rt);
        logger.record({ confidenceAvg: 1, metricValue: rt, eventFlag: "hit" });
        spawnTarget(W, H, performance.now()); // هدف بعدی فوراً
      }
    }
  }

  /* ترسیم اهداف */
  const now = performance.now();
  for (const t of targets) {
    const age = (now - t.spawnT) / 1000;
    const r = TARGET_R * W * (1 + 0.08 * Math.sin(age * 6));
    ctx.save();
    ctx.beginPath();
    ctx.arc(t.x * W, t.y * H, r, 0, Math.PI * 2);
    ctx.fillStyle = "#22d3ee33";
    ctx.fill();
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(t.x * W, t.y * H, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#fbbf24";
    ctx.fill();
    ctx.font = "bold 14px Vazirmatn, Tahoma";
    ctx.fillStyle = "#e8eefc";
    ctx.textAlign = "center";
    ctx.fillText((t.ttlLeft()).toFixed(1), t.x * W, t.y * H - r - 8);
    ctx.restore();
  }

  /* HUD زنده */
  updateHud(session, camDelay, fps);
}

function spawnTarget(W, H, now) {
  const t = {
    x: 0.12 + Math.random() * 0.76,
    y: 0.14 + Math.random() * 0.7,
    spawnT: now,
  };
  t.ttlLeft = () => Math.max(0, TARGET_TTL - (performance.now() - t.spawnT) / 1000);
  targets = [t];
}

function startSession() {
  session = { running: true, i: 0, times: [], misses: 0 };
  best = null;
  targets = [];
  document.getElementById("start-session").disabled = true;
}

function updateHud(session, camDelay, fps) {
  const prog = document.getElementById("hud-prog");
  if (prog) {
    prog.textContent = `${toFa(session ? session.i : 0)}/${toFa(N_TARGETS)}`;
    const times = session ? session.times.filter((t) => t < TARGET_TTL * 1000) : [];
    document.getElementById("hud-avg").textContent = times.length
      ? avg(times).toFixed(0) + " ms" : "—";
    document.getElementById("hud-best").textContent = best !== null ? best.toFixed(0) + " ms" : "—";
    document.getElementById("hud-miss").textContent = toFa(session ? session.misses : 0);
    document.getElementById("hud-cam").textContent = camDelay.toFixed(0);
    if (!session?.running && session && session.i >= N_TARGETS) {
      const btn = document.getElementById("start-session");
      btn.disabled = false;
      btn.textContent = "▶ شروع جلسه دوباره";
    }
  }
}

function drawSummary(ctx, W, H, s) {
  const times = s.times.filter((t) => t < TARGET_TTL * 1000);
  const mean = avg(times);
  const mn = Math.min(...times);
  const mx = Math.max(...times);
  // انحراف معیار
  const sd = Math.sqrt(avg(times.map((t) => (t - mean) ** 2)));

  ctx.save();
  ctx.fillStyle = "rgba(11,15,26,0.88)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 36px Vazirmatn, Tahoma";
  ctx.fillText("خلاصه جلسه — زنجیره اندازه‌گیری زمان واکنش", W / 2, H / 2 - 110);
  ctx.font = "bold 26px Vazirmatn, Tahoma";
  ctx.fillStyle = "#34d399";
  ctx.fillText(`میانگین: ${mean.toFixed(0)} ms   |   کمینه: ${mn.toFixed(0)} ms   |   بیشینه: ${mx.toFixed(0)} ms`, W / 2, H / 2 - 40);
  ctx.fillText(`انحراف معیار: ${sd.toFixed(0)} ms   |   از دست‌رفته: ${toFa(s.misses)}`, W / 2, H / 2 + 10);
  ctx.fillStyle = "#e8eefc";
  ctx.font = "18px Vazirmatn, Tahoma";
  ctx.fillText(
    `زنجیره: دوربین ≈ ${(1000 / 30).toFixed(0)}ms + استنتاج مدل ≈ 20-40ms + منطق بازی < 1ms + حرکت فیزیکی دست`,
    W / 2, H / 2 + 70
  );
  ctx.fillText("تفاوت کمینه و بیشینه، نشان‌دهنده سهم اجزای زنجیره در عدم قطعیت کل است.", W / 2, H / 2 + 105);
  ctx.restore();
}

function avg(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }
function toFa(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }
