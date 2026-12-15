/**
 * آزمایشگاه ۱۷ — ردیاب نگاه با کالیبراسیون ۹ نقطه‌ای
 * مفهوم: کالیبراسیون چندنقطه‌ای و برازش حداقل مربعات یک نگاشت (ویژگی چشم ← مختصات صفحه)، سنجش خطای نگاه
 */
import { bootLab, solve, EMA, fmt, toFa, mean } from "../lab-core.js";

const GRID = [[0.08, 0.1], [0.5, 0.1], [0.92, 0.1], [0.08, 0.5], [0.5, 0.5], [0.92, 0.5], [0.08, 0.9], [0.5, 0.9], [0.92, 0.9]];
let board, dots = [], cursor, target, phase = "idle", ci = 0, phaseT0 = 0, samples = [], calData = [], model = null;
let testPts = [], testErr = [], chart, lastLog = 0;
const ex = new EMA(0.25), ey = new EMA(0.25);

function eyeFeat(lms, W, H) {
  const P = (i) => ({ x: lms[i].x * W, y: lms[i].y * H });
  const one = (c1, c2, up, lo, iris) => {
    const a = P(c1), b = P(c2), u = P(up), l = P(lo), I = P(iris);
    const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1;
    return { h: ((I.x - a.x) * vx + (I.y - a.y) * vy) / L2, v: (I.y - u.y) / ((l.y - u.y) || 1) };
  };
  const r = one(33, 133, 159, 145, 468), l = one(263, 362, 386, 374, 473);   // هر دو از گوشه خارجی به داخلی
  return { h: (r.h + (1 - l.h)) / 2, v: (r.v + l.v) / 2 };
}
const basis = (h, v, quad) => (quad ? [1, h, v, h * v, h * h, v * v] : [1, h, v]);
function fit(data, quad) {
  const A = data.map((d) => basis(d.h, d.v, quad)), n = A[0].length;
  const ATA = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => A.reduce((s, r) => s + r[i] * r[j], 0) + (i === j ? 1e-6 : 0)));
  const solveFor = (key) => solve(ATA, Array.from({ length: n }, (_, i) => A.reduce((s, r, k) => s + r[i] * data[k][key], 0)));
  return { px: solveFor("x"), py: solveFor("y"), quad };
}
const predict = (m, h, v) => { const b = basis(h, v, m.quad); return { x: b.reduce((s, c, i) => s + c * m.px[i], 0), y: b.reduce((s, c, i) => s + c * m.py[i], 0) }; };

