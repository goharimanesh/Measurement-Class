/**
 * آزمایشگاه ۱۲ — تحلیل لرزش دست با FFT
 * مفهوم: نمونه‌برداری نایکنواخت، بازنمونه‌برداری، پنجره هنینگ، تفکیک‌پذیری فرکانسی، نایکوئیست و آلیاسینگ
 */
import { bootLab, HAND_CONNECTIONS, d3, dpx, resample, removeMovingAvg, spectrum, peakIn, mean, std, fmt, beep, toFa } from "../lab-core.js";

let buf = { t: [], x: [], y: [] }, lastFFT = 0, sigChart, specChart, metro = null, lastLog = 0, result = null;

bootLab({
  title: "آزمایشگاه ۱۲ — تحلیل لرزش دست با FFT",
  subtitle: "سری زمانی نوک انگشت اشاره → میلی‌متر → بازنمونه‌برداری یکنواخت → پنجره هنینگ → طیف دامنه",
  models: ["hand"],
  storageKey: "lab12_tremor", taskType: "Hand", metricLabel: "فرکانس غالب (Hz)",
  eventLabels: { fft: "طیف" },
  readouts: [
    { key: "fs", label: "نرخ نمونه‌برداری مؤثر", unit: "Hz" }, { key: "nyq", label: "فرکانس نایکوئیست", unit: "Hz" },
    { key: "f0", label: "فرکانس غالب", unit: "Hz" }, { key: "amp", label: "دامنه RMS", unit: "mm" },
    { key: "df", label: "تفکیک‌پذیری فرکانسی", unit: "Hz" }, { key: "jit", label: "لرزش زمان فریم (σΔt)", unit: "ms" },
  ],
  concept: `<p>لرزش (ترمور) یک کمیت <b>دینامیکی</b> است: فرکانس و دامنه. نوک انگشت اشاره را دنبال می‌کنیم و با نسبت پهنای کف دست جهانی (میلی‌متر) به پهنای تصویری (پیکسل)
  جابه‌جایی را به میلی‌متر تبدیل می‌کنیم. فریم‌های دوربین <b>فاصله زمانی یکسان ندارند</b>؛ پیش از FFT باید سیگنال با درون‌یابی روی شبکه زمانی یکنواخت <b>بازنمونه‌برداری</b> شود.</p>
  <p>لرزش فیزیولوژیک ۸ تا ۱۲ هرتز است ولی با ۳۰ فریم بر ثانیه، فرکانس نایکوئیست ۱۵ هرتز است و هر مؤلفه بالاتر از آن به فرکانس کمتری «تا می‌خورد» (<b>آلیاسینگ</b>).
  با اسلایدر «نرخ نمونه‌برداری شبیه‌سازی‌شده» نرخ را کم کنید و ببینید چطور یک تکان ۴ هرتزی در نمونه‌برداری ۵ هرتز، ۱ هرتز دیده می‌شود. مترونوم داخلی یک فرکانس معلوم برای <b>کالیبراسیون فرکانس</b> می‌سازد.
  Güney و همکاران (۲۰۲۲) فرکانس ترمور بیماران پارکینسون را با MediaPipe و ویدیوی پرسرعت با خطای حدود ۰٫۲ هرتز نسبت به شتاب‌سنج اندازه گرفته‌اند.</p>`,
  formula: `$$f_N=\\frac{f_s}{2},\\qquad f_{alias}=\\left|f-k\\,f_s\\right|_{\\min},\\qquad \\Delta f=\\frac{1}{T_{win}},\\qquad s_{mm}=s_{px}\\cdot\\frac{w^{world}_{palm}}{w^{px}_{palm}}$$`,
  steps: [
    "دست را جلوی دوربین با انگشت اشاره کشیده نگه دارید (حالت posture tremor).",
    "مترونوم را روی ۲ هرتز بگذارید و همگام با صدا دست را چپ و راست تکان دهید؛ فرکانس اندازه‌گیری‌شده را با ۲ هرتز مقایسه کنید.",
    "همین کار را برای ۳، ۴ و ۵ هرتز تکرار و منحنی کالیبراسیون فرکانس را رسم کنید.",
    "نرخ نمونه‌برداری شبیه‌سازی‌شده را روی ۵ هرتز بگذارید و پدیده آلیاسینگ را برای تکان ۴ هرتزی مشاهده کنید.",
  ],
  exercises: [
    "با پنجره ۶ ثانیه‌ای، تفکیک‌پذیری فرکانسی چقدر است؟ برای تمایز ۵٫۰ و ۵٫۲ هرتز چه طول پنجره‌ای لازم است؟",
    "اثر پنجره هنینگ بر نشت طیفی (spectral leakage) را با خاموش کردن آن بررسی کنید.",
    "آیا می‌توان لرزش ۱۰ هرتزی را با وب‌کم ۳۰ فریمی اندازه گرفت؟ با ۱۵ فریمی چطور؟ پاسخ را با قضیه نایکوئیست توجیه کنید.",
    "دامنه RMS لرزش دست خود را در حالت استراحت و پس از ۲۰ ثانیه نگه داشتن یک بطری آب پر مقایسه کنید.",
  ],
  refs: [
    "Güney G. et al., Video-Based Hand Movement Analysis of Parkinson Patients before and after Medication Using High-Frame-Rate Videos and MediaPipe, Sensors 22(20):7992 (2022). doi:10.3390/s22207992",
    "Friedrich M. U. et al., Validation and application of computer vision algorithms for video-based tremor analysis, npj Digital Medicine 7 (2024). doi:10.1038/s41746-024-01153-1",
    "Williams S. et al., Accuracy of Smartphone Video for Contactless Measurement of Hand Tremor Frequency, Mov. Disord. Clin. Pract. (2021).",
  ],
  setup(ui) {
    ui.slider({ key: "win", label: "طول پنجره تحلیل", min: 2, max: 12, step: 1, value: 6, unit: "s" });
    ui.select({ key: "fsSim", label: "نرخ نمونه‌برداری شبیه‌سازی‌شده", value: "auto", options: [
      { value: "auto", label: "نرخ واقعی دوربین" }, { value: "30", label: "۳۰ هرتز" }, { value: "20", label: "۲۰ هرتز" },
      { value: "15", label: "۱۵ هرتز" }, { value: "10", label: "۱۰ هرتز" }, { value: "5", label: "۵ هرتز (آلیاسینگ!)" }] });
    ui.toggle({ key: "hann", label: "پنجره هنینگ", value: true });
    // مترونوم: هر نیم‌سیکل یک صدا (یک بار در هر انتهای حرکت رفت‌وبرگشتی)
    const startMetro = () => { stopMetro(); metro = { id: setInterval(() => beep(1200, 40, 0.12), 500 / ui.v.mf) }; };
    const stopMetro = () => { if (metro) clearInterval(metro.id); metro = null; };
    ui.slider({ key: "mf", label: "فرکانس مترونوم (سیکل کامل)", min: 0.5, max: 6, step: 0.25, value: 2, unit: "Hz", onInput: () => metro && startMetro() });
    ui.button("🎵 روشن/خاموش مترونوم", () => (metro ? stopMetro() : startMetro()));
    sigChart = ui.chart({ title: "جابجایی نوک انگشت پس از حذف روند (mm)", kind: "xy", series: [{ label: "x" }, { label: "y" }], xlabel: "s", ylabel: "mm" });
    specChart = ui.chart({ title: "طیف دامنه (mm) — خط‌چین: فرکانس نایکوئیست", kind: "xy", series: [{ label: "طیف" }, { label: "نایکوئیست", color: "#f87171", dash: [6, 4] }, { label: "مترونوم", color: "#34d399", dash: [3, 3] }], xlabel: "Hz", ylabel: "mm", xmin: 0 });
  },
  onFrame(f) {
    const L = f.res?.landmarks?.[0], WL = f.res?.worldLandmarks?.[0];
    const { draw, W, H } = f;
    if (!L || !WL) { draw.label("دستی دیده نمی‌شود", W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(L, HAND_CONNECTIONS, "rgba(79,140,255,.6)", 2);
    const mmPerPx = (d3(WL[5], WL[17]) * 1000) / dpx(L[5], L[17], W, H);
    if (f.isNew) {
      buf.t.push(f.t); buf.x.push(L[8].x * W * mmPerPx); buf.y.push(L[8].y * H * mmPerPx);
      while (buf.t.length && f.t - buf.t[0] > f.v.win) { buf.t.shift(); buf.x.shift(); buf.y.shift(); }
    }
    // رد نوک انگشت
    const ctx = f.ctx; ctx.save(); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2 * draw.fs; ctx.beginPath();
    const n = buf.t.length, k0 = Math.max(0, n - 45);
    for (let i = k0; i < n; i++) { const X = f.mirror ? W - buf.x[i] / mmPerPx : buf.x[i] / mmPerPx, Y = buf.y[i] / mmPerPx; i === k0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
    ctx.stroke(); ctx.restore(); draw.point(L[8], 8, "#fbbf24");

    if (f.t - lastFFT > 0.5 && buf.t.length > 20 && buf.t[buf.t.length - 1] - buf.t[0] > 1.5) {
      lastFFT = f.t;
      const dts = buf.t.slice(1).map((t, i) => t - buf.t[i]);
      const fsReal = 1 / (dts.slice().sort((a, b) => a - b)[Math.floor(dts.length / 2)] || 1 / 30);
      const fs = f.v.fsSim === "auto" ? fsReal : Math.min(+f.v.fsSim, fsReal);
      const hp = Math.max(3, Math.round(fs * 0.6));
      const xs = removeMovingAvg(resample(buf.t, buf.x, fs), hp).slice(hp);
      const ys = removeMovingAvg(resample(buf.t, buf.y, fs), hp).slice(hp);
      if (xs.length < 8) return;
      const Sx = spectrum(xs, fs, { window: f.v.hann }), Sy = spectrum(ys, fs, { window: f.v.hann });
      const mag = Sx.mag.map((m, i) => Math.hypot(m, Sy.mag[i]));
      const pk = peakIn({ freqs: Sx.freqs, mag }, 0.8, fs / 2);
      const rms = Math.sqrt(mean(xs.map((x, i) => x * x + ys[i] * ys[i])));
      result = { fs, fsReal, pk, rms, df: fs / (2 ** Math.ceil(Math.log2(xs.length))), jit: std(dts) * 1000 };
      sigChart.setXY(0, xs.map((v, i) => ({ x: i / fs, y: v }))); sigChart.setXY(1, ys.map((v, i) => ({ x: i / fs, y: v })));
      const ymax = Math.max(...mag) * 1.1 || 1;
      specChart.setXY(0, Sx.freqs.map((fr, i) => ({ x: fr, y: mag[i] })));
      specChart.setXY(1, [{ x: fs / 2, y: 0 }, { x: fs / 2, y: ymax }]);
      specChart.setXY(2, metro ? [{ x: f.v.mf, y: 0 }, { x: f.v.mf, y: ymax }] : []);
      specChart.setRange("x", 0, Math.max(fsReal / 2, 5));
      if (f.t - lastLog > 2 && pk) { lastLog = f.t; f.logger.record({ confidenceAvg: f.res.handedness?.[0]?.[0]?.score ?? 0, metricValue: pk.f, eventFlag: "fft" }); }
    }
    if (result) {
      f.ro.set("fs", fmt(result.fs, 1), f.v.fsSim !== "auto" ? "warn" : ""); f.ro.set("nyq", fmt(result.fs / 2, 1));
      f.ro.set("f0", result.pk ? fmt(result.pk.f, 2) : "—", "ok"); f.ro.set("amp", fmt(result.rms, 2));
      f.ro.set("df", fmt(result.df, 3)); f.ro.set("jit", fmt(result.jit, 1), result.jit > 8 ? "warn" : "ok");
      if (result.pk) draw.label(`فرکانس غالب: ${result.pk.f.toFixed(2)} Hz  |  RMS: ${result.rms.toFixed(1)} mm`, W / 2, 30 * draw.fs, { size: 18, bold: true, color: "#fbbf24" });
    }
  },
});
