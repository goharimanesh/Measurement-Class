/**
 * آزمایشگاه ۱۱ — خط‌کش دست با مختصات جهانی
 * مفهوم: تغییرناپذیری مقیاس (scale invariance) و خطای سیستماتیک مدل؛ مقایسه با خط‌کش واقعی
 */
import { bootLab, d3, dpx, HAND_CONNECTIONS, TimeBuffer, mean, std, fmt } from "../lab-core.js";

const path = (W, ids) => ids.slice(1).reduce((s, id, i) => s + d3(W[ids[i]], W[id]), 0) * 100;
const MEAS = [
  { key: "len", label: "طول دست (مچ تا نوک انگشت میانی)", f: (W) => path(W, [0, 9, 10, 11, 12]) },
  { key: "palm", label: "پهنای کف دست (MCP اشاره تا کوچک)", f: (W) => d3(W[5], W[17]) * 100 },
  { key: "span", label: "وجب (نوک شست تا نوک کوچک)", f: (W) => d3(W[4], W[20]) * 100 },
  { key: "thumb", label: "طول شست (MCP تا نوک)", f: (W) => path(W, [2, 3, 4]) },
  { key: "index", label: "طول انگشت اشاره", f: (W) => path(W, [5, 6, 7, 8]) },
  { key: "middle", label: "طول انگشت میانی", f: (W) => path(W, [9, 10, 11, 12]) },
  { key: "ring", label: "طول انگشت حلقه", f: (W) => path(W, [13, 14, 15, 16]) },
  { key: "pinky", label: "طول انگشت کوچک", f: (W) => path(W, [17, 18, 19, 20]) },
];
const bufs = Object.fromEntries(MEAS.map((m) => [m.key, new TimeBuffer(3)]));
let chart, tblEl, px0 = null, lastTbl = 0, lastLog = 0;