bootLab({
  title: "آزمایشگاه ۱۷ — ردیاب نگاه با کالیبراسیون ۹ نقطه‌ای",
  subtitle: "موقعیت مرکز عنبیه نسبت به گوشه‌ها و پلک‌های چشم → نگاشت حداقل مربعات → نقطه نگاه روی صفحه",
  models: ["face"],
  storageKey: "lab17_gaze", taskType: "Face", metricLabel: "خطای نگاه (% قطر صفحه)",
  eventLabels: { test: "آزمون دقت", cal: "کالیبراسیون" },
  readouts: [
    { key: "h", label: "ویژگی افقی عنبیه" }, { key: "v", label: "ویژگی عمودی عنبیه" },
    { key: "phase", label: "مرحله" }, { key: "res", label: "باقی‌مانده کالیبراسیون", unit: "%" },
    { key: "err", label: "خطای میانگین آزمون", unit: "%" }, { key: "n", label: "نقاط کالیبراسیون" },
  ],
  concept: `<p>MediaPipe مرکز عنبیه (نقاط ۴۶۸ و ۴۷۳) و کانتور چشم را با دقت زیر پیکسل می‌دهد، ولی <b>نمی‌گوید به کجا نگاه می‌کنید</b> (گوگل هم صریحاً این را گفته است).
  برای ساختن یک ردیاب نگاه، یک <b>ویژگی بی‌بعد</b> می‌سازیم: موقعیت عنبیه در امتداد خط گوشه‌های چشم (۰ تا ۱) و موقعیت عمودی آن بین پلک بالا و پایین.
  سپس با نگاه کردن به ۹ نقطه معلوم، یک نگاشت خطی (یا درجه دوم) از ویژگی به مختصات صفحه با <b>حداقل مربعات</b> برازش می‌کنیم.</p>
  <p>این همان فرایند <b>کالیبراسیون چندنقطه‌ای</b> هر حسگر غیرخطی است. پس از کالیبراسیون، با «آزمون دقت» روی نقاط جدید (که در برازش نبوده‌اند) خطای واقعی را بسنجید؛
  خطای روی داده آموزش (باقی‌مانده) همیشه خوش‌بینانه‌تر است. سر را ثابت نگه دارید؛ هر حرکت سر، کالیبراسیون را باطل می‌کند.</p>`,
  formula: `$$\\begin{bmatrix}x\\\\y\\end{bmatrix}=\\begin{bmatrix}\\mathbf p_x^{T}\\\\ \\mathbf p_y^{T}\\end{bmatrix}\\boldsymbol\\phi(h,v),\\quad \\boldsymbol\\phi=[1,h,v,hv,h^2,v^2]^{T},\\qquad \\mathbf p=(\\Phi^{T}\\Phi)^{-1}\\Phi^{T}\\mathbf b$$`,
  steps: [
    "در نور یکنواخت، ۴۰ تا ۶۰ سانتی‌متر از دوربین بنشینید؛ سر را تا پایان آزمایش ثابت نگه دارید (می‌توانید چانه را روی دست بگذارید).",
    "«تمام‌صفحه» را بزنید (اختیاری) و سپس «شروع کالیبراسیون»؛ به هر نقطه زرد ۲ ثانیه خیره شوید.",
    "پس از کالیبراسیون، دایره آبی نقطه نگاه تخمینی است. «آزمون دقت» را بزنید و به نقاط صورتی نگاه کنید.",
    "خطای میانگین را برای نگاشت خطی و درجه دوم مقایسه کنید.",
  ],
  exercises: [
    "باقی‌مانده کالیبراسیون و خطای آزمون را مقایسه کنید. چرا خطای آزمون بزرگ‌تر است؟ (مفهوم بیش‌برازش)",
    "خطای نگاه را از درصد قطر صفحه به درجه زاویه بصری تبدیل کنید (اندازه نمایشگر و فاصله را اندازه بگیرید).",
    "کالیبراسیون را انجام دهید، سپس سر را ۱۰ سانتی‌متر جابه‌جا کنید و دوباره آزمون بگیرید. چه نتیجه‌ای می‌گیرید؟",
  ],
  refs: [
    "Ablavatski A. et al., Real-time Pupil Tracking from Monocular Video for Digital Puppetry, arXiv:2006.11341 (2020).",
    "Vakunov A., Lagun D., MediaPipe Iris: Real-time Iris Tracking & Depth Estimation, Google Research Blog (2020).",
  ],
  setup(ui) {
    ui.toggle({ key: "quad", label: "نگاشت درجه دوم (۶ پارامتر)", value: false });
    ui.button("▶ شروع کالیبراسیون ۹ نقطه‌ای", () => { phase = "cal"; ci = 0; calData = []; samples = []; phaseT0 = performance.now() / 1000; model = null; });
    ui.button("🎯 آزمون دقت (۵ نقطه تصادفی)", () => {
      if (!model) return alert("ابتدا کالیبراسیون را انجام دهید.");
      testPts = Array.from({ length: 5 }, () => ({ x: 0.1 + Math.random() * 0.8, y: 0.1 + Math.random() * 0.8 })); testErr = [];
      phase = "test"; ci = 0; samples = []; phaseT0 = performance.now() / 1000;
    });
    ui.button("⛶ تمام‌صفحه صفحه نگاه", () => board.requestFullscreen?.());
    const host = ui.html(`<div class="gaze-board" id="gaze-board"><div class="gaze-cursor"></div><div class="gaze-target"></div></div>
      <p class="note-sm">به این صفحه نگاه کنید (نه به تصویر دوربین). دایره آبی = نقطه نگاه تخمینی.</p>`, "below");
    board = host.querySelector("#gaze-board"); cursor = board.querySelector(".gaze-cursor"); target = board.querySelector(".gaze-target");
    dots = GRID.map(([x, y]) => { const d = document.createElement("div"); d.className = "gaze-dot"; d.style.left = x * 100 + "%"; d.style.top = y * 100 + "%"; board.appendChild(d); return d; });
    chart = ui.chart({ title: "ویژگی‌های عنبیه (h, v)", series: [{ label: "h افقی" }, { label: "v عمودی" }], windowSec: 15 });
  },
  onFrame(f) {
    const lms = f.res?.faceLandmarks?.[0];
    const { draw, W, H } = f;
    if (!lms) { draw.label("چهره دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    [468, 473].forEach((i) => draw.point(lms[i], 4, "#f472b6"));
    [33, 133, 159, 145, 263, 362, 386, 374].forEach((i) => draw.point(lms[i], 3, "#22d3ee"));
    const ft = eyeFeat(lms, W, H);
    if (f.isNew) chart.push(f.t, [ft.h, ft.v]);
    const now = performance.now() / 1000, el = now - phaseT0;

    if (phase === "cal") {
      dots.forEach((d, i) => d.classList.toggle("active", i === ci));
      if (el > 0.8 && f.isNew) samples.push(ft);
      if (el > 2.0) {
        calData.push({ h: mean(samples.map((s) => s.h)), v: mean(samples.map((s) => s.v)), x: GRID[ci][0], y: GRID[ci][1] });
        dots[ci].classList.remove("active"); dots[ci].classList.add("done");
        ci++; samples = []; phaseT0 = now;
        if (ci >= GRID.length) {
          model = fit(calData, f.v.quad);
          const res = mean(calData.map((d) => { const p = predict(model, d.h, d.v); return Math.hypot(p.x - d.x, (p.y - d.y) * 9 / 16) / Math.hypot(1, 9 / 16) * 100; }));
          model.res = res; phase = "track";
          f.logger.record({ confidenceAvg: 1, metricValue: res, eventFlag: "cal" });
          setTimeout(() => dots.forEach((d) => d.classList.remove("done")), 800);
        }
      }
    }
    if (phase === "test") {
      const tp = testPts[ci]; target.style.display = "block"; target.style.left = tp.x * 100 + "%"; target.style.top = tp.y * 100 + "%";
      if (el > 1.0 && f.isNew) samples.push(predict(model, ft.h, ft.v));
      if (el > 2.5) {
        const px = mean(samples.map((s) => s.x)), py = mean(samples.map((s) => s.y));
        testErr.push(Math.hypot(px - tp.x, (py - tp.y) * 9 / 16) / Math.hypot(1, 9 / 16) * 100);
        ci++; samples = []; phaseT0 = now;
        if (ci >= testPts.length) {
          phase = "track"; target.style.display = "none";
          f.logger.record({ confidenceAvg: 1, metricValue: mean(testErr), eventFlag: "test" });
        }
      }
    }
    if (model && (phase === "track" || phase === "test")) {
      const p = predict(model, ft.h, ft.v);
      cursor.style.display = "block";
      cursor.style.left = Math.min(100, Math.max(0, ex.update(p.x) * 100)) + "%";
      cursor.style.top = Math.min(100, Math.max(0, ey.update(p.y) * 100)) + "%";
    }
    f.ro.set("h", fmt(ft.h, 3)); f.ro.set("v", fmt(ft.v, 3));
    f.ro.set("phase", { idle: "آماده", cal: `کالیبراسیون ${toFa(ci + 1)}/۹`, track: "ردیابی", test: `آزمون ${toFa(ci + 1)}/۵` }[phase], phase === "track" ? "ok" : "warn");
    f.ro.set("res", model ? fmt(model.res, 1) : "—"); f.ro.set("err", testErr.length ? fmt(mean(testErr), 1) : "—", testErr.length ? (mean(testErr) < 10 ? "ok" : "warn") : "");
    f.ro.set("n", toFa(calData.length));
    if (f.t - lastLog > 30) lastLog = f.t;
  },
});
