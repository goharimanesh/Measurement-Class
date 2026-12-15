/**
 * آزمایشگاه ۲۰ — ارزیابی طبقه‌بند ژست: ماتریس درهم‌ریختگی
 * مفهوم: ارزیابی یک سامانه اندازه‌گیری «اسمی» (طبقه‌بندی)؛ پروتکل آزمون با برچسب واقعی، دقت/فراخوانی/F1، کاپای کوهن، تأخیر تشخیص
 */
import { bootLab, HAND_CONNECTIONS, fmt, toFa, mean, beep } from "../lab-core.js";

const CLS = ["None", "Closed_Fist", "Open_Palm", "Pointing_Up", "Thumb_Down", "Thumb_Up", "Victory", "ILoveYou"];
const FA = { None: "هیچ", Closed_Fist: "مشت ✊", Open_Palm: "کف باز ✋", Pointing_Up: "اشاره بالا ☝", Thumb_Down: "شست پایین 👎", Thumb_Up: "شست بالا 👍", Victory: "پیروزی ✌", ILoveYou: "ILoveYou 🤟" };
let CM = CLS.map(() => CLS.map(() => 0)), proto = null, latencies = [], f1Chart, cmEl, lastRender = 0;

bootLab({
  title: "آزمایشگاه ۲۰ — ارزیابی طبقه‌بند ژست: ماتریس درهم‌ریختگی",
  subtitle: "Gesture Recognizer هفت ژست را تشخیص می‌دهد؛ ما آن را مثل یک دستگاه اندازه‌گیری، با پروتکل آزمون ارزیابی می‌کنیم",
  models: ["gesture"],
  storageKey: "lab20_gesture", taskType: "Gesture", metricLabel: "تأخیر تشخیص (ms)",
  eventLabels: { trial: "آزمون", frame: "فریم" },
  readouts: [
    { key: "pred", label: "ژست تشخیص‌داده‌شده" }, { key: "score", label: "امتیاز" },
    { key: "acc", label: "صحت کل", unit: "%" }, { key: "kappa", label: "کاپای کوهن κ" },
    { key: "lat", label: "میانگین تأخیر تشخیص", unit: "ms" }, { key: "n", label: "تعداد فریم‌های ارزیابی" },
  ],
  concept: `<p>خروجی یک طبقه‌بند، کمیتی <b>اسمی</b> است (برچسب)، نه عدد پیوسته. برای چنین «دستگاه اندازه‌گیری»، به‌جای خطای میانگین از
  <b>ماتریس درهم‌ریختگی</b> استفاده می‌کنیم: سطرها برچسب واقعی و ستون‌ها برچسب پیش‌بینی‌شده. قطر اصلی، تشخیص‌های درست است و درایه‌های خارج قطر نشان می‌دهند
  کدام ژست‌ها با هم اشتباه گرفته می‌شوند.</p>
  <p>پروتکل خودکار، ژست‌ها را به ترتیب تصادفی از شما می‌خواهد (برچسب واقعی معلوم است) و هر فریم را ثبت می‌کند. علاوه بر صحت، <b>کاپای کوهن</b> توافق را پس از حذف
  توافق تصادفی می‌سنجد و <b>تأخیر تشخیص</b> (از نمایش فرمان تا اولین تشخیص درست) زمان واکنش انسان + سامانه را اندازه می‌گیرد.
  پیش‌بینی‌های با امتیاز کمتر از آستانه «رد» و «هیچ» در نظر گرفته می‌شوند.</p>`,
  formula: `$$P_c=\\frac{CM_{cc}}{\\sum_i CM_{ic}},\\quad R_c=\\frac{CM_{cc}}{\\sum_j CM_{cj}},\\quad \\kappa=\\frac{p_o-p_e}{1-p_e},\\;\\; p_e=\\sum_c\\frac{n_{c\\cdot}\\,n_{\\cdot c}}{N^2}$$`,
  steps: [
    "یک دست را ۴۰ تا ۷۰ سانتی‌متر جلوی دوربین بگیرید.",
    "«شروع پروتکل» را بزنید و ژست خواسته‌شده را تا شنیدن بوق بعدی نگه دارید (۲ ثانیه آماده‌سازی + ۱٫۵ ثانیه ثبت).",
    "پس از پایان، ماتریس، F1 هر کلاس و کاپا را تحلیل کنید.",
    "آستانه امتیاز را تغییر دهید و پروتکل را تکرار کنید؛ سپس با دست دیگر یا در نور کم تکرار کنید.",
  ],
  exercises: [
    "کدام دو ژست بیشترین اشتباه را با هم دارند؟ از نظر هندسه دست توضیح دهید.",
    "صحت ۹۰٪ با ۸ کلاس متعادل چه کاپایی می‌دهد؟ چرا کاپا معیار سخت‌گیرانه‌تری است؟",
    "اثر آستانه رد بر فراخوانی کلاس «هیچ» و دقت کلاس‌های دیگر را بررسی کنید.",
    "برای افزودن ژست‌های جدید (مثلاً اعداد ۱ تا ۵) چگونه می‌توان با MediaPipe Model Maker یک مدل سفارشی آموزش داد؟",
  ],
  refs: [
    "Zhang F. et al., MediaPipe Hands: On-device Real-time Hand Tracking, arXiv:2006.10214 (2020).",
    "Cohen J., A coefficient of agreement for nominal scales, Educ. Psychol. Meas. 20 (1960).",
    "Srivastava S. et al., Continuous Sign Language Recognition System using Deep Learning with MediaPipe Holistic, Wireless Pers. Commun. (2024). doi:10.1007/s11277-024-11356-0",
  ],
  setup(ui) {
    ui.slider({ key: "th", label: "آستانه امتیاز (رد)", min: 0.3, max: 0.95, step: 0.05, value: 0.5 });
    ui.slider({ key: "reps", label: "تکرار هر ژست در پروتکل", min: 1, max: 5, step: 1, value: 2 });
    ui.button("▶ شروع پروتکل خودکار", () => {
      const seq = []; for (let r = 0; r < ui.v.reps; r++) CLS.slice(1).forEach((c) => seq.push(c));
      seq.sort(() => Math.random() - 0.5); proto = { seq, i: 0, t0: performance.now() / 1000, hit: false }; beep(880, 120);
    });
    ui.select({ key: "manual", label: "برچسب واقعی (حالت دستی)", value: "Open_Palm", options: CLS.map((c) => ({ value: c, label: FA[c] })) });
    ui.toggle({ key: "rec", label: "⏺ ضبط دستی با برچسب بالا", value: false });
    ui.button("🗑 صفر کردن ماتریس", () => { CM = CLS.map(() => CLS.map(() => 0)); latencies = []; render(); }, "danger");
    cmEl = ui.html(`<div class="table-scroll"></div>`, "below");
    f1Chart = ui.chart({ title: "F1 هر کلاس", kind: "bar", series: [{ label: "F1" }], ymin: 0, ymax: 1 });
    render();
  },
  onFrame(f) {
    const { draw, W, H } = f;
    const L = f.res?.landmarks?.[0];
    const g = f.res?.gestures?.[0]?.[0];
    let pred = g && g.score >= f.v.th ? g.categoryName || "None" : "None";
    if (!CLS.includes(pred)) pred = "None";
    if (L) draw.conns(L, HAND_CONNECTIONS, "rgba(52,211,153,.85)", 3);
    if (L) { const q = f.X(L[0]); draw.label(`${FA[pred]} ${g ? (g.score * 100).toFixed(0) + "%" : ""}`, q.x, q.y + 30 * draw.fs, { size: 18, bold: true, color: pred === "None" ? "#93a4c3" : "#34d399" }); }

    const now = performance.now() / 1000;
    if (proto) {
      const truth = proto.seq[proto.i], el = now - proto.t0;
      draw.label(`(${toFa(proto.i + 1)} از ${toFa(proto.seq.length)})  ژست را نشان دهید: ${FA[truth]}`, W / 2, 40 * draw.fs, { size: 24, bold: true, color: "#fbbf24" });
      draw.bar(W * 0.3, 70 * draw.fs, W * 0.4, 14 * draw.fs, el / 3.5, el < 2 ? "#fbbf24" : "#f472b6", el < 2 ? "آماده شوید" : "در حال ثبت");
      if (!proto.hit && pred === truth) { proto.hit = true; latencies.push((el) * 1000); f.logger.record({ confidenceAvg: g?.score ?? 0, metricValue: el * 1000, eventFlag: "trial" }); }
      if (el >= 2 && f.isNew) CM[CLS.indexOf(truth)][CLS.indexOf(pred)]++;
      if (el >= 3.5) {
        proto.i++; proto.t0 = now; proto.hit = false; beep(proto.i >= proto.seq.length ? 1320 : 880, 120);
        if (proto.i >= proto.seq.length) proto = null;
        render();
      }
    } else if (f.v.rec && f.isNew) CM[CLS.indexOf(f.v.manual)][CLS.indexOf(pred)]++;

    const M = metrics();
    f.ro.set("pred", FA[pred], pred === "None" ? "" : "ok"); f.ro.set("score", g ? fmt(g.score, 2) : "—");
    f.ro.set("acc", fmt(M.acc * 100, 1), M.acc > 0.9 ? "ok" : "warn"); f.ro.set("kappa", fmt(M.kappa, 3));
    f.ro.set("lat", latencies.length ? fmt(mean(latencies), 0) : "—"); f.ro.set("n", toFa(M.N));
    if (f.t - lastRender > 0.7) { lastRender = f.t; render(); }
  },
});

