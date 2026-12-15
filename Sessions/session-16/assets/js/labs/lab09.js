/**
 * آزمایشگاه ۹ — اندازه‌گیری ارتفاع پرش
 * دو روش مستقل برای یک کمیت: (۱) زمان پرواز h = g t² / 8  (۲) جابجایی لگن با مقیاس قد
 * مفهوم: عدم قطعیت ناشی از نرخ نمونه‌برداری زمانی، مقایسه دو روش
 */
import { bootLab, POSE_CONNECTIONS, mean, std, fmt, toFa, beep } from "../lab-core.js";

const g = 9.81;
let phase = "idle", calib = null, base = null, tOff = null, minHip = null, jumps = [], chart, tblEl, lastT = -1;

bootLab({
  title: "آزمایشگاه ۹ — اندازه‌گیری ارتفاع پرش",
  subtitle: "پرش درجا (Counter-Movement Jump) با دو روش: زمان پرواز و جابجایی لگن؛ قابل اجرا روی ویدیوی اسلوموشن",
  models: ["pose"],
  storageKey: "lab09_jump", taskType: "Pose", metricLabel: "ارتفاع پرش (cm)",
  eventLabels: { jump: "پرش", calib: "مبنا" },
  readouts: [
    { key: "phase", label: "حالت" }, { key: "tf", label: "زمان پرواز", unit: "ms" },
    { key: "hf", label: "ارتفاع (زمان پرواز)", unit: "cm" }, { key: "hd", label: "ارتفاع (جابجایی لگن)", unit: "cm" },
    { key: "u", label: "عدم قطعیت روش زمانی", unit: "cm" }, { key: "best", label: "بهترین پرش", unit: "cm" },
  ],
  concept: `<p>در پرتابه‌ای که از همان ارتفاع فرود می‌آید، زمان بالا رفتن و پایین آمدن برابر است؛ پس اگر زمان پرواز <i>t</i> را بدانیم، ارتفاع
  <i>h = g·t²/8</i> است. این روش، مبنای «تشک پرش» (Jump Mat) و اپلیکیشن‌های معروف اندازه‌گیری پرش است. روش دوم، اندازه‌گیری مستقیم
  <b>بالا رفتن لگن</b> در تصویر و تبدیل پیکسل به سانتی‌متر با قد فرد است.</p>
  <p>دقت روش زمانی به <b>نرخ فریم</b> وابسته است: با ۳۰ فریم بر ثانیه، لحظه جدا شدن و فرود هر کدام حدود ±۳۳ میلی‌ثانیه نامعین‌اند.
  ویدیوی اسلوموشن ۱۲۰ یا ۲۴۰ فریمی گوشی را بارگذاری کنید و ضریب اسلوموشن را وارد کنید تا اثر نرخ نمونه‌برداری را ببینید.
  دو روش معمولاً اختلاف سیستماتیک دارند (لگن پیش از جدا شدن پا بالا می‌رود و پاها در هوا جمع می‌شوند).</p>`,
  formula: `$$h=\\frac{g\\,t_f^{2}}{8},\\qquad u_h=\\frac{\\partial h}{\\partial t_f}u_t=\\frac{g\\,t_f}{4}\\cdot\\frac{\\sqrt2}{f_s},\\qquad h_{disp}=\\frac{y_{hip,0}-y_{hip,min}}{k_{px/cm}}$$`,
  steps: [
    "دوربین را در ارتفاع کمر، ۲ تا ۳ متر دورتر بگذارید طوری که کل بدن (به‌ویژه مچ پا) در کادر باشد.",
    "قد خود را وارد کنید، صاف بایستید و «ثبت مبنا (ایستاده)» را بزنید.",
    "پرش درجا انجام دهید (دست‌ها روی کمر برای تکرارپذیری بهتر). پس از فرود، نتیجه در جدول ثبت می‌شود.",
    "۵ پرش انجام دهید و میانگین ± انحراف معیار دو روش را مقایسه کنید؛ سپس همین کار را با ویدیوی اسلوموشن تکرار کنید.",
  ],
  exercises: [
    "برای زمان پرواز ۵۰۰ میلی‌ثانیه، عدم قطعیت ارتفاع با ۳۰، ۶۰ و ۲۴۰ فریم بر ثانیه چقدر است؟",
    "اختلاف سیستماتیک دو روش را توضیح دهید. کدام روش برای مقایسه ورزشکاران مناسب‌تر است؟",
    "اگر ورزشکار با زانوی خم فرود بیاید، کدام روش خطا پیدا می‌کند و در چه جهتی؟",
  ],
  refs: [
    "Balsalobre-Fernández C. et al., The concurrent validity and reliability of a low-cost, high-speed camera-based method for measuring the flight time of vertical jumps, J. Strength Cond. Res. (2014).",
    "Bazarevsky V. et al., BlazePose: On-device Real-time Body Pose tracking, arXiv:2006.10204 (2020).",
  ],
  setup(ui) {
    ui.number({ key: "height", label: "قد شما", value: 175, step: 1, unit: "cm" });
    ui.number({ key: "slow", label: "ضریب اسلوموشن ویدیو (فقط فایل)", value: 1, step: 1 });
    ui.slider({ key: "thr", label: "آستانه جدا شدن پا (درصد قد)", min: 1, max: 8, step: 0.5, value: 3, unit: "%" });
    ui.button("🧍 ثبت مبنا (ایستاده ۱ ثانیه)", () => (calib = { t0: null, ank: [], hip: [], hpx: [] }));
    ui.button("🔁 پاک کردن پرش‌ها", () => { jumps = []; render(); });
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "ارتفاع نسبت به مبنا (cm)", series: [{ label: "مچ پا" }, { label: "لگن" }], ylabel: "cm", windowSec: 10 });
    render();
  },
  onFrame(f) {
    const L = f.res?.landmarks?.[0];
    const { draw, W, H } = f;
    if (!L) { draw.label("بدن کامل در کادر نیست", W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(L, POSE_CONNECTIONS, "rgba(79,140,255,.7)", 3);
    const T = f.mirror ? f.t : f.video.currentTime / Math.max(f.v.slow || 1, 1);
    if (T < lastT) { phase = base ? "ground" : "idle"; tOff = null; }        // حلقه ویدیو
    lastT = T;
    const ank = (L[27].y + L[28].y) / 2 * H, hip = (L[23].y + L[24].y) / 2 * H;
    const bodyPx = (ank - L[0].y * H) * 1.08;   // تقریب بالای سر

    if (calib) {
      if (calib.t0 === null) calib.t0 = T;
      if (f.isNew) { calib.ank.push(ank); calib.hip.push(hip); calib.hpx.push(bodyPx); }
      draw.bar(W * 0.3, 20 * draw.fs, W * 0.4, 20 * draw.fs, (T - calib.t0) / 1, "#34d399", "صاف و ثابت بایستید…");
      if (T - calib.t0 >= 1) {
        base = { ank: mean(calib.ank), hip: mean(calib.hip), k: mean(calib.hpx) / f.v.height, noise: std(calib.ank) };
        calib = null; phase = "ground";
        f.logger.record({ confidenceAvg: 1, metricValue: base.k, eventFlag: "calib" });
      }
      return;
    }
    if (!base) { draw.label("قد را وارد و «ثبت مبنا» را بزنید", W / 2, 40 * draw.fs, { color: "#fbbf24" }); return; }

    const thrPx = (f.v.thr / 100) * f.v.height * base.k;
    const ankUp = (base.ank - ank) / base.k, hipUp = (base.hip - hip) / base.k;   // cm
    if (phase === "ground" && base.ank - ank > thrPx) { phase = "air"; tOff = T; minHip = hip; }
    if (phase === "air") {
      minHip = Math.min(minHip, hip);
      if (base.ank - ank < thrPx * 0.5) {
        const tf = T - tOff;
        if (tf > 0.12 && tf < 1.5) {
          const fsEff = f.mirror ? f.fps : f.fps * (f.v.slow || 1);
          const hF = (g * tf * tf) / 8 * 100, hD = (base.hip - minHip) / base.k;
          const u = ((g * tf) / 4) * (Math.SQRT2 / Math.max(fsEff, 1)) * 100;
          jumps.push({ tf, hF, hD, u, fs: fsEff });
          beep(880, 120);
          f.logger.record({ confidenceAvg: (L[27].visibility + L[28].visibility) / 2 || 1, metricValue: hF, eventFlag: "jump" });
          render();
        }
        phase = "ground";
      }
    }
    draw.line({ x: 0, y: base.ank / H }, { x: 1, y: base.ank / H }, "#34d399", 2, [8, 6]);
    draw.line({ x: 0, y: (base.ank - thrPx) / H }, { x: 1, y: (base.ank - thrPx) / H }, "#fbbf24", 1, [4, 6]);
    draw.label(phase === "air" ? "✈ در هوا" : "زمین", W / 2, 34 * draw.fs, { size: 24, bold: true, color: phase === "air" ? "#fbbf24" : "#34d399" });

    const last = jumps[jumps.length - 1];
    f.ro.set("phase", phase === "air" ? "پرواز" : "روی زمین", phase === "air" ? "warn" : "ok");
    f.ro.set("tf", last ? fmt(last.tf * 1000, 0) : "—");
    f.ro.set("hf", last ? fmt(last.hF, 1) : "—"); f.ro.set("hd", last ? fmt(last.hD, 1) : "—");
    f.ro.set("u", last ? "± " + fmt(last.u, 1) : "—");
    f.ro.set("best", jumps.length ? fmt(Math.max(...jumps.map((j) => j.hF)), 1) : "—", "ok");
    if (f.isNew) chart.push(f.t, [ankUp, hipUp]);
  },
});
function render() {
  const hf = jumps.map((j) => j.hF), hd = jumps.map((j) => j.hD);
  tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>پرش</th><th>زمان پرواز (ms)</th><th>نرخ فریم مؤثر</th><th>h زمان پرواز (cm)</th><th>± u (cm)</th><th>h جابجایی لگن (cm)</th><th>اختلاف (cm)</th></tr></thead><tbody>${
    jumps.map((j, i) => `<tr><td>${toFa(i + 1)}</td><td class="num">${(j.tf * 1000).toFixed(0)}</td><td class="num">${j.fs.toFixed(0)}</td><td class="num">${j.hF.toFixed(1)}</td><td class="num">${j.u.toFixed(1)}</td><td class="num">${j.hD.toFixed(1)}</td><td class="num">${(j.hD - j.hF).toFixed(1)}</td></tr>`).join("") ||
    `<tr><td colspan="7">پس از ثبت مبنا، پرش کنید.</td></tr>`}</tbody></table>
    ${jumps.length >= 2 ? `<p class="note-sm">میانگین زمان پرواز: ${mean(hf).toFixed(1)} ± ${std(hf).toFixed(1)} cm | میانگین جابجایی لگن: ${mean(hd).toFixed(1)} ± ${std(hd).toFixed(1)} cm</p>` : ""}`;
}
