/**
 * آزمایشگاه ۱ — اطلس ۴۷۸ لندمارک چهره
 * مفهوم: تکرارپذیری (precision) و نویز ایستای یک نقطه کلیدی
 */
import { bootLab, getMP, canvasPoint, TimeBuffer, std, mean, fmt, toFa } from "../lab-core.js";

const REGIONS = {
  all: null,
  lips: "FACE_LANDMARKS_LIPS", leftEye: "FACE_LANDMARKS_LEFT_EYE", rightEye: "FACE_LANDMARKS_RIGHT_EYE",
  leftBrow: "FACE_LANDMARKS_LEFT_EYEBROW", rightBrow: "FACE_LANDMARKS_RIGHT_EYEBROW",
  leftIris: "FACE_LANDMARKS_LEFT_IRIS", rightIris: "FACE_LANDMARKS_RIGHT_IRIS", oval: "FACE_LANDMARKS_FACE_OVAL",
};
let tracked = 1;                       // نوک بینی
const bufX = new TimeBuffer(3), bufY = new TimeBuffer(3);
let chart, idxInput, lastLog = 0, regionSet = null, regionKey = "all";

bootLab({
  title: "آزمایشگاه ۱ — اطلس ۴۷۸ لندمارک چهره",
  subtitle: "همه نقاط Face Landmarker (۴۶۸ نقطه مش + ۱۰ نقطه عنبیه) با شماره، شبکه مثلثی و نواحی",
  models: ["face"],
  storageKey: "lab01_facemesh", taskType: "Face", metricLabel: "انحراف معیار موقعیت (px)",
  readouts: [
    { key: "n", label: "تعداد نقاط" }, { key: "idx", label: "نقطه انتخابی" },
    { key: "xy", label: "مختصات پیکسلی", unit: "px" }, { key: "z", label: "عمق نسبی z" },
    { key: "sx", label: "σx ایستا", unit: "px" }, { key: "sy", label: "σy ایستا", unit: "px" },
  ],
  concept: `<p>Face Landmarker برای هر فریم <b>۴۷۸ نقطه سه‌بعدی</b> برمی‌گرداند: ۴۶۸ نقطه مش صورت و ۱۰ نقطه عنبیه (۴۶۸ تا ۴۷۷).
  مختصات x و y نسبت به عرض و ارتفاع تصویر نرمال شده‌اند (۰ تا ۱) و z عمق نسبی با مقیاسی تقریباً هم‌اندازه x است (مبدأ: مرکز سر).</p>
  <p>اولین پرسش اندازه‌گیری برای هر حسگر این است: <b>اگر کمیت ثابت باشد، خروجی چقدر می‌لرزد؟</b> سر را ثابت نگه دارید؛
  انحراف معیار موقعیت نقطه انتخابی در پنجره ۳ ثانیه‌ای، «نویز ایستا» یا تکرارپذیری این حسگر است. روی هر نقطه کلیک کنید تا شماره‌اش را ببینید.</p>`,
  formula: `$$\\sigma_x=\\sqrt{\\frac{1}{N-1}\\sum_{i=1}^{N}(x_i-\\bar x)^2},\\qquad x_{px}=x_{norm}\\cdot W,\\; y_{px}=y_{norm}\\cdot H$$`,
  steps: [
    "دوربین را فعال کنید و صورت را در وسط کادر بگذارید.",
    "سوییچ «شماره نقاط» را روشن کنید و با کلیک روی تصویر، نقطه دلخواه را انتخاب کنید.",
    "سر را ۵ ثانیه کاملاً ثابت نگه دارید و σx و σy را یادداشت کنید.",
    "همین کار را در نور کم و نور زیاد تکرار کنید.",
  ],
  exercises: [
    "σ نقطه نوک بینی (۱) را با σ نقطه گوشه چشم (۳۳) مقایسه کنید. کدام نقطه پایدارتر است و چرا؟",
    "با دور شدن از دوربین، σ بر حسب پیکسل کم می‌شود یا زیاد؟ نسبت σ به عرض صورت چطور؟",
    "اثر نور کم بر نویز ایستا را در یک جدول گزارش کنید (حداقل ۳ سطح نور).",
  ],
  refs: [
    "Kartynnik Y. et al., Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs, arXiv:1907.06724 (2019).",
    "Ablavatski A. et al., Real-time Pupil Tracking from Monocular Video for Digital Puppetry, arXiv:2006.11341 (2020).",
  ],
  setup(ui) {
    ui.toggle({ key: "tess", label: "شبکه مثلثی (Tesselation)", value: true });
    ui.toggle({ key: "pts", label: "همه نقاط", value: true });
    ui.toggle({ key: "nums", label: "شماره نقاط", value: false });
    ui.select({
      key: "region", label: "برجسته‌سازی ناحیه", value: "all",
      options: [
        { value: "all", label: "هیچ" }, { value: "lips", label: "لب‌ها" }, { value: "leftEye", label: "چشم چپ" },
        { value: "rightEye", label: "چشم راست" }, { value: "leftBrow", label: "ابروی چپ" }, { value: "rightBrow", label: "ابروی راست" },
        { value: "leftIris", label: "عنبیه چپ" }, { value: "rightIris", label: "عنبیه راست" }, { value: "oval", label: "بیضی صورت" },
      ],
      onChange: (k) => { regionKey = k; regionSet = null; },
    });
    idxInput = ui.number({ key: "idx", label: "شماره نقطه برای ردیابی", value: tracked, step: 1, onChange: (n) => { tracked = Math.max(0, Math.min(477, n | 0)); bufX.clear(); bufY.clear(); } });
    ui.html(`<div class="note">💡 روی تصویر کلیک کنید تا نزدیک‌ترین نقطه انتخاب شود. نقاط ۴۶۸ تا ۴۷۷ عنبیه هستند.</div>`);
    chart = ui.chart({ title: "انحراف نقطه انتخابی از میانگین (px) — نویز ایستا", series: [{ label: "Δx" }, { label: "Δy" }], ylabel: "px", windowSec: 10 });
    document.getElementById("lab-canvas").addEventListener("click", (ev) => (pickAt = canvasPoint(ev.target, ev)));
  },
  onFrame,
});

