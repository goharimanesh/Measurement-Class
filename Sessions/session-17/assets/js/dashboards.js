/* dashboards.js — داشبوردهای تعاملی جلسه ۱۷ (Apache ECharts) */
import { SENSORS, O_LABEL, MQ_CURVES } from "./data.js";

const $ = (s) => document.querySelector(s);
const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const PAL = ["#f5b942", "#a78bfa", "#2dd4bf", "#f472b6", "#60a5fa", "#f87171", "#4ade80", "#fb923c"];
const AX = { axisLine: { lineStyle: { color: "#3a4670" } }, axisLabel: { color: "#9aa8cc", fontFamily: "Vazirmatn" }, splitLine: { lineStyle: { color: "rgba(150,170,235,.08)" } }, nameTextStyle: { color: "#9aa8cc", fontFamily: "Vazirmatn" } };
const BASE = { backgroundColor: "transparent", color: PAL, textStyle: { fontFamily: "Vazirmatn", color: "#dbe3ff" }, animationDuration: 600,
  tooltip: { trigger: "axis", backgroundColor: "rgba(8,12,28,.92)", borderColor: "#2a3560", textStyle: { color: "#eef2ff", fontFamily: "Vazirmatn" } },
  legend: { textStyle: { color: "#c7d0ec", fontFamily: "Vazirmatn" }, top: 0 }, grid: { left: 56, right: 24, top: 40, bottom: 44 } };
const charts = [];
const merge = (o) => ({ ...BASE, ...o, legend: { ...BASE.legend, ...(o.legend || {}) }, tooltip: { ...BASE.tooltip, ...(o.tooltip || {}) }, grid: { ...BASE.grid, ...(o.grid || {}) } });
function mk(id, opt) { const el = $(id); if (!el || !window.echarts) return null; const c = echarts.init(el); const raw = c.setOption.bind(c);
  c.setOption = (o, nm) => raw(nm ? merge(o) : o, nm); c.setOption(merge(opt), true); charts.push(c); return c; }
addEventListener("resize", () => charts.forEach((c) => c.resize()));
const bindR = (id, out, fmt, fn) => { const r = $(id), o = $(out); const up = () => { o.textContent = fmt(+r.value); fn(); }; r.addEventListener("input", up); up(); return r; };
const kpi = (el, items) => ($(el).innerHTML = items.map(([l, v, s = ""]) => `<div class="kpi ${s}"><div class="v">${v}</div><div class="l">${l}</div></div>`).join(""));
function randn() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* ================= ۱. هدف‌گیری ================= */
function dashTarget() {
  const ch = mk("#ch-target", {}), hh = mk("#ch-target-h", {});
  if (!ch) return;
  const rings = [1, 2, 3, 4, 5].map((r) => ({ type: "line", silent: true, symbol: "none", lineStyle: { color: r === 1 ? "rgba(245,185,66,.7)" : "rgba(150,170,235,.25)", width: r === 1 ? 2 : 1 },
    data: Array.from({ length: 73 }, (_, i) => [r * Math.cos((i * 5 * Math.PI) / 180), r * Math.sin((i * 5 * Math.PI) / 180)]) }));
  let pts = [];
  const shoot = () => { const bx = +$("#t-bx-r").value, by = +$("#t-by-r").value, s = +$("#t-s-r").value, n = +$("#t-n-r").value;
    pts = Array.from({ length: n }, () => [bx + s * randn(), by + s * randn()]); draw(); };
  function draw() {
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    const sd = Math.sqrt(pts.reduce((a, p) => a + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / (2 * (n - 1)));
    const bias = Math.hypot(mx, my), rmse = Math.sqrt(pts.reduce((a, p) => a + p[0] ** 2 + p[1] ** 2, 0) / n);
    ch.setOption({ tooltip: { trigger: "item" }, legend: { show: false }, grid: { left: 30, right: 30, top: 20, bottom: 30 },
      xAxis: { ...AX, min: -5.5, max: 5.5, splitLine: { show: false } }, yAxis: { ...AX, min: -5.5, max: 5.5, splitLine: { show: false } },
      series: [...rings, { type: "scatter", data: pts, symbolSize: 9, itemStyle: { color: "#a78bfa", opacity: 0.85 } },
        { type: "scatter", data: [[mx, my]], symbol: "diamond", symbolSize: 20, itemStyle: { color: "#f87171" }, label: { show: true, formatter: "میانگین", position: "top", color: "#fff" } },
        { type: "scatter", data: [[0, 0]], symbol: "pin", symbolSize: 26, itemStyle: { color: "#f5b942" } }] }, true);
    const rad = pts.map((p) => Math.hypot(...p)), bins = Array(12).fill(0); rad.forEach((r) => bins[Math.min(11, Math.floor(r / 0.5))]++);
    hh.setOption({ legend: { show: false }, xAxis: { ...AX, type: "category", data: bins.map((_, i) => (i * 0.5).toFixed(1)), name: "فاصله از مرکز" }, yAxis: { ...AX, name: "تعداد" },
      series: [{ type: "bar", data: bins, itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: "#f5b942" }, { offset: 1, color: "#7c3aed" }]), borderRadius: [6, 6, 0, 0] } }] }, true);
    const tag = bias < 0.5 && sd < 0.5 ? ["صحیح و دقیق", "ok"] : bias < 0.5 ? ["صحیح ولی پراکنده", "warn"] : sd < 0.5 ? ["دقیق ولی دارای بایاس", "warn"] : ["نه صحیح، نه دقیق", "bad"];
    kpi("#t-kpis", [["خطای صحت (|بایاس|)", bias.toFixed(2), bias < 0.5 ? "ok" : "bad"], ["پراکندگی σ برآوردی", sd.toFixed(2), sd < 0.5 ? "ok" : "warn"], ["RMSE کل", rmse.toFixed(2)], ["تشخیص", tag[0], tag[1]]]);
  }
  ["#t-bx-r", "#t-by-r", "#t-s-r", "#t-n-r"].forEach((id, i) => bindR(id, ["#t-bx", "#t-by", "#t-s", "#t-n"][i], (v) => (i === 3 ? fa(v) : v.toFixed(2)), shoot));
  $("#t-shoot").addEventListener("click", shoot);
}

