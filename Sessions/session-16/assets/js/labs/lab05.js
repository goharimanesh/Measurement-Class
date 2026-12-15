/**
 * آزمایشگاه ۵ — شمارش و اندازه‌گیری اشیاء روی میز (Object Detector، COCO)
 * مفهوم: آستانه تصمیم، نرخ پرش شمارش (flicker) و فیلتر میانه برای سیگنال گسسته؛ اندازه‌گیری طول با شیء مرجع
 */
import { bootLab, fmt, toFa } from "../lab-core.js";
import { cocoFa } from "./coco-fa.js";

const rawHist = [], filtHist = [];         // {t, n}
let chart, tableEl, lastLog = 0, lastTable = 0, refScale = null;

bootLab({
  title: "آزمایشگاه ۵ — شمارش و اندازه‌گیری اشیاء روی میز",
  subtitle: "آشکارساز EfficientDet-Lite0 با ۸۰ کلاس COCO؛ از «دیدن» تا «شمردن» و «اندازه گرفتن»",
  models: ["objdet"],
  modelOptions: { objdet: { scoreThreshold: 0.1, maxResults: 25 } },
  storageKey: "lab05_objects", taskType: "Object", metricLabel: "تعداد اشیاء",
  eventLabels: { count: "شمارش" },
  readouts: [
    { key: "raw", label: "شمارش خام" }, { key: "filt", label: "شمارش فیلترشده" },
    { key: "flr", label: "پرش خام", unit: "بار/ثانیه" }, { key: "flf", label: "پرش فیلترشده", unit: "بار/ثانیه" },
    { key: "scale", label: "مقیاس مرجع", unit: "mm/px" }, { key: "cls", label: "تعداد کلاس‌ها" },
  ],
  concept: `<p>آشکارساز اشیاء برای هر شیء یک <b>کادر</b>، یک <b>برچسب</b> و یک <b>امتیاز اطمینان</b> می‌دهد. وقتی آن را به یک «شمارنده» تبدیل می‌کنیم،
  با یک سیگنال گسسته روبه‌رو هستیم که حتی در صحنه ثابت <b>می‌پرد</b> (یک شیء در یک فریم دیده می‌شود و در فریم بعد نه). نرخ پرش را اندازه بگیرید
  و با <b>فیلتر میانه</b> روی چند فریم آخر آن را کاهش دهید؛ هزینه این کار <b>تأخیر</b> در پاسخ به تغییر واقعی است.</p>
  <p>برای اندازه‌گیری طول، یک شیء با اندازه معلوم (مثلاً گوشی همراه با طول ۱۵۰ میلی‌متر) را به‌عنوان <b>مرجع</b> انتخاب کنید؛ ضریب mm/px از آن
  به‌دست می‌آید و برای اشیاء دیگرِ <i>هم‌صفحه</i> به‌کار می‌رود. عدم دقت کادر (حاشیه‌های اضافه، چرخش شیء) منبع اصلی خطاست.</p>`,
  formula: `$$N_{filt}(k)=\\operatorname{median}\\{N(k),N(k-1),\\dots,N(k-M+1)\\},\\qquad L_{obj}=L_{px,obj}\\cdot\\frac{L_{ref,mm}}{L_{px,ref}}$$`,
  steps: [
    "دوربین را رو به میز بگیرید و چند شیء (لیوان، گوشی، کتاب، قیچی، بطری، موز…) بچینید.",
    "صحنه را ثابت نگه دارید و نرخ پرش شمارش خام را برای سه آستانه ۰٫۳، ۰٫۵ و ۰٫۷ یادداشت کنید.",
    "طول پنجره فیلتر میانه را افزایش دهید و کاهش پرش و افزایش تأخیر را مشاهده کنید.",
    "کلاس مرجع و طول واقعی آن را وارد کنید و طول اشیاء دیگر را با خط‌کش مقایسه کنید.",
  ],
  exercises: [
    "چرا با بالا بردن آستانه، تعداد پرش‌ها ممکن است کم یا زیاد شود؟ (راهنما: امتیازهای نزدیک به آستانه)",
    "تأخیر فیلتر میانه با طول پنجره M و نرخ فریم fs چه رابطه‌ای دارد؟",
    "خطای اندازه‌گیری طول را برای ۳ شیء گزارش کنید. چرا اشیاء کج‌شده بزرگ‌تر اندازه‌گیری می‌شوند؟",
    "یک کاربرد صنعتی (شمارش محصول روی نوار نقاله) طراحی کنید و معیار پذیرش خطای شمارش را تعریف کنید.",
  ],
  refs: [
    "Tan M., Pang R., Le Q. V., EfficientDet: Scalable and Efficient Object Detection, CVPR 2020.",
    "Lin T.-Y. et al., Microsoft COCO: Common Objects in Context, ECCV 2014.",
  ],
  setup(ui) {
    ui.slider({ key: "th", label: "آستانه امتیاز", min: 0.1, max: 0.9, step: 0.05, value: 0.4 });
    ui.slider({ key: "M", label: "طول پنجره فیلتر میانه", min: 1, max: 31, step: 2, value: 9, unit: "فریم" });
    ui.toggle({ key: "noPerson", label: "نادیده گرفتن «شخص»", value: true });
    ui.select({ key: "ref", label: "کلاس مرجع طول", value: "cell phone", options: ["cell phone", "book", "cup", "bottle", "remote", "laptop", "mouse", "scissors"].map((v) => ({ value: v, label: cocoFa(v) })) });
    ui.number({ key: "refmm", label: "طول بلند شیء مرجع", value: 150, step: 1, unit: "mm" });
    tableEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "شمارش کل اشیاء: خام در برابر فیلتر میانه", series: [{ label: "خام" }, { label: "فیلتر میانه" }], ylabel: "تعداد", windowSec: 20, ymin: 0 });
  },
  onFrame(f) {
    const { draw, ctx } = f;
    let dets = (f.res?.detections || []).filter((d) => d.categories[0].score >= f.v.th);
    if (f.v.noPerson) dets = dets.filter((d) => d.categories[0].categoryName !== "person");

    // مرجع: بزرگ‌ترین شیء از کلاس مرجع
    const ref = dets.filter((d) => d.categories[0].categoryName === f.v.ref).sort((a, b) => b.categories[0].score - a.categories[0].score)[0];
    refScale = ref ? f.v.refmm / Math.max(ref.boundingBox.width, ref.boundingBox.height) : null;

    const counts = {};
    dets.forEach((d) => {
      const c = d.categories[0], b = f.box(d.boundingBox), isRef = d === ref;
      counts[c.categoryName] = (counts[c.categoryName] || 0) + 1;
      ctx.save(); ctx.strokeStyle = isRef ? "#fbbf24" : "#22d3ee"; ctx.lineWidth = (isRef ? 4 : 2) * draw.fs; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore();
      const L = Math.max(d.boundingBox.width, d.boundingBox.height);
      const size = refScale && !isRef ? ` | ${(L * refScale).toFixed(0)} mm` : isRef ? " (مرجع)" : "";
      draw.label(`${cocoFa(c.categoryName)} ${(c.score * 100).toFixed(0)}%${size}`, b.x + b.w / 2, b.y + 14 * draw.fs, { color: isRef ? "#fbbf24" : "#22d3ee", size: 13 });
    });

    if (f.isNew) {
      rawHist.push({ t: f.t, n: dets.length });
      const M = f.v.M, last = rawHist.slice(-M).map((r) => r.n).sort((a, b) => a - b);
      filtHist.push({ t: f.t, n: last[Math.floor(last.length / 2)] });
      while (rawHist.length && f.t - rawHist[0].t > 20) rawHist.shift();
      while (filtHist.length && f.t - filtHist[0].t > 20) filtHist.shift();
      chart.push(f.t, [dets.length, filtHist[filtHist.length - 1].n]);
    }
    const flick = (h) => { const w = h.filter((r) => f.t - r.t <= 10); let c = 0; for (let i = 1; i < w.length; i++) if (w[i].n !== w[i - 1].n) c++; return w.length > 1 ? c / Math.max(w[w.length - 1].t - w[0].t, 1) : 0; };
    const fr = flick(rawHist), ff = flick(filtHist), nf = filtHist[filtHist.length - 1]?.n ?? 0;
    f.ro.set("raw", toFa(dets.length)); f.ro.set("filt", toFa(nf), "ok");
    f.ro.set("flr", fmt(fr, 2), fr > 0.5 ? "bad" : fr > 0.1 ? "warn" : "ok"); f.ro.set("flf", fmt(ff, 2), ff > 0.5 ? "bad" : ff > 0.1 ? "warn" : "ok");
    f.ro.set("scale", refScale ? fmt(refScale, 3) : "مرجع نیست", refScale ? "ok" : "warn"); f.ro.set("cls", toFa(Object.keys(counts).length));
    draw.label(`تعداد اشیاء (فیلترشده): ${toFa(nf)}`, f.W / 2, 30 * draw.fs, { size: 22, bold: true, color: "#34d399" });

    if (f.t - lastTable > 0.4) {
      lastTable = f.t;
      tableEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>کلاس</th><th>تعداد</th><th>بیشترین امتیاز</th><th>طول بلند (mm)</th></tr></thead><tbody>${
        Object.keys(counts).map((k) => {
          const ds = dets.filter((d) => d.categories[0].categoryName === k);
          const best = Math.max(...ds.map((d) => d.categories[0].score));
          const len = refScale ? ds.map((d) => (Math.max(d.boundingBox.width, d.boundingBox.height) * refScale).toFixed(0)).join("، ") : "—";
          return `<tr><td>${cocoFa(k)} <small>(${k})</small></td><td>${toFa(ds.length)}</td><td class="num">${(best * 100).toFixed(0)}%</td><td class="num">${len}</td></tr>`;
        }).join("") || `<tr><td colspan="4">شیئی بالای آستانه دیده نمی‌شود.</td></tr>`}</tbody></table>`;
    }
    if (f.t - lastLog > 1) {
      lastLog = f.t;
      const conf = dets.length ? dets.reduce((s, d) => s + d.categories[0].score, 0) / dets.length : 0;
      f.logger.record({ confidenceAvg: conf, metricValue: nf, eventFlag: "count" });
    }
  },
});
