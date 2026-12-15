/**
 * آزمایشگاه ۱۰ — دامنه حرکتی ۱۵ مفصل انگشتان
 * مفهوم: اندازه‌گیری چندکاناله هم‌زمان؛ زاویه سه‌بعدی از worldLandmarks؛ ROM و TAM
 */
import { bootLab, angle3, HAND_CONNECTIONS, fmt, toFa } from "../lab-core.js";

const FINGERS = [
  { name: "شست", j: [["CMC", 0, 1, 2], ["MCP", 1, 2, 3], ["IP", 2, 3, 4]] },
  { name: "اشاره", j: [["MCP", 0, 5, 6], ["PIP", 5, 6, 7], ["DIP", 6, 7, 8]] },
  { name: "میانی", j: [["MCP", 0, 9, 10], ["PIP", 9, 10, 11], ["DIP", 10, 11, 12]] },
  { name: "حلقه", j: [["MCP", 0, 13, 14], ["PIP", 13, 14, 15], ["DIP", 14, 15, 16]] },
  { name: "کوچک", j: [["MCP", 0, 17, 18], ["PIP", 17, 18, 19], ["DIP", 18, 19, 20]] },
];
const JOINTS = FINGERS.flatMap((F) => F.j.map(([n, a, b, c]) => ({ label: `${F.name}-${n}`, a, b, c, finger: F.name })));
let rom = JOINTS.map(() => ({ min: Infinity, max: -Infinity })), bars, tblEl, lastTbl = 0, lastLog = 0;
const colorOf = (v) => (v < 20 ? "#34d399" : v < 60 ? "#fbbf24" : "#f472b6");