/* ================= ۲. بودجه عدم قطعیت ================= */
function dashUnc() {
  const ch = mk("#ch-unc", {}); if (!ch) return;
  const TA = 12, K = 273.15;
  const meas = (T, e1, e2) => { const t4 = (T + K) ** 4, a4 = (TA + K) ** 4; return Math.pow(a4 + (e2 / e1) * (t4 - a4), 0.25) - K; };
  function up() {
    const a = +$("#u-a-r").value, s = +$("#u-s-r").value, n = +$("#u-n-r").value, e1 = +$("#u-e1-r").value, e2 = +$("#u-e2-r").value, T = +$("#u-t-r").value;
    $("#u-t").textContent = `${T} / ${TA}`;
    const uAcc = a / Math.sqrt(3), uRes = 0.02 / Math.sqrt(12), uRep = s / Math.sqrt(n);
    const uEps = Math.abs(meas(T, e1, Math.min(1, e2 + 0.02)) - meas(T, e1, Math.max(0.5, e2 - 0.02))) / 2 / Math.sqrt(3);
    const uc = Math.sqrt(uAcc ** 2 + uRes ** 2 + uRep ** 2 + uEps ** 2), U = 2 * uc, bias = meas(T, e1, e2) - T;
    const comp = [["دقت دیتاشیت (a/√3)", uAcc], ["تکرارپذیری (s/√n)", uRep], ["عدم قطعیت ε (±0.02)", uEps], ["تفکیک‌پذیری (r/√12)", uRes]];
    ch.setOption({ tooltip: { trigger: "axis", axisPointer: { type: "shadow" } }, legend: { show: false }, grid: { left: 150, right: 30, top: 20, bottom: 30 },
      xAxis: { ...AX, type: "value", name: "°C" }, yAxis: { ...AX, type: "category", data: comp.map((c) => c[0]), axisLabel: { ...AX.axisLabel, fontSize: 11 } },
      series: [{ type: "bar", data: comp.map((c, i) => ({ value: +c[1].toFixed(4), itemStyle: { color: PAL[i], borderRadius: 6 } })), label: { show: true, position: "right", color: "#fff", formatter: (p) => p.value.toFixed(3) } }] }, true);
    kpi("#u-kpis", [["عدم قطعیت ترکیبی uc", uc.toFixed(3) + " °C"], ["گسترش‌یافته U (k=2، ~۹۵٪)", "±" + U.toFixed(2) + " °C", U < 0.8 ? "ok" : "warn"],
      ["بایاس ε اشتباه", (bias >= 0 ? "+" : "") + bias.toFixed(2) + " °C", Math.abs(bias) < 0.2 ? "ok" : "bad"], ["خوانش انتظاری", meas(T, e1, e2).toFixed(2) + " °C"]]);
    $("#u-formula").innerHTML = `<p class="desc">u<sub>c</sub> = √(Σu<sub>i</sub>²). بایاس ضریب گسیل «سیستماتیک» است: با میانگین‌گیری کم نمی‌شود و باید با تنظیم ε در EEPROM سنسور یا در نرم‌افزار <b>تصحیح</b> شود. خوانش با ε=${e1.toFixed(2)} از گلبرگ با ε=${e2.toFixed(2)}: ${meas(T, e1, e2).toFixed(2)}°C به‌جای ${T}°C.</p>`;
  }
  [["#u-a-r", "#u-a", (v) => v.toFixed(2)], ["#u-s-r", "#u-s", (v) => v.toFixed(2)], ["#u-n-r", "#u-n", (v) => fa(v)], ["#u-e1-r", "#u-e1", (v) => v.toFixed(2)], ["#u-e2-r", "#u-e2", (v) => v.toFixed(2)], ["#u-t-r", "#u-t", (v) => v]].forEach(([r, o, f]) => bindR(r, o, f, up));
}

