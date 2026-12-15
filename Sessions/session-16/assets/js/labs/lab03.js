/**
 * آزمایشگاه ۳ — فاصله‌سنج دوربین با عنبیه (Depth from Iris)
 * مفهوم: مدل دوربین سوراخ‌سوزنی + کالیبراسیون استاتیک (منحنی کالیبراسیون، رگرسیون، R²)
 */
import { bootLab, TimeBuffer, mean, std, fmt, linreg, EMA } from "../lab-core.js";
import { irisPx, IRIS_MM } from "./face-util.js";

const irisBuf = new TimeBuffer(1);
const ema = new EMA(0.25);
let chart, calChart, tableEl, fpx = null, capture = null, fit = null;
const calPts = [];

bootLab({
  title: "آزمایشگاه ۳ — فاصله‌سنج دوربین با عنبیه",
  subtitle: "تخمین فاصله صورت تا دوربین بدون حسگر عمق؛ ساخت منحنی کالیبراسیون استاتیک با متر نواری",
  models: ["face"],
  storageKey: "lab03_irisdepth", taskType: "Face", metricLabel: "فاصله (cm)",
  eventLabels: { cal: "نقطه کالیبراسیون", live: "زنده" },
  readouts: [
    { key: "d", label: "فاصله تخمینی", unit: "cm" }, { key: "dc", label: "فاصله اصلاح‌شده", unit: "cm" },
    { key: "iris", label: "قطر عنبیه", unit: "px" }, { key: "f", label: "فاصله کانونی", unit: "px" },
    { key: "fit", label: "شیب و عرض از مبدأ" }, { key: "r2", label: "R² کالیبراسیون" },
  ],
  concept: `<p>در مدل دوربین سوراخ‌سوزنی، جسمی با اندازه واقعی <i>S</i> در فاصله <i>Z</i> روی حسگر اندازه <i>s = f·S/Z</i> پیکسل دارد. با دانستن
  قطر عنبیه (۱۱٫۷ میلی‌متر) و فاصله کانونی بر حسب پیکسل (<i>f</i>)، فاصله را می‌توان حساب کرد. گوگل خطای نسبی این روش را کمتر از ۱۰٪ گزارش کرده است.</p>
  <p><i>f</i> را یا از زاویه دید افقی دوربین (HFOV) حساب کنید یا با یک نقطه معلوم کالیبره کنید. سپس با متر نواری در چند فاصله، <b>منحنی کالیبراسیون استاتیک</b>
  بسازید: خروجی سامانه در برابر مقدار مرجع، خط برازش، حساسیت (شیب)، آفست (عرض از مبدأ) و ضریب تعیین. این دقیقاً همان کاری است که برای هر حسگر فاصله (مثل HC-SR04) انجام می‌دهیم.</p>`,
  formula: `$$Z=\\frac{f_{px}\\,D_{iris}}{d_{iris,px}},\\qquad f_{px}=\\frac{W/2}{\\tan(\\mathrm{HFOV}/2)},\\qquad Z_{corr}=\\frac{Z_{meas}-b}{a}$$`,
  steps: [
    "متر نواری را از لنز دوربین روی میز امتداد دهید.",
    "زاویه دید دوربین را تنظیم کنید (وب‌کم‌های معمولی ۶۰ تا ۷۸ درجه) یا در فاصله ۵۰ سانتی‌متر «کالیبراسیون تک‌نقطه‌ای f» را بزنید.",
    "در فاصله‌های ۳۰، ۴۵، ۶۰، ۸۰ و ۱۰۰ سانتی‌متر بنشینید، فاصله واقعی را وارد و «ثبت نقطه کالیبراسیون» را بزنید (۱٫۵ ثانیه میانگین‌گیری).",
    "منحنی کالیبراسیون، معادله خط و R² را گزارش کنید و فاصله اصلاح‌شده را در یک فاصله جدید آزمون کنید.",
  ],
  exercises: [
    "حساسیت این حسگر (dZ/dd<sub>iris</sub>) را به‌دست آورید. چرا دقت در فاصله‌های دور بدتر می‌شود؟",
    "اگر قطر عنبیه یک فرد ۱۲٫۲ میلی‌متر باشد، خطای سیستماتیک فاصله چند درصد است؟ کالیبراسیون آن را حذف می‌کند؟",
    "نتایج را با سنسور التراسونیک HC-SR04 (جلسات قبل) در همان فاصله‌ها مقایسه کنید. کدام تکرارپذیرتر است؟",
    "قاعده ارگونومی فاصله چشم تا نمایشگر (۵۰ تا ۷۰ سانتی‌متر) را با این ابزار برای خودتان بررسی کنید.",
  ],
  refs: [
    "Vakunov A., Lagun D., MediaPipe Iris: Real-time Iris Tracking & Depth Estimation, Google Research Blog, Aug 2020.",
    "Ablavatski A. et al., Real-time Pupil Tracking from Monocular Video for Digital Puppetry, arXiv:2006.11341.",
  ],
  setup(ui) {
    ui.slider({ key: "hfov", label: "زاویه دید افقی دوربین (HFOV)", min: 40, max: 100, step: 1, value: 63, unit: "°", onInput: () => (fpx = null) });
    ui.number({ key: "trueCm", label: "فاصله واقعی (متر نواری)", value: 50, step: 1, unit: "cm" });
    ui.button("🎯 کالیبراسیون تک‌نقطه‌ای f", () => (capture = { mode: "f", t0: null, vals: [] }));
    ui.button("➕ ثبت نقطه کالیبراسیون", () => (capture = { mode: "pt", t0: null, vals: [] }));
    ui.button("🗑 پاک کردن جدول", () => { calPts.length = 0; fit = null; renderCal(); }, "danger");
    ui.slider({ key: "warn", label: "هشدار فاصله کمتر از", min: 20, max: 80, step: 5, value: 50, unit: "cm" });
    tableEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "فاصله تا دوربین (cm)", series: [{ label: "تخمین خام" }, { label: "اصلاح‌شده" }], ylabel: "cm", windowSec: 20 });
    calChart = ui.chart({
      title: "منحنی کالیبراسیون: اندازه‌گیری‌شده در برابر مرجع", kind: "xy", xlabel: "مرجع (cm)", ylabel: "اندازه‌گیری‌شده (cm)",
      series: [{ label: "نقاط", points: true, showLine: false }, { label: "خط برازش" }, { label: "y = x", dash: [5, 5], color: "#93a4c3" }],
    });
    renderCal();
  },
  onFrame(f) {
    const lms = f.res?.faceLandmarks?.[0];
    const { W, H, draw } = f;
    if (!lms) { draw.label("چهره‌ای دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    if (fpx === null) fpx = W / 2 / Math.tan(((f.v.hfov || 63) * Math.PI) / 360);
    const ir = irisPx(lms, W, H);
    if (f.isNew) irisBuf.push(f.t, ir.mean);
    const D = mean(irisBuf.v);
    const Z = (fpx * IRIS_MM) / D / 10;   // cm
    const Zs = ema.update(Z);
    const Zc = fit ? (Zs - fit.b) / fit.a : Zs;

    for (const c of [468, 473]) {
      const q = f.X(lms[c]); f.ctx.strokeStyle = "#f472b6"; f.ctx.lineWidth = 2 * draw.fs;
      f.ctx.beginPath(); f.ctx.arc(q.x, q.y, (ir.mean / 2), 0, Math.PI * 2); f.ctx.stroke();
    }
    const near = Zc < f.v.warn;
    draw.label(`${Zc.toFixed(1)} cm`, W / 2, 50 * draw.fs, { size: 34, bold: true, color: near ? "#f87171" : "#34d399" });
    if (near) draw.label("⚠ خیلی نزدیک به نمایشگر هستید", W / 2, 100 * draw.fs, { color: "#fbbf24" });

    f.ro.set("d", fmt(Zs, 1));
    f.ro.set("dc", fmt(Zc, 1), near ? "bad" : "ok");
    f.ro.set("iris", fmt(D, 1));
    f.ro.set("f", fmt(fpx, 0));
    if (f.isNew) chart.push(f.t, [Zs, fit ? Zc : null]);

    if (capture) {
      if (capture.t0 === null) capture.t0 = f.t;
      if (f.isNew) capture.vals.push(capture.mode === "f" ? D : Z);
      draw.bar(W * 0.3, H - 40 * draw.fs, W * 0.4, 18 * draw.fs, (f.t - capture.t0) / 1.5, "#fbbf24", "نگه دارید…");
      if (f.t - capture.t0 > 1.5) {
        const m = mean(capture.vals), s = std(capture.vals);
        if (capture.mode === "f") fpx = (f.v.trueCm * 10 * m) / IRIS_MM;
        else {
          calPts.push({ ref: f.v.trueCm, meas: m, s });
          f.logger.record({ confidenceAvg: 1, metricValue: m, eventFlag: "cal" });
          if (calPts.length >= 2) fit = linreg(calPts.map((p) => p.ref), calPts.map((p) => p.meas));
        }
        capture = null; renderCal();
      }
    }
    if (fit) { f.ro.set("fit", `${fit.a.toFixed(3)} / ${fit.b.toFixed(1)}`); f.ro.set("r2", fmt(fit.r2, 4), fit.r2 > 0.99 ? "ok" : "warn"); }
  },
});

