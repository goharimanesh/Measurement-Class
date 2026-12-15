/**
 * آزمایشگاه ۷ — پایش ارگونومی نشستن پشت میز
 * مفهوم: پایش پیوسته، خط مبنا (baseline)، آستانه + تأخیر زمانی (debounce) برای آلارم
 */
import { bootLab, POSE_CONNECTIONS, deg, fmt, EMA, beep, toFa } from "../lab-core.js";

let base = null, calib = null, badSince = null, lastBeep = 0, goodT = 0, totT = 0, alarms = 0, lastLog = 0, chart;
const eDrop = new EMA(0.15), eTilt = new EMA(0.2), eRoll = new EMA(0.2), eNear = new EMA(0.15);

bootLab({
  title: "آزمایشگاه ۷ — پایش ارگونومی نشستن پشت میز",
  subtitle: "تبدیل وب‌کم به حسگر وضعیت بدن: افتادگی سر، کج‌شدن شانه، نزدیک شدن به نمایشگر و آلارم",
  models: ["pose"],
  storageKey: "lab07_posture", taskType: "Pose", metricLabel: "افتادگی سر (%)",
  eventLabels: { alarm: "آلارم", live: "زنده", calib: "کالیبراسیون" },
  readouts: [
    { key: "state", label: "وضعیت" }, { key: "drop", label: "افتادگی سر نسبت به مبنا", unit: "%" },
    { key: "tilt", label: "کج‌شدن شانه‌ها", unit: "°" }, { key: "roll", label: "کج‌شدن سر", unit: "°" },
    { key: "near", label: "نزدیک‌شدن به نمایشگر", unit: "%" }, { key: "good", label: "زمان وضعیت مناسب", unit: "%" },
  ],
  concept: `<p>یک حسگر پایش، کمیت را <b>پیوسته</b> اندازه می‌گیرد و فقط وقتی <b>انحراف از مبنا</b> برای مدت کافی ادامه پیدا کند هشدار می‌دهد.
  ابتدا در وضعیت درست بنشینید و «کالیبراسیون مبنا» را بزنید. سپس چهار کمیت بدون بعد اندازه‌گیری می‌شوند:
  نسبت فاصله عمودی بینی تا خط شانه به پهنای شانه (افتادگی/جلو آمدن سر)، زاویه خط شانه‌ها، زاویه خط چشم‌ها و نسبت پهنای شانه به مبنا (نزدیک شدن به نمایشگر).</p>
  <p>نسبت‌گیری به پهنای شانه، کمیت را مستقل از فاصله تا دوربین می‌کند. آلارم با <b>تأخیر زمانی</b> (مثلاً ۱۰ ثانیه) از هشدار کاذب برای حرکات کوتاه جلوگیری می‌کند.</p>`,
  formula: `$$r=\\frac{(y_{sh}-y_{nose})H}{w_{sh}},\\qquad \\text{drop}=\\frac{r_0-r}{r_0}\\times100\\%,\\qquad \\text{alarm}\\iff \\text{bad}(t)\\;\\forall t\\in[t_0,t_0+T_d]$$`,
  steps: [
    "دوربین را بالای نمایشگر بگذارید؛ سر و شانه‌ها باید در کادر باشند.",
    "صاف بنشینید و «کالیبراسیون مبنا» را بزنید (۳ ثانیه ثابت بمانید).",
    "قوز کنید، سر را جلو ببرید، شانه را کج کنید و پاسخ هر کمیت و آلارم را ببینید.",
    "یک جلسه ۱۰ دقیقه‌ای کار عادی انجام دهید و درصد زمان وضعیت مناسب و تعداد آلارم را گزارش کنید.",
  ],
  exercises: [
    "تأخیر آلارم را از ۲ تا ۳۰ ثانیه تغییر دهید. موازنه بین «هشدار کاذب» و «هشدار دیرهنگام» را توضیح دهید.",
    "چرا نسبت r را به پهنای شانه تقسیم کردیم؟ اگر به ارتفاع تصویر تقسیم می‌کردیم چه مشکلی پیش می‌آمد؟",
    "دید روبه‌رو در برابر دید نیم‌رخ: کدام کمیت در کدام نما بهتر اندازه‌گیری می‌شود؟",
    "یک طرح ذخیره‌سازی برای پایش یک ماهه یک کارمند (با حفظ حریم خصوصی) پیشنهاد دهید.",
  ],
  refs: [
    "Bazarevsky V. et al., BlazePose: On-device Real-time Body Pose tracking, arXiv:2006.10204 (2020).",
    "Grishchenko I. et al., BlazePose GHUM Holistic: Real-time 3D Human Landmarks and Pose Estimation, arXiv:2206.11678 (2022).",
  ],
  setup(ui) {
    ui.button("🎯 کالیبراسیون مبنا (۳ ثانیه)", () => (calib = { t0: null, r: [], w: [] }));
    ui.slider({ key: "dropTh", label: "آستانه افتادگی سر", min: 5, max: 40, step: 1, value: 15, unit: "%" });
    ui.slider({ key: "tiltTh", label: "آستانه کج‌شدن شانه", min: 3, max: 20, step: 1, value: 8, unit: "°" });
    ui.slider({ key: "nearTh", label: "آستانه نزدیک‌شدن", min: 5, max: 50, step: 1, value: 20, unit: "%" });
    ui.slider({ key: "delay", label: "تأخیر آلارم", min: 2, max: 30, step: 1, value: 8, unit: "s" });
    ui.toggle({ key: "sound", label: "🔔 هشدار صوتی", value: true });
    chart = ui.chart({ title: "کمیت‌های وضعیت بدن", series: [{ label: "افتادگی سر (%)" }, { label: "کج‌شدن شانه (°)" }, { label: "نزدیک‌شدن (%)" }], windowSec: 60 });
  },
  onFrame(f) {
    const L = f.res?.landmarks?.[0];
    const { draw, W, H } = f;
    if (!L) { draw.label("بدنی دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(L, POSE_CONNECTIONS.filter(([a, b]) => a <= 12 && b <= 12), "rgba(79,140,255,.8)", 3);
    const sh = { x: (L[11].x + L[12].x) / 2, y: (L[11].y + L[12].y) / 2 };
    const wsh = Math.hypot((L[11].x - L[12].x) * W, (L[11].y - L[12].y) * H);
    const r = ((sh.y - L[0].y) * H) / wsh;
    let tilt = deg(Math.atan2((L[11].y - L[12].y) * H, (L[11].x - L[12].x) * W));
    let roll = deg(Math.atan2((L[2].y - L[5].y) * H, (L[2].x - L[5].x) * W));
    const norm = (a) => { while (a > 90) a -= 180; while (a < -90) a += 180; return a; };
    tilt = eTilt.update(norm(tilt)); roll = eRoll.update(norm(roll));
    draw.line(L[11], L[12], "#fbbf24", 4); draw.line(L[0], sh, "#22d3ee", 3, [6, 4]);

    if (calib) {
      if (calib.t0 === null) calib.t0 = f.t;
      if (f.isNew) { calib.r.push(r); calib.w.push(wsh); }
      draw.bar(W * 0.3, 20 * draw.fs, W * 0.4, 20 * draw.fs, (f.t - calib.t0) / 3, "#34d399", "صاف و ثابت بنشینید…");
      if (f.t - calib.t0 >= 3) {
        base = { r: calib.r.reduce((a, b) => a + b) / calib.r.length, w: calib.w.reduce((a, b) => a + b) / calib.w.length };
        calib = null; goodT = totT = 0; alarms = 0;
        f.logger.record({ confidenceAvg: 1, metricValue: base.r, eventFlag: "calib" });
      }
      return;
    }
    if (!base) { draw.label("ابتدا در وضعیت درست بنشینید و «کالیبراسیون مبنا» را بزنید", W / 2, 40 * draw.fs, { color: "#fbbf24" }); return; }

    const drop = eDrop.update(((base.r - r) / base.r) * 100);
    const near = eNear.update(((wsh - base.w) / base.w) * 100);
    const issues = [];
    if (drop > f.v.dropTh) issues.push("سر افتاده/جلو آمده");
    if (Math.abs(tilt) > f.v.tiltTh) issues.push("شانه‌ها کج");
    if (Math.abs(roll) > f.v.tiltTh + 4) issues.push("سر کج");
    if (near > f.v.nearTh) issues.push("خیلی نزدیک به نمایشگر");
    const bad = issues.length > 0;
    totT += f.dt; if (!bad) goodT += f.dt;
    if (bad) { badSince ??= f.t; } else badSince = null;
    const badFor = badSince ? f.t - badSince : 0;
    const alarm = badFor >= f.v.delay;
    if (alarm && f.t - lastBeep > 3) {
      lastBeep = f.t; alarms++; if (f.v.sound) beep(660, 250);
      f.logger.record({ confidenceAvg: avgVis(L), metricValue: drop, eventFlag: "alarm" });
    }
    if (bad) draw.bar(W * 0.25, H - 46 * draw.fs, W * 0.5, 22 * draw.fs, badFor / f.v.delay, alarm ? "#f87171" : "#fbbf24", `وضعیت نامناسب: ${badFor.toFixed(1)} از ${f.v.delay} ثانیه`);
    draw.label(alarm ? "⚠ وضعیت نشستن را اصلاح کنید: " + issues.join("، ") : bad ? "… " + issues.join("، ") : "✔ وضعیت مناسب", W / 2, 34 * draw.fs,
      { size: 20, bold: true, color: alarm ? "#f87171" : bad ? "#fbbf24" : "#34d399" });

    f.ro.set("state", alarm ? "آلارم" : bad ? "نامناسب" : "مناسب", alarm ? "bad" : bad ? "warn" : "ok");
    f.ro.set("drop", fmt(drop, 1), drop > f.v.dropTh ? "bad" : "ok");
    f.ro.set("tilt", fmt(tilt, 1), Math.abs(tilt) > f.v.tiltTh ? "bad" : "ok");
    f.ro.set("roll", fmt(roll, 1));
    f.ro.set("near", fmt(near, 1), near > f.v.nearTh ? "bad" : "ok");
    f.ro.set("good", `${fmt((goodT / Math.max(totT, 1e-6)) * 100, 0)}% | آلارم: ${toFa(alarms)}`);
    if (f.isNew) chart.push(f.t, [drop, tilt, near]);
    if (f.t - lastLog > 2) { lastLog = f.t; f.logger.record({ confidenceAvg: avgVis(L), metricValue: drop, eventFlag: "live" }); }
  },
});
function avgVis(L) { return [0, 2, 5, 11, 12].reduce((s, i) => s + (L[i].visibility ?? 1), 0) / 5; }