/* ================= ۳. مقایسه سنسورها ================= */
function dashSensors() {
  const outs = Object.keys(O_LABEL);
  mk("#ch-sensors", { tooltip: { trigger: "item", formatter: (p) => { const s = p.data.s; return `<b>${s.n}</b><br>دقت: ${s.acc}<br>گستره: ${s.rng}<br>تغذیه: ${s.sup}<br>قیمت تقریبی: $${s.price}`; } },
    grid: { left: 86, right: 30, top: 40, bottom: 50 }, legend: { data: outs.map((o) => O_LABEL[o]), top: 0 },
    xAxis: { ...AX, type: "log", name: "قیمت تقریبی ($)", nameLocation: "middle", nameGap: 30, min: 0.1, max: 40 },
    yAxis: { ...AX, name: "امتیاز دقت", min: 0, max: 5, interval: 1, axisLabel: { ...AX.axisLabel, formatter: (v) => ["", "بدون مشخصه", "کم", "متوسط", "بالا", ""][v] || "" } },
    series: outs.map((o, i) => ({ name: O_LABEL[o], type: "scatter", data: SENSORS.filter((s) => s.o === o).map((s) => { const j = SENSORS.indexOf(s);
        return { value: [s.price * (1 + ((j % 3) - 1) * 0.09), s.accScore + ((j % 5) - 2) * 0.1], s, symbolSize: 10 + Math.sqrt(s.pwr) * 1.6 }; }),
      itemStyle: { color: PAL[i], opacity: 0.85, borderColor: "#fff", borderWidth: 0.5 }, labelLayout: { hideOverlap: true },
      label: { show: true, formatter: (p) => p.data.s.n.split(" (")[0].split(" /")[0].split(" +")[0].replace("رطوبت خاک خازنی v1.2", "خاک خازنی"), position: "right", color: "#c7d0ec", fontSize: 10 }, emphasis: { scale: 1.4 } })) });
}

/* ================= ۴. منحنی MQ ================= */
function dashMQ() {
  const ch = mk("#ch-mq", {}); if (!ch) return;
  function up() {
    const name = $("#mq-sel").value, curves = MQ_CURVES[name], r = Math.pow(10, +$("#mq-r-r").value);
    $("#mq-r").textContent = r.toFixed(2);
    const isMg = name === "MQ-3", xs = isMg ? [0.05, 10] : [10, 1000];
    const series = curves.map((c, i) => ({ name: c.g, type: "line", symbol: "none", smooth: false, lineStyle: { width: 2.5, color: PAL[i] },
      data: Array.from({ length: 40 }, (_, k) => { const x = xs[0] * Math.pow(xs[1] / xs[0], k / 39); return [x, Math.pow(x / c.a, 1 / c.b)]; }) }));
    series.push({ name: "Rs/R0 فعلی", type: "line", symbol: "none", lineStyle: { type: "dashed", color: "#fff" }, data: [[xs[0], r], [xs[1], r]] });
    ch.setOption({ tooltip: { trigger: "item" }, legend: { top: 0 }, xAxis: { ...AX, type: "log", name: isMg ? "mg/L" : "ppm", nameLocation: "middle", nameGap: 28, min: xs[0], max: xs[1] },
      yAxis: { ...AX, type: "log", name: "Rs/R0", min: 0.1, max: 10 }, series }, true);
    kpi("#mq-kpis", curves.map((c) => { const v = c.a * Math.pow(r, c.b); const ok = v >= xs[0] && v <= xs[1];
      return [c.g, (v < 10 ? v.toFixed(2) : v.toFixed(0)) + (isMg ? " mg/L" : " ppm"), ok ? "" : "warn"]; }));
  }
  $("#mq-sel").addEventListener("change", up); $("#mq-r-r").addEventListener("input", up); up();
}

