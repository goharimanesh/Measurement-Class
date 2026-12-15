/**
 * آزمایشگاه ۶ — گونیامتر دیجیتال مفاصل
 * مفهوم: خطای تصویرشدن (projection) — زاویه دوبعدی تصویری در برابر زاویه سه‌بعدی مختصات جهانی؛
 *        اعتبارسنجی با گونیامتر دستی و تحلیل Bland–Altman
 */
import { bootLab, angle2px, angle3, POSE_CONNECTIONS, TimeBuffer, mean, std, fmt, toFa } from "../lab-core.js";

const JOINTS = {
  rElbow: { label: "آرنج راست (فلکشن)", p: [12, 14, 16], flex: true },
  lElbow: { label: "آرنج چپ (فلکشن)", p: [11, 13, 15], flex: true },
  rKnee: { label: "زانوی راست (فلکشن)", p: [24, 26, 28], flex: true },
  lKnee: { label: "زانوی چپ (فلکشن)", p: [23, 25, 27], flex: true },
  rShoulder: { label: "شانه راست (ابداکشن)", p: [24, 12, 14], flex: false },
  lShoulder: { label: "شانه چپ (ابداکشن)", p: [23, 11, 13], flex: false },
  rHip: { label: "لگن راست (فلکشن)", p: [12, 24, 26], flex: true },
  lHip: { label: "لگن چپ (فلکشن)", p: [11, 23, 25], flex: true },
};
const buf2 = new TimeBuffer(1), buf3 = new TimeBuffer(1);
let rom = { min: Infinity, max: -Infinity }, chart, tblEl, lastLog = 0;
const manual = [];   // {cv, gonio}

