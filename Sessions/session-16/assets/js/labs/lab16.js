/**
 * آزمایشگاه ۱۶ — ۵۲ شاخص بیان چهره (Blendshapes) و تقارن
 * مفهوم: اندازه‌گیری غیرمستقیم (ضرایب بی‌بعد یک مدل)، اندازه‌گیری چندکاناله، شاخص عدم تقارن چپ/راست
 */
import { bootLab, fmt, toFa } from "../lab-core.js";

const PAIRS = ["eyeBlink", "eyeSquint", "eyeWide", "browDown", "browOuterUp", "cheekSquint", "mouthSmile", "mouthFrown",
  "mouthDimple", "mouthStretch", "mouthPress", "mouthLowerDown", "mouthUpperUp", "noseSneer"];
const FA = {
  eyeBlink: "پلک زدن", eyeSquint: "تنگ کردن چشم", eyeWide: "گشاد کردن چشم", browDown: "پایین آوردن ابرو", browOuterUp: "بالا بردن گوشه ابرو",
  cheekSquint: "بالا آمدن گونه", mouthSmile: "لبخند", mouthFrown: "اخم دهان", mouthDimple: "چال لب", mouthStretch: "کشیدن دهان",
  mouthPress: "فشردن لب", mouthLowerDown: "پایین آمدن لب پایین", mouthUpperUp: "بالا رفتن لب بالا", noseSneer: "چین بینی",
};
let bars, ts, tblEl, test = null, testRes = null, lastTbl = 0, lastLog = 0, names = [];

