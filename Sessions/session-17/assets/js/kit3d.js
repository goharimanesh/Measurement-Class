/* kit3d.js — کاوشگر سه‌بعدی کیت میدانی زعفران (Three.js)
 * بدنه و درب از STL بارگذاری می‌شوند؛ PCB، ESP32 DevKit و ماژول‌ها با همان مختصات جعبه (میلی‌متر) ساخته می‌شوند.
 * نقاط شماره‌دار (hotspot) و همه پایه‌ها قابل کلیک‌اند. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { circuitReady } from "./pinout.js";

const $ = (s) => document.querySelector(s);

export async function initKit3D() {
  const box = $("#viewer"), status = $("#v-status"), info = $("#v-info"), tip = $("#v-tip");
  const circuit = await circuitReady;
  const comp = (ref) => circuit?.components.find((c) => c.ref === ref);

  /* ---------- صحنه ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  box.prepend(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.domElement.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:2;direction:ltr";
  box.appendChild(labels.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 3000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxDistance = 900; controls.minDistance = 30; controls.autoRotateSpeed = 0.8;
  scene.add(new THREE.HemisphereLight(0xdfe7ff, 0x1a1030, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(120, 260, 160); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150 }); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xa78bfa, 0.8); rim.position.set(-200, 80, -160); scene.add(rim);

  // همه‌چیز در مختصات CAD (Z بالا) — گروه ریشه آن را به Y-بالای Three می‌چرخاند
  const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; root.position.set(-60, 0, 40); scene.add(root);
  const grid = new THREE.GridHelper(400, 40, 0x3a4670, 0x1c2547); grid.position.y = -0.05; scene.add(grid);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(220, 64), new THREE.ShadowMaterial({ opacity: 0.35 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
  const MAT = { pcb: M(0x0e5a35, { roughness: 0.45 }), devkit: M(0x111827, { roughness: 0.4 }), shield: M(0xc9ced8, { metalness: 0.85, roughness: 0.3 }), gold: M(0xf5b942, { metalness: 0.9, roughness: 0.25 }),
    black: M(0x151515), blue: M(0x1d4ed8, { roughness: 0.45 }), mesh: M(0xb8bec8, { metalness: 0.8, roughness: 0.45 }), bakelite: M(0x6b3a1f), white: M(0xf1f1ee, { roughness: 0.7 }),
    mlxpcb: M(0xf3f0e6), can: M(0xd7dbe2, { metalness: 0.9, roughness: 0.2 }), lens: M(0x111111, { metalness: 0.2, roughness: 0.05 }), smd: M(0x222222), res: M(0x1e293b), tant: M(0xeab308),
    usb: M(0xbfc5d0, { metalness: 0.9, roughness: 0.3 }), led: M(0xff3b3b, { emissive: 0xff2020, emissiveIntensity: 0.8 }) };
  const boxM = (sx, sy, sz, x, y, z, mat, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x + sx / 2, y + sy / 2, z + sz / 2); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const cyl = (r, h, x, y, z, mat, parent, axis = "z", seg = 40) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
    if (axis === "z") { m.rotation.x = Math.PI / 2; m.position.set(x, y, z + h / 2); } else { m.rotation.z = Math.PI / 2; m.position.set(x + h / 2, y, z); } m.castShadow = true; parent.add(m); return m; };

  const parts = {};          // نام بخش → گروه
  const pickables = [];      // پایه‌های قابل کلیک
  const mkGroup = (name) => { const g = new THREE.Group(); g.name = name; root.add(g); parts[name] = g; g.userData.base = 0; return g; };

  /* ---------- PCB حامل ---------- */
  const gPCB = mkGroup("pcb");
  const sh = new THREE.Shape(), n = 5; // بریدگی گوشه‌ها برای پایه‌های پیچ
  sh.moveTo(5 + n, 5); sh.lineTo(115 - n, 5); sh.lineTo(115 - n, 5 + n); sh.lineTo(115, 5 + n); sh.lineTo(115, 75 - n); sh.lineTo(115 - n, 75 - n); sh.lineTo(115 - n, 75);
  sh.lineTo(5 + n, 75); sh.lineTo(5 + n, 75 - n); sh.lineTo(5, 75 - n); sh.lineTo(5, 5 + n); sh.lineTo(5 + n, 5 + n); sh.lineTo(5 + n, 5);
  [[12, 12], [108, 12], [12, 68], [108, 68]].forEach(([x, y]) => { const h = new THREE.Path(); h.absarc(x, y, 1.6, 0, Math.PI * 2, true); sh.holes.push(h); });
  const pcb = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false }), MAT.pcb); pcb.position.z = 7.4; pcb.castShadow = pcb.receiveShadow = true; gPCB.add(pcb);
  // ترک‌های تزئینی
  const trace = new THREE.LineBasicMaterial({ color: 0xd4a537, transparent: true, opacity: 0.55 });
  [[[30, 25], [83, 12]], [[44, 25], [86.5, 22]], [[68, 25], [90, 32]], [[86.5, 12], [86.5, 44.8]], [[100, 50], [49, 44.8]], [[14, 20], [30, 36]], [[111, 25], [62, 44.8]]].forEach(([a, b]) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], 9.02), new THREE.Vector3(b[0], a[1], 9.02), new THREE.Vector3(b[0], b[1], 9.02)]); gPCB.add(new THREE.Line(g, trace)); });
  // قطعات SMD (با کلیک)
  const smd = (ref, x, y, w, h, t, mat) => { const m = boxM(w, h, t, x - w / 2, y - h / 2, 9.0, mat, gPCB); m.userData = { kind: "comp", ref }; pickables.push(m); return m; };
  [["R4", 83, 12], ["R5", 86.5, 12], ["C4", 90, 12], ["R6", 83, 22], ["R7", 86.5, 22], ["C5", 90, 22], ["R8", 83, 32], ["R9", 86.5, 32], ["C6", 90, 32]].forEach(([r, x, y]) => smd(r, x, y, 2.0, 1.25, 0.6, r[0] === "C" ? MAT.bakelite : MAT.res));
  smd("Q1", 99, 14, 2.9, 1.6, 1.1, MAT.smd); smd("Q2", 99, 20, 2.9, 1.6, 1.1, MAT.smd); smd("R1", 103, 14, 2.0, 1.25, 0.6, MAT.res); smd("R2", 103, 20, 2.0, 1.25, 0.6, MAT.res);
  smd("R3", 103, 26, 2.0, 1.25, 0.6, MAT.res); smd("C3", 99, 30, 3.5, 2.8, 1.9, MAT.tant);
  smd("F1", 18, 32, 3.2, 1.6, 0.8, MAT.smd); smd("D1", 23, 32, 4.3, 3.6, 2.2, MAT.smd); smd("C1", 18, 37, 3.5, 2.8, 1.9, MAT.tant); smd("C2", 23, 37.5, 2.0, 1.25, 0.6, MAT.bakelite);
  smd("R13", 14, 28, 2.0, 1.25, 0.6, MAT.res); smd("R14", 17, 28, 2.0, 1.25, 0.6, MAT.res); smd("C7", 66, 46, 2.0, 1.25, 0.6, MAT.bakelite); smd("C8", 66, 49, 2.0, 1.25, 0.6, MAT.bakelite);
  smd("R10", 104, 36, 2.0, 1.25, 0.6, MAT.res); smd("R11", 104, 39, 2.0, 1.25, 0.6, MAT.res); smd("R12", 89, 47, 2.0, 1.25, 0.6, MAT.res);
  // USB-C ورودی
  const usbc = boxM(7.5, 9, 3.2, 5, 15.5, 9.0, MAT.usb, gPCB); usbc.userData = { kind: "comp", ref: "J1" }; pickables.push(usbc);

  /* ---------- ESP32 DevKit روی هدرهای مادگی ---------- */
  const gESP = mkGroup("esp32");
  const rowY = { L: 67.68, R: 44.82 }, xPin = (k) => 49.56 - k * 2.54;
  [rowY.L, rowY.R].forEach((y) => boxM(38.6, 2.5, 8.5, 12.7, y - 1.25, 9.0, MAT.black, gPCB));   // هدر مادگی روی PCB
  boxM(51, 28.5, 1.6, 10, 42, 17.5, MAT.devkit, gESP);
  boxM(17, 18, 3.1, 36, 47.25, 19.1, MAT.shield, gESP);                       // شیلد فلزی
  boxM(8, 18, 0.9, 53, 47.25, 19.1, M(0x0b3d91), gESP);                       // آنتن PCB
  const ant = new THREE.Line(new THREE.BufferGeometry().setFromPoints([[54, 49], [54, 63], [56, 63], [56, 51], [58, 51], [58, 63], [60, 63], [60, 49]].map(([x, y]) => new THREE.Vector3(x, y, 20.05))), new THREE.LineBasicMaterial({ color: 0xf5b942 })); gESP.add(ant);
  boxM(5.5, 7.5, 2.8, 10, 52.5, 19.1, MAT.usb, gESP);                          // میکرو USB
  boxM(5, 5, 1.2, 20, 53.5, 19.1, MAT.smd, gESP);                              // CP2102
  boxM(6, 3.5, 1.6, 27, 49, 19.1, MAT.smd, gESP);                              // AMS1117
  [[16, 46], [16, 64]].forEach(([x, y]) => { boxM(3.5, 3.5, 1.5, x, y, 19.1, MAT.smd, gESP); cyl(1, 0.6, x + 1.75, y + 1.75, 20.6, M(0x444444), gESP); });
  boxM(1.2, 0.8, 0.5, 33, 45, 19.1, MAT.led, gESP);
  const pinMat = MAT.gold.clone();
  const esp = comp("U1");
  esp?.pins.forEach((p) => {
    const left = p.num <= 15, k = left ? p.num - 1 : p.num - 16, x = xPin(k), y = left ? rowY.L : rowY.R;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 11), pinMat.clone()); m.position.set(x, y, 9.5 + 5.5); m.castShadow = true; gESP.add(m);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.3, 16), m.material); pad.rotation.x = Math.PI / 2; pad.position.set(x, y, 19.25); gESP.add(pad);
    m.userData = pad.userData = { kind: "pin", ref: "U1", pin: p, mat: m.material }; pickables.push(m, pad);
    const lab = document.createElement("div"); lab.textContent = p.name.split(" ")[0]; lab.style.cssText = `font:600 9px Vazirmatn;color:${p.cat === "used" ? "#f5b942" : "#cfd8f5"};background:rgba(8,12,28,.7);padding:0 4px;border-radius:4px;white-space:nowrap`;
    const o = new CSS2DObject(lab); o.position.set(x, y + (left ? 3.2 : -3.2), 20.5); o.visible = false; o.userData.pinLabel = true; o.userData.used = !!p.net; gESP.add(o);
  });

  /* ---------- ماژول‌های MQ ---------- */
  const mqRefs = [["M1", 20, "MQ-135"], ["M2", 44, "MQ-3"], ["M3", 68, "MQ-137"]];
  mqRefs.forEach(([ref, cx, name]) => {
    const g = mkGroup(ref);
    boxM(22, 32, 1.6, cx - 11, 8, 11.5, MAT.blue, g);
    cyl(10, 3, cx, 26, 13.1, MAT.bakelite, g);
    const can = cyl(9, 12, cx, 26, 16.1, MAT.mesh, g); can.userData = { kind: "comp", ref }; pickables.push(can);
    cyl(9.2, 0.6, cx, 26, 27.6, MAT.shield, g);
    boxM(6, 6, 4.5, cx + 3, 11, 13.1, M(0x2563eb), g); cyl(1.6, 0.8, cx + 6, 14, 17.6, M(0xdddddd), g);   // پتانسیومتر
    boxM(1.2, 0.8, 0.5, cx - 8, 12, 13.1, MAT.led, g); boxM(3.9, 4.9, 1.5, cx - 6, 14, 13.1, MAT.smd, g);   // LM393
    const mq = comp(ref);
    mq?.pins.forEach((p, i) => {
      const x = cx - 3.81 + i * 2.54, m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 4.5), pinMat.clone()); m.position.set(x, 9.5, 9.0 + 2.25); g.add(m);
      const hd = boxM(2.4, 2.4, 2.5, x - 1.2, 8.3, 9.0, MAT.black, gPCB); hd.userData = m.userData = { kind: "pin", ref, pin: p, mat: m.material }; pickables.push(m, hd);
      const lab = document.createElement("div"); lab.textContent = p.label; lab.style.cssText = "font:600 9px Vazirmatn;color:#2dd4bf;background:rgba(8,12,28,.7);padding:0 4px;border-radius:4px";
      const o = new CSS2DObject(lab); o.position.set(x, 6.3, 10); o.visible = false; o.userData.pinLabel = true; o.userData.used = !!p.net; g.add(o);
    });
    const tag = document.createElement("div"); tag.textContent = name; tag.style.cssText = "font:700 11px Vazirmatn;color:#fff;background:rgba(29,78,216,.85);padding:1px 7px;border-radius:6px";
    const t = new CSS2DObject(tag); t.position.set(cx, 26, 31); g.add(t);
  });

  /* ---------- MLX90614 (GY-906) عمودی رو به پنجره ---------- */
  const gMLX = mkGroup("M4");
  boxM(1.6, 11.5, 17, 108, 20, 12, MAT.mlxpcb, gMLX);
  const mlxCan = cyl(4.6, 4.2, 109.6, 25.75, 20.5, MAT.can, gMLX, "x"); mlxCan.userData = { kind: "comp", ref: "M4" }; pickables.push(mlxCan);
  cyl(2.2, 0.5, 113.8, 25.75, 20.5, MAT.lens, gMLX, "x");
  boxM(1.2, 4, 3, 106.8, 21.7, 22, MAT.smd, gMLX);
  comp("M4")?.pins.forEach((p, i) => {
    const y = 22 + i * 2.54, m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 3.2), pinMat.clone()); m.position.set(108.8, y, 10.6); gMLX.add(m);
    m.userData = { kind: "pin", ref: "M4", pin: p, mat: m.material }; pickables.push(m);
    const lab = document.createElement("div"); lab.textContent = p.label; lab.style.cssText = "font:600 9px Vazirmatn;color:#2dd4bf;background:rgba(8,12,28,.7);padding:0 4px;border-radius:4px";
    const o = new CSS2DObject(lab); o.position.set(104.5, y, 10.6); o.visible = false; o.userData.pinLabel = true; o.userData.used = !!p.net; gMLX.add(o);
  });

  /* ---------- DHT22 ---------- */
  const gDHT = mkGroup("M5");
  const dht = boxM(15.1, 25, 7.7, 92, 46, 9.0, MAT.white, gDHT); dht.userData = { kind: "comp", ref: "M5" }; pickables.push(dht);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) boxM(1.6, 1.6, 0.3, 93.6 + i * 2.6, 52 + j * 2.4, 16.65, M(0xbcbcb6), gDHT);
  comp("M5")?.pins.forEach((p, i) => {
    const x = 95.7 + i * 2.54, m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, 0.8), pinMat.clone()); m.position.set(x, 45, 9.6); gDHT.add(m);
    m.userData = { kind: "pin", ref: "M5", pin: p, mat: m.material }; pickables.push(m);
    const lab = document.createElement("div"); lab.textContent = p.label; lab.style.cssText = "font:600 9px Vazirmatn;color:#2dd4bf;background:rgba(8,12,28,.7);padding:0 4px;border-radius:4px";
    const o = new CSS2DObject(lab); o.position.set(x, 42, 10); o.visible = false; o.userData.pinLabel = true; o.userData.used = !!p.net; gDHT.add(o);
  });

  /* ---------- جعبه STL ---------- */
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xe8e4f5, roughness: 0.55, metalness: 0, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const lidMat = new THREE.MeshPhysicalMaterial({ color: 0xc4b5fd, roughness: 0.5, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const gBody = mkGroup("body"), gLid = mkGroup("lid");
  const loader = new STLLoader();
  const loadSTL = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  try {
    const [gb, gl] = await Promise.all([loadSTL("hardware/stl/enclosure_body.stl"), loadSTL("hardware/stl/enclosure_lid.stl")]);
    gb.computeVertexNormals(); gl.computeVertexNormals();
    const mb = new THREE.Mesh(gb, bodyMat); mb.renderOrder = 2; gBody.add(mb);
    const ml = new THREE.Mesh(gl, lidMat); ml.renderOrder = 3; gLid.add(ml);
    mb.userData = { kind: "comp", ref: "BODY" }; ml.userData = { kind: "comp", ref: "LID" };
    status.textContent = "STL بارگذاری شد ✓";
  } catch (e) { status.textContent = "STL بارگذاری نشد (سرور محلی لازم است)"; console.error(e); }

  /* ---------- نقاط داغ ---------- */
  const HOT = [
    { n: 1, t: "ESP32 DevKit V1", p: [36, 56, 24], part: "esp32", ex: 0.45, cam: [50, 70, 120],
      d: "مغز کیت روی هدرهای مادگی ۸٫۵ میلی‌متری؛ قابل جدا کردن برای برنامه‌ریزی. آنتن به سمت داخل جعبه و دور از دیواره است تا اگر بعداً WiFi روشن شد، برد کاهش نیابد.",
      kv: [["پردازنده", "2× LX6 · 240MHz"], ["پایه‌های استفاده‌شده", "34، 35، 32، 26، 21، 22، 4"], ["تغذیه", "VIN ← +5V"]] },
    { n: 2, t: "ورودی تغذیه USB-C", p: [8, 20, 11], part: "pcb", ex: 0.2, cam: [-160, 40, 60], ref: "J1",
      d: "فقط برق ۵ ولت. پشت آن فیوز PTC، دیود TVS و خازن‌های ۱۰۰µF و ۱۰۰nF قرار دارند (برای دیدن، جعبه را باز کنید).", kv: [["حفاظت", "PTC 0.75A + SMBJ5.0A"], ["CC", "5.1kΩ × 2"]] },
    { n: 3, t: "MQ-135 — کیفیت هوا", p: [27, 18, 28], part: "M1", ex: 0.4, cam: [0, 80, 120], ref: "M1", d: "زیر گریل درب؛ هیتر ۵ ولت. خروجی AO از تقسیم‌کننده ۱۰k/۲۰k به GPIO34 می‌رود." },
    { n: 4, t: "MQ-3 — ترکیبات فرار", p: [51, 18, 28], part: "M2", ex: 0.4, cam: [20, 80, 120], ref: "M2", d: "حساس به اتانول و ترکیبات معطر؛ به GPIO35." },
    { n: 5, t: "MQ-137 — آمونیاک", p: [75, 18, 28], part: "M3", ex: 0.4, cam: [40, 80, 120], ref: "M3", d: "شاخص تخمیر و فساد؛ به GPIO32 (ADC1_CH4)." },
    { n: 6, t: "MLX90614 و پنجره Ø10", p: [116, 25.75, 20.5], part: "M4", ex: 0.15, cam: [180, 30, 20], ref: "M4",
      d: "عدسی سنسور پشت پنجره دیواره است. با FOV نود درجه، فاصله تا گل باید بسیار کم باشد (داشبورد ۵).", kv: [["آدرس I²C", "0x5A"], ["دقت", "±0.5°C"]] },
    { n: 7, t: "DHT22 و شیارهای تهویه", p: [100, 58, 18], part: "M5", ex: 0.2, cam: [170, 60, -60], ref: "M5", d: "کنار شش شیار تهویه دیواره و دور از هیترهای MQ تا گرمای آن‌ها رطوبت نسبی را کم نشان ندهد." },
    { n: 8, t: "سوییچ هیتر (Q1، Q2)", p: [101, 20, 11], part: "pcb", ex: 0.9, cam: [120, 80, 60], ref: "Q1", d: "AO3401 کانال P سمت بالا و 2N7002 مبدل سطح. GPIO26 = HIGH ← هیترها روشن." },
    { n: 9, t: "تقسیم‌کننده‌ها و فیلتر RC", p: [86.5, 22, 11], part: "pcb", ex: 0.9, cam: [90, 90, 80], ref: "R4", d: "سه دسته ۱۰k/۲۰k/۱۰۰nF: ولتاژ ۵ ولتی AO را به حداکثر ۳٫۳۳ ولت می‌رسانند و نویز فرکانس بالا را حذف می‌کنند." },
    { n: 10, t: "گریل گاز درب", p: [44, 24, 39], part: "lid", ex: 0, cam: [40, 170, 90], d: "سه دسته پنج‌تایی شیار ۲×۲۰ میلی‌متر دقیقاً بالای سه سنسور MQ." },
    { n: 11, t: "شیار کابل USB به گوشی", p: [0, 56.25, 20.2], part: "body", ex: 0, cam: [-200, 50, 40], d: "کابل داده ESP32 از اینجا به گوشی (OTG) یا رایانه (Web Serial) می‌رود." },
    { n: 12, t: "پایه‌های PCB و پیچ درب", p: [12, 68, 5], part: "body", ex: 0.6, cam: [-110, 120, -60], d: "چهار پایه Ø6 برای PCB و چهار ستون گوشه برای پیچ خودکار M3 درب." },
    { n: 13, t: "شکاف تسمه کف", p: [60, 22, 0.5], part: "body", ex: 0, cam: [60, -150, 80], d: "دو شکاف ۲۰×۳ میلی‌متر برای بستن کیت به میخ چوبی وسط ردیف زعفران." },
  ];
  const hotEls = [];
  HOT.forEach((h) => {
    const dEl = document.createElement("div"); dEl.className = "hotspot"; dEl.textContent = h.n; dEl.style.pointerEvents = "auto"; dEl.title = h.t;
    dEl.addEventListener("click", (e) => { e.stopPropagation(); focusHot(h); });
    const o = new CSS2DObject(dEl); o.position.set(...h.p); (parts[h.part] || root).add(o); h.obj = o; hotEls.push(dEl);
  });
  $("#v-hot").innerHTML = HOT.map((h) => `<button data-n="${h.n}">${h.n}. ${h.t}</button>`).join("");
  document.querySelectorAll("#v-hot button").forEach((b) => b.addEventListener("click", () => focusHot(HOT[+b.dataset.n - 1])));

  /* ---------- انفجاری و شفافیت ---------- */
  let explode = +$("#v-explode").value;
  const OFF = { lid: 110, esp32: 26, M1: 16, M2: 16, M3: 16, M4: 6, M5: 8, pcb: 0, body: 0 };
  const applyExplode = () => Object.entries(parts).forEach(([k, g]) => (g.position.z = (OFF[k] || 0) * explode));
  applyExplode();
  $("#v-explode").addEventListener("input", (e) => { explode = +e.target.value; applyExplode(); });
  $("#v-alpha").addEventListener("input", (e) => { bodyMat.opacity = +e.target.value; bodyMat.depthWrite = bodyMat.opacity > 0.95; });
  let lidMode = 1;
  $("#v-lid").addEventListener("click", (e) => { lidMode = (lidMode + 1) % 3; gLid.visible = lidMode !== 2; lidMat.opacity = lidMode === 0 ? 1 : 0.45; lidMat.depthWrite = lidMode === 0;
    e.target.textContent = "درب: " + ["کدر", "نیمه‌شفاف", "پنهان"][lidMode]; });
  $("#v-grid").addEventListener("change", (e) => (grid.visible = e.target.checked));
  let pinMode = 0;   // ۰ خاموش، ۱ فقط پایه‌های استفاده‌شده، ۲ همه
  $("#v-pins").addEventListener("click", (e) => { pinMode = (pinMode + 1) % 3;
    root.traverse((o) => o.userData.pinLabel && (o.visible = pinMode === 2 || (pinMode === 1 && o.userData.used)));
    e.target.classList.toggle("on", pinMode > 0); e.target.textContent = ["نمایش برچسب پایه‌ها", "برچسب: پایه‌های کیت", "برچسب: همه پایه‌ها"][pinMode]; });
  $("#v-rot").addEventListener("click", (e) => { controls.autoRotate = !controls.autoRotate; e.target.classList.toggle("on", controls.autoRotate); });

  /* ---------- دوربین ---------- */
  const HOME = { pos: new THREE.Vector3(150, 190, 230), tgt: new THREE.Vector3(0, 15, 0) };
  const toWorld = (p) => root.localToWorld(new THREE.Vector3(...p));
  function fly(pos, tgt) {
    if (window.gsap) { gsap.to(camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: 1.2, ease: "power3.inOut" }); gsap.to(controls.target, { x: tgt.x, y: tgt.y, z: tgt.z, duration: 1.2, ease: "power3.inOut" }); }
    else { camera.position.copy(pos); controls.target.copy(tgt); }
  }
  const reset = () => { fly(HOME.pos, HOME.tgt); info.innerHTML = `<h4>کیت میدانی زعفران</h4><p>یک نقطه شماره‌دار یا یک پایه را انتخاب کنید. برای دیدن قطعات زیر ماژول‌ها، اسلایدر «باز کردن» را بالا ببرید.</p>`; };
  camera.position.copy(HOME.pos); controls.target.copy(HOME.tgt); reset();
  $("#v-reset").addEventListener("click", reset);

  let highlighted = [];
  function highlight(objs) {
    highlighted.forEach((m) => m.material.emissive && m.material.emissive.setHex(m.userData._em ?? 0)); highlighted = [];
    objs.forEach((m) => { if (!m.material?.emissive) return; if (m.userData._em === undefined) m.userData._em = m.material.emissive.getHex();
      if (m.material === pinMat || Object.values(MAT).includes(m.material)) m.material = m.material.clone(); m.material.emissive.setHex(m.userData.kind === "pin" ? 0xb07000 : 0x3a2600); highlighted.push(m); });
  }
  function focusHot(h) {
    hotEls.forEach((e, i) => e.classList.toggle("on", HOT[i] === h));
    document.querySelectorAll("#v-hot button").forEach((b) => b.classList.toggle("on", +b.dataset.n === h.n));
    if (window.gsap) gsap.to({ v: explode }, { v: Math.max(explode, h.ex), duration: 0.8, onUpdate() { explode = this.targets()[0].v; $("#v-explode").value = explode; applyExplode(); } });
    const tgt = toWorld([h.p[0], h.p[1], h.p[2] + (OFF[h.part] || 0) * Math.max(explode, h.ex)]);
    fly(tgt.clone().add(new THREE.Vector3(...h.cam).multiplyScalar(0.7)), tgt);
    const g = parts[h.part]; const ms = []; g?.traverse((o) => o.isMesh && ms.push(o)); highlight(h.part === "body" || h.part === "lid" || h.part === "pcb" ? [] : ms);
    const c = h.ref ? comp(h.ref) : null;
    info.innerHTML = `<h4>${h.n}. ${h.t}</h4><p>${h.d}</p>${h.kv ? `<dl class="kv">${h.kv.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>` : ""}${c ? `<p style="margin-top:8px;font-size:.82rem;color:var(--muted)">${c.ref} · ${c.value}: ${c.desc}</p>` : ""}`;
  }

  /* ---------- انتخاب با ماوس ---------- */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const pick = (e) => { const r = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera); return ray.intersectObjects(pickables, false)[0]?.object; };
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener("pointermove", (e) => {
    const o = pick(e); renderer.domElement.style.cursor = o ? "pointer" : "grab";
    if (o) { const u = o.userData; tip.style.display = "block"; const r = box.getBoundingClientRect(); tip.style.left = e.clientX - r.left + 14 + "px"; tip.style.top = e.clientY - r.top + 10 + "px";
      tip.textContent = u.kind === "pin" ? `${u.ref} · ${u.pin.name}${u.pin.net ? " → " + u.pin.net : ""}` : `${u.ref}${comp(u.ref) ? " · " + comp(u.ref).value : ""}`; }
    else tip.style.display = "none";
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const o = pick(e); if (!o) return; const u = o.userData;
    if (u.kind === "pin") {
      const p = u.pin, net = p.net && circuit.nets[p.net];
      const same = pickables.filter((m) => m.userData.kind === "pin" && m.userData.pin.net && m.userData.pin.net === p.net);
      highlight(same.length ? same : [o]);
      info.innerHTML = `<h4>📍 ${u.ref} · ${p.name}</h4><div style="font-size:.8rem;color:var(--muted)">پایه ${p.num} · ${comp(u.ref)?.value || ""}</div><p>${p.desc}</p>
        ${net ? `<div class="callout teal" style="font-size:.84rem"><b style="direction:ltr;display:inline-block">${p.net}</b> — ${net.desc}<br><small>همه پایه‌های هم‌شبکه طلایی روشن شدند: ${net.pins.map((x) => x.join(".")).join("، ")}</small></div>` : "<p style='color:var(--muted)'>در کیت وصل نیست.</p>"}`;
    } else if (u.ref === "BODY" || u.ref === "LID") {
      info.innerHTML = u.ref === "BODY" ? `<h4>بدنه جعبه (STL)</h4><p>120×80×36mm، دیواره 2.4mm، PETG. شامل شیار USB، پنجره MLX، شیار تهویه، پایه‌های PCB و ستون‌های پیچ.</p>`
        : `<h4>درب (STL)</h4><p>ضخامت 2.4mm با لبه داخلی ۳ میلی‌متری و لقی 0.2mm، گریل گاز و چهار سوراخ خزینه‌دار M3. برای چاپ، برعکس روی بستر بگذارید.</p>`;
    } else {
      const c = comp(u.ref); highlight([o]);
      if (c) info.innerHTML = `<h4>🔧 ${c.ref} — ${c.value}</h4><div style="font-size:.78rem;color:var(--muted);direction:ltr;text-align:right">${c.fp}</div><p>${c.desc}</p>
        <dl class="kv">${c.pins.filter((p) => p.net).map((p) => `<dt>${p.label && p.label !== "~" ? p.label : "پایه " + p.num}</dt><dd style="direction:ltr;text-align:right">${p.net}</dd>`).join("")}</dl>`;
    }
  });

  /* ---------- تمام‌صفحه، اندازه و حلقه ---------- */
  $("#v-fs").addEventListener("click", () => { box.classList.toggle("fs"); resize(); });
  addEventListener("keydown", (e) => e.key === "Escape" && box.classList.contains("fs") && (box.classList.remove("fs"), resize()));
  function resize() { const w = box.clientWidth, h = box.clientHeight; renderer.setSize(w, h); labels.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(box); resize();
  let visible = true; new IntersectionObserver((e) => (visible = e[0].isIntersecting)).observe(box);
  box.setAttribute("data-lenis-prevent", "");
  (function loop() { requestAnimationFrame(loop); if (!visible) return; controls.update(); renderer.render(scene, camera); labels.render(scene, camera); })();
  window.__kit3d = { scene, camera, controls, focusHot, HOT, pickables, renderer };
}