bootLab({
  title: "آزمایشگاه ۶ — گونیامتر دیجیتال مفاصل",
  subtitle: "اندازه‌گیری زاویه مفصل از ۳۳ نقطه بدن؛ مقایسه زاویه تصویری (2D) و زاویه مختصات جهانی (3D) و اعتبارسنجی با گونیامتر",
  models: ["poseFull"],
  storageKey: "lab06_goniometer", taskType: "Pose", metricLabel: "زاویه (°)",
  eventLabels: { manual: "ثبت دستی", live: "زنده" },
  readouts: [
    { key: "a2", label: "زاویه 2D", unit: "°" }, { key: "a3", label: "زاویه 3D", unit: "°" },
    { key: "diff", label: "اختلاف 2D و 3D", unit: "°" }, { key: "vis", label: "حداقل visibility" },
    { key: "rom", label: "دامنه حرکتی ROM", unit: "°" }, { key: "minmax", label: "کمینه / بیشینه", unit: "°" },
  ],
  concept: `<p>گونیامتر کلاسیک زاویه بین دو بازوی خط‌کش را می‌خواند. اینجا بازوها، بردارهای بین سه نقطه کلیدی بدن هستند (مثلاً شانه–آرنج–مچ).
  Pose Landmarker دو نوع مختصات می‌دهد: <b>نرمال‌شده تصویری</b> (x,y روی تصویر) و <b>مختصات جهانی</b> (worldLandmarks بر حسب متر، مبدأ در وسط لگن).
  زاویه دوبعدی فقط وقتی درست است که صفحه حرکت عمود بر محور دوربین باشد؛ وقتی اندام به سمت دوربین می‌آید، زاویه تصویرشده <b>کوچک‌تر یا بزرگ‌تر</b> از واقعیت دیده می‌شود.</p>
  <p>برای اعتبارسنجی، هم‌زمان با گونیامتر دستی اندازه بگیرید؛ <b>تحلیل Bland–Altman</b> بایاس (میانگین اختلاف) و حدود توافق ۹۵٪ را می‌دهد.
  مطالعه Latreche و همکاران (۲۰۲۳، مجله Measurement) دقیقاً همین روش را برای حرکات توان‌بخشی شانه به کار برده است.</p>`,
  formula: `$$\\theta=\\arccos\\frac{\\vec u\\cdot\\vec v}{\\|\\vec u\\|\\|\\vec v\\|},\\quad \\theta_{flex}=180^\\circ-\\theta,\\qquad \\text{LoA}=\\bar d\\pm1.96\\,s_d$$`,
  steps: [
    "تمام بدن یا حداقل اندام موردنظر را در کادر قرار دهید؛ برای آرنج/زانو حرکت را در صفحه موازی دوربین (نیم‌رخ) انجام دهید.",
    "مفصل را انتخاب کنید و آهسته از بازشدن کامل تا خم‌شدن کامل حرکت دهید؛ ROM ثبت می‌شود.",
    "مفصل را در یک زاویه نگه دارید، با گونیامتر دستی بخوانید، عدد را وارد و «ثبت مقایسه» را بزنید (حداقل ۸ زاویه).",
    "همین حرکت را رو به دوربین (صفحه حرکت عمود) تکرار و اختلاف 2D و 3D را مقایسه کنید.",
  ],
  exercises: [
    "در چه جهتی از حرکت، اختلاف زاویه 2D و 3D بیشینه می‌شود؟ با هندسه تصویر توضیح دهید.",
    "بایاس و حدود توافق Bland–Altman را گزارش کنید. آیا برای کاربرد بالینی (±۵ درجه) کافی است؟",
    "اثر visibility پایین (پوشیده شدن مفصل) را بر پایداری زاویه بررسی کنید.",
    "تفاوت مدل pose_landmarker_lite و full را از نظر تکرارپذیری و نرخ فریم مقایسه کنید (آزمایشگاه‌های ۷ و ۸ از lite استفاده می‌کنند).",
  ],
  refs: [
    "Latreche A., Kelaiaia R., Chemori A., Kerboua A., Reliability and validity analysis of MediaPipe-based measurement system for some human rehabilitation motions, Measurement (2023) 112826. doi:10.1016/j.measurement.2023.112826",
    "Bazarevsky V. et al., BlazePose: On-device Real-time Body Pose tracking, arXiv:2006.10204 (2020).",
    "Bland J. M., Altman D. G., Statistical methods for assessing agreement between two methods of clinical measurement, Lancet (1986).",
  ],
  setup(ui) {
    ui.select({ key: "joint", label: "مفصل", value: "rElbow", options: Object.entries(JOINTS).map(([value, j]) => ({ value, label: j.label })), onChange: resetRom });
    ui.toggle({ key: "use3", label: "ROM بر اساس زاویه 3D", value: true });
    ui.slider({ key: "visTh", label: "آستانه visibility", min: 0.3, max: 0.95, step: 0.05, value: 0.6 });
    ui.button("🔁 صفر کردن ROM", resetRom);
    ui.number({ key: "gonio", label: "خوانش گونیامتر دستی", value: 90, step: 1, unit: "°" });
    ui.button("➕ ثبت مقایسه با گونیامتر", () => (pendingManual = true));
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "زاویه مفصل: تصویری در برابر سه‌بعدی", series: [{ label: "2D (تصویر)" }, { label: "3D (جهانی)" }], ylabel: "درجه", windowSec: 15 });
    renderManual();
  },
  onFrame(f) {
    const lms = f.res?.landmarks?.[0], wl = f.res?.worldLandmarks?.[0];
    const { draw, W, H } = f;
    if (!lms) { draw.label("بدنی دیده نمی‌شود — کمی عقب بروید", W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(lms, POSE_CONNECTIONS, "rgba(79,140,255,0.7)", 3);
    const J = JOINTS[f.v.joint], [a, b, c] = J.p;
    const vis = Math.min(lms[a].visibility ?? 1, lms[b].visibility ?? 1, lms[c].visibility ?? 1);
    const raw2 = angle2px(lms[a], lms[b], lms[c], W, H), raw3 = wl ? angle3(wl[a], wl[b], wl[c]) : NaN;
    const a2 = J.flex ? 180 - raw2 : raw2, a3 = J.flex ? 180 - raw3 : raw3;
    const ok = vis >= f.v.visTh;

    draw.line(lms[a], lms[b], "#fbbf24", 6); draw.line(lms[b], lms[c], "#fbbf24", 6);
    draw.arc(lms[a], lms[b], lms[c], ok ? "#34d399" : "#f87171", 40);
    [a, b, c].forEach((i) => draw.point(lms[i], 7, "#fbbf24"));
    const q = f.X(lms[b]);
    draw.label(`${a3.toFixed(0)}° (3D) | ${a2.toFixed(0)}° (2D)`, q.x, q.y - 55 * draw.fs, { size: 20, bold: true, color: ok ? "#34d399" : "#f87171" });

    if (f.isNew && ok) {
      buf2.push(f.t, a2); buf3.push(f.t, a3);
      const v = f.v.use3 ? a3 : a2;
      if (isFinite(v)) { rom.min = Math.min(rom.min, v); rom.max = Math.max(rom.max, v); }
      chart.push(f.t, [a2, isFinite(a3) ? a3 : null]);
    }
    f.ro.set("a2", fmt(a2, 1)); f.ro.set("a3", fmt(a3, 1));
    f.ro.set("diff", fmt(a2 - a3, 1), Math.abs(a2 - a3) > 10 ? "warn" : "ok");
    f.ro.set("vis", fmt(vis, 2), ok ? "ok" : "bad");
    f.ro.set("rom", isFinite(rom.max - rom.min) ? fmt(rom.max - rom.min, 0) : "—");
    f.ro.set("minmax", isFinite(rom.min) ? `${rom.min.toFixed(0)} / ${rom.max.toFixed(0)}` : "—");

    if (pendingManual && buf3.length > 3) {
      const cv = f.v.use3 ? mean(buf3.v) : mean(buf2.v);
      manual.push({ cv, gonio: f.v.gonio, sd: std(f.v.use3 ? buf3.v : buf2.v) });
      f.logger.record({ confidenceAvg: vis, metricValue: cv, eventFlag: "manual" });
      pendingManual = false; renderManual();
    }
    if (f.t - lastLog > 1) { lastLog = f.t; f.logger.record({ confidenceAvg: vis, metricValue: f.v.use3 ? a3 : a2, eventFlag: "live" }); }
  },
});

