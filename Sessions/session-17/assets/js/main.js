/* main.js — اسکرول نرم، انیمیشن‌ها، ساخت بخش‌های داده‌محور و بارگذاری ماژول‌ها */
import { HISTORY, CAT, SENSORS, Q_LABEL, O_LABEL, DATASHEETS, ESP_FAMILY, BEAUTIES } from "./data.js";
import { initDashboards } from "./dashboards.js";
import { initPinout } from "./pinout.js";
import { initSchematic } from "./schematic.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- منو و ناوبری نقطه‌ای ---------- */
const secs = $$("section[data-t]");
$("#menu").innerHTML = secs.map((s, i) => `<a href="#${s.id}"><span>${fa(i)}</span>${s.dataset.t}</a>`).join("");
$("#dotnav").innerHTML = secs.map((s) => `<a href="#${s.id}" data-t="${s.dataset.t}"></a>`).join("");
$("#menu-btn").addEventListener("click", () => $("#menu").classList.toggle("open"));
$$("#menu a").forEach((a) => a.addEventListener("click", () => $("#menu").classList.remove("open")));

/* ---------- نقشه جلسه ---------- */
const AG = [["history", "🕰", "تاریخچه", "از اثر سیبک تا ESP32-P4"], ["slides", "🎞", "اسلایدها", "۱۳ اسلاید ارائه کلاس"],
  ["metrology", "🎯", "دقت و صحت 📊", "VIM، GUM، بودجه عدم قطعیت"], ["sensors", "🧪", "انواع سنسورها 📊", "۲۱ سنسور و ماژول رایج"],
  ["datasheets", "📑", "دیتاشیت‌ها 📊", "MQ، MLX، DHT22، ESP32"], ["esp32", "🔌", "تخصص ESP32 📊", "پین‌اوت، ADC، خانواده"],
  ["power", "🔋", "منبع تغذیه 📊", "LDO، بوست، عمر باتری"], ["schematic", "🗂", "شماتیک و KiCad", "۳۳ قطعه، ۱۹ شبکه"],
  ["kit3d", "🧊", "کاوشگر سه‌بعدی", "STL، نقاط و پایه‌های کلیک‌پذیر"], ["firmware", "📡", "فرم‌ور و تله‌متری 📊", "JSON و Web Serial"],
  ["beauties", "🌙", "زیبای خفته 📊", "مقاله‌هایی که دهه‌ها خوابیدند"], ["practice", "📝", "تمرین و تحویل", "شش تمرین گروهی"]];
$("#agenda").innerHTML = AG.map(([id, ic, t, d], i) => `<a class="glass tilt reveal fl" href="#${id}" style="--d:${8 + (i % 4)}s;--dl:-${i}s"><div class="n">${fa(String(i + 1).padStart(2, "0"))}</div><h3>${ic} ${t}</h3><p>${d}</p></a>`).join("");

/* ---------- تاریخچه ---------- */
$("#tl-legend").innerHTML = Object.values(CAT).map((c) => `<span style="--c:${c.c}">${c.label}</span>`).join("");
$("#tl-track").innerHTML = HISTORY.map((h) => `<div class="tl-item" style="--c:${CAT[h.cat].c}"><div class="yr">${h.y}</div><div class="pin"></div>
  <div class="glass"><div class="cat">${CAT[h.cat].label}</div><h3>${h.t}</h3><p>${h.d}</p></div></div>`).join("");

/* ---------- سنسورها ---------- */
const sg = $("#sensor-grid");
sg.innerHTML = SENSORS.map((s) => `<div class="glass tilt sensor-card ${s.inKit ? "accent-gold" : ""}" data-q="${s.q}" data-o="${s.o}" data-kit="${s.inKit ? 1 : 0}">
  <h3><span class="ico">${s.ico}</span>${s.n}</h3><p style="font-size:.84rem">${s.note}</p>
  <dl class="spec"><dt>دقت</dt><dd>${s.acc}</dd><dt>گستره</dt><dd>${s.rng}</dd><dt>تفکیک</dt><dd>${s.res}</dd><dt>تغذیه</dt><dd>${s.sup}</dd></dl>
  <div class="tags"><span>${Q_LABEL[s.q]}</span><span>${s.p}</span><span>${O_LABEL[s.o]}</span>${s.inKit ? "<span style='color:var(--gold)'>در کیت</span>" : ""}</div></div>`).join("");
const FILT = [["all", "همه"], ["kit", "در کیت"], ...Object.entries(Q_LABEL).map(([k, v]) => ["q:" + k, v]), ...Object.entries(O_LABEL).map(([k, v]) => ["o:" + k, "خروجی " + v])];
$("#s-filters").innerHTML = FILT.map(([k, v], i) => `<button class="tab ${i ? "" : "on"}" data-f="${k}">${v}</button>`).join("");
$$("#s-filters .tab").forEach((b) => b.addEventListener("click", () => {
  $$("#s-filters .tab").forEach((x) => x.classList.toggle("on", x === b));
  const f = b.dataset.f;
  $$(".sensor-card").forEach((c) => {
    const show = f === "all" || (f === "kit" && c.dataset.kit === "1") || (f.startsWith("q:") && c.dataset.q === f.slice(2)) || (f.startsWith("o:") && c.dataset.o === f.slice(2));
    c.classList.toggle("hide", !show);
  });
  window.ScrollTrigger?.refresh();
}));