let pickAt = null;

function onFrame(f) {
  const { res, draw, ctx } = f;
  const lms = res?.faceLandmarks?.[0];
  if (!lms) { f.ro.set("n", "۰", "bad"); draw.label("چهره‌ای دیده نمی‌شود", f.W / 2, 40, { color: "#f87171" }); return; }
  const FL = getMP()?.FaceLandmarker;

  if (f.v.tess && FL) draw.conns(lms, FL.FACE_LANDMARKS_TESSELATION, "rgba(147,164,195,0.35)", 0.7);
  if (FL) {
    draw.conns(lms, FL.FACE_LANDMARKS_RIGHT_IRIS, "#f472b6", 2);
    draw.conns(lms, FL.FACE_LANDMARKS_LEFT_IRIS, "#f472b6", 2);
  }
  if (regionKey !== "all" && FL) {
    const conns = FL[REGIONS[regionKey]] || [];
    if (!regionSet) regionSet = new Set(conns.flatMap((c) => [c.start, c.end]));
    draw.conns(lms, conns, "#fbbf24", 3);
  }
  if (f.v.pts) {
    ctx.fillStyle = "#22d3ee";
    const r = 1.6 * draw.fs;
    for (let i = 0; i < lms.length; i++) {
      const q = f.X(lms[i]);
      ctx.fillStyle = i >= 468 ? "#f472b6" : regionSet?.has(i) ? "#fbbf24" : "#22d3ee";
      ctx.fillRect(q.x - r, q.y - r, 2 * r, 2 * r);
    }
  }
  if (f.v.nums) {
    ctx.save(); ctx.font = `${Math.round(8 * draw.fs)}px Tahoma`; ctx.fillStyle = "#e8eefc"; ctx.textAlign = "center";
    for (let i = 0; i < lms.length; i++) { const q = f.X(lms[i]); ctx.fillText(i, q.x, q.y - 3); }
    ctx.restore();
  }

  // انتخاب با کلیک
  if (pickAt) {
    let best = 0, bd = 1e9;
    lms.forEach((p, i) => { const q = f.X(p); const d = Math.hypot(q.x - pickAt.x, q.y - pickAt.y); if (d < bd) { bd = d; best = i; } });
    tracked = best; idxInput.value = best; f.v.idx = best; bufX.clear(); bufY.clear(); pickAt = null;
  }

  const p = lms[tracked], q = f.X(p);
  ctx.save(); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 3 * draw.fs;
  ctx.beginPath(); ctx.arc(q.x, q.y, 10 * draw.fs, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  draw.label(`#${tracked}`, q.x, q.y - 22 * draw.fs, { color: "#34d399", bold: true });

  const xpx = p.x * f.W, ypx = p.y * f.H;
  if (f.isNew) { bufX.push(f.t, xpx); bufY.push(f.t, ypx); }
  const sx = std(bufX.v), sy = std(bufY.v);
  f.ro.set("n", toFa(lms.length), "ok");
  f.ro.set("idx", "#" + tracked);
  f.ro.set("xy", `${xpx.toFixed(0)}, ${ypx.toFixed(0)}`);
  f.ro.set("z", fmt(p.z, 3));
  f.ro.set("sx", fmt(sx, 2), sx < 1 ? "ok" : sx < 3 ? "warn" : "bad");
  f.ro.set("sy", fmt(sy, 2), sy < 1 ? "ok" : sy < 3 ? "warn" : "bad");
  if (f.isNew && bufX.length > 5) chart.push(f.t, [xpx - mean(bufX.v), ypx - mean(bufY.v)]);
  if (f.t - lastLog > 1 && isFinite(sx)) {
    lastLog = f.t;
    f.logger.record({ confidenceAvg: 1, metricValue: Math.hypot(sx, sy), eventFlag: "noise" });
  }
}
