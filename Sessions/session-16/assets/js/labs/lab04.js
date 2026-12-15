/**
 * آزمایشگاه ۴ — خودکار در دست من است؟
 * زنجیره: Hand Landmarker (یافتن دست) → برش ناحیه اطراف دست → Image Classifier (ImageNet, ۱۰۰۰ کلاس)
 *         + Object Detector (COCO, ۸۰ کلاس) روی کل تصویر
 * مفهوم: حسگر دودویی و ماتریس درهم‌ریختگی TP/FP/FN/TN، دقت (Precision) و فراخوانی (Recall)
 */
import { bootLab, fmt, clamp, toFa } from "../lab-core.js";
import { cocoFa } from "./coco-fa.js";

/* نگاشت نام کلاس‌های ImageNet به فارسی (زیررشته) */
const IMNET_FA = [
  [/ballpoint/i, "خودکار"], [/fountain pen/i, "خودنویس"], [/quill/i, "قلم پر"], [/pencil sharpener/i, "تراش"],
  [/pencil box/i, "جامدادی"], [/rubber eraser/i, "پاک‌کن"], [/^rule|ruler/i, "خط‌کش"], [/cellular telephone|cellular phone|cellphone|mobile phone/i, "گوشی همراه"],
  [/coffee mug/i, "ماگ"], [/^cup$/i, "فنجان"], [/water bottle/i, "بطری آب"], [/pop bottle|soda bottle/i, "بطری نوشابه"],
  [/remote control/i, "کنترل از راه دور"], [/screwdriver/i, "پیچ‌گوشتی"], [/hammer/i, "چکش"], [/lighter/i, "فندک"],
  [/lipstick/i, "رژ لب"], [/toothbrush/i, "مسواک"], [/^mouse|computer mouse/i, "ماوس"], [/stopwatch/i, "کرنومتر"],
  [/digital watch/i, "ساعت دیجیتال"], [/wallet/i, "کیف پول"], [/padlock/i, "قفل"], [/syringe/i, "سرنگ"], [/spatula/i, "کفگیر"],
  [/banana/i, "موز"], [/orange/i, "پرتقال"], [/hand-held computer|ipod/i, "دستگاه دستی"], [/band aid/i, "چسب زخم"],
  [/match/i, "کبریت"], [/whistle/i, "سوت"], [/notebook/i, "دفترچه/لپ‌تاپ"], [/envelope/i, "پاکت"],
];
const faName = (n) => (IMNET_FA.find(([re]) => re.test(n))?.[1] || n);
const TARGETS = {
  pen: { label: "خودکار / خودنویس / مداد", re: /ballpoint|fountain pen|quill|pencil(?! box| sharpener)/i },
  phone: { label: "گوشی همراه", re: /cellular telephone|cellular phone|cellphone|mobile phone|hand-held computer|ipod/i },
  cup: { label: "لیوان / ماگ / بطری", re: /coffee mug|^cup$|water bottle|pop bottle|beer bottle|water jug/i },
  tool: { label: "ابزار (پیچ‌گوشتی، چکش…)", re: /screwdriver|hammer|wrench|plane|hatchet/i },
};

let crop, cctx, lastCls = -1, lastDet = -1, cls = [], dets = [], scoreTarget = 0, cropRect = null;
const cm = { TP: 0, FP: 0, FN: 0, TN: 0 };
let chart, cmEl, topEl;

