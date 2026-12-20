/* pinout.js — پین‌اوت تعاملی ESP32 DevKit V1 (۳۰ پایه) از circuit.json */
const CAT = {
  used: { c: "#f5b942", l: "استفاده‌شده در کیت" }, strap: { c: "#f87171", l: "Strapping (حساس در بوت)" }, adc1: { c: "#2dd4bf", l: "ADC1 (سازگار با WiFi)" },
  adc2: { c: "#60a5fa", l: "ADC2 (ناسازگار با WiFi)" }, uart: { c: "#a78bfa", l: "UART" }, pwr: { c: "#94a3b8", l: "تغذیه/زمین" }, ctrl: { c: "#fb923c", l: "کنترل" }, gpio: { c: "#e2e8f0", l: "GPIO عمومی" },
};
export let CIRCUIT = null;
export const circuitReady = fetch("assets/data/circuit.json").then((r) => r.json()).then((d) => (CIRCUIT = d)).catch(() => null);

export async function initPinout() {
  const svg = document.querySelector("#pinout-svg"); if (!svg) return;
  const d = await circuitReady; if (!d) { svg.outerHTML = "<p>برای پین‌اوت، صفحه را با سرور محلی یا GitHub Pages باز کنید.</p>"; return; }
  const U1 = d.components.find((c) => c.ref === "U1");
  const NS = "http://www.w3.org/2000/svg";
  const el = (t, a = {}, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  // برد
  el("rect", { x: 150, y: 20, width: 220, height: 580, rx: 14, fill: "#0d1428", stroke: "#2b3a6b", "stroke-width": 2 });
  el("rect", { x: 180, y: 30, width: 160, height: 60, rx: 4, fill: "#13306a", stroke: "#3a5bb0" });               // آنتن
  el("path", { d: "M195 45 h40 v20 h-30 v15 h40 v-35 h40 v35 h40", fill: "none", stroke: "#f5b942", "stroke-width": 3 });
  el("rect", { x: 180, y: 90, width: 160, height: 190, rx: 6, fill: "url(#shield)", stroke: "#9aa8cc" });         // شیلد
  const defs = el("defs"); const g = el("linearGradient", { id: "shield", x1: 0, x2: 1, y1: 0, y2: 1 }, defs);
  el("stop", { offset: 0, "stop-color": "#d6dbe6" }, g); el("stop", { offset: 1, "stop-color": "#8c95a8" }, g);
  const t = el("text", { x: 260, y: 175, "text-anchor": "middle", fill: "#1a2238", "font-size": 18, "font-weight": 800, "font-family": "Vazirmatn" }); t.textContent = "ESP32-WROOM-32";
  const t2 = el("text", { x: 260, y: 200, "text-anchor": "middle", fill: "#2a3350", "font-size": 12, "font-family": "Vazirmatn" }); t2.textContent = "240MHz · 4MB · WiFi + BT";
  el("rect", { x: 235, y: 410, width: 50, height: 50, rx: 4, fill: "#111827", stroke: "#374151" });               // CP2102
  const t3 = el("text", { x: 260, y: 440, "text-anchor": "middle", fill: "#9aa8cc", "font-size": 10, "font-family": "Vazirmatn" }); t3.textContent = "USB-UART";
  el("rect", { x: 232, y: 560, width: 56, height: 40, rx: 4, fill: "#c0c6d4", stroke: "#8c95a8" });               // USB
  [["EN", 190], ["BOOT", 330]].forEach(([n, x]) => { el("rect", { x: x - 14, y: 520, width: 28, height: 22, rx: 3, fill: "#1f2937", stroke: "#4b5563" }); el("circle", { cx: x, cy: 531, r: 7, fill: "#374151" });
    const tx = el("text", { x, y: 555, "text-anchor": "middle", fill: "#9aa8cc", "font-size": 10 }); tx.textContent = n; });
  // پایه‌ها
  const info = document.querySelector("#pin-info");
  const groups = [];
  U1.pins.forEach((p) => {
    const left = p.num <= 15, k = left ? p.num - 1 : p.num - 16, y = 105 + k * 32, x = left ? 160 : 360;
    const cat = CAT[p.cat] || CAT.gpio, gEl = el("g", { class: "pin-g" });
    el("rect", { class: "pad", x: x - 9, y: y - 9, width: 18, height: 18, rx: 4, fill: cat.c, stroke: "#0b1024", "stroke-width": 1.5 }, gEl);
    el("circle", { cx: x, cy: y, r: 4, fill: "#0b1024" }, gEl);
    const lx = left ? 138 : 382, lab = el("text", { x: lx, y: y + 5, "text-anchor": left ? "end" : "start", fill: p.cat === "used" ? "#f5b942" : "#dbe3ff", "font-size": 13, "font-weight": p.cat === "used" ? 800 : 500, "font-family": "Vazirmatn" }, gEl);
    lab.textContent = p.name;
    if (p.net) { const nl = el("text", { x: left ? 12 : 508, y: y + 5, "text-anchor": left ? "start" : "end", fill: "#2dd4bf", "font-size": 10, "font-family": "monospace" }, gEl); nl.textContent = p.net; }
    el("rect", { x: left ? 0 : 370, y: y - 15, width: 150, height: 30, fill: "transparent" }, gEl);   // ناحیه کلیک
    gEl.addEventListener("click", () => {
      groups.forEach((q) => q.classList.remove("sel")); gEl.classList.add("sel");
      const net = p.net ? d.nets[p.net] : null;
      info.innerHTML = `<span class="chip" style="border-color:${cat.c};color:${cat.c}">${cat.l}</span>
        <div class="pname">${p.name}</div><div style="color:var(--muted);font-size:.85rem">پایه فیزیکی ${p.num} از ۳۰ · ${left ? "ردیف چپ" : "ردیف راست"}</div>
        <p style="margin-top:10px">${p.desc}</p>
        ${net ? `<div class="callout teal"><b>شبکه در کیت:</b> <code>${p.net}</code><br>${net.desc}<br><small>وصل به: ${net.pins.map((x) => x.join(".")).join("، ")}</small></div>` : `<p style="color:var(--muted)">در این کیت به جایی وصل نیست (آزاد برای توسعه).</p>`}`;
    });
    groups.push(gEl);
  });
  document.querySelector("#pin-legend").innerHTML = Object.values(CAT).map((c) => `<span style="--c:${c.c}">${c.l}</span>`).join("");
  groups[3].dispatchEvent(new Event("click"));
}
