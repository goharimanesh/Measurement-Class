/**
 * آزمایشگاه ۱۵ — پایش خواب‌آلودگی: EAR، PERCLOS، ریزخواب و خمیازه
 * مفهوم: دو حسگر مستقل برای یک کمیت (EAR هندسی در برابر blendshape پلک)، کالیبراسیون فردی، شاخص پنجره‌ای PERCLOS
 */
import { bootLab, clamp, fmt, beep, toFa, mean, EMA } from "../lab-core.js";
import { ear, mar } from "./face-util.js";

let earOpen = null, calib = null, closedSince = null, yawnSince = null, blinks = 0, blinkDur = [], micro = 0, yawns = 0;
const hist = [];   // {t, closed}
let tStart = null, chart, lastBeep = 0, lastLog = 0, yawnCounted = false, microCounted = false;
const eEar = new EMA(0.5);

bootLab({
  title: "آزمایشگاه ۱۵ — پایش خواب‌آلودگی: EAR، PERCLOS و خمیازه",
  subtitle: "نسبت ابعادی چشم از ۶ لندمارک هر چشم، مقایسه با blendshape پلک، PERCLOS در پنجره ۶۰ ثانیه",
  models: ["face"],
  storageKey: "lab15_drowsy", taskType: "Face", metricLabel: "PERCLOS (%)",
  eventLabels: { micro: "ریزخواب", yawn: "خمیازه", blink: "پلک", live: "زنده", calib: "کالیبراسیون" },
  readouts: [
    { key: "ear", label: "EAR میانگین دو چشم" }, { key: "clo", label: "بسته بودن چشم", unit: "%" },
    { key: "perclos", label: "PERCLOS (۶۰ ثانیه)", unit: "%" }, { key: "blinks", label: "پلک / دقیقه" },
    { key: "micro", label: "ریزخواب‌ها" }, { key: "yawn", label: "خمیازه‌ها / MAR" },
  ],
  concept: `<p><b>نسبت ابعادی چشم (EAR)</b> که Soukupová و Čech (۲۰۱۶) معرفی کردند، نسبت دو فاصله عمودی پلک به فاصله افقی گوشه‌های چشم است؛ با بسته‌شدن چشم به صفر نزدیک می‌شود.
  چون شکل چشم افراد متفاوت است، ابتدا <b>کالیبراسیون فردی</b> با چشم باز انجام می‌شود و درصد بسته‌بودن نسبت به همان مبنا حساب می‌شود.</p>
  <p>Face Landmarker یک «حسگر دوم» هم برای همین کمیت دارد: ضریب blendshape <code>eyeBlink</code>. نمودار، این دو را کنار هم نشان می‌دهد — یک تمرین
  عالی برای مقایسه دو روش اندازه‌گیری. <b>PERCLOS</b> (درصد زمانی که چشم بیش از ۸۰٪ بسته است در یک پنجره زمانی) شاخص استاندارد خواب‌آلودگی است؛
  بسته ماندن بیش از نیم ثانیه «ریزخواب» و نسبت ابعادی دهان (MAR) بالا و طولانی، «خمیازه» در نظر گرفته می‌شود.</p>`,
  formula: `$$\\mathrm{EAR}=\\frac{\\|p_2-p_6\\|+\\|p_3-p_5\\|}{2\\|p_1-p_4\\|},\\qquad c=\\operatorname{clip}\\!\\left(\\frac{\\mathrm{EAR}_{open}-\\mathrm{EAR}}{0.75\\,\\mathrm{EAR}_{open}},0,1\\right),\\qquad \\mathrm{PERCLOS}=\\frac{1}{T}\\int_{t-T}^{t}\\mathbb 1[c>0.8]\\,dt$$`,
  steps: [
    "در نور مناسب رو به دوربین بنشینید و با چشم باز عادی «کالیبراسیون چشم باز» را بزنید.",
    "چند بار پلک بزنید و پاسخ EAR و blendshape را در نمودار مقایسه کنید.",
    "چشم‌ها را ۱ ثانیه ببندید (ریزخواب) و یک خمیازه شبیه‌سازی کنید؛ آلارم‌ها را ببینید.",
    "یک دقیقه با تمرکز کار کنید و PERCLOS و نرخ پلک را گزارش کنید.",
  ],
  exercises: [
    "همبستگی بین درصد بسته‌بودن از EAR و ضریب eyeBlink را تخمین بزنید. کدام سریع‌تر پاسخ می‌دهد؟",
    "اثر عینک و چرخش سر (yaw) بر EAR را بررسی کنید. چرا EAR با چرخش سر تغییر می‌کند؟",
    "طول پنجره PERCLOS را از ۲۰ به ۱۲۰ ثانیه تغییر دهید. موازنه «سرعت پاسخ» و «پایداری شاخص» را توضیح دهید.",
  ],
  refs: [
    "Soukupová T., Čech J., Real-Time Eye Blink Detection using Facial Landmarks, 21st Computer Vision Winter Workshop (2016).",
    "Sawant A. G. et al., A Real-Time Driver Drowsiness Detection System Using MediaPipe and Eye Aspect Ratio, arXiv:2511.13618 (2025).",
    "Dinges D. F., Grace R., PERCLOS: A valid psychophysiological measure of alertness as assessed by psychomotor vigilance, FHWA (1998).",
  ],
  setup(ui) {
    ui.button("👁 کالیبراسیون چشم باز (۳ ثانیه)", () => (calib = { t0: null, v: [] }));
    ui.slider({ key: "win", label: "پنجره PERCLOS", min: 20, max: 120, step: 10, value: 60, unit: "s" });
    ui.slider({ key: "microT", label: "آستانه ریزخواب", min: 0.3, max: 2, step: 0.1, value: 0.5, unit: "s" });
    ui.slider({ key: "marTh", label: "آستانه MAR خمیازه", min: 0.3, max: 1.2, step: 0.05, value: 0.6 });
    ui.toggle({ key: "sound", label: "🔔 هشدار صوتی", value: true });
    chart = ui.chart({ title: "دو حسگر برای یک کمیت: بسته‌بودن چشم از EAR در برابر blendshape پلک", series: [{ label: "بسته‌بودن (EAR)" }, { label: "eyeBlink (blendshape)" }, { label: "MAR دهان", color: "#a78bfa" }], ymin: 0, ymax: 1.2, windowSec: 20 });
  },
  onFrame(f) {
    const lms = f.res?.faceLandmarks?.[0];
    const { draw, W, H } = f;
    if (!lms) { draw.label("چهره دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    const E = ear(lms, W, H), M = mar(lms, W, H);
    const e = eEar.update(E.mean);
    const cats = f.res.faceBlendshapes?.[0]?.categories || [];
    const bs = mean(cats.filter((c) => c.categoryName === "eyeBlinkLeft" || c.categoryName === "eyeBlinkRight").map((c) => c.score)) || 0;
    [33, 160, 158, 133, 153, 144, 362, 385, 387, 263, 373, 380].forEach((i) => draw.point(lms[i], 3, "#22d3ee"));
    [78, 308, 13, 14].forEach((i) => draw.point(lms[i], 3, "#a78bfa"));

    if (calib) {
      if (calib.t0 === null) calib.t0 = f.t;
      if (f.isNew) calib.v.push(E.mean);
      draw.bar(W * 0.3, 20 * draw.fs, W * 0.4, 20 * draw.fs, (f.t - calib.t0) / 3, "#34d399", "چشم‌ها باز و عادی…");
      if (f.t - calib.t0 >= 3) {
        const s = calib.v.slice().sort((a, b) => a - b); earOpen = s[Math.floor(s.length * 0.6)];   // صدک ۶۰ برای حذف پلک‌ها
        calib = null; hist.length = 0; blinks = micro = yawns = 0; blinkDur = []; tStart = f.t;
        f.logger.record({ confidenceAvg: 1, metricValue: earOpen, eventFlag: "calib" });
      }
      return;
    }
    const base = earOpen ?? 0.3;
    const clo = clamp((base - e) / (0.75 * base), 0, 1);
    const closed = clo > 0.8;
    if (f.isNew) { hist.push({ t: f.t, closed }); while (hist.length && f.t - hist[0].t > f.v.win) hist.shift(); }
    let closedT = 0;
    for (let i = 1; i < hist.length; i++) if (hist[i - 1].closed) closedT += hist[i].t - hist[i - 1].t;
    const span = hist.length > 1 ? hist[hist.length - 1].t - hist[0].t : 1;
    const perclos = (closedT / span) * 100;

    if (closed) { if (closedSince === null) { closedSince = f.t; microCounted = false; } }
    else if (closedSince !== null) {
      const d = f.t - closedSince; closedSince = null;
      if (d < f.v.microT) { blinks++; blinkDur.push(d); if (blinkDur.length > 30) blinkDur.shift(); f.logger.record({ confidenceAvg: 1, metricValue: d * 1000, eventFlag: "blink" }); }
    }
    const closedFor = closedSince !== null ? f.t - closedSince : 0;
    const microNow = closedFor >= f.v.microT;
    if (microNow && !microCounted) { microCounted = true; micro++; f.logger.record({ confidenceAvg: 1, metricValue: closedFor, eventFlag: "micro" }); }
    if (M > f.v.marTh) { yawnSince ??= f.t; if (f.t - yawnSince > 1.5 && !yawnCounted) { yawnCounted = true; yawns++; f.logger.record({ confidenceAvg: 1, metricValue: M, eventFlag: "yawn" }); } }
    else { yawnSince = null; yawnCounted = false; }
    if (microNow && f.v.sound && f.t - lastBeep > 0.7) { lastBeep = f.t; beep(440, 300, 0.25); }

    const level = microNow || perclos > 15 ? 2 : perclos > 7.5 || yawns >= 3 ? 1 : 0;
    draw.label(["✔ هوشیار", "⚠ نشانه‌های خستگی", "⛔ خواب‌آلودگی / ریزخواب!"][level], W / 2, 34 * draw.fs, { size: 22, bold: true, color: ["#34d399", "#fbbf24", "#f87171"][level] });
    if (!earOpen) draw.label("برای دقت بیشتر، کالیبراسیون چشم باز را انجام دهید", W / 2, H - 30 * draw.fs, { color: "#fbbf24", size: 13 });
    draw.bar(20 * draw.fs, H - 60 * draw.fs, 200 * draw.fs, 16 * draw.fs, clo, clo > 0.8 ? "#f87171" : "#22d3ee", `بسته‌بودن ${(clo * 100).toFixed(0)}%`);

    tStart ??= f.t;
    const elapsed = Math.max(f.t - tStart, 5);
    f.ro.set("ear", `${fmt(e, 3)} (مبنا ${fmt(base, 3)})`);
    f.ro.set("clo", fmt(clo * 100, 0), closed ? "bad" : "ok");
    f.ro.set("perclos", fmt(perclos, 1), perclos > 15 ? "bad" : perclos > 7.5 ? "warn" : "ok");
    f.ro.set("blinks", `${fmt((blinks / elapsed) * 60, 0)} | ${blinkDur.length ? fmt(mean(blinkDur) * 1000, 0) + "ms" : "—"}`);
    f.ro.set("micro", toFa(micro), micro ? "bad" : "ok");
    f.ro.set("yawn", `${toFa(yawns)} / ${fmt(M, 2)}`, M > f.v.marTh ? "warn" : "");
    if (f.isNew) chart.push(f.t, [clo, bs, M]);
    if (f.t - lastLog > 2) { lastLog = f.t; f.logger.record({ confidenceAvg: 1, metricValue: perclos, eventFlag: "live" }); }
  },
});