/* ---------- دیتاشیت‌ها ---------- */
const dsKeys = Object.keys(DATASHEETS);
$("#ds-tabs").innerHTML = dsKeys.map((k, i) => `<button class="tab ${i ? "" : "on"}" data-k="${k}">${DATASHEETS[k].name.split("—")[0].split("(")[0].trim()}</button>`).join("");
function showDS(k) {
  const d = DATASHEETS[k];
  $("#ds-panel").innerHTML = `<div class="ds-panel"><div>
    <h3>📑 ${d.name}</h3><p>${d.intro}</p>
    <div class="tbl-wrap" style="margin-top:10px"><table class="t"><tr><th>پارامتر</th><th>مقدار (دیتاشیت)</th></tr>${d.rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table></div>
    <p style="margin-top:10px;font-size:.84rem">سازنده: ${d.maker} · <a href="${d.url}" target="_blank" rel="noopener">دیتاشیت رسمی ↗</a></p></div>
    <div><div class="ds-img"><img src="${d.img}" alt="${d.name}"></div>
    <h3 style="margin-top:14px">🪤 تله‌های این دیتاشیت</h3>${d.traps.map((t, i) => `<div class="trap"><span class="k">${fa(i + 1)}</span><span>${t}</span></div>`).join("")}</div></div>`;
  if (typeof fixBidi === "function") fixBidi($("#ds-panel"));
}
$$("#ds-tabs .tab").forEach((b) => b.addEventListener("click", () => { $$("#ds-tabs .tab").forEach((x) => x.classList.toggle("on", x === b)); showDS(b.dataset.k); window.ScrollTrigger?.refresh(); }));
showDS(dsKeys[0]);

/* ---------- خانواده ESP32 و زیبای خفته ---------- */
$("#esp-family").innerHTML = `<tr><th>تراشه</th><th>سال معرفی</th><th>هسته</th><th>WiFi</th><th>بلوتوث</th><th>ویژگی</th><th>کاربرد</th></tr>` +
  ESP_FAMILY.map((r, i) => `<tr${i === 0 ? ' style="background:rgba(245,185,66,.08)"' : ""}>${r.map((c, j) => `<td${j === 1 ? ' class="ltr"' : ""}>${c}</td>`).join("")}</tr>`).join("");
$("#beauty-list").innerHTML = BEAUTIES.map((b) => `<div class="glass tilt reveal beauty"><div class="yr">${b.y}<small>بیداری: ${fa(b.wake)}</small></div>
  <div><h3>${b.a}</h3><div class="cite">“${b.t}” — <i>${b.j}</i>${b.B !== "—" ? ` · B = ${b.B}` : ""}</div><div class="link-s">🔗 ${b.link}</div></div></div>`).join("");

/* ---------- فرم‌ور ---------- */
fetch("firmware/saffron_kit/saffron_kit.ino").then((r) => r.text()).then((t) => {
  const c = $("#fw-code"); c.textContent = t;
  if (window.hljs) window.hljs.highlightElement(c);
}).catch(() => ($("#fw-code").textContent = "فایل را با یک سرور محلی یا GitHub Pages باز کنید."));

/* ---------- KaTeX ---------- */
try { window.renderMathInElement?.(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\(", right: "\\)", display: false }], throwOnError: false }); } catch {}

/* ---------- اسلایدها (Swiper) ---------- */
let deck = null;
if (window.Swiper) {
  deck = new Swiper("#deck", { speed: 700, keyboard: { enabled: true }, grabCursor: true, effect: "creative",
    creativeEffect: { prev: { translate: ["-20%", 0, -1], opacity: 0 }, next: { translate: ["100%", 0, 0] } },
    pagination: { el: ".swiper-pagination", clickable: true }, navigation: { nextEl: ".swiper-button-next", prevEl: ".swiper-button-prev" } });
  $("#deck-fs").addEventListener("click", () => { const el = $("#deck"); (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.()); });
  $("#deck-auto").addEventListener("click", (e) => {
    if (deck.autoplay?.running) { deck.autoplay.stop(); e.target.textContent = "▶ پخش خودکار"; }
    else { deck.params.autoplay = { delay: 6000, disableOnInteraction: false }; deck.autoplay.start(); e.target.textContent = "⏸ توقف"; }
  });
}

/* ---------- افکت کج‌شدن کارت‌ها ---------- */
if (!reduce && matchMedia("(pointer:fine)").matches) {
  document.addEventListener("mousemove", (e) => {
    const c = e.target.closest?.(".tilt"); if (!c) return;
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    c.style.transform = `perspective(900px) rotateY(${x * 7}deg) rotateX(${-y * 7}deg) translateY(-3px)`;
  });
  document.addEventListener("mouseout", (e) => { const c = e.target.closest?.(".tilt"); if (c && !c.contains(e.relatedTarget)) c.style.transform = ""; });
}

/* ---------- پس‌زمینه: شبکه ذرات شبیه مسیرهای مدار ---------- */
(function bg() {
  const cv = $("#bg-canvas"), ctx = cv.getContext("2d");
  let W, H, P = [];
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight;
    P = Array.from({ length: Math.min(90, Math.floor((W * H) / 22000)) }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25, g: Math.random() < 0.18 })); };
  resize(); addEventListener("resize", resize);
  let mx = -999, my = -999; addEventListener("mousemove", (e) => { mx = e.clientX; my = e.clientY; });
  function frame() {
    ctx.clearRect(0, 0, W, H);
    for (const p of P) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1;
    }
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 140) { ctx.strokeStyle = `rgba(150,170,235,${0.12 * (1 - d / 140)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }   // مسیر L شکل مثل ترک PCB
    }
    for (const p of P) {
      const near = Math.hypot(p.x - mx, p.y - my) < 160;
      ctx.fillStyle = p.g ? `rgba(245,185,66,${near ? 0.95 : 0.6})` : `rgba(167,139,250,${near ? 0.9 : 0.45})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.g ? 2.2 : 1.5, 0, 7); ctx.fill();
    }
    if (!reduce) requestAnimationFrame(frame);
  }
  frame();
})();