function metrics() {
  const N = CM.flat().reduce((a, b) => a + b, 0);
  const diag = CLS.reduce((s, _, i) => s + CM[i][i], 0);
  const row = CM.map((r) => r.reduce((a, b) => a + b, 0)), col = CLS.map((_, j) => CM.reduce((s, r) => s + r[j], 0));
  const po = N ? diag / N : NaN, pe = N ? CLS.reduce((s, _, i) => s + row[i] * col[i], 0) / (N * N) : NaN;
  const per = CLS.map((_, i) => { const P = CM[i][i] / col[i], R = CM[i][i] / row[i]; return { P, R, F1: (2 * P * R) / (P + R) }; });
  return { N, acc: po, kappa: (po - pe) / (1 - pe), per, row, col };
}
function render() {
  const M = metrics(), maxv = Math.max(1, ...CM.flat());
  cmEl.firstChild.innerHTML = `<table class="mini cm"><thead><tr><th>واقعی ↓ / پیش‌بینی →</th>${CLS.map((c) => `<th>${FA[c]}</th>`).join("")}<th>فراخوانی</th></tr></thead><tbody>${
    CLS.map((c, i) => `<tr><th>${FA[c]}</th>${CM[i].map((v, j) => `<td style="background:${i === j ? `rgba(52,211,153,${(v / maxv) * 0.7})` : `rgba(248,113,113,${(v / maxv) * 0.7})`}">${v ? toFa(v) : ""}</td>`).join("")}<td class="num">${fmt(M.per[i].R * 100, 0)}%</td></tr>`).join("")
  }<tr><th>دقت (Precision)</th>${M.per.map((p) => `<td class="num">${fmt(p.P * 100, 0)}%</td>`).join("")}<td></td></tr></tbody></table>
  <p class="note-sm">N = ${toFa(M.N)} فریم | صحت = ${fmt(M.acc * 100, 1)}% | κ = ${fmt(M.kappa, 3)} | آزمون‌های موفق: ${toFa(latencies.length)} | میانگین تأخیر = ${latencies.length ? fmt(mean(latencies), 0) + " ms" : "—"}</p>`;
  f1Chart?.setBars(CLS.map((c) => FA[c]), M.per.map((p) => (isFinite(p.F1) ? +p.F1.toFixed(3) : 0)));
}