/* ================= ۵. میدان دید MLX ================= */
function dashFOV() {
  const ch = mk("#ch-fov", {}); if (!ch) return;
  function up() {
    const fov = +$("#fov-sel").value, d = +$("#fov-d-r").value, g = +$("#fov-g-r").value, Tb = +$("#fov-t-r").value, Tg = 16;
    $("#fov-d").textContent = d; $("#fov-g").textContent = g; $("#fov-t").textContent = `${Tg} / ${Tb}`;
    const spot = (x) => 2 * x * Math.tan((fov * Math.PI) / 360), fill = (x) => Math.min(1, (g / spot(x)) ** 2), Tm = (x) => fill(x) * Tg + (1 - fill(x)) * Tb;
    const xs = Array.from({ length: 120 }, (_, i) => 0.5 + i * 0.25);
    ch.setOption({ legend: { top: 0 }, xAxis: { ...AX, type: "value", name: "فاصله (cm)", nameLocation: "middle", nameGap: 28, min: 0.5, max: 30 },
      yAxis: [{ ...AX, name: "پرشدگی لکه %", min: 0, max: 100 }, { ...AX, name: "دمای خوانده‌شده °C", splitLine: { show: false } }],
      series: [{ name: "پرشدگی لکه", type: "line", symbol: "none", areaStyle: { opacity: 0.15 }, data: xs.map((x) => [x, fill(x) * 100]), lineStyle: { width: 2.5 },
        markLine: { symbol: "none", lineStyle: { color: "#fff", type: "dashed" }, label: { formatter: "فاصله فعلی", color: "#fff" }, data: [{ xAxis: d }] } },
        { name: "دمای خوانده‌شده", type: "line", yAxisIndex: 1, symbol: "none", data: xs.map((x) => [x, +Tm(x).toFixed(2)]), lineStyle: { width: 2.5, color: "#f472b6" } }] }, true);
    const f = fill(d), err = Tm(d) - Tg;
    kpi("#fov-kpis", [["قطر لکه", spot(d).toFixed(1) + " cm"], ["پرشدگی لکه", (f * 100).toFixed(0) + "%", f > 0.9 ? "ok" : f > 0.5 ? "warn" : "bad"], ["دمای خوانده‌شده", Tm(d).toFixed(1) + " °C"], ["خطا نسبت به گل", (err >= 0 ? "+" : "") + err.toFixed(1) + " °C", Math.abs(err) < 0.5 ? "ok" : "bad"]]);
  }
  $("#fov-sel").addEventListener("change", up); ["#fov-d-r", "#fov-g-r", "#fov-t-r"].forEach((id) => $(id).addEventListener("input", up)); up();
}

