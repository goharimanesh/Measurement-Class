/**
 * آزمایشگاه ۱۳ — حلقه کنترل PID با دست
 * دست = حسگر فرمان (نقطه کار)، مخزن شبیه‌سازی‌شده = فرایند، PID = کنترل‌کننده
 * مفهوم: اثر نویز و تأخیر حسگر در حلقه کنترل؛ شاخص‌های پاسخ پله (زمان خیز، فراجهش، زمان نشست، IAE)
 */
import { bootLab, HAND_CONNECTIONS, dpx, clamp, EMA, fmt } from "../lab-core.js";

let h = 20, I = 0, prevPV = 20, sp = 20, u = 0, leakUntil = -1, chart;
let step = null, metrics = null, lastLog = 0;
const spEma = new EMA(0.2);
let gauss = () => { let a = 0; for (let i = 0; i < 6; i++) a += Math.random(); return (a - 3) / Math.sqrt(0.5); };

bootLab({
  title: "آزمایشگاه ۱۳ — حلقه کنترل PID با دست",
  subtitle: "فاصله نیشگون (شست–اشاره) یا ارتفاع دست، نقطه کار سطح یک مخزن شبیه‌سازی‌شده را تعیین می‌کند",
  models: ["hand"],
  storageKey: "lab13_control", taskType: "Hand", metricLabel: "خطای ردیابی (%)",
  eventLabels: { step: "پله", live: "زنده" },
  readouts: [
    { key: "sp", label: "نقطه کار SP", unit: "%" }, { key: "pv", label: "سطح مخزن PV", unit: "%" },
    { key: "u", label: "فرمان شیر u", unit: "%" }, { key: "tr", label: "زمان خیز ۱۰–۹۰٪", unit: "s" },
    { key: "os", label: "فراجهش", unit: "%" }, { key: "ts", label: "زمان نشست ۲٪ / IAE" },
  ],
  concept: `<p>در این آزمایشگاه درس «اندازه‌گیری» به «کنترل» وصل می‌شود. حلقه بسته کلاسیک: <b>حسگر</b> (دوربین + MediaPipe) نقطه کار را از دست شما می‌خواند،
  <b>کنترل‌کننده PID</b> فرمان شیر ورودی را حساب می‌کند و <b>فرایند</b> یک مخزن مرتبه اول با ثابت زمانی τ است. سطح مخزن خودش هم با یک «حسگر سطح» نویزی اندازه‌گیری می‌شود.</p>
  <p>دو پدیده را مشاهده کنید: (۱) <b>نویز حسگر فرمان</b> (لرزش دست و لندمارک) مستقیماً به نقطه کار و سپس به فرمان کنترل منتقل می‌شود؛ فیلتر کردن آن نرمی می‌آورد ولی تأخیر هم می‌آورد.
  (۲) <b>نویز حسگر سطح</b> با بهره مشتق‌گیر بزرگ، فرمان را پرنوسان می‌کند. برای اندازه‌گیری شاخص‌های پاسخ پله، حالت «پله خودکار» را انتخاب کنید.</p>`,
  formula: `$$\\tau\\frac{dh}{dt}=K\\,u(t)-h(t)-q_{leak},\\qquad u=K_p e+K_i\\!\\int e\\,dt-K_d\\frac{dy_m}{dt},\\qquad \\mathrm{IAE}=\\int|e|\\,dt$$`,
  steps: [
    "حالت «فاصله نیشگون» را انتخاب کنید؛ با باز و بسته کردن شست و اشاره، نقطه کار را تغییر دهید و پاسخ مخزن را ببینید.",
    "حالت «پله خودکار ۳۰→۷۰» را انتخاب کنید و شاخص‌های پاسخ پله را برای Kp = 1، 3 و 8 یادداشت کنید.",
    "Ki را زیاد کنید تا فراجهش ظاهر شود؛ سپس Kd و نویز حسگر سطح را با هم زیاد کنید و نوسان فرمان را ببینید.",
    "دکمه «نشتی ناگهانی» را بزنید و رد اغتشاش را با و بدون جمله انتگرال مقایسه کنید.",
  ],
  exercises: [
    "تابع تبدیل حلقه بسته را برای کنترل‌کننده P خالص بنویسید و خطای ماندگار را پیش‌بینی کنید؛ با اندازه‌گیری مقایسه کنید.",
    "تأخیر زنجیره دوربین (حدود ۵۰ تا ۱۰۰ میلی‌ثانیه) چه محدودیتی برای بهره حلقه کنترل دستی ایجاد می‌کند؟",
    "فیلتر نقطه کار (EMA) را روشن/خاموش کنید و انحراف معیار فرمان u را در حالت دست ثابت مقایسه کنید.",
  ],
  refs: [
    "Åström K. J., Murray R. M., Feedback Systems: An Introduction for Scientists and Engineers, Princeton Univ. Press (2008/2021).",
    "Zhang F. et al., MediaPipe Hands: On-device Real-time Hand Tracking, arXiv:2006.10214 (2020).",
  ],
  setup(ui) {
    ui.select({ key: "mode", label: "منبع نقطه کار", value: "pinch", options: [
      { value: "pinch", label: "فاصله نیشگون شست–اشاره" }, { value: "height", label: "ارتفاع دست در تصویر" }, { value: "auto", label: "پله خودکار ۳۰→۷۰" }],
      onChange: () => { step = null; metrics = null; } });
    ui.slider({ key: "kp", label: "Kp", min: 0, max: 10, step: 0.1, value: 4 });
    ui.slider({ key: "ki", label: "Ki", min: 0, max: 3, step: 0.05, value: 1 });
    ui.slider({ key: "kd", label: "Kd", min: 0, max: 3, step: 0.05, value: 0.1 });
    ui.slider({ key: "tau", label: "ثابت زمانی مخزن τ", min: 0.5, max: 10, step: 0.5, value: 3, unit: "s" });
    ui.slider({ key: "noise", label: "نویز حسگر سطح (σ)", min: 0, max: 5, step: 0.25, value: 0.5, unit: "%" });
    ui.toggle({ key: "spf", label: "فیلتر EMA روی نقطه کار", value: true });
    ui.button("💧 نشتی ناگهانی (۴ ثانیه)", () => (leakUntil = performance.now() / 1000 + 4));
    ui.button("🔁 شروع دوباره", () => { h = 20; I = 0; step = null; metrics = null; chart.clear(); });
    chart = ui.chart({ title: "پاسخ حلقه بسته", series: [{ label: "SP نقطه کار" }, { label: "PV سطح اندازه‌گیری‌شده" }, { label: "u فرمان شیر", color: "#a78bfa" }], ymin: 0, ymax: 100, windowSec: 30, height: 260 });
  },
  onFrame(f) {
    const { draw, W, H, ctx } = f;
    const L = f.res?.landmarks?.[0];
    let raw = null;
    if (L) {
      draw.conns(L, HAND_CONNECTIONS, "rgba(79,140,255,.7)", 2);
      if (f.v.mode === "pinch") {
        const r = dpx(L[4], L[8], W, H) / dpx(L[0], L[9], W, H);
        raw = clamp(((r - 0.12) / (1.1 - 0.12)) * 100, 0, 100);
        draw.line(L[4], L[8], "#fbbf24", 5); draw.point(L[4], 8, "#fbbf24"); draw.point(L[8], 8, "#fbbf24");
      } else if (f.v.mode === "height") raw = clamp((1 - (L[9].y - 0.15) / 0.7) * 100, 0, 100);
    }
    // نقطه کار
    if (f.v.mode === "auto") {
      if (!step) { step = { t0: f.t, from: 30, to: 70, data: [] }; h = 30; I = 30 / (f.v.ki || 1e9); }
      sp = f.t - step.t0 < 3 ? 30 : 70;
    } else if (raw !== null) sp = f.v.spf ? spEma.update(raw) : raw;

    // شبیه‌سازی فرایند با گام‌های کوچک
    const K = 1, leak = performance.now() / 1000 < leakUntil ? 25 : 0;
    const n = Math.max(1, Math.ceil(f.dt / 0.01)), dt = f.dt / n;
    for (let i = 0; i < n; i++) {
      const pv = h + gauss() * f.v.noise;
      const e = sp - pv;
      const D = -(pv - prevPV) / dt; prevPV = pv;
      let uu = f.v.kp * e + f.v.ki * I + f.v.kd * D * 0.05;
      const sat = uu > 100 || uu < 0;
      uu = clamp(uu, 0, 100);
      if (!sat || Math.sign(e) !== Math.sign(uu - 50)) I += e * dt;   // ضد اشباع ساده
      u = uu;
      h = clamp(h + (dt / f.v.tau) * (K * u - h - leak), 0, 100);
    }
    const pvMeas = h + gauss() * f.v.noise;

    // شاخص‌های پاسخ پله
    if (step && f.v.mode === "auto") {
      const ts = f.t - step.t0 - 3;
      if (ts >= 0 && ts < 20) step.data.push({ t: ts, y: h });
      if (ts >= 20 && !step.done) {
        step.done = true;
        metrics = stepMetrics(step.data, 30, 70);
        f.logger.record({ confidenceAvg: 1, metricValue: metrics.os, eventFlag: "step" });
      }
      if (ts > 24) step = null;   // پله بعدی (شاخص‌های پله قبلی نمایش داده می‌ماند)
    }

    // ترسیم مخزن
    const tx = W - 170 * draw.fs, ty = 70 * draw.fs, tw = 120 * draw.fs, th = H - 160 * draw.fs;
    ctx.save(); ctx.fillStyle = "rgba(11,15,26,.8)"; ctx.fillRect(tx - 10, ty - 40 * draw.fs, tw + 20, th + 60 * draw.fs);
    ctx.strokeStyle = "#93a4c3"; ctx.lineWidth = 3 * draw.fs; ctx.strokeRect(tx, ty, tw, th);
    ctx.fillStyle = "rgba(34,211,238,.6)"; ctx.fillRect(tx, ty + th * (1 - h / 100), tw, (th * h) / 100);
    ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(tx - 8, ty + th * (1 - sp / 100)); ctx.lineTo(tx + tw + 8, ty + th * (1 - sp / 100)); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = "#a78bfa"; ctx.fillRect(tx + tw / 2 - 6, ty - 30 * draw.fs, 12, (u / 100) * 26 * draw.fs);
    ctx.restore();
    draw.label(`SP ${sp.toFixed(0)}%  |  PV ${h.toFixed(0)}%`, tx + tw / 2, ty + th + 18 * draw.fs, { size: 13 });
    if (leak) draw.label("💧 نشتی!", tx + tw / 2, ty + th / 2, { color: "#f87171", bold: true });
    if (!L && f.v.mode !== "auto") draw.label("دست را جلوی دوربین بیاورید (نقطه کار ثابت مانده)", W / 2 - 80 * draw.fs, 34 * draw.fs, { color: "#fbbf24" });

    f.ro.set("sp", fmt(sp, 1)); f.ro.set("pv", fmt(pvMeas, 1), Math.abs(sp - h) < 3 ? "ok" : "warn"); f.ro.set("u", fmt(u, 0), u >= 99.9 || u <= 0.1 ? "warn" : "");
    if (metrics) { f.ro.set("tr", fmt(metrics.tr, 2)); f.ro.set("os", fmt(metrics.os, 1), metrics.os > 10 ? "warn" : "ok"); f.ro.set("ts", `${fmt(metrics.ts, 1)} s / ${fmt(metrics.iae, 0)}`); }
    else if (f.v.mode !== "auto") { f.ro.set("tr", "حالت پله"); f.ro.set("os", "—"); f.ro.set("ts", "—"); }
    if (f.isNew) chart.push(f.t, [sp, pvMeas, u]);
    if (f.t - lastLog > 1) { lastLog = f.t; f.logger.record({ confidenceAvg: L ? (f.res.handedness?.[0]?.[0]?.score ?? 1) : 0, metricValue: sp - h, eventFlag: "live" }); }
  },
});

function stepMetrics(data, y0, y1) {
  const A = y1 - y0, at = (p) => data.find((d) => d.y >= y0 + p * A)?.t;
  const t10 = at(0.1), t90 = at(0.9);
  const ymax = Math.max(...data.map((d) => d.y));
  let ts = 0;
  for (let i = data.length - 1; i >= 0; i--) if (Math.abs(data[i].y - y1) > 0.02 * A) { ts = data[i].t; break; }
  let iae = 0; for (let i = 1; i < data.length; i++) iae += Math.abs(y1 - data[i].y) * (data[i].t - data[i - 1].t);
  return { tr: t10 !== undefined && t90 !== undefined ? t90 - t10 : NaN, os: Math.max(0, ((ymax - y1) / A) * 100), ts, iae, ess: y1 - data[data.length - 1].y };
}
