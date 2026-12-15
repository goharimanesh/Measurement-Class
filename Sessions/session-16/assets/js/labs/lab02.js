/**
 * آزمایشگاه ۲ — کولیس چهره: فاصله لندمارک‌های مهم بر حسب میلی‌متر
 * مفهوم: مرجع مقیاس (قطر عنبیه) و انتشار عدم قطعیت
 */
import { bootLab, dpx, TimeBuffer, mean, std, fmt } from "../lab-core.js";
import { irisPx, IRIS_MM, IRIS_MM_U, FACE_DISTANCES, eulerFromMatrix } from "./face-util.js";

const irisBuf = new TimeBuffer(2);
let chart, tableEl, avgState = null, lastTable = 0, lastLog = 0;
const custom = { a: 1, b: 152 };

bootLab({
  title: "آزمایشگاه ۲ — کولیس چهره: فاصله لندمارک‌ها بر حسب میلی‌متر",
  subtitle: "تبدیل پیکسل به میلی‌متر با یک «مرجع طبیعی»: قطر افقی عنبیه ≈ ۱۱٫۷ میلی‌متر",
  models: ["face"],
  storageKey: "lab02_facecaliper", taskType: "Face", metricLabel: "IPD (mm)",
  eventLabels: { avg: "میانگین ۳ ثانیه", live: "زنده" },
  readouts: [
    { key: "iris", label: "قطر عنبیه", unit: "px" }, { key: "scale", label: "مقیاس", unit: "mm/px" },
    { key: "ipd", label: "فاصله مردمک‌ها", unit: "mm" }, { key: "u", label: "عدم قطعیت نسبی", unit: "%" },
    { key: "yaw", label: "چرخش سر (yaw)", unit: "°" }, { key: "custom", label: "فاصله دلخواه", unit: "mm" },
  ],
  concept: `<p>دوربین فقط <b>پیکسل</b> می‌شمارد؛ برای رسیدن به میلی‌متر یک <b>مرجع طول معلوم در همان صفحه</b> لازم است. قطر افقی عنبیه در جمعیت بزرگسال تقریباً
  ثابت و حدود <b>۱۱٫۷ ± ۰٫۵ میلی‌متر</b> است؛ همان فرضی که Google در MediaPipe Iris برای تخمین فاصله به کار برده است. بنابراین ضریب مقیاس
  <i>s = 11.7 / D<sub>iris,px</sub></i> برای همه فاصله‌های هم‌صفحه با چشم‌ها قابل استفاده است.</p>
  <p>این روش سه منبع خطا دارد: عدم قطعیت خود مرجع (۴٫۳٪)، لرزش اندازه‌گیری قطر عنبیه (چند پیکسل در برابر ده‌ها پیکسل) و
  <b>خطای کسینوسی</b> وقتی سر می‌چرخد (طول تصویرشده = طول واقعی × cos θ). بودجه عدم قطعیت این سه را به روش ریشه مجموع مربعات ترکیب می‌کند.</p>`,
  formula: `$$L_{mm}=L_{px}\\cdot\\frac{11.7}{D_{iris,px}},\\qquad \\frac{u_L}{L}=\\sqrt{\\left(\\frac{0.5}{11.7}\\right)^2+\\left(\\frac{\\sigma_{D}}{D_{iris}}\\right)^2+\\left(\\frac{1}{L_{px}}\\right)^2}$$
  $$L_{proj}=L\\cos\\theta_{yaw},\\qquad 1-\\cos 10^\\circ\\approx1.5\\%$$`,
  steps: [
    "در نور خوب، حدود ۴۰ تا ۶۰ سانتی‌متر از دوربین بنشینید و مستقیم به لنز نگاه کنید (yaw نزدیک صفر).",
    "دکمه «میانگین‌گیری ۳ ثانیه‌ای» را بزنید تا میانگین ± انحراف معیار هر فاصله ثبت شود.",
    "فاصله مردمک‌ها را با خط‌کش (یا عدد عینک‌سازی PD) مقایسه کنید و خطای نسبی را حساب کنید.",
    "سر را ۲۰ درجه بچرخانید و اثر خطای کسینوسی را با و بدون «اصلاح کسینوسی» ببینید.",
  ],
  exercises: [
    "اگر قطر عنبیه شما در واقع ۱۲٫۲ میلی‌متر باشد، همه فاصله‌ها چند درصد خطای سیستماتیک دارند؟ این خطا با میانگین‌گیری کم می‌شود؟",
    "چرا فاصله ارتفاع صورت (۱۰ تا ۱۵۲) با خم شدن سر به جلو (pitch) خطای بیشتری دارد؟",
    "بودجه عدم قطعیت IPD را برای فاصله ۵۰ و ۱۰۰ سانتی‌متری از دوربین مقایسه کنید. کدام جمله غالب است؟",
    "دو نقطه دلخواه (مثلاً ۱۰۵ و ۳۳۴ ابروها) را انتخاب و فاصله آن را گزارش کنید.",
  ],
  refs: [
    "Vakunov A., Lagun D., MediaPipe Iris: Real-time Iris Tracking & Depth Estimation, Google Research Blog (2020).",
    "Pirayesh Z. et al., A deep learning framework to scale linear facial measurements to actual size using horizontal visible iris diameter: a study on an Iranian population, Scientific Reports (2023) — فرض HVID = 12.2 mm.",
  ],
  setup(ui) {
    ui.toggle({ key: "lines", label: "نمایش خطوط فاصله", value: true });
    ui.toggle({ key: "vals", label: "نمایش مقدار روی تصویر", value: true });
    ui.toggle({ key: "cosfix", label: "اصلاح کسینوسی با yaw (فاصله‌های افقی)", value: false });
    ui.number({ key: "irisMM", label: "قطر عنبیه مرجع", value: IRIS_MM, step: 0.1, unit: "mm" });
    ui.number({ key: "ca", label: "نقطه اول فاصله دلخواه", value: custom.a, step: 1, onChange: (n) => (custom.a = n | 0) });
    ui.number({ key: "cb", label: "نقطه دوم فاصله دلخواه", value: custom.b, step: 1, onChange: (n) => (custom.b = n | 0) });
    ui.button("⏱ میانگین‌گیری ۳ ثانیه‌ای", () => (avgState = { t0: null, data: {} }));
    tableEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "سری زمانی فاصله‌ها (mm)", series: [{ label: "IPD" }, { label: "پهنای دهان" }, { label: "فاصله دلخواه" }], ylabel: "mm", windowSec: 15 });
  },
  onFrame(f) {
    const lms = f.res?.faceLandmarks?.[0];
    if (!lms) { f.draw.label("چهره‌ای دیده نمی‌شود", f.W / 2, 40, { color: "#f87171" }); return; }
    const { W, H, draw } = f;
    const ir = irisPx(lms, W, H);
    if (f.isNew) irisBuf.push(f.t, ir.mean);
    const D = mean(irisBuf.v), sD = std(irisBuf.v) || 0;
    const s = (f.v.irisMM || IRIS_MM) / D;
    const eul = eulerFromMatrix(f.res.facialTransformationMatrixes?.[0]);
    const yaw = eul ? eul.yaw : 0;
    const cosk = f.v.cosfix ? 1 / Math.max(Math.cos((yaw * Math.PI) / 180), 0.5) : 1;

    const rows = FACE_DISTANCES.map((d) => {
      const px = dpx(lms[d.a], lms[d.b], W, H);
      const horiz = Math.abs(lms[d.a].x - lms[d.b].x) * W > Math.abs(lms[d.a].y - lms[d.b].y) * H;
      const mm = px * s * (horiz ? cosk : 1);
      const u = Math.sqrt((IRIS_MM_U / IRIS_MM) ** 2 + (sD / D) ** 2 + (1 / px) ** 2);
      return { ...d, px, mm, u };
    });
    const cpx = lms[custom.a] && lms[custom.b] ? dpx(lms[custom.a], lms[custom.b], W, H) : NaN;
    const cmm = cpx * s;

    // رسم
    for (const id of [468, 473]) draw.point(lms[id], 4, "#f472b6");
    if (f.v.lines) rows.forEach((r) => {
      draw.line(lms[r.a], lms[r.b], r.color, 2);
      if (f.v.vals && ["ipd", "mouth", "faceH", "faceW", "nose"].includes(r.key)) {
        const p = f.X(lms[r.a]), q = f.X(lms[r.b]);
        draw.label(`${r.mm.toFixed(1)} mm`, (p.x + q.x) / 2, (p.y + q.y) / 2 - 12 * draw.fs, { color: r.color, size: 13 });
      }
    });
    if (isFinite(cpx)) draw.line(lms[custom.a], lms[custom.b], "#34d399", 3, [6, 4]);

    const ipd = rows[0];
    f.ro.set("iris", fmt(D, 1), D < 15 ? "warn" : "ok");
    f.ro.set("scale", fmt(s, 3));
    f.ro.set("ipd", `${fmt(ipd.mm, 1)} ± ${fmt(ipd.mm * ipd.u, 1)}`);
    f.ro.set("u", fmt(ipd.u * 100, 1), ipd.u < 0.06 ? "ok" : "warn");
    f.ro.set("yaw", fmt(yaw, 1), Math.abs(yaw) < 10 ? "ok" : "bad");
    f.ro.set("custom", fmt(cmm, 1));
    if (Math.abs(yaw) > 10) draw.label("⚠ سر را رو به دوربین نگه دارید (خطای کسینوسی)", W / 2, H - 30 * draw.fs, { color: "#fbbf24" });
    if (f.isNew) chart.push(f.t, [ipd.mm, rows[7].mm, isFinite(cmm) ? cmm : null]);

    // میانگین‌گیری
    if (avgState) {
      if (avgState.t0 === null) avgState.t0 = f.t;
      if (f.isNew) rows.forEach((r) => (avgState.data[r.key] ||= []).push(r.mm));
      draw.bar(W * 0.3, 14 * draw.fs, W * 0.4, 18 * draw.fs, (f.t - avgState.t0) / 3, "#34d399", "در حال میانگین‌گیری…");
      if (f.t - avgState.t0 >= 3) {
        avgState.result = Object.fromEntries(Object.entries(avgState.data).map(([k, a]) => [k, { m: mean(a), s: std(a), n: a.length }]));
        f.logger.record({ confidenceAvg: 1, metricValue: avgState.result.ipd.m, eventFlag: "avg" });
        lastAvg = avgState.result; avgState = null;
      }
    }
    if (f.t - lastTable > 0.3) { lastTable = f.t; renderTable(rows); }
    if (f.t - lastLog > 2) { lastLog = f.t; f.logger.record({ confidenceAvg: Math.abs(yaw) < 15 ? 1 : 0.4, metricValue: ipd.mm, eventFlag: "live" }); }
  },
});

let lastAvg = null;
function renderTable(rows) {
  tableEl.firstChild.innerHTML = `<table class="mini">
    <thead><tr><th>فاصله</th><th>نقاط</th><th>پیکسل</th><th>میلی‌متر (زنده)</th><th>± عدم قطعیت</th><th>میانگین ۳ ثانیه ± σ</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td style="color:${r.color}">${r.label}</td><td class="num">${r.a}–${r.b}</td><td class="num">${r.px.toFixed(1)}</td>
      <td class="num"><b>${r.mm.toFixed(1)}</b></td><td class="num">${(r.mm * r.u).toFixed(1)}</td>
      <td class="num">${lastAvg?.[r.key] ? `${lastAvg[r.key].m.toFixed(1)} ± ${lastAvg[r.key].s.toFixed(2)}` : "—"}</td></tr>`).join("")}
    </tbody></table>`;
}