/* ================= ۶. ADC ESP32 ================= */
function dashADC() {
  const ch = mk("#ch-adc", {}), hn = mk("#ch-adc-noise", {}); if (!ch) return;
  const K = [1, 1.33, 2, 3.55], REC = [[100, 950], [100, 1250], [150, 1750], [150, 2450]];
  const real = (V, att, vref) => { const fs = vref * K[att], off = REC[att][0] * 0.55; let u = (V - off) / (fs - off);
    if (u < 0) return 0; if (u > 0.78) u = 0.78 + 0.22 * Math.tanh((u - 0.78) / 0.22) * (att === 3 ? 0.78 : 1); return Math.min(4095, Math.round(4095 * u)); };
  function up() {
    const att = +$("#adc-att").value, vref = +$("#adc-vref-r").value, vin = +$("#adc-vin-r").value, N = 2 ** +$("#adc-n-r").value;
    $("#adc-vref").textContent = vref; $("#adc-vin").textContent = vin; $("#adc-n").textContent = N;
    const fsNom = 1100 * K[att], xs = Array.from({ length: 166 }, (_, i) => i * 20);
    const naive = (V) => (real(V, att, vref) / 4095) * fsNom;
    // «کالیبره»: نگاشت معکوس با Vref واقعی از eFuse، معتبر در بازه توصیه‌شده
    const calib = (V) => { const d = real(V, att, vref); if (d <= 0) return REC[att][0] * 0.55; if (d >= 4095) return NaN;
      let lo = 0, hi = 3300; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; real(m, att, vref) < d ? (lo = m) : (hi = m); } return (lo + hi) / 2; };
    ch.setOption({ tooltip: { trigger: "axis" }, legend: { top: 0 }, xAxis: { ...AX, type: "value", name: "ولتاژ ورودی (mV)", nameLocation: "middle", nameGap: 28, min: 0, max: 3300 },
      yAxis: { ...AX, name: "ولتاژ برآوردی (mV)", min: 0, max: 3400 },
      series: [{ name: "ایده‌آل", type: "line", symbol: "none", lineStyle: { type: "dashed", color: "#9aa8cc" }, data: [[0, 0], [3300, 3300]] },
        { name: "analogRead × Vfs/4095", type: "line", symbol: "none", lineStyle: { width: 2.5, color: "#f87171" }, data: xs.map((x) => [x, +naive(x).toFixed(0)]) },
        { name: "analogReadMilliVolts", type: "line", symbol: "none", lineStyle: { width: 2.5, color: "#4ade80" }, data: xs.map((x) => [x, Math.round(calib(x))]),
          markArea: { itemStyle: { color: "rgba(74,222,128,.07)" }, data: [[{ xAxis: REC[att][0] }, { xAxis: REC[att][1] }]] },
          markLine: { symbol: "none", lineStyle: { color: "#f5b942" }, label: { formatter: "ورودی", color: "#f5b942" }, data: [{ xAxis: vin }] } }] }, true);
    // نویز و میانگین‌گیری
    const sigLSB = 8, lsb = fsNom / 4095, d0 = real(vin, att, vref);
    const samples = Array.from({ length: 600 }, () => { let s = 0; for (let k = 0; k < N; k++) s += d0 + sigLSB * randn(); return ((s / N) / 4095) * fsNom; });
    const m = samples.reduce((a, b) => a + b, 0) / samples.length, sd = Math.sqrt(samples.reduce((a, b) => a + (b - m) ** 2, 0) / samples.length);
    const lo = m - 4 * sigLSB * lsb, w = (8 * sigLSB * lsb) / 30, bins = Array(30).fill(0); samples.forEach((v) => { const i = Math.floor((v - lo) / w); if (i >= 0 && i < 30) bins[i]++; });
    hn.setOption({ legend: { show: false }, tooltip: { trigger: "axis" }, xAxis: { ...AX, type: "category", data: bins.map((_, i) => (lo + (i + 0.5) * w).toFixed(0)), name: "mV", axisLabel: { ...AX.axisLabel, interval: 5 } },
      yAxis: { ...AX, name: "تعداد" }, title: { text: `توزیع ۶۰۰ خوانش با میانگین ${N} نمونه`, left: "center", textStyle: { color: "#c7d0ec", fontSize: 12, fontFamily: "Vazirmatn" } },
      series: [{ type: "bar", data: bins, barCategoryGap: "5%", itemStyle: { color: "#a78bfa", borderRadius: [4, 4, 0, 0] } }] }, true);
    const inRec = vin >= REC[att][0] && vin <= REC[att][1], eN = naive(vin) - vin, eC = calib(vin) - vin;
    const enob = 12 - Math.log2(Math.max(sigLSB / Math.sqrt(N), 0.3) * Math.sqrt(12));
    kpi("#adc-kpis", [["اندازه LSB", lsb.toFixed(2) + " mV"], ["خطای analogRead", (isNaN(eN) ? "—" : (eN > 0 ? "+" : "") + eN.toFixed(0)) + " mV", Math.abs(eN) < 30 ? "ok" : "bad"],
      ["خطای میلی‌ولت کالیبره", isNaN(eC) ? "اشباع" : (eC > 0 ? "+" : "") + eC.toFixed(0) + " mV", inRec ? "ok" : "warn"], ["σ پس از میانگین", sd.toFixed(1) + " mV"], ["ENOB تقریبی", enob.toFixed(1) + " bit"], ["بازه توصیه‌شده؟", inRec ? "بله" : "خیر", inRec ? "ok" : "bad"]]);
  }
  $("#adc-att").addEventListener("change", up); ["#adc-vref-r", "#adc-vin-r", "#adc-n-r"].forEach((id) => $(id).addEventListener("input", up)); up();
}