function renderCal() {
  tableEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>#</th><th>مرجع (cm)</th><th>اندازه‌گیری (cm)</th><th>σ (cm)</th><th>خطا (cm)</th><th>خطای نسبی</th><th>پس از اصلاح (cm)</th></tr></thead>
  <tbody>${calPts.map((p, i) => {
    const corr = fit ? (p.meas - fit.b) / fit.a : NaN;
    return `<tr><td>${i + 1}</td><td class="num">${p.ref}</td><td class="num">${p.meas.toFixed(1)}</td><td class="num">${p.s.toFixed(2)}</td>
      <td class="num">${(p.meas - p.ref).toFixed(1)}</td><td class="num">${(((p.meas - p.ref) / p.ref) * 100).toFixed(1)}%</td><td class="num">${fmt(corr, 1)}</td></tr>`;
  }).join("") || `<tr><td colspan="7">هنوز نقطه‌ای ثبت نشده است.</td></tr>`}</tbody></table>
  ${fit ? `<p class="note-sm">معادله کالیبراسیون: Z<sub>meas</sub> = ${fit.a.toFixed(4)}·Z<sub>ref</sub> + ${fit.b.toFixed(2)} &nbsp; | &nbsp; R² = ${fit.r2.toFixed(4)}</p>` : ""}`;
  if (!calChart) return;
  calChart.setXY(0, calPts.map((p) => ({ x: p.ref, y: p.meas })));
  const xs = calPts.map((p) => p.ref), lo = Math.min(20, ...xs), hi = Math.max(120, ...xs);
  calChart.setXY(1, fit ? [{ x: lo, y: fit.a * lo + fit.b }, { x: hi, y: fit.a * hi + fit.b }] : []);
  calChart.setXY(2, [{ x: lo, y: lo }, { x: hi, y: hi }]);
  calChart.setRange("x", lo, hi);
}