/* ---------- جهت متن اعداد با واحد (مثل ±0.5°C) در متن فارسی ---------- */
function fixBidi(root = document.body) {
  const re = /([±≈~−]?\s?\d[\d.,]*\s?(?:°C|%RH|µA|mA|mV|mW|MHz|kHz|ppm|mg\/L|KB|MB|dB|kΩ|Ω|mm|cm|V|A|°|%)(?![A-Za-z]))/g;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) =>
    /[±°]|\d\s?(?:mA|mV|°C|%RH|ppm|µA|mW|MHz|V\b)/.test(n.nodeValue) && !n.parentElement.closest("code,pre,script,style,svg,.chart,.ltr,td.ltr,.cite,dd,.kpi,.v-info dd,.slide-big,[dir=ltr]") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach((n) => { const f = document.createElement("span"); f.innerHTML = n.nodeValue.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(re, '<span dir="ltr" style="unicode-bidi:isolate">$1</span>'); n.replaceWith(...f.childNodes); });
}
fixBidi();
window.__fixBidi = fixBidi;

/* ---------- اسکرول نرم + GSAP ---------- */
function initMotion() {
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger) { $$(".reveal").forEach((e) => (e.style.opacity = 1, e.style.transform = "none")); return; }
  gsap.registerPlugin(ScrollTrigger);
  if (window.Lenis && !reduce) {
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => { const t = $(a.getAttribute("href")); if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: -70 }); } }));
    window.__lenis = lenis;
  }
  // سربرگ قهرمان
  gsap.from(".basmala", { opacity: 0, y: -20, duration: 1.4, ease: "power3.out" });
  gsap.from(".huwa", { opacity: 0, y: 10, duration: 1.2, delay: 0.4 });
  gsap.from(".hero h1, .hero .lead, .hero .kicker, .hero .chips, .teacher-card", { opacity: 0, y: 30, duration: 1, stagger: 0.12, delay: 0.6, ease: "power3.out" });
  gsap.to(".hero .floaters", { yPercent: 25, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
  // ظاهر شدن تدریجی
  $$(".reveal").forEach((el) => gsap.to(el, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } }));
  // پارالاکس تصاویر
  $$("img[data-speed]").forEach((img) => { img.style.transform = "scale(1.18)";
    gsap.fromTo(img, { yPercent: -8 }, { yPercent: 8, ease: "none", scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true } }); });
  // تایم‌لاین افقی پین‌شده
  const track = $("#tl-track");
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  gsap.to(track, { x: () => dist(), ease: "none", scrollTrigger: { trigger: "#tl-wrap", start: "center center", end: () => "+=" + dist(), pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1 } });
  // پیشرفت و ناوبری
  ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => ($("#progress").style.width = s.progress * 100 + "%") });
  secs.forEach((s, i) => ScrollTrigger.create({ trigger: s, start: "top 50%", end: "bottom 50%", onToggle: (st) => st.isActive && $$("#dotnav a").forEach((a, j) => a.classList.toggle("on", j === i)) }));
  addEventListener("load", () => ScrollTrigger.refresh());
}

initMotion();
initDashboards();
initPinout();
initSchematic();

/* ---------- نمایشگر سه‌بعدی: بارگذاری تنبل ---------- */
let loaded3d = false;
new IntersectionObserver((ents, obs) => {
  if (ents.some((e) => e.isIntersecting) && !loaded3d) {
    loaded3d = true; obs.disconnect();
    import("./kit3d.js").then((m) => m.initKit3D()).catch((e) => { console.error(e); $("#v-status").textContent = "خطا در بارگذاری Three.js"; });
  }
}, { rootMargin: "600px" }).observe($("#viewer"));
