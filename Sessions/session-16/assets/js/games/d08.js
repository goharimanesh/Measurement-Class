/**
 * d08 — داشبورد ۸: مدل سه‌بعدی دست با Three.js
 * ابزار اندازه‌گیری: HandLandmarker (۲۱ نقطه) → اسکلت سه‌بعدی Three.js
 * مفهوم اندازه‌گیری: خطای تبدیل مختصات نرمال‌شده به فضای سه‌بعدی
 *
 * مختصات MediaPipe نرمال‌شده است (x,y ∈ [0,1] نسبت به تصویر، z نسبت به مچ)؛
 * تبدیل آن به فضای سه‌بعدی با مقیاس دلخواه و نادیده‌گرفتن نسبت تصویر، خطا می‌سازد:
 *   - نسبت ابعاد تصویر (aspect ratio) باید در تبدیل x لحاظ شود
 *   - مقیاس z نسبت به x/y باید به‌صورت تجربی انتخاب شود
 * Three.js از CDN بارگذاری می‌شود و صحنه با کشیدن ماوس قابل چرخش است.
 */

import { bootDashboard, HAND_CONNECTIONS, dist } from "../core.js";

let THREE, scene, camera, renderer, group, joints, bones;
let drag = null, autoRot = true;
let hudReady = false;

bootDashboard(
  {
    title: "داشبورد ۸ — مدل سه‌بعدی دست با Three.js",
    subtitle: "۲۱ نقطه HandLandmarker → اسکلت سه‌بعدی زنده",
    keyConcept: "خطای تبدیل مختصات نرمال‌شده به فضای سه‌بعدی",
    conceptBody:
      "خروجی MediaPipe مختصات نرمال‌شده است: x و y نسبت به ابعاد تصویر و z نسبت به مچ دست با مقیاس " +
      "تقریبی. تبدیل این مختصات به فضای سه‌بعدی Three.js نیازمند تصمیم‌های دلخواه است (مقیاس z، لحاظ " +
      "کردن نسبت تصویر، مرکز‌گذاری) و هر تصمیم یک خطای سیستماتیک وارد مدل می‌کند. اسکلت سه‌بعدی را با " +
      "کشیدن ماوس بچرخانید و فاصله نوک شست و اشاره را — که در فضای سه‌بعدی بازمحاسبه می‌شود — مقایسه کنید.",
    kind: "hand",
    storageKey: "d08_hand3d",
    taskType: "Hand",
    metricLabel: "فاصله سه‌بعدی نوک‌ها",
    eventLabels: { saved: "ثبت اسکلت" },
    dimVideo: true, // ویدیو کم‌رنگ می‌شود تا صحنه سه‌بعدی دیده شود
  },
  onFrame
);

async function onFrame(frame) {
  const { ctx, res, logger, setHud, canvas } = frame;
  const W = canvas.width, H = canvas.height;

  if (!hudReady) {
    setHud(`
      <span class="chip warn">صحنه سه‌بعدی را با کشیدن ماوس بچرخانید</span>
      <span class="chip">فاصله نوک‌ها (سه‌بعدی): <b id="hud-d3">—</b></span>
      <span class="chip">فاصله نوک‌ها (دوبعدی نرمال): <b id="hud-d2">—</b></span>
      <button class="btn small" id="snap-btn">📸 ثبت وضعیت اسکلت</button>`);
    document.getElementById("snap-btn").addEventListener("click", () => {
      logger.record({ confidenceAvg: 1, metricValue: currentD3, eventFlag: "saved" });
    });
    await initThree(canvas);
    hudReady = true;
  }

  /* استخراج مختصات سه‌بعدی از نقاط نرمال‌شده */
  const lms = res?.landmarks?.[0];
  if (lms && THREE) {
    const aspect = W / H;
    const SCALE = 4; // مقیاس دلخواه نرمال به فضای صحنه
    lms.forEach((p, i) => {
      // تبدیل: مرکز تصویر به مبدأ؛ لحاظ نسبت تصویر در x؛ معکوس‌کردن y و z
      const x = (0.5 - p.x) * aspect * SCALE;
      const y = (0.5 - p.y) * SCALE;
      const z = -p.z * SCALE; // مقیاس z: مدل z را با مقیاس مشابه x/y فرض می‌کنیم (منبع خطا!)
      joints[i].position.set(x, y, z);
    });
    // بروزرسانی استخوان‌ها (استوانه در راستای محور Y ساخته شده؛ با کواترنیون به راستای استخوان چرخانده می‌شود)
    const up = new THREE.Vector3(0, 1, 0);
    HAND_CONNECTIONS.forEach(([a, b], i) => {
      const pa = joints[a].position, pb = joints[b].position;
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      bones[i].position.copy(mid);
      bones[i].scale.set(1, pa.distanceTo(pb), 1);
      bones[i].quaternion.setFromUnitVectors(up, pb.clone().sub(pa).normalize());
    });

    const d3 = joints[4].position.distanceTo(joints[8].position);
    const d2 = dist(lms[4], lms[8]);
    currentD3 = +d3.toFixed(3);
    document.getElementById("hud-d3").textContent = d3.toFixed(3);
    document.getElementById("hud-d2").textContent = d2.toFixed(3);
  }

  /* ترسیم دوبعدی روی ویدیو + رندر صحنه سه‌بعدی */
  if (lms) {
    ctx.fillStyle = "rgba(79,140,255,0.9)";
    lms.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * H, 4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  if (renderer) {
    if (autoRot && !drag) group.rotation.y += 0.004;
    renderer.render(scene, camera);
  }
}

let currentD3 = 0;

/* ---------- راه‌اندازی Three.js ---------- */
async function initThree(canvas) {
  // Three.js به‌صورت پویا از CDN بارگذاری می‌شود (فقط برای این داشبورد)
  THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, canvas.width / canvas.height, 0.1, 100);
  camera.position.set(0, 0, 7);

  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.domElement.className = "webgl";
  canvas.parentElement.appendChild(renderer.domElement);

  group = new THREE.Group();
  scene.add(group);

  // نور
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const dir = new THREE.DirectionalLight(0xffffff, 1.2);
  dir.position.set(3, 5, 6);
  scene.add(dir);

  // مفاصل: ۲۱ کره
  const jointGeom = new THREE.SphereGeometry(0.09, 16, 16);
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0a3a44 });
  joints = [];
  for (let i = 0; i < 21; i++) {
    const m = new THREE.Mesh(jointGeom, jointMat);
    group.add(m);
    joints.push(m);
  }

  // استخوان‌ها: استوانه برای هر اتصال
  const boneMat = new THREE.MeshStandardMaterial({ color: 0x4f8cff, emissive: 0x122a5a });
  bones = HAND_CONNECTIONS.map(() => {
    // استوانه با ارتفاع واحد که بعداً با scale کشیده می‌شود
    const g = new THREE.CylinderGeometry(0.045, 0.045, 1, 10);
    const m = new THREE.Mesh(g, boneMat);
    group.add(m);
    return m;
  });

  // چرخش با کشیدن ماوس
  const el = renderer.domElement;
  el.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; autoRot = false; });
  el.addEventListener("pointermove", (e) => {
    if (!drag) return;
    group.rotation.y += (e.clientX - drag.x) * 0.01;
    group.rotation.x += (e.clientY - drag.y) * 0.01;
    drag = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener("pointerup", () => { drag = null; });
}
