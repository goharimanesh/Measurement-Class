/**
 * آزمایشگاه ۱۴ — جهت سر و پایش توجه راننده
 * مفهوم: صفر کردن (tare)، تبدیل ماتریس دوران به زوایای اویلر، پنجره زمانی و قاعده ۲ ثانیه نگاه خارج از جاده
 */
import { bootLab, fmt, beep, toFa, EMA } from "../lab-core.js";
import { eulerFromMatrix } from "./face-util.js";

let zero = { yaw: 0, pitch: 0, roll: 0 }, offSince = null, onT = 0, totT = 0, longGlances = 0, longest = 0, lastBeep = 0, chart, lastLog = 0, counted = false;
const ey = new EMA(0.35), ep = new EMA(0.35), er = new EMA(0.35);
let latest = null;

bootLab({
  title: "آزمایشگاه ۱۴ — جهت سر و پایش توجه راننده",
  subtitle: "زوایای Yaw، Pitch و Roll از ماتریس تبدیل چهره؛ سنجش «نگاه خارج از جاده» مثل سامانه‌های پایش راننده (DMS)",
  models: ["face"],
  storageKey: "lab14_headpose", taskType: "Face", metricLabel: "مدت نگاه خارج (s)",
  eventLabels: { glance: "نگاه طولانی", live: "زنده" },
  readouts: [
    { key: "yaw", label: "Yaw (چپ/راست)", unit: "°" }, { key: "pitch", label: "Pitch (بالا/پایین)", unit: "°" },
    { key: "roll", label: "Roll (کج)", unit: "°" }, { key: "state", label: "وضعیت توجه" },
    { key: "on", label: "نگاه به جاده", unit: "%" }, { key: "long", label: "نگاه‌های طولانی / بیشینه" },
  ],
  concept: `<p>Face Landmarker با گزینه <code>outputFacialTransformationMatrixes</code> یک <b>ماتریس تبدیل ۴×۴</b> می‌دهد که مدل سه‌بعدی استاندارد صورت را
  روی صورت شما می‌نشاند. بخش ۳×۳ بالای آن، ماتریس دوران است که به سه زاویه اویلر تبدیل می‌شود. چون دوربین هیچ‌وقت دقیقاً روبه‌روی صورت نصب نمی‌شود،
  ابتدا باید <b>صفر کرد</b> (tare): در حالت نگاه مستقیم به «جاده» (مثلاً وسط نمایشگر)، زوایای فعلی به‌عنوان مبدأ ذخیره می‌شوند.</p>
  <p>سامانه‌های پایش راننده، نگاه‌های خارج از جاده بیش از حدود <b>۲ ثانیه</b> را خطرناک می‌دانند (راهنمای NHTSA برای حواس‌پرتی بصری). این آزمایشگاه
  مدت هر نگاه خارج از ناحیه مجاز را اندازه می‌گیرد، نگاه‌های طولانی را می‌شمارد و درصد زمان توجه به جاده را گزارش می‌کند.</p>`,
  formula: `$$R=\\begin{bmatrix}r_{00}&r_{01}&r_{02}\\\\ r_{10}&r_{11}&r_{12}\\\\ r_{20}&r_{21}&r_{22}\\end{bmatrix},\\;\\; \\text{pitch}=\\operatorname{atan2}(r_{21},r_{22}),\\;\\text{yaw}=\\operatorname{atan2}\\!\\left(-r_{20},\\sqrt{r_{21}^2+r_{22}^2}\\right),\\;\\text{roll}=\\operatorname{atan2}(r_{10},r_{00})$$`,
  steps: [
    "دوربین را بالای نمایشگر بگذارید، به وسط نمایشگر نگاه کنید و «صفر کردن» را بزنید.",
    "سر را به چپ، راست، بالا و پایین بچرخانید و ببینید هر زاویه چطور تغییر می‌کند (اگر جهت yaw برعکس است، گزینه وارونه را بزنید).",
    "به گوشی همراه روی میز نگاه کنید (شبیه‌سازی حواس‌پرتی) و زمان نگاه را ببینید؛ بیش از ۲ ثانیه آلارم می‌دهد.",
    "یک دقیقه «رانندگی» کنید و درصد توجه و تعداد نگاه‌های طولانی را گزارش کنید.",
  ],
  exercises: [
    "دقت زاویه yaw را با یک نقاله کاغذی روی میز (چرخاندن سر به ۱۵، ۳۰ و ۴۵ درجه) بسنجید.",
    "چرا بدون صفر کردن، زاویه pitch برای دوربین بالای نمایشگر همیشه منفی است؟",
    "یک شاخص ترکیبی «حواس‌پرتی» از درصد توجه و تعداد نگاه‌های طولانی تعریف کنید.",
  ],
  refs: [
    "Kartynnik Y. et al., Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs, arXiv:1907.06724 (2019).",
    "NHTSA, Visual-Manual Driver Distraction Guidelines for In-Vehicle Electronic Devices (2013) — معیار نگاه‌های ۲ ثانیه‌ای.",
  ],
  setup(ui) {
    ui.button("🎯 صفر کردن (نگاه مستقیم)", () => { if (latest) zero = { ...latest }; onT = totT = 0; longGlances = 0; longest = 0; });
    ui.toggle({ key: "inv", label: "وارونه کردن جهت yaw", value: false });
    ui.slider({ key: "yawTh", label: "حد مجاز yaw", min: 5, max: 45, step: 1, value: 20, unit: "°" });
    ui.slider({ key: "pitchTh", label: "حد مجاز pitch", min: 5, max: 40, step: 1, value: 15, unit: "°" });
    ui.slider({ key: "glance", label: "آستانه نگاه طولانی", min: 0.5, max: 5, step: 0.1, value: 2, unit: "s" });
    ui.toggle({ key: "sound", label: "🔔 هشدار صوتی", value: true });
    chart = ui.chart({ title: "زوایای سر پس از صفر کردن (°)", series: [{ label: "yaw" }, { label: "pitch" }, { label: "roll" }], ylabel: "درجه", windowSec: 30, ymin: -60, ymax: 60 });
  },
  onFrame(f) {
    const lms = f.res?.faceLandmarks?.[0], M = f.res?.facialTransformationMatrixes?.[0];
    const { draw, W, H, ctx } = f;
    if (!lms || !M) { draw.label("چهره دیده نمی‌شود — نگاه خارج از جاده!", W / 2, 40, { color: "#f87171", bold: true }); offSince ??= f.t; return; }
    const e = eulerFromMatrix(M);
    latest = e;
    const s = f.v.inv ? -1 : 1;
    const yaw = ey.update(s * (e.yaw - zero.yaw)), pitch = ep.update(e.pitch - zero.pitch), roll = er.update(e.roll - zero.roll);

    // محورهای سه‌بعدی روی نوک بینی
    const d = M.data, nose = f.X(lms[1]), Lx = 70 * draw.fs, mx = f.mirror ? -1 : 1;
    [[0, "#f87171"], [1, "#34d399"], [2, "#60a5fa"]].forEach(([c, col]) => {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 4 * draw.fs; ctx.beginPath(); ctx.moveTo(nose.x, nose.y);
      ctx.lineTo(nose.x + mx * d[c * 4] * Lx, nose.y - d[c * 4 + 1] * Lx); ctx.stroke(); ctx.restore();
    });

    const on = Math.abs(yaw) < f.v.yawTh && Math.abs(pitch) < f.v.pitchTh;
    totT += f.dt; if (on) onT += f.dt;
    if (!on) { if (offSince === null) { offSince = f.t; counted = false; } } else {
      if (offSince !== null) longest = Math.max(longest, f.t - offSince);
      offSince = null;
    }
    const offFor = offSince !== null ? f.t - offSince : 0;
    if (offFor > f.v.glance) {
      if (!counted) { counted = true; longGlances++; f.logger.record({ confidenceAvg: 1, metricValue: offFor, eventFlag: "glance" }); }
      if (f.v.sound && f.t - lastBeep > 1) { lastBeep = f.t; beep(520, 200); }
    }

    // صفحه هدف yaw-pitch
    const cx = W - 120 * draw.fs, cy = 120 * draw.fs, R = 90 * draw.fs, sc = R / 60;
    ctx.save(); ctx.fillStyle = "rgba(11,15,26,.8)"; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    ctx.strokeStyle = "#34d399"; ctx.strokeRect(cx - f.v.yawTh * sc, cy - f.v.pitchTh * sc, 2 * f.v.yawTh * sc, 2 * f.v.pitchTh * sc);
    ctx.fillStyle = on ? "#34d399" : "#f87171"; ctx.beginPath(); ctx.arc(cx + yaw * sc, cy - pitch * sc, 8 * draw.fs, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    draw.label("ناحیه مجاز نگاه", cx, cy + R + 14 * draw.fs, { size: 12 });
    draw.label(on ? "✔ نگاه به جاده" : `✖ نگاه خارج از جاده: ${offFor.toFixed(1)} s`, W / 2, 34 * draw.fs, { size: 22, bold: true, color: on ? "#34d399" : offFor > f.v.glance ? "#f87171" : "#fbbf24" });

    f.ro.set("yaw", fmt(yaw, 1), Math.abs(yaw) < f.v.yawTh ? "ok" : "bad");
    f.ro.set("pitch", fmt(pitch, 1), Math.abs(pitch) < f.v.pitchTh ? "ok" : "bad");
    f.ro.set("roll", fmt(roll, 1));
    f.ro.set("state", on ? "متمرکز" : offFor > f.v.glance ? "حواس‌پرت!" : "نگاه کوتاه", on ? "ok" : offFor > f.v.glance ? "bad" : "warn");
    f.ro.set("on", fmt((onT / Math.max(totT, 1e-6)) * 100, 0));
    f.ro.set("long", `${toFa(longGlances)} / ${fmt(longest, 1)}s`);
    if (f.isNew) chart.push(f.t, [yaw, pitch, roll]);
    if (f.t - lastLog > 1) { lastLog = f.t; f.logger.record({ confidenceAvg: 1, metricValue: offFor, eventFlag: "live" }); }
  },
});