bootLab({
  title: "آزمایشگاه ۱۱ — خط‌کش دست با مختصات جهانی",
  subtitle: "worldLandmarks دست بر حسب متر است: طول انگشتان، پهنای کف و وجب بدون هیچ مرجع خارجی",
  models: ["hand"],
  storageKey: "lab11_handruler", taskType: "Hand", metricLabel: "طول دست (cm)",
  eventLabels: { live: "زنده" },
  readouts: [
    { key: "len", label: "طول دست", unit: "cm" }, { key: "palm", label: "پهنای کف", unit: "cm" },
    { key: "span", label: "وجب", unit: "cm" }, { key: "err", label: "خطای طول دست", unit: "%" },
    { key: "px", label: "طول دست تصویری", unit: "px" }, { key: "cv", label: "CV طول (۳ ثانیه)", unit: "%" },
  ],
  concept: `<p>Hand Landmarker علاوه بر مختصات تصویری، <b>مختصات جهانی</b> (worldLandmarks) را بر حسب <b>متر</b> برمی‌گرداند که مبدأ آن مرکز هندسی دست است.
  این مختصات از یک مدل آماری اندازه دست یاد گرفته شده‌اند؛ پس طول‌ها تقریباً مستقل از فاصله تا دوربین هستند (<b>تغییرناپذیری مقیاس</b>)،
  ولی ممکن است برای دست‌های خیلی کوچک یا بزرگ <b>خطای سیستماتیک</b> داشته باشند، چون مدل از یک تصویر تک‌چشمی، مقیاس مطلق را «حدس» می‌زند.</p>
  <p>دست را به دوربین نزدیک و دور کنید: طول تصویری (پیکسل) شدیداً تغییر می‌کند ولی طول جهانی تقریباً ثابت می‌ماند. سپس با خط‌کش واقعی مقایسه کنید.</p>`,
  formula: `$$L=\\sum_{k}\\|\\mathbf P^{w}_{k+1}-\\mathbf P^{w}_{k}\\|\\times100\\;[\\mathrm{cm}],\\qquad e_{\\%}=\\frac{L_{cam}-L_{ruler}}{L_{ruler}}\\times100$$`,
  steps: [
    "طول دست خود (از چین مچ تا نوک انگشت میانی) را با خط‌کش اندازه بگیرید و وارد کنید.",
    "کف دست را باز و صاف رو به دوربین بگیرید و ۳ ثانیه ثابت نگه دارید.",
    "دست را از ۲۰ تا ۶۰ سانتی‌متر جلو و عقب ببرید و نمودار «جهانی در برابر تصویری» را ببینید.",
    "از سه نفر با اندازه دست متفاوت داده بگیرید و خطای سیستماتیک را با اندازه دست مقایسه کنید.",
  ],
  exercises: [
    "ضریب تغییرات (CV) طول تصویری و طول جهانی را هنگام حرکت جلو/عقب مقایسه کنید.",
    "آیا خطا برای دست‌های کوچک‌تر مثبت است یا منفی؟ این را با مفهوم «بازگشت به میانگین» در مدل‌های آماری توضیح دهید.",
    "برای اندازه‌گیری دقیق‌تر، ترکیب این روش با مرجع عنبیه (آزمایشگاه ۲) را طراحی کنید. چه فرضی لازم است؟",
  ],
  refs: [
    "Zhang F. et al., MediaPipe Hands: On-device Real-time Hand Tracking, arXiv:2006.10214 (2020).",
    "Amprimo G. et al., Hand tracking for clinical applications…, Biomed. Signal Process. Control 96 (2024) 106508.",
  ],
  setup(ui) {
    ui.number({ key: "ruler", label: "طول دست با خط‌کش", value: 18.5, step: 0.1, unit: "cm" });
    ui.button("🔁 صفر کردن مرجع تصویری", () => (px0 = null));
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "طول دست: مختصات جهانی (cm) در برابر تصویری (نرمال‌شده به مقدار اولیه)", series: [{ label: "جهانی (cm)" }, { label: "تصویری × (L₀/px₀)" }], ylabel: "cm", windowSec: 20 });
  },
  onFrame(f) {
    const L = f.res?.landmarks?.[0], WL = f.res?.worldLandmarks?.[0];
    const { draw, W, H } = f;
    if (!L || !WL) { draw.label("دستی دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(L, HAND_CONNECTIONS, "rgba(79,140,255,.85)", 3);
    const vals = Object.fromEntries(MEAS.map((m) => [m.key, m.f(WL)]));
    if (f.isNew) MEAS.forEach((m) => bufs[m.key].push(f.t, vals[m.key]));
    const pxLen = [0, 9, 10, 11, 12].slice(1).reduce((s, id, i) => s + dpx(L[[0, 9, 10, 11, 12][i]], L[id], W, H), 0);
    if (px0 === null && f.isNew) px0 = { px: pxLen, cm: vals.len };

    draw.line(L[0], L[12], "#fbbf24", 3, [6, 4]); draw.line(L[5], L[17], "#22d3ee", 3); draw.line(L[4], L[20], "#f472b6", 2, [4, 4]);
    const q = f.X(L[0]);
    draw.label(`${vals.len.toFixed(1)} cm`, q.x, q.y + 26 * draw.fs, { size: 20, bold: true, color: "#fbbf24" });

    const m = mean(bufs.len.v), err = ((m - f.v.ruler) / f.v.ruler) * 100;
    f.ro.set("len", fmt(vals.len, 1)); f.ro.set("palm", fmt(vals.palm, 1)); f.ro.set("span", fmt(vals.span, 1));
    f.ro.set("err", fmt(err, 1), Math.abs(err) < 5 ? "ok" : Math.abs(err) < 10 ? "warn" : "bad");
    f.ro.set("px", fmt(pxLen, 0));
    f.ro.set("cv", fmt((std(bufs.len.v) / m) * 100, 2));
    if (f.isNew && px0) chart.push(f.t, [vals.len, (pxLen * px0.cm) / px0.px]);
    if (f.t - lastTbl > 0.4) {
      lastTbl = f.t;
      tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>اندازه</th><th>لحظه‌ای (cm)</th><th>میانگین ۳ ثانیه (cm)</th><th>σ (mm)</th></tr></thead><tbody>${
        MEAS.map((mm) => `<tr><td>${mm.label}</td><td class="num">${vals[mm.key].toFixed(2)}</td><td class="num"><b>${mean(bufs[mm.key].v).toFixed(2)}</b></td><td class="num">${(std(bufs[mm.key].v) * 10).toFixed(2)}</td></tr>`).join("")}</tbody></table>`;
    }
    if (f.t - lastLog > 1) { lastLog = f.t; f.logger.record({ confidenceAvg: f.res.handedness?.[0]?.[0]?.score ?? 0, metricValue: m, eventFlag: "live" }); }
  },
});
