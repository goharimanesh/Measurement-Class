/**
 * آزمایشگاه ۱۸ — حسگر حضور تصویری در برابر PIR
 * مفهوم: اصل عملکرد حسگر — PIR به «تغییر» حساس است (حرکت)، سگمنت‌کننده به «وجود» (حضور)؛
 *        زمان نگه‌داری (hold time)، رویدادهای ورود/خروج و زمان اشغال
 */
import { bootLab, fmt, toFa, EMA } from "../lab-core.js";

let mcv, mctx, mimg, small, sctx, prevGray = null, pirUntil = -1, presSince = null, absSince = null, present = false;
let occT = 0, missT = 0, events = [], chart, tblEl, lastLog = 0, pirState = false;
const eFrac = new EMA(0.3), eMot = new EMA(0.4);

bootLab({
  title: "آزمایشگاه ۱۸ — حسگر حضور تصویری در برابر PIR",
  subtitle: "Image Segmenter (Selfie) شخص را پیکسل‌به‌پیکسل جدا می‌کند؛ در کنار آن یک «PIR مجازی» از انرژی حرکت ساخته‌ایم",
  models: ["segmenter"],
  storageKey: "lab18_presence", taskType: "Segment", metricLabel: "سهم پیکسل‌های شخص (%)",
  eventLabels: { enter: "ورود", exit: "خروج", live: "زنده" },
  readouts: [
    { key: "frac", label: "سهم پیکسل شخص", unit: "%" }, { key: "mot", label: "انرژی حرکت" },
    { key: "pres", label: "حسگر حضور تصویری" }, { key: "pir", label: "PIR مجازی" },
    { key: "occ", label: "زمان اشغال", unit: "s" }, { key: "miss", label: "زمان «حضور بی‌حرکت» که PIR ندید", unit: "s" },
  ],
  concept: `<p>در جلسات قبل با حسگر <b>PIR</b> (مثل HC-SR501) کار کردیم: این حسگر تابش فروسرخ بدن را نمی‌سنجد، بلکه <b>تغییر</b> آن را می‌سنجد؛ پس اگر فرد بی‌حرکت بنشیند، پس از
  زمان نگه‌داری، خروجی صفر می‌شود (مشکل معروف خاموش شدن چراغ در کلاس ساکت!). اینجا یک PIR مجازی از <b>انرژی حرکت</b> (اختلاف قدرمطلق دو فریم متوالی)
  با زمان نگه‌داری قابل‌تنظیم ساخته‌ایم.</p>
  <p>در مقابل، Image Segmenter برای هر پیکسل احتمال «شخص بودن» را می‌دهد؛ سهم پیکسل‌های شخص یک <b>حسگر حضور واقعی</b> است که به حرکت وابسته نیست.
  آزمایش کنید: ساکت بنشینید و ببینید PIR مجازی خاموش می‌شود ولی حسگر حضور روشن می‌ماند. هر دو رویدادهای ورود/خروج را با برچسب زمانی ثبت می‌کنند (ذخیره‌سازی برای نظارت).</p>`,
  formula: `$$E_k=\\frac{1}{N}\\sum_{i}|g_k(i)-g_{k-1}(i)|,\\qquad \\text{PIR}(t)=\\mathbb 1\\big[t-t_{\\text{last}\\,E>E_{th}}<T_{hold}\\big],\\qquad \\rho=\\frac{1}{N}\\sum_i\\mathbb 1[m(i)>0.5]$$`,
  steps: [
    "دوربین را طوری بگذارید که بخشی از اتاق یا در ورودی را ببیند.",
    "وارد کادر شوید و خارج شوید؛ رویدادهای ورود/خروج هر دو حسگر را در جدول ببینید.",
    "۲۰ ثانیه بی‌حرکت بنشینید؛ ستون «حضور بی‌حرکت که PIR ندید» را مشاهده کنید.",
    "زمان نگه‌داری PIR را از ۲ تا ۳۰ ثانیه تغییر دهید و موازنه آن را توضیح دهید.",
  ],
  exercises: [
    "حساسیت انرژی حرکت به تغییر نور (روشن/خاموش کردن چراغ) را بررسی کنید. حسگر حضور تصویری در این حالت چه می‌کند؟",
    "برای یک سامانه کنترل روشنایی کلاس، ترکیب منطقی دو حسگر (AND/OR با زمان نگه‌داری) را طراحی کنید.",
    "از دید حریم خصوصی، چه داده‌هایی باید ذخیره شوند و چه داده‌هایی نباید؟ (راهنما: فقط رویدادها، نه تصویر)",
  ],
  refs: [
    "Google AI Edge, Image Segmenter task — selfie_segmenter model (MediaPipe Selfie Segmentation).",
    "Bazarevsky V., Tkachenka A., Mobile Real-time Video Segmentation, Google AI Blog (2018).",
  ],
  setup(ui) {
    ui.slider({ key: "fracTh", label: "آستانه حضور (سهم پیکسل)", min: 1, max: 30, step: 1, value: 4, unit: "%" });
    ui.slider({ key: "motTh", label: "آستانه انرژی حرکت PIR", min: 1, max: 20, step: 0.5, value: 4 });
    ui.slider({ key: "hold", label: "زمان نگه‌داری PIR", min: 1, max: 30, step: 1, value: 5, unit: "s" });
    ui.select({ key: "view", label: "نمایش", value: "overlay", options: [{ value: "overlay", label: "تصویر + ماسک" }, { value: "mask", label: "فقط ماسک" }, { value: "blur", label: "حذف پس‌زمینه" }] });
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "دو حسگر حضور", series: [{ label: "سهم شخص (%)" }, { label: "انرژی حرکت" }, { label: "PIR مجازی ×50", color: "#f87171" }, { label: "حضور تصویری ×60", color: "#34d399" }], windowSec: 40, ymin: 0, height: 240 });
    mcv = document.createElement("canvas"); mctx = mcv.getContext("2d");
    small = document.createElement("canvas"); small.width = 80; small.height = 45; sctx = small.getContext("2d", { willReadFrequently: true });
    render();
  },
  onFrame(f) {
    const { draw, W, H, ctx } = f;
    // انرژی حرکت روی تصویر کوچک خاکستری
    let mot = 0;
    if (f.isNew) {
      sctx.drawImage(f.video, 0, 0, 80, 45);
      const d = sctx.getImageData(0, 0, 80, 45).data, g = new Float32Array(80 * 45);
      for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
      if (prevGray) { let s = 0; for (let i = 0; i < g.length; i++) s += Math.abs(g[i] - prevGray[i]); mot = s / g.length; }
      prevGray = g; eMot.update(mot);
    }
    const r = f.res;
    let frac = eFrac.v ?? 0;
    if (r && f.isNew) {
      const { mask, w, h } = r;
      if (mcv.width !== w) { mcv.width = w; mcv.height = h; mimg = mctx.createImageData(w, h); }
      let n = 0;
      for (let i = 0; i < mask.length; i++) {
        const m = mask[i]; if (m > 0.5) n++;
        if (f.v.view === "blur") { mimg.data[4 * i] = mimg.data[4 * i + 1] = mimg.data[4 * i + 2] = 10; mimg.data[4 * i + 3] = (1 - m) * 255; }
        else { mimg.data[4 * i] = 34; mimg.data[4 * i + 1] = 211; mimg.data[4 * i + 2] = 238; mimg.data[4 * i + 3] = m * (f.v.view === "mask" ? 255 : 110); }
      }
      mctx.putImageData(mimg, 0, 0);
      frac = eFrac.update((n / mask.length) * 100);
    }
    if (f.v.view === "mask") { ctx.fillStyle = "#05070d"; ctx.fillRect(0, 0, W, H); }
    if (mcv.width) { ctx.save(); if (f.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); } ctx.drawImage(mcv, 0, 0, W, H); ctx.restore(); }

    // PIR مجازی
    const t = f.t;
    if ((eMot.v ?? 0) > f.v.motTh) pirUntil = t + f.v.hold;
    const pir = t < pirUntil;
    // حضور با تأخیر ۱ ثانیه‌ای (debounce)
    const raw = frac > f.v.fracTh;
    if (raw) { presSince ??= t; absSince = null; } else { absSince ??= t; presSince = null; }
    if (!present && presSince !== null && t - presSince > 1) { present = true; logEv(f, "enter", "حضور تصویری", frac); }
    if (present && absSince !== null && t - absSince > 1) { present = false; logEv(f, "exit", "حضور تصویری", frac); }
    if (pir !== pirState) { pirState = pir; logEv(f, pir ? "enter" : "exit", "PIR مجازی", eMot.v ?? 0); }
    if (present) occT += f.dt;
    if (present && !pir) missT += f.dt;

    draw.label(`حضور تصویری: ${present ? "✔ شخص در کادر" : "✖ خالی"}`, W * 0.27, 32 * draw.fs, { size: 18, bold: true, color: present ? "#34d399" : "#93a4c3" });
    draw.label(`PIR مجازی: ${pir ? "● فعال" : "○ خاموش"}`, W * 0.73, 32 * draw.fs, { size: 18, bold: true, color: pir ? "#f87171" : "#93a4c3" });
    if (present && !pir) draw.label("شخص حاضر است ولی بی‌حرکت؛ PIR او را نمی‌بیند!", W / 2, H - 30 * draw.fs, { color: "#fbbf24" });

    f.ro.set("frac", fmt(frac, 1), raw ? "ok" : ""); f.ro.set("mot", fmt(eMot.v, 2), (eMot.v ?? 0) > f.v.motTh ? "warn" : "");
    f.ro.set("pres", present ? "حاضر" : "خالی", present ? "ok" : ""); f.ro.set("pir", pir ? "فعال" : "خاموش", pir ? "bad" : "");
    f.ro.set("occ", fmt(occT, 0)); f.ro.set("miss", fmt(missT, 0), missT > 0 ? "warn" : "");
    if (f.isNew) chart.push(t, [frac, eMot.v ?? 0, pir ? 50 : 0, present ? 60 : 0]);
    if (t - lastLog > 2) { lastLog = t; f.logger.record({ confidenceAvg: 1, metricValue: frac, eventFlag: "live" }); }
  },
});
function logEv(f, flag, sensor, val) {
  events.unshift({ time: new Date().toLocaleTimeString("fa-IR"), sensor, flag });
  events = events.slice(0, 12);
  f.logger.record({ confidenceAvg: 1, metricValue: val, eventFlag: flag });
  render();
}
function render() {
  tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>زمان</th><th>حسگر</th><th>رویداد</th></tr></thead><tbody>${
    events.map((e) => `<tr><td>${e.time}</td><td>${e.sensor}</td><td style="color:${e.flag === "enter" ? "#34d399" : "#f87171"}">${e.flag === "enter" ? "ورود / فعال" : "خروج / خاموش"}</td></tr>`).join("") ||
    `<tr><td colspan="3">هنوز رویدادی ثبت نشده است.</td></tr>`}</tbody></table>`;
}