bootLab({
  title: "آزمایشگاه ۱۰ — دامنه حرکتی ۱۵ مفصل انگشتان",
  subtitle: "۱۵ زاویه خمش هم‌زمان از مختصات سه‌بعدی دست؛ جدول ROM و حرکت فعال کل (TAM)",
  models: ["hand"],
  storageKey: "lab10_fingerrom", taskType: "Hand", metricLabel: "TAM (°)",
  eventLabels: { live: "زنده" },
  readouts: [
    { key: "hand", label: "دست" }, { key: "conf", label: "اطمینان تشخیص" },
    { key: "sum", label: "مجموع خمش فعلی", unit: "°" }, { key: "tam", label: "TAM (کل دامنه)", unit: "°" },
    { key: "maxj", label: "بیشترین خمش فعلی" }, { key: "idx", label: "TAM انگشت اشاره", unit: "°" },
  ],
  concept: `<p>یک دست ۱۵ مفصل اصلی دارد (سه مفصل برای هر انگشت). این آزمایشگاه یک <b>سامانه اندازه‌گیری ۱۵ کاناله</b> است که همه زوایا را
  هم‌زمان و بدون تماس می‌خواند. زاویه خمش هر مفصل = ۱۸۰ درجه منهای زاویه بین دو استخوان مجاور. چون انگشتان در جهت دوربین خم می‌شوند،
  از <b>worldLandmarks</b> (مختصات سه‌بعدی بر حسب متر با مبدأ در مرکز دست) استفاده می‌کنیم؛ زاویه دوبعدی در این حالت خطای تصویرشدن بزرگی دارد.</p>
  <p><b>حرکت فعال کل (TAM)</b> در توان‌بخشی دست، مجموع دامنه حرکتی مفاصل یک انگشت است (برای انگشت سالم حدود ۲۶۰ درجه). Amprimo و همکاران (۲۰۲۴)
  دقت MediaPipe Hand را برای کاربردهای بالینی ارزیابی کرده‌اند.</p>`,
  formula: `$$\\theta_{flex}=180^\\circ-\\arccos\\frac{(P_a-P_b)\\cdot(P_c-P_b)}{\\|P_a-P_b\\|\\,\\|P_c-P_b\\|},\\qquad \\mathrm{TAM}=\\sum_{j\\in\\text{finger}}(\\theta_{j,max}-\\theta_{j,min})$$`,
  steps: [
    "کف دست را رو به دوربین بگیرید، ۲۰ تا ۴۰ سانتی‌متر دورتر.",
    "دست را کاملاً باز کنید (کشش کامل) و سپس مشت کامل کنید؛ چند بار تکرار کنید تا جدول ROM پر شود.",
    "هر انگشت را جداگانه خم کنید و ببینید آیا مفاصل دیگر هم «تغییر» می‌کنند (تداخل کانال‌ها).",
    "دست را بچرخانید (پشت دست رو به دوربین) و پایداری زوایا را مقایسه کنید.",
  ],
  exercises: [
    "TAM انگشت اشاره را با مقدار مرجع ۲۶۰ درجه مقایسه کنید. منابع اختلاف را فهرست کنید.",
    "وقتی فقط انگشت اشاره را خم می‌کنید، تغییر ظاهری زاویه انگشت میانی را «هم‌شنوایی» (crosstalk) بنامید و اندازه بگیرید.",
    "چرا زاویه CMC شست کمترین تکرارپذیری را دارد؟",
  ],
  refs: [
    "Amprimo G., Masi G., Pettiti G., Olmo G., Priano L., Ferraris C., Hand tracking for clinical applications: validation of the Google MediaPipe Hand (GMH) and the depth-enhanced GMH-D frameworks, Biomed. Signal Process. Control 96 (2024) 106508.",
    "Zhang F. et al., MediaPipe Hands: On-device Real-time Hand Tracking, arXiv:2006.10214 (2020).",
  ],
  setup(ui) {
    ui.button("🔁 صفر کردن جدول ROM", () => (rom = JOINTS.map(() => ({ min: Infinity, max: -Infinity }))));
    ui.toggle({ key: "labels", label: "نمایش زاویه روی مفاصل", value: true });
    tblEl = ui.html(`<div class="table-scroll"></div>`, "below");
    bars = ui.chart({ title: "زاویه خمش ۱۵ مفصل (°)", kind: "bar", series: [{ label: "خمش" }], ymin: 0, ymax: 120, height: 260 });
  },
  onFrame(f) {
    const L = f.res?.landmarks?.[0], WL = f.res?.worldLandmarks?.[0];
    const { draw } = f;
    if (!L || !WL) { draw.label("دستی دیده نمی‌شود", f.W / 2, 40, { color: "#f87171" }); return; }
    draw.conns(L, HAND_CONNECTIONS, "rgba(79,140,255,.85)", 3);
    const vals = JOINTS.map((j, i) => {
      const v = 180 - angle3(WL[j.a], WL[j.b], WL[j.c]);
      if (f.isNew) { rom[i].min = Math.min(rom[i].min, v); rom[i].max = Math.max(rom[i].max, v); }
      draw.point(L[j.b], 6, colorOf(v));
      if (f.v.labels) { const q = f.X(L[j.b]); draw.label(v.toFixed(0), q.x + 16 * draw.fs, q.y, { size: 11, color: colorOf(v) }); }
      return v;
    });
    if (f.isNew) bars.setBars(JOINTS.map((j) => j.label), vals.map((v) => +v.toFixed(1)), vals.map((v) => colorOf(v) + "cc"));
    const sum = vals.reduce((a, b) => a + b, 0);
    const tamF = FINGERS.map((F, k) => [0, 1, 2].reduce((s, m) => s + (rom[k * 3 + m].max - rom[k * 3 + m].min || 0), 0));
    const imax = vals.indexOf(Math.max(...vals));
    const hd = f.res.handedness?.[0]?.[0];
    f.ro.set("hand", hd ? (hd.categoryName === "Left" ? "چپ" : "راست") : "—");
    f.ro.set("conf", fmt(hd?.score, 2), (hd?.score ?? 0) > 0.8 ? "ok" : "warn");
    f.ro.set("sum", fmt(sum, 0)); f.ro.set("tam", fmt(tamF.reduce((a, b) => a + b, 0), 0));
    f.ro.set("maxj", JOINTS[imax].label); f.ro.set("idx", fmt(tamF[1], 0), tamF[1] > 200 ? "ok" : "warn");
    if (f.t - lastTbl > 0.5) {
      lastTbl = f.t;
      tblEl.firstChild.innerHTML = `<table class="mini"><thead><tr><th>انگشت</th>${["مفصل ۱", "مفصل ۲", "مفصل ۳"].map((h) => `<th>${h}: کمینه / بیشینه / ROM</th>`).join("")}<th>TAM</th></tr></thead><tbody>${
        FINGERS.map((F, k) => `<tr><td>${F.name}</td>${F.j.map((jj, m) => { const r = rom[k * 3 + m]; return `<td class="num">${jj[0]}: ${fmt(r.min, 0)} / ${fmt(r.max, 0)} / <b>${fmt(r.max - r.min, 0)}</b></td>`; }).join("")}<td class="num"><b>${fmt(tamF[k], 0)}</b></td></tr>`).join("")
      }</tbody></table>`;
    }
    if (f.t - lastLog > 1) { lastLog = f.t; f.logger.record({ confidenceAvg: hd?.score ?? 0, metricValue: tamF.reduce((a, b) => a + b, 0), eventFlag: "live" }); }
  },
});