bootLab({
  title: "آزمایشگاه ۱۶ — ۵۲ شاخص بیان چهره و تقارن",
  subtitle: "ضرایب blendshape مدل Face Landmarker (۰ تا ۱) به‌عنوان یک «حسگر ۵۲ کاناله» برای حرکات عضلات صورت",
  models: ["face"],
  storageKey: "lab16_blendshapes", taskType: "Face", metricLabel: "شاخص عدم تقارن (%)",
  eventLabels: { sym: "آزمون تقارن", live: "زنده" },
  readouts: [
    { key: "top", label: "فعال‌ترین شاخص" }, { key: "topv", label: "مقدار آن" },
    { key: "sel", label: "شاخص انتخابی (چپ / راست)" }, { key: "ai", label: "عدم تقارن لحظه‌ای", unit: "%" },
    { key: "active", label: "تعداد شاخص‌های فعال (>۰٫۳)" }, { key: "testai", label: "AI آخرین آزمون", unit: "%" },
  ],
  concept: `<p>Face Landmarker علاوه بر نقاط، <b>۵۲ ضریب blendshape</b> برمی‌گرداند (مطابق استاندارد ARKit): هر ضریب عددی بین ۰ و ۱ است که میزان یک حرکت
  پایه صورت (مثل لبخند سمت چپ، بالا رفتن ابرو، پلک راست) را نشان می‌دهد. این یک <b>اندازه‌گیری غیرمستقیم</b> است: کمیت مستقیماً از هندسه حساب نمی‌شود،
  بلکه خروجی یک شبکه عصبی است که روی داده‌های برچسب‌دار آموزش دیده؛ پس <b>واحد فیزیکی ندارد</b> و کالیبراسیون آن به مدل وابسته است.</p>
  <p>بسیاری از شاخص‌ها جفت چپ/راست دارند. <b>شاخص عدم تقارن</b> AI را برای هر جفت در یک آزمون ۵ ثانیه‌ای (بیشینه هر سمت) حساب کنید.
  (این ابزار آموزشی است و برای ارزیابی بالینی اعتبارسنجی نشده است.)</p>`,
  formula: `$$AI=\\frac{|S_L-S_R|}{S_L+S_R}\\times100\\%,\\qquad S_{L,R}=\\max_{t\\in[0,5\\,s]} b_{L,R}(t)$$`,
  steps: [
    "رو به دوربین بنشینید؛ نمودار میله‌ای همه ۵۲ ضریب را نشان می‌دهد.",
    "یک جفت (مثلاً لبخند) را انتخاب کنید و سری زمانی چپ و راست را ببینید.",
    "«آزمون تقارن ۵ ثانیه‌ای» را بزنید و در این مدت لبخند بزنید، ابرو بالا ببرید، چشم‌ها را محکم ببندید و لب‌ها را جمع کنید.",
    "جدول عدم تقارن را با تکرار آزمون (۳ بار) مقایسه و تکرارپذیری AI را گزارش کنید.",
  ],
  exercises: [
    "یک حرکت را عمداً یک‌طرفه انجام دهید (مثلاً لبخند کج). AI چقدر حساس است؟",
    "چرخش سر به چپ و راست چه اثری بر AI دارد؟ (خطای سیستماتیک ناشی از زاویه دید)",
    "چرا ضرایب blendshape «واحد» ندارند؟ برای ساختن یک کمیت با معنای فیزیکی (مثلاً میلی‌متر باز شدن دهان) چه باید کرد؟",
  ],
  refs: [
    "Grishchenko I. et al., Attention Mesh: High-fidelity Face Mesh Prediction in Real-time, arXiv:2006.10962 (2020).",
    "Google AI Edge, Face Landmarker task guide — blendshape scores (52 ARKit-compatible coefficients).",
  ],
  setup(ui) {
    ui.toggle({ key: "sort", label: "مرتب‌سازی بر اساس مقدار", value: true });
    ui.select({ key: "pair", label: "جفت برای سری زمانی", value: "mouthSmile", options: PAIRS.map((p) => ({ value: p, label: FA[p] })) });
    ui.button("⏱ آزمون تقارن ۵ ثانیه‌ای", () => (test = { t0: null, max: {} }));
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    ts = ui.chart({ title: "سری زمانی جفت انتخابی", series: [{ label: "چپ" }, { label: "راست" }], ymin: 0, ymax: 1, windowSec: 15 });
    bars = ui.chart({ title: "۵۲ ضریب blendshape", kind: "hbar", series: [{ label: "مقدار" }], ymin: 0, ymax: 1, height: 760 });
  },
  onFrame(f) {
    const cats = f.res?.faceBlendshapes?.[0]?.categories;
    const lms = f.res?.faceLandmarks?.[0];
    const { draw, W } = f;
    if (!cats || !lms) { draw.label("چهره دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    const B = Object.fromEntries(cats.map((c) => [c.categoryName, c.score]));
    [61, 291, 105, 334, 159, 386].forEach((i) => draw.point(lms[i], 4, "#f472b6"));
    if (f.isNew) {
      let list = cats.filter((c) => c.categoryName !== "_neutral");
      if (f.v.sort) list = list.slice().sort((a, b) => b.score - a.score);
      bars.setBars(list.map((c) => c.categoryName), list.map((c) => +c.score.toFixed(3)), list.map((c) => (c.score > 0.5 ? "#f472b6cc" : c.score > 0.2 ? "#fbbf24cc" : "#22d3eecc")));
      const p = f.v.pair; ts.push(f.t, [B[p + "Left"] ?? 0, B[p + "Right"] ?? 0]);
    }
    const top = cats.filter((c) => c.categoryName !== "_neutral").reduce((a, b) => (b.score > a.score ? b : a));
    const L = B[f.v.pair + "Left"] ?? 0, R = B[f.v.pair + "Right"] ?? 0;
    const ai = L + R > 0.15 ? (Math.abs(L - R) / (L + R)) * 100 : NaN;
    f.ro.set("top", top.categoryName); f.ro.set("topv", fmt(top.score, 2));
    f.ro.set("sel", `${fmt(L, 2)} / ${fmt(R, 2)}`); f.ro.set("ai", fmt(ai, 0), ai > 30 ? "warn" : "ok");
    f.ro.set("active", toFa(cats.filter((c) => c.score > 0.3 && c.categoryName !== "_neutral").length));

    if (test) {
      if (test.t0 === null) test.t0 = f.t;
      PAIRS.forEach((p) => ["Left", "Right"].forEach((s) => { const k = p + s; test.max[k] = Math.max(test.max[k] || 0, B[k] || 0); }));
      draw.bar(W * 0.3, 20 * draw.fs, W * 0.4, 20 * draw.fs, (f.t - test.t0) / 5, "#f472b6", "حرکات صورت را انجام دهید…");
      if (f.t - test.t0 >= 5) {
        testRes = PAIRS.map((p) => { const l = test.max[p + "Left"], r = test.max[p + "Right"]; return { p, l, r, ai: l + r > 0.2 ? (Math.abs(l - r) / (l + r)) * 100 : NaN }; });
        const valid = testRes.filter((x) => isFinite(x.ai));
        const meanAI = valid.length ? valid.reduce((s, x) => s + x.ai, 0) / valid.length : NaN;
        testRes.mean = meanAI; test = null;
        f.logger.record({ confidenceAvg: 1, metricValue: meanAI, eventFlag: "sym" });
        renderTest();
      }
    }
    if (testRes) f.ro.set("testai", fmt(testRes.mean, 1));
    if (f.t - lastLog > 2) { lastLog = f.t; f.logger.record({ confidenceAvg: 1, metricValue: isFinite(ai) ? ai : null, eventFlag: "live" }); }
  },
});
function renderTest() {
  tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>حرکت</th><th>بیشینه چپ</th><th>بیشینه راست</th><th>عدم تقارن AI</th></tr></thead><tbody>${
    testRes.map((x) => `<tr><td>${FA[x.p]} <small>(${x.p})</small></td><td class="num">${x.l.toFixed(2)}</td><td class="num">${x.r.toFixed(2)}</td><td class="num" style="color:${x.ai > 30 ? "#fbbf24" : "#34d399"}">${isFinite(x.ai) ? x.ai.toFixed(0) + "%" : "فعال نشد"}</td></tr>`).join("")
  }</tbody></table><p class="note-sm">میانگین AI حرکات فعال‌شده: <b>${fmt(testRes.mean, 1)}%</b></p>`;
}