/* ================= ۷. بودجه توان ================= */
function dashPower() {
  const pie = mk("#ch-power", {}), bar = mk("#ch-power-bar", {}); if (!pie) return;
  const SRC = { otg: { n: "گوشی OTG", Wh: 13.9, Imax: 500, solar: 0 }, bank: { n: "پاوربانک", Wh: 31.5, Imax: 2000, solar: 0 }, "18650": { n: "18650 + بوست", Wh: 9.4, Imax: 1000, solar: 0 },
    aa: { n: "۳× قلمی", Wh: 8.0, Imax: 800, solar: 0 }, solar: { n: "18650 + پنل", Wh: 9.4, Imax: 1000, solar: 7.0 } };
  const I = { esp: 50, wifi: 150, mq: 150, sens: 3 }, SLEEP = { deep: 0.01, devkit: 8, on: 50 };
  function up() {
    const src = SRC[$("#pw-src").value], nmq = +$("#pw-mq-r").value, T = +$("#pw-T-r").value * 60, w = +$("#pw-w-r").value, x = +$("#pw-wifi-r").value, sl = $("#pw-sleep").value;
    $("#pw-mq").textContent = fa(nmq); $("#pw-T").textContent = fa(T / 60); $("#pw-w").textContent = fa(w); $("#pw-wifi").textContent = fa(x);
    const m = 5, ta = Math.min(T, w + m + x), tsl = T - ta;
    const E = { "ESP32 فعال": 5 * I.esp * ta, "ارسال WiFi": 5 * I.wifi * Math.min(x, ta), "هیترهای MQ": 5 * I.mq * nmq * Math.min(w + m, ta), "MLX + DHT22": 5 * I.sens * ta, "خواب": 5 * SLEEP[sl] * tsl };
    const Pavg = Object.values(E).reduce((a, b) => a + b, 0) / T;   // mW
    const peak = I.esp + I.sens + I.mq * nmq + (x > 0 ? I.wifi : 0);
    const hours = (src.Wh * 1000) / Pavg, dayWh = (Pavg * 24) / 1000;
    pie.setOption({ tooltip: { trigger: "item", formatter: (p) => `${p.name}<br>${(p.value / T).toFixed(1)} mW میانگین (${p.percent}%)` }, legend: { bottom: 0, top: "auto" },
      series: [{ type: "pie", radius: ["42%", "72%"], center: ["50%", "45%"], itemStyle: { borderColor: "#0b1024", borderWidth: 3, borderRadius: 8 },
        label: { color: "#dbe3ff", formatter: "{b}\n{d}%" }, data: Object.entries(E).filter(([, v]) => v > 0).map(([k, v]) => ({ name: k, value: +v.toFixed(1) })) }] }, true);
    // نمایه جریان در یک دوره
    const step = Math.max(1, Math.round(T / 300)), prof = [];
    for (let t = 0; t <= T; t += step) { let i = t < ta ? I.esp + I.sens : SLEEP[sl]; if (t < Math.min(w + m, ta)) i += I.mq * nmq; if (t >= w + m && t < w + m + x) i += I.wifi; prof.push([t, i]); }
    bar.setOption({ tooltip: { trigger: "axis" }, legend: { show: false }, xAxis: { ...AX, type: "value", name: "زمان در یک دوره (s)", nameLocation: "middle", nameGap: 28, max: T },
      yAxis: { ...AX, name: "جریان در 5V (mA)" }, series: [{ type: "line", step: "end", symbol: "none", areaStyle: { opacity: 0.25 }, data: prof, lineStyle: { width: 2, color: "#f5b942" },
        markLine: { symbol: "none", lineStyle: { color: "#f87171", type: "dashed" }, label: { formatter: "سقف منبع", color: "#f87171" }, data: [{ yAxis: src.Imax }] } }] }, true);
    const sustain = src.solar > 0 ? (src.solar >= dayWh ? "پایدار با خورشید" : `کسری ${(dayWh - src.solar).toFixed(1)} Wh/روز`) : null;
    kpi("#pw-kpis", [["توان متوسط", Pavg.toFixed(0) + " mW"], ["جریان قله", peak + " mA", peak > src.Imax ? "bad" : peak > 0.8 * src.Imax ? "warn" : "ok"],
      ["عمر " + src.n, hours > 48 ? (hours / 24).toFixed(1) + " روز" : hours.toFixed(1) + " ساعت", hours > 24 ? "ok" : "warn"], ["مصرف روزانه", dayWh.toFixed(1) + " Wh"],
      ...(sustain ? [["تراز خورشیدی", sustain, src.solar >= dayWh ? "ok" : "warn"]] : []), ...(peak > src.Imax ? [["هشدار", "از سقف منبع بیشتر!", "bad"]] : [])]);
  }
  $("#pw-src").addEventListener("change", up); $("#pw-sleep").addEventListener("change", up); ["#pw-mq-r", "#pw-T-r", "#pw-w-r", "#pw-wifi-r"].forEach((id) => $(id).addEventListener("input", up)); up();
}

