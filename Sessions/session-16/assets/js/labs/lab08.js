/**
 * آزمایشگاه ۸ — شمارنده تمرین و تمپو
 * مفهوم: ماشین حالت با دو آستانه (هیسترزیس)، زمان‌سنجی فازها و ضریب تغییرات (CV) تمپو
 */
import { bootLab, angle2px, POSE_CONNECTIONS, EMA, mean, std, fmt, toFa, beep } from "../lab-core.js";

/* metric کوچک‌تر = عمیق‌تر (همه بر اساس زاویه داخلی مفصل) */
const EX = {
  squat: { label: "اسکات (زاویه زانو)", pts: [[24, 26, 28], [23, 25, 27]], peak: 100, start: 160 },
  curl: { label: "جلوبازو با دمبل (زاویه آرنج)", pts: [[12, 14, 16], [11, 13, 15]], peak: 60, start: 150 },
  press: { label: "پرس سرشانه (زاویه آرنج، معکوس)", pts: [[12, 14, 16], [11, 13, 15]], peak: 160, start: 95, inverse: true },
};
let state = "start", tA = null, tB = null, extreme = null, reps = [], chart, tblEl, eA = new EMA(0.35), thIn, thOut, lastLog = 0;

bootLab({
  title: "آزمایشگاه ۸ — شمارنده تمرین و تمپو",
  subtitle: "ماشین حالت هیسترزیسی روی زاویه مفصل؛ شمارش تکرار، زمان فاز رفت/برگشت و عمق حرکت",
  models: ["pose"],
  storageKey: "lab08_reps", taskType: "Pose", metricLabel: "مدت تکرار (s)",
  eventLabels: { rep: "تکرار" },
  readouts: [
    { key: "n", label: "تعداد تکرار" }, { key: "ang", label: "زاویه فعلی", unit: "°" },
    { key: "state", label: "حالت" }, { key: "last", label: "مدت آخرین تکرار", unit: "s" },
    { key: "depth", label: "عمق آخرین تکرار", unit: "°" }, { key: "cv", label: "یکنواختی تمپو (CV)", unit: "%" },
  ],
  concept: `<p>شمارش تکرار یعنی تبدیل یک سیگنال پیوسته (زاویه مفصل) به رویدادهای گسسته. اگر فقط یک آستانه داشته باشیم، لرزش زاویه
  حول آستانه چند شمارش کاذب می‌سازد. راه‌حل، <b>ماشین حالت با دو آستانه</b> است: ورود به حالت «اوج» با عبور از آستانه اول و بازگشت
  به «شروع» فقط با عبور از آستانه دوم؛ فاصله این دو، <b>باند هیسترزیس</b> است.</p>
  <p>علاوه بر تعداد، کیفیت تمرین را اندازه بگیرید: <b>مدت فاز رفت (اکسنتریک) و برگشت (کانسنتریک)</b>، <b>عمق</b> (کمینه زاویه) و
  <b>ضریب تغییرات</b> مدت تکرارها (CV = σ/μ) که یکنواختی تمپو را نشان می‌دهد.</p>`,
  formula: `$$\\text{start}\\xrightarrow{\\;\\theta<\\theta_{in}\\;}\\text{peak}\\xrightarrow{\\;\\theta>\\theta_{out}\\;}\\text{start}\\;(+1),\\qquad CV=\\frac{\\sigma_T}{\\bar T}\\times100\\%$$`,
  steps: [
    "حرکت را انتخاب کنید و طوری بایستید که مفصل‌ها (زانو یا آرنج) کاملاً دیده شوند (نیم‌رخ بهتر است).",
    "۱۰ تکرار با سرعت ثابت انجام دهید؛ جدول تکرارها و CV را ببینید.",
    "باند هیسترزیس را خیلی باریک کنید (دو آستانه نزدیک به هم) و شمارش کاذب را مشاهده کنید.",
    "خروجی CSV را بگیرید و نمودار مدت تکرار بر حسب شماره تکرار (اثر خستگی) را رسم کنید.",
  ],
  exercises: [
    "حداقل پهنای باند هیسترزیس را بر اساس نویز ایستای زاویه (آزمایشگاه ۶) پیشنهاد دهید.",
    "اگر نرخ فریم ۱۵ fps باشد، دقت اندازه‌گیری مدت هر تکرار چقدر است؟",
    "یک معیار «تکرار ناقص» (عمق ناکافی) تعریف و پیاده‌سازی آن را پیشنهاد دهید.",
  ],
  refs: [
    "Bazarevsky V. et al., BlazePose: On-device Real-time Body Pose tracking, arXiv:2006.10204 (2020) — شمارش تکرار تمرین یکی از کاربردهای ذکرشده در این مقاله است.",
  ],
  setup(ui) {
    ui.select({ key: "ex", label: "حرکت", value: "squat", options: Object.entries(EX).map(([value, e]) => ({ value, label: e.label })),
      onChange: (k) => { thIn.value = EX[k].peak; thOut.value = EX[k].start; thIn.dispatchEvent(new Event("input")); thOut.dispatchEvent(new Event("input")); reset(); } });
    thIn = ui.slider({ key: "thIn", label: "آستانه ورود به اوج", min: 30, max: 175, step: 1, value: EX.squat.peak, unit: "°" });
    thOut = ui.slider({ key: "thOut", label: "آستانه بازگشت به شروع", min: 30, max: 180, step: 1, value: EX.squat.start, unit: "°" });
    ui.toggle({ key: "sound", label: "🔔 صدای هر تکرار", value: true });
    ui.button("🔁 شروع دوباره", reset);
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "زاویه مفصل و دو آستانه هیسترزیس", series: [{ label: "زاویه" }, { label: "ورود به اوج", dash: [6, 4], color: "#f472b6" }, { label: "بازگشت", dash: [6, 4], color: "#34d399" }], ylabel: "درجه", windowSec: 20 });
    renderReps();
  },
  onFrame(f) {
    const L = f.res?.landmarks?.[0];
    const { draw, W, H } = f;
    if (!L) { draw.label("بدنی دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(L, POSE_CONNECTIONS, "rgba(79,140,255,.7)", 3);
    const E = EX[f.v.ex];
    // سمت با visibility بیشتر
    const sides = E.pts.map(([a, b, c]) => ({ a, b, c, vis: Math.min(L[a].visibility ?? 1, L[b].visibility ?? 1, L[c].visibility ?? 1) }));
    const s = sides[0].vis >= sides[1].vis ? sides[0] : sides[1];
    const ang = eA.update(angle2px(L[s.a], L[s.b], L[s.c], W, H));
    draw.line(L[s.a], L[s.b], "#fbbf24", 6); draw.line(L[s.b], L[s.c], "#fbbf24", 6); draw.arc(L[s.a], L[s.b], L[s.c], "#34d399", 40);

    // جهت: برای پرس، زاویه بزرگ‌تر = اوج
    const deeper = (x, th) => (E.inverse ? x > th : x < th);
    const back = (x, th) => (E.inverse ? x < th : x > th);
    if (state === "start") {
      if (back(ang, f.v.thOut)) tA = null;          // هنوز در ناحیه شروع
      else if (tA === null) tA = f.t;               // لحظه خروج از ناحیه شروع = آغاز فاز رفت
      if (deeper(ang, f.v.thIn)) { state = "peak"; tB = f.t; extreme = ang; tA ??= f.t; }
    } else if (state === "peak") {
      extreme = E.inverse ? Math.max(extreme, ang) : Math.min(extreme, ang);
      if (back(ang, f.v.thOut)) {
        const t0 = tA ?? tB, rep = { dur: f.t - t0, ecc: tB - t0, con: f.t - tB, depth: extreme };
        reps.push(rep); state = "start"; tA = null;
        if (f.v.sound) beep(990, 90);
        f.logger.record({ confidenceAvg: s.vis, metricValue: rep.dur, eventFlag: "rep" });
        renderReps();
      }
    }

    // گیج عمودی با باند هیسترزیس
    const gx = W - 70 * draw.fs, gy = 60 * draw.fs, gh = H - 140 * draw.fs, gw = 26 * draw.fs, ymap = (a) => gy + gh * (1 - a / 180);
    const c = f.ctx; c.save(); c.fillStyle = "rgba(11,15,26,.75)"; c.fillRect(gx, gy, gw, gh);
    c.fillStyle = "rgba(251,191,36,.25)"; c.fillRect(gx, Math.min(ymap(f.v.thIn), ymap(f.v.thOut)), gw, Math.abs(ymap(f.v.thIn) - ymap(f.v.thOut)));
    c.fillStyle = state === "peak" ? "#f472b6" : "#22d3ee"; c.fillRect(gx - 6 * draw.fs, ymap(ang) - 3 * draw.fs, gw + 12 * draw.fs, 6 * draw.fs); c.restore();
    draw.label("باند هیسترزیس", gx + gw / 2, gy - 16 * draw.fs, { size: 12 });
    draw.label(toFa(reps.length), 80 * draw.fs, 70 * draw.fs, { size: 60, bold: true, color: "#34d399" });

    const durs = reps.map((r) => r.dur), last = reps[reps.length - 1];
    f.ro.set("n", toFa(reps.length), "ok"); f.ro.set("ang", fmt(ang, 0));
    f.ro.set("state", state === "peak" ? "اوج حرکت" : "شروع", state === "peak" ? "warn" : "");
    f.ro.set("last", last ? fmt(last.dur, 2) : "—"); f.ro.set("depth", last ? fmt(last.depth, 0) : "—");
    const cv = (std(durs) / mean(durs)) * 100;
    f.ro.set("cv", fmt(cv, 1), cv < 10 ? "ok" : cv < 20 ? "warn" : "bad");
    if (f.isNew) chart.push(f.t, [ang, f.v.thIn, f.v.thOut]);
    if (f.t - lastLog > 3) lastLog = f.t;
  },
});
function reset() { reps = []; state = "start"; tA = tB = null; renderReps(); }
function renderReps() {
  tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>تکرار</th><th>مدت کل (s)</th><th>فاز رفت (s)</th><th>فاز برگشت (s)</th><th>عمق (°)</th></tr></thead><tbody>${
    reps.map((r, i) => `<tr><td>${toFa(i + 1)}</td><td class="num">${r.dur.toFixed(2)}</td><td class="num">${r.ecc.toFixed(2)}</td><td class="num">${r.con.toFixed(2)}</td><td class="num">${r.depth.toFixed(0)}</td></tr>`).join("") ||
    `<tr><td colspan="5">هنوز تکراری ثبت نشده است.</td></tr>`}</tbody></table>`;
}