let pendingManual = false;
function resetRom() { rom = { min: Infinity, max: -Infinity }; buf2.clear(); buf3.clear(); }
function renderManual() {
  const d = manual.map((m) => m.cv - m.gonio);
  const bias = mean(d), sd = std(d);
  tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>#</th><th>دوربین (°)</th><th>σ (°)</th><th>گونیامتر (°)</th><th>اختلاف d (°)</th><th>میانگین دو روش (°)</th></tr></thead><tbody>${
    manual.map((m, i) => `<tr><td>${toFa(i + 1)}</td><td class="num">${m.cv.toFixed(1)}</td><td class="num">${m.sd.toFixed(2)}</td><td class="num">${m.gonio}</td><td class="num">${(m.cv - m.gonio).toFixed(1)}</td><td class="num">${((m.cv + m.gonio) / 2).toFixed(1)}</td></tr>`).join("") ||
    `<tr><td colspan="6">برای تحلیل Bland–Altman حداقل چند زاویه را با گونیامتر دستی ثبت کنید.</td></tr>`}</tbody></table>
    ${manual.length >= 2 ? `<p class="note-sm">Bland–Altman: بایاس = <b>${bias.toFixed(2)}°</b> | حدود توافق ۹۵٪ = [${(bias - 1.96 * sd).toFixed(1)}° ، ${(bias + 1.96 * sd).toFixed(1)}°] | n = ${toFa(manual.length)}</p>` : ""}`;
}