/* ================= ۸. تله‌متری ================= */
function dashTelemetry() {
  const c1 = mk("#ch-tm", {}), c2 = mk("#ch-tm2", {}); if (!c1) return;
  const rows = []; let simT = null, reader = null, port = null, heater = true, simMs = 0, heatAt = 0;
  const st = (t) => ($("#tm-status").textContent = t);
  function render() {
    const r = rows.slice(-240), x = r.map((d) => (d.ms / 1000).toFixed(0));
    c1.setOption({ grid: { right: 56 }, legend: { top: 0 }, tooltip: { trigger: "axis" }, xAxis: { ...AX, type: "category", data: x, name: "s" },
      yAxis: [{ ...AX, name: "°C", scale: true }, { ...AX, name: "%RH", scale: true, splitLine: { show: false } }],
      series: [{ name: "دمای گلبرگ (MLX)", type: "line", symbol: "none", data: r.map((d) => d.t_obj), lineStyle: { width: 2 } },
        { name: "دمای هوا (DHT22)", type: "line", symbol: "none", data: r.map((d) => d.t_air) },
        { name: "رطوبت", type: "line", yAxisIndex: 1, symbol: "none", data: r.map((d) => d.rh), lineStyle: { type: "dashed" } }] });
    c2.setOption({ legend: { top: 0 }, tooltip: { trigger: "axis" }, xAxis: { ...AX, type: "category", data: x }, yAxis: { ...AX, name: "Rs/R0", scale: true },
      series: ["mq135", "mq3", "mq137"].map((k, i) => ({ name: k.toUpperCase().replace("MQ", "MQ-"), type: "line", symbol: "none", data: r.map((d) => d[k + "_ratio"]), lineStyle: { color: PAL[i + 2] } })) });
    const d = rows[rows.length - 1]; if (!d) return;
    kpi("#tm-kpis", [["دمای گلبرگ", (d.t_obj ?? 0).toFixed(1) + "°C"], ["Δ گلبرگ − هوا", ((d.t_obj ?? 0) - (d.t_air ?? 0)).toFixed(1) + "°C"], ["رطوبت", (d.rh ?? 0).toFixed(0) + "%"],
      ["MQ-135 Rs/R0", (d.mq135_ratio ?? 0).toFixed(2), d.mq135_ratio < 0.8 ? "warn" : ""], ["پیش‌گرم", d.warmed ? "کامل" : "در حال گرم شدن", d.warmed ? "ok" : "warn"]]);
  }
  function push(d) { rows.push(d); if (rows.length > 3600) rows.shift(); render(); }
  function simTick() {
    simMs += 1000; const t = (simMs - heatAt) / 1000, warm = heater ? 1 + 2.5 * Math.exp(-t / 35) : 3.2;
    const voc = Math.sin(simMs / 23000) > 0.85 ? 0.55 : 1;
    push({ ms: simMs, t_obj: +(16.5 + Math.sin(simMs / 60000) * 1.2 + 0.08 * randn()).toFixed(2), t_amb_ir: 14.2, t_air: +(14 + Math.sin(simMs / 90000) + 0.05 * randn()).toFixed(1),
      rh: +(56 + 3 * Math.sin(simMs / 70000) + 0.3 * randn()).toFixed(1), mq135_ratio: +(warm * voc * (1 + 0.02 * randn())).toFixed(3), mq3_ratio: +(warm * (voc < 1 ? 0.7 : 1) * 1.05 * (1 + 0.02 * randn())).toFixed(3),
      mq137_ratio: +(warm * 0.95 * (1 + 0.02 * randn())).toFixed(3), heater, warmed: heater && t > 180 });
  }
  $("#tm-sim").addEventListener("click", (e) => {
    if (simT) { clearInterval(simT); simT = null; e.target.textContent = "▶ شبیه‌سازی"; st("شبیه‌سازی متوقف شد."); return; }
    heatAt = simMs; simT = setInterval(simTick, 200); e.target.textContent = "⏸ توقف"; st("شبیه‌سازی ۵ برابر سریع‌تر از زمان واقعی؛ پیش‌گرم ۳ دقیقه‌ای حدود ۳۶ ثانیه طول می‌کشد.");
  });
  $("#tm-heat").addEventListener("click", async (e) => {
    heater = !heater; heatAt = simMs; e.target.textContent = "🔥 هیتر: " + (heater ? "روشن" : "خاموش");
    if (port?.writable) { const w = port.writable.getWriter(); await w.write(new TextEncoder().encode(heater ? "H1\n" : "H0\n")); w.releaseLock(); }
  });
  $("#tm-serial").addEventListener("click", async () => {
    if (!("serial" in navigator)) { st("مرورگر شما Web Serial ندارد؛ از Chrome یا Edge دسکتاپ روی https یا localhost استفاده کنید."); return; }
    try {
      port = await navigator.serial.requestPort(); await port.open({ baudRate: 115200 });
      if (simT) { clearInterval(simT); simT = null; $("#tm-sim").textContent = "▶ شبیه‌سازی"; }
      st("متصل شد؛ در حال خواندن JSON…");
      const dec = new TextDecoderStream(); port.readable.pipeTo(dec.writable); reader = dec.readable.getReader();
      let buf = "";
      for (;;) { const { value, done } = await reader.read(); if (done) break; buf += value; let i;
        while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line.startsWith("{")) { try { const d = JSON.parse(line); if (d.ms !== undefined) push(d); else st("پیام برد: " + line); } catch {} } } }
    } catch (err) { st("اتصال برقرار نشد: " + err.message); }
  });
  $("#tm-csv").addEventListener("click", () => {
    if (!rows.length) return st("هنوز داده‌ای نیست.");
    const keys = Object.keys(rows[0]), csv = [keys.join(","), ...rows.map((r) => keys.map((k) => r[k]).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "saffron_kit_telemetry.csv"; a.click();
  });
  for (let i = 0; i < 40; i++) simTick(); render();
}

/* ================= ۹. ضریب زیبایی ================= */
function dashBeauty() {
  const ch = mk("#ch-sb", {}); if (!ch) return;
  function up() {
    const s = +$("#sb-s-r").value, c0 = +$("#sb-c0-r").value, cmax = +$("#sb-max-r").value;
    $("#sb-s").textContent = fa(s); $("#sb-c0").textContent = c0; $("#sb-max").textContent = fa(cmax);
    const N = s + 25, c = Array.from({ length: N + 1 }, (_, t) => { const z = Math.max(0, c0 + c0 * 0.6 * Math.sin(t * 1.7) * 0.5);
      return t < s ? Math.round(z) : Math.round(z + cmax / (1 + Math.exp(-(t - s - 8) / 2.2))); });
    let tm = 0; c.forEach((v, t) => { if (v > c[tm]) tm = t; });
    let B = 0, ta = 0, dmax = -1; const slope = tm ? (c[tm] - c[0]) / tm : 0;
    for (let t = 0; t <= tm; t++) { B += (slope * t + c[0] - c[t]) / Math.max(1, c[t]);
      const d = Math.abs((c[tm] - c[0]) * t - tm * c[t] + tm * c[0]) / Math.hypot(c[tm] - c[0], tm || 1); if (d > dmax && t < tm) { dmax = d; ta = t; } }
    ch.setOption({ tooltip: { trigger: "axis" }, legend: { top: 0 }, xAxis: { ...AX, type: "category", data: c.map((_, t) => t), name: "سال پس از انتشار" }, yAxis: { ...AX, name: "ارجاع سالانه" },
      series: [{ name: "ارجاع سالانه", type: "bar", data: c.map((v, t) => ({ value: v, itemStyle: { color: t === ta ? "#f87171" : t <= tm ? "#a78bfa" : "#3a4670" } })) },
        { name: "خط مرجع", type: "line", symbol: "none", lineStyle: { color: "#f5b942", type: "dashed", width: 2 }, data: c.map((_, t) => (t <= tm ? +(slope * t + c[0]).toFixed(1) : null)) }] }, true);
    kpi("#sb-kpis", [["ضریب زیبایی B", B.toFixed(0), B > 100 ? "ok" : ""], ["سال اوج t_m", fa(tm)], ["زمان بیداری t_a", fa(ta), "warn"], ["کل ارجاع‌ها", fa(c.reduce((a, b) => a + b, 0))]]);
  }
  ["#sb-s-r", "#sb-c0-r", "#sb-max-r"].forEach((id) => $(id).addEventListener("input", up)); up();
}

export function initDashboards() {
  if (!window.echarts) { console.warn("ECharts بارگذاری نشد"); return; }
  [dashTarget, dashUnc, dashSensors, dashMQ, dashFOV, dashADC, dashPower, dashTelemetry, dashBeauty].forEach((f) => { try { f(); } catch (e) { console.error(f.name, e); } });
}
