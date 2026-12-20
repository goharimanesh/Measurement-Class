/* schematic.js — شماتیک تعاملی (همان مدار فایل KiCad) با بزرگ‌نمایی، جابه‌جایی و برجسته‌سازی شبکه */
import { circuitReady } from "./pinout.js";

const NS = "http://www.w3.org/2000/svg", G = 2.54;
const PWR = new Set(["+5V", "+3V3", "GND"]);
const NETC = { "+5V": "#f87171", "+3V3": "#fb923c", GND: "#94a3b8", HEAT_5V: "#f472b6" };

export async function initSchematic() {
  const svg = document.querySelector("#sch-svg"); if (!svg) return;
  const d = await circuitReady; if (!d) return;
  const info = document.querySelector("#sch-info");
  const el = (t, a = {}, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const txt = (s, a, p) => { const e = el("text", { "font-family": "Vazirmatn, sans-serif", ...a }, p); e.textContent = s; return e; };
  let vb = { x: 0, y: 25, w: 380, h: 250 };
  const setVB = () => svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  setVB();
  // شبکه پس‌زمینه
  const defs = el("defs"); const pat = el("pattern", { id: "schgrid", width: 5.08, height: 5.08, patternUnits: "userSpaceOnUse" }, defs);
  el("circle", { cx: 0.2, cy: 0.2, r: 0.18, fill: "rgba(150,170,235,.25)" }, pat);
  el("rect", { x: -50, y: -50, width: 520, height: 400, fill: "url(#schgrid)" });
  d.blocks.forEach((b) => { el("rect", { x: b.x1, y: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1, fill: "rgba(124,58,237,.05)", stroke: "rgba(167,139,250,.5)", "stroke-dasharray": "2 1.2", "stroke-width": 0.35, rx: 2 });
    txt(b.t, { x: b.x1 + 1.5, y: b.y1 + 3.6, "font-size": 2.4, fill: "#c4b5fd", "font-weight": 700 }); });

  const pinEls = {}, compEls = {};
  const showNet = (net) => {
    Object.values(pinEls).flat().forEach((p) => p.g.classList.toggle("sel", p.net === net && !!net));
    document.querySelectorAll(".sch-netlabel").forEach((l) => l.classList.toggle("net-hi", l.dataset.net === net));
    document.querySelectorAll("#sch-nets button").forEach((b) => b.classList.toggle("on", b.dataset.net === net));
  };
  const netInfo = (net) => { const n = d.nets[net]; return n ? `<div class="callout teal"><b style="direction:ltr;display:inline-block">${net}</b> — ${n.desc}<br><small>اتصال‌ها: ${n.pins.map((x) => x.join(".")).join("، ")}</small></div>` : ""; };

  d.components.forEach((c) => {
    const g = el("g", { class: "sch-comp" }); compEls[c.ref] = g;
    const two = c.kind === "two";
    const n = Math.max(...["left", "right"].map((s) => c.pins.filter((p) => p.side === s).length), 1);
    const h = two ? 5.08 : n * G + G, w = two ? 2.03 : c.w;
    el("rect", { class: "body", x: c.x - w / 2, y: c.y - h / 2, width: w, height: h, rx: two ? 0.4 : 0.8, fill: two ? "#1a2448" : "rgba(30,41,80,.9)", stroke: "#8ea2e0", "stroke-width": 0.3 }, g);
    txt(c.ref, { x: two ? c.x + 2 : c.x, y: two ? c.y - 0.6 : c.y - h / 2 - 1.2, "font-size": two ? 1.9 : 2.3, fill: "#f5b942", "font-weight": 700, "text-anchor": two ? "start" : "middle" }, g);
    txt(c.value, { x: two ? c.x + 2 : c.x, y: two ? c.y + 1.9 : c.y + h / 2 + 2.4, "font-size": 1.7, fill: "#9aa8cc", "text-anchor": two ? "start" : "middle" }, g);
    pinEls[c.ref] = [];
    c.pins.forEach((p) => {
      const ex = c.x + p.x, ey = c.y - p.y, pg = el("g", { class: "sch-pin" }, g);
      const ix = p.side === "left" ? ex + G : p.side === "right" ? ex - G : ex, iy = p.side === "top" ? ey + 1.27 : p.side === "bottom" ? ey - 1.27 : ey;
      const col = NETC[p.net] || (p.net ? "#2dd4bf" : "#4b5563");
      el("line", { x1: ix, y1: iy, x2: ex, y2: ey, stroke: "#8ea2e0", "stroke-width": 0.25 }, pg);
      el("circle", { cx: ex, cy: ey, r: 0.55, fill: p.net ? col : "transparent", stroke: p.net ? "none" : "#6b7280", "stroke-width": 0.2 }, pg);
      if (!two && p.label) txt(p.label, { x: p.side === "left" ? ix + 0.8 : ix - 0.8, y: iy + 0.6, "font-size": 1.6, fill: "#dbe3ff", "text-anchor": p.side === "left" ? "start" : "end" }, pg);
      if (p.net) {   // سیم کوتاه + برچسب شبکه (مثل KiCad)
        const dx = { left: -G, right: G, top: 0, bottom: 0 }[p.side], dy = { left: 0, right: 0, top: -G, bottom: G }[p.side];
        el("line", { x1: ex, y1: ey, x2: ex + dx, y2: ey + dy, stroke: col, "stroke-width": 0.3 }, pg);
        const lab = txt(p.net, { class: "sch-netlabel", "data-net": p.net, x: ex + dx + (p.side === "left" ? -0.5 : p.side === "right" ? 0.5 : 0.6), y: ey + dy + (p.side === "top" ? -0.6 : p.side === "bottom" ? 2 : 0.6),
          "font-size": PWR.has(p.net) ? 1.7 : 1.5, fill: col, "font-weight": PWR.has(p.net) ? 700 : 500, "text-anchor": p.side === "left" ? "end" : "start", "font-family": "monospace" }, pg);
        lab.dataset.net = p.net;
      } else if (c.kind !== "two") el("path", { d: `M${ex - 0.8} ${ey - 0.8} L${ex + 0.8} ${ey + 0.8} M${ex + 0.8} ${ey - 0.8} L${ex - 0.8} ${ey + 0.8}`, stroke: "#6b7280", "stroke-width": 0.25 }, pg);
      el("circle", { cx: ex, cy: ey, r: 1.6, fill: "transparent" }, pg);   // ناحیه کلیک
      pinEls[c.ref].push({ g: pg, net: p.net });
      pg.addEventListener("click", (e) => { e.stopPropagation(); selectComp(null); showNet(p.net);
        info.innerHTML = `<h4>${c.ref} · پایه ${p.num} ${p.label && p.label !== "~" ? `(${p.label})` : ""}</h4><div class="meta">${c.value}</div>
          <p>${p.desc || (two ? "پایه قطعه دوسر." : "")}</p>${p.net ? netInfo(p.net) : "<p style='color:var(--muted)'>بدون اتصال (NC).</p>"}${netButtons()}`; bindNetButtons(); });
    });
    g.addEventListener("click", () => { selectComp(c.ref); showNet(null);
      info.innerHTML = `<h4>${c.ref} — ${c.value}</h4><div class="meta">${c.sym} · ${c.fp}</div><p>${c.desc}</p>
        <div class="tbl-wrap" style="margin-top:8px"><table class="t" style="min-width:0"><tr><th>پایه</th><th>شبکه</th></tr>${c.pins.map((p) => `<tr><td>${p.num} ${p.label && p.label !== "~" ? p.label : ""}</td><td class="ltr">${p.net || "NC"}</td></tr>`).join("")}</table></div>${netButtons()}`; bindNetButtons(); });
  });
  function selectComp(ref) { Object.entries(compEls).forEach(([r, g]) => g.classList.toggle("sel", r === ref)); }
  function netButtons() { return `<div class="netlist">${Object.keys(d.nets).sort().map((n) => `<button data-net="${n}">${n}</button>`).join("")}</div>`; }
  function bindNetButtons() { info.querySelectorAll(".netlist button").forEach((b) => b.addEventListener("click", () => { selectComp(null); showNet(b.dataset.net);
    info.querySelector("h4").textContent = "شبکه " + b.dataset.net; const p = info.querySelector("p"); if (p) p.innerHTML = netInfo(b.dataset.net); })); }
  document.querySelector("#sch-nets").innerHTML = Object.keys(d.nets).sort().map((n) => `<button data-net="${n}">${n}</button>`).join("");
  document.querySelectorAll("#sch-nets button").forEach((b) => b.addEventListener("click", () => { selectComp(null); showNet(b.dataset.net); }));

  // بزرگ‌نمایی و جابه‌جایی
  const stage = document.querySelector("#sch-stage");
  const zoom = (f, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) => { const nw = Math.min(460, Math.max(40, vb.w * f)), nh = (nw * vb.h) / vb.w;
    vb = { x: cx - ((cx - vb.x) * nw) / vb.w, y: cy - ((cy - vb.y) * nh) / vb.h, w: nw, h: nh }; setVB(); };
  stage.addEventListener("wheel", (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(), s = Math.max(vb.w / r.width, vb.h / r.height);
    const cx = vb.x + (e.clientX - r.left - (r.width - vb.w / s) / 2) * s, cy = vb.y + (e.clientY - r.top - (r.height - vb.h / s) / 2) * s; zoom(e.deltaY > 0 ? 1.15 : 0.87, cx, cy); }, { passive: false });
  let drag = null;
  stage.addEventListener("pointerdown", (e) => { if (e.target.closest(".sch-pin,.sch-comp,button")) return; drag = { x: e.clientX, y: e.clientY, vb: { ...vb } }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => { if (!drag) return; const r = svg.getBoundingClientRect(), s = Math.max(vb.w / r.width, vb.h / r.height);
    vb.x = drag.vb.x - (e.clientX - drag.x) * s; vb.y = drag.vb.y - (e.clientY - drag.y) * s; setVB(); });
  stage.addEventListener("pointerup", () => (drag = null));
  document.querySelector("#sch-in").addEventListener("click", () => zoom(0.75));
  document.querySelector("#sch-out").addEventListener("click", () => zoom(1.33));
  document.querySelector("#sch-fit").addEventListener("click", () => { vb = { x: 0, y: 25, w: 380, h: 250 }; setVB(); });
  window.__lenis && stage.setAttribute("data-lenis-prevent", "");
  stage.setAttribute("data-lenis-prevent", "");
}