bootLab({
  title: "آزمایشگاه ۴ — خودکار در دست من است؟",
  subtitle: "ترکیب سه مدل: یافتن دست، برش ناحیه دست و طبقه‌بندی تصویر؛ به‌علاوه آشکارساز اشیاء روی کل تصویر",
  models: ["hand", "classifier", "objdet"],
  storageKey: "lab04_penhand", taskType: "Hand+Cls", metricLabel: "امتیاز هدف",
  eventLabels: { TP: "TP مثبت درست", FP: "FP مثبت کاذب", FN: "FN منفی کاذب", TN: "TN منفی درست" },
  readouts: [
    { key: "top", label: "برچسب برتر" }, { key: "score", label: "امتیاز هدف" },
    { key: "state", label: "تصمیم حسگر" }, { key: "prec", label: "دقت (Precision)" },
    { key: "rec", label: "فراخوانی (Recall)" }, { key: "acc", label: "صحت (Accuracy)" },
  ],
  concept: `<p>این آزمایشگاه یک <b>حسگر هوشمند ترکیبی</b> است: مدل دست، محل دست را پیدا می‌کند؛ مربعی به اندازه چند برابر دست برش داده می‌شود
  و طبقه‌بند EfficientNet-Lite0 (آموزش‌دیده روی ImageNet با ۱۰۰۰ کلاس که <i>ballpoint</i> و <i>fountain pen</i> هم دارد) آن را دسته‌بندی می‌کند.
  برش‌دادن (Region of Interest) باعث می‌شود شیء کوچک در دست، بخش بزرگ‌تری از ورودی ۲۲۴×۲۲۴ مدل را بگیرد. هم‌زمان آشکارساز اشیاء
  EfficientDet-Lite0 اشیاء COCO (گوشی، لیوان، قیچی، کتاب…) را روی کل تصویر با کادر نشان می‌دهد.</p>
  <p>خروجی نهایی یک <b>حسگر دودویی</b> است: «شیء هدف در دست هست / نیست». کیفیت هر حسگر دودویی را با ماتریس درهم‌ریختگی می‌سنجیم:
  با سوییچ «حقیقت زمینی» به سامانه بگویید واقعاً چه چیزی در دست دارید تا TP، FP، FN و TN شمرده شوند.</p>`,
  formula: `$$\\text{Precision}=\\frac{TP}{TP+FP},\\quad \\text{Recall}=\\frac{TP}{TP+FN},\\quad \\text{Accuracy}=\\frac{TP+TN}{N},\\quad F_1=\\frac{2PR}{P+R}$$`,
  steps: [
    "شیء هدف را انتخاب کنید (پیش‌فرض: خودکار).",
    "خودکار را در دست بگیرید طوری که بدنه آن دیده شود؛ سوییچ «حقیقت زمینی: هدف در دست است» را روشن کنید.",
    "۳۰ ثانیه خودکار را در زوایای مختلف بچرخانید، سپس خودکار را کنار بگذارید و سوییچ را خاموش کنید و ۳۰ ثانیه دیگر دست خالی یا با شیء دیگر حرکت دهید.",
    "اسلایدر آستانه را تغییر دهید و اثر آن بر Precision و Recall را ببینید؛ پنل «آنچه مدل می‌بیند» را تماشا کنید.",
  ],
  exercises: [
    "با افزایش آستانه، Precision و Recall چگونه تغییر می‌کنند؟ منحنی تقریبی Precision–Recall را برای ۵ آستانه رسم کنید.",
    "ضریب بزرگ‌نمایی برش را از ۱٫۵ تا ۴ تغییر دهید. چرا برش خیلی کوچک یا خیلی بزرگ هر دو بد است؟",
    "چرا آشکارساز COCO خودکار را تشخیص نمی‌دهد ولی طبقه‌بند ImageNet تشخیص می‌دهد؟ (راهنما: فهرست کلاس‌های دو مجموعه‌داده)",
    "پیشنهاد دهید برای یک خط تولید (مثلاً شمارش خودکار در بسته‌بندی) چطور می‌توان یک مدل سفارشی با MediaPipe Model Maker آموزش داد.",
  ],
  refs: [
    "Tan M., Le Q., EfficientNet: Rethinking Model Scaling for CNNs, ICML 2019 (پایه EfficientNet-Lite).",
    "Tan M., Pang R., Le Q., EfficientDet: Scalable and Efficient Object Detection, CVPR 2020.",
    "Zhang F. et al., MediaPipe Hands: On-device Real-time Hand Tracking, arXiv:2006.10214 (2020).",
  ],
  setup(ui) {
    ui.select({ key: "target", label: "شیء هدف", value: "pen", options: Object.entries(TARGETS).map(([value, t]) => ({ value, label: t.label })) });
    ui.slider({ key: "th", label: "آستانه تصمیم", min: 0.05, max: 0.9, step: 0.05, value: 0.2 });
    ui.slider({ key: "zoom", label: "ضریب برش اطراف دست", min: 1.2, max: 4, step: 0.1, value: 2.4 });
    ui.slider({ key: "odth", label: "آستانه آشکارساز اشیاء", min: 0.1, max: 0.9, step: 0.05, value: 0.35 });
    ui.toggle({ key: "gt", label: "✅ حقیقت زمینی: هدف واقعاً در دست است", value: false });
    ui.button("🔁 صفر کردن ماتریس", () => { Object.keys(cm).forEach((k) => (cm[k] = 0)); renderCM(); });
    const box = ui.html(`<div class="note">آنچه طبقه‌بند می‌بیند (۲۲۴×۲۲۴):</div>`);
    crop = document.createElement("canvas"); crop.width = crop.height = 224;
    crop.style.cssText = "width:160px;height:160px;border-radius:10px;border:1px solid #26334d;display:block;margin:6px auto;transform:scaleX(-1)";
    box.appendChild(crop); cctx = crop.getContext("2d", { willReadFrequently: true });
    topEl = ui.html(`<div class="note-sm" style="margin-top:6px"></div>`);
    cmEl = ui.html(`<div class="table-scroll"></div>`, "below");
    chart = ui.chart({ title: "امتیاز شیء هدف در برابر آستانه", series: [{ label: "امتیاز هدف" }, { label: "آستانه", dash: [6, 4], color: "#f87171" }], ymin: 0, ymax: 1, windowSec: 20 });
    renderCM();
  },
  onFrame(f) {
    const { res, draw, W, H, ctx } = f;
    const hands = res?.landmarks || [];
    // کادر دست (مختصات خام ویدیو)
    cropRect = null;
    if (hands.length) {
      const h = hands[0];
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      h.forEach((p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
      const cx = ((x0 + x1) / 2) * W, cy = ((y0 + y1) / 2) * H;
      const side = clamp(Math.max((x1 - x0) * W, (y1 - y0) * H) * f.v.zoom, 80, Math.min(W, H));
      cropRect = { x: clamp(cx - side / 2, 0, W - side), y: clamp(cy - side / 2, 0, H - side), s: side };
      draw.conns(h, (f.models.hand?.task?.constructor?.HAND_CONNECTIONS) || HAND_CONN, "#34d399", 2);
    }
    // طبقه‌بندی هر ۲۵۰ میلی‌ثانیه
    if (cropRect && f.t - lastCls > 0.25) {
      lastCls = f.t;
      cctx.drawImage(f.video, cropRect.x, cropRect.y, cropRect.s, cropRect.s, 0, 0, 224, 224);
      try { cls = f.run("classifier", crop)?.classifications?.[0]?.categories || []; } catch (e) { console.warn(e); cls = []; }
      const re = TARGETS[f.v.target].re;
      scoreTarget = cls.filter((c) => re.test(c.categoryName)).reduce((s, c) => s + c.score, 0);
      const pred = scoreTarget >= f.v.th, truth = !!f.v.gt;
      const k = pred && truth ? "TP" : pred && !truth ? "FP" : !pred && truth ? "FN" : "TN";
      cm[k]++; renderCM();
      f.logger.record({ confidenceAvg: res?.handedness?.[0]?.[0]?.score ?? 1, metricValue: scoreTarget, eventFlag: k });
      topEl.innerHTML = cls.slice(0, 5).map((c, i) => `${i + 1}. <b>${faName(c.categoryName)}</b> <span style="direction:ltr;display:inline-block">(${c.categoryName}) ${(c.score * 100).toFixed(0)}%</span>`).join("<br>");
      chart.push(f.t, [scoreTarget, f.v.th]);
    } else if (!cropRect && f.t - lastCls > 0.25) {
      lastCls = f.t; scoreTarget = 0; cls = [];
      cm[f.v.gt ? "FN" : "TN"]++; renderCM();
      chart.push(f.t, [0, f.v.th]);
    }
    // آشکارساز اشیاء هر ۴۰۰ میلی‌ثانیه
    if (f.t - lastDet > 0.4) {
      lastDet = f.t;
      try { dets = (f.run("objdet")?.detections || []).filter((d) => d.categories[0].score >= f.v.odth && d.categories[0].categoryName !== "person"); }
      catch (e) { dets = []; }
    }
    dets.forEach((d) => {
      const b = f.box(d.boundingBox), c = d.categories[0];
      const inHand = cropRect && overlap(d.boundingBox, cropRect);
      ctx.save(); ctx.strokeStyle = inHand ? "#fbbf24" : "#60a5fa"; ctx.lineWidth = 2 * draw.fs; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore();
      draw.label(`${cocoFa(c.categoryName)} ${(c.score * 100).toFixed(0)}%${inHand ? " — در دست" : ""}`, b.x + b.w / 2, b.y - 12 * draw.fs, { color: inHand ? "#fbbf24" : "#60a5fa", size: 13 });
    });
    // کادر برش و تصمیم
    const pred = scoreTarget >= f.v.th;
    if (cropRect) {
      const r = f.box({ originX: cropRect.x, originY: cropRect.y, width: cropRect.s, height: cropRect.s });
      ctx.save(); ctx.setLineDash([8 * draw.fs, 6 * draw.fs]); ctx.strokeStyle = pred ? "#34d399" : "#93a4c3"; ctx.lineWidth = 3 * draw.fs;
      ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore();
      const top = cls[0];
      draw.label(pred ? `✔ ${TARGETS[f.v.target].label.split(" ")[0]} در دست شماست (${(scoreTarget * 100).toFixed(0)}%)` : top ? `${faName(top.categoryName)} ${(top.score * 100).toFixed(0)}%` : "…",
        r.x + r.w / 2, r.y + r.h + 18 * draw.fs, { color: pred ? "#34d399" : "#e8eefc", bold: pred, size: 16 });
    } else draw.label("دست را جلوی دوربین بیاورید", W / 2, 40 * draw.fs, { color: "#fbbf24" });

    f.ro.set("top", cls[0] ? faName(cls[0].categoryName) : "—");
    f.ro.set("score", fmt(scoreTarget, 2), pred ? "ok" : "");
    f.ro.set("state", pred ? "در دست ✔" : "ندارد", pred ? "ok" : "");
    const P = cm.TP / (cm.TP + cm.FP), R = cm.TP / (cm.TP + cm.FN), A = (cm.TP + cm.TN) / (cm.TP + cm.TN + cm.FP + cm.FN);
    f.ro.set("prec", fmt(P * 100, 0) + "%"); f.ro.set("rec", fmt(R * 100, 0) + "%"); f.ro.set("acc", fmt(A * 100, 0) + "%");
  },
});

const HAND_CONN = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function overlap(bb, r) {
  return !(bb.originX + bb.width < r.x || bb.originX > r.x + r.s || bb.originY + bb.height < r.y || bb.originY > r.y + r.s);
}
function renderCM() {
  const N = cm.TP + cm.FP + cm.FN + cm.TN;
  const P = cm.TP / (cm.TP + cm.FP), R = cm.TP / (cm.TP + cm.FN), F1 = (2 * P * R) / (P + R);
  cmEl.firstChild.innerHTML = `<table class="mini cm" style="max-width:520px">
    <thead><tr><th></th><th>پیش‌بینی: در دست</th><th>پیش‌بینی: ندارد</th></tr></thead>
    <tbody><tr><th>واقعیت: در دست</th><td style="background:rgba(52,211,153,.18)">TP = ${toFa(cm.TP)}</td><td style="background:rgba(248,113,113,.15)">FN = ${toFa(cm.FN)}</td></tr>
    <tr><th>واقعیت: ندارد</th><td style="background:rgba(248,113,113,.15)">FP = ${toFa(cm.FP)}</td><td style="background:rgba(52,211,153,.18)">TN = ${toFa(cm.TN)}</td></tr></tbody></table>
    <p class="note-sm">تعداد تصمیم‌ها: ${toFa(N)} | F1 = ${fmt(F1, 3)} | نرخ مثبت کاذب = ${fmt((cm.FP / (cm.FP + cm.TN)) * 100, 1)}%</p>`;
}
