/**
 * mock.js — حالت آزمون ?mock=1 : داده مصنوعی با همان ساختار خروجی MediaPipe
 * فقط برای توسعه و آزمون رابط کاربری بدون دانلود مدل‌ها؛ اعداد آن معنای فیزیکی ندارند.
 */
const T = () => performance.now() / 1000;
const rnd = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };

function face() {
  const t = T(), cx = 0.5 + 0.01 * Math.sin(t), cy = 0.5, s = 0.18;
  const lms = Array.from({ length: 478 }, (_, i) => {
    const a = rnd(i) * Math.PI * 2, r = Math.sqrt(rnd(i + 999));
    return { x: cx + Math.cos(a) * r * s * 0.8, y: cy + Math.sin(a) * r * s, z: (rnd(i + 5) - 0.5) * 0.05 };
  });
  const P = (i, x, y) => (lms[i] = { x: cx + x * s, y: cy + y * s, z: 0 });
  const blink = Math.max(0, Math.sin(t * 2)) > 0.97 ? 0.9 : 0.1;
  // چشم راست (سمت چپ تصویر) و چپ
  [[33, -0.55, -0.2], [133, -0.18, -0.2], [159, -0.36, -0.27], [145, -0.36, -0.13], [160, -0.45, -0.26], [158, -0.27, -0.26], [153, -0.27, -0.14], [144, -0.45, -0.14],
   [263, 0.55, -0.2], [362, 0.18, -0.2], [386, 0.36, -0.27], [374, 0.36, -0.13], [385, 0.27, -0.26], [387, 0.45, -0.26], [373, 0.45, -0.14], [380, 0.27, -0.14]]
    .forEach(([i, x, y]) => P(i, x, y + ([159, 160, 158, 386, 385, 387].includes(i) ? blink * 0.06 : 0)));
  const ir = 0.065, gx = 0.05 * Math.sin(t * 0.7);
  [[468, -0.36], [473, 0.36]].forEach(([c, x]) => {
    P(c, x + gx, -0.2); P(c + 1, x + gx + ir, -0.2); P(c + 2, x + gx, -0.2 - ir); P(c + 3, x + gx - ir, -0.2); P(c + 4, x + gx, -0.2 + ir);
  });
  const yawn = Math.sin(t * 0.3) > 0.9 ? 0.25 : 0.02;
  [[1, 0, 0.15], [2, 0, 0.28], [168, 0, -0.18], [10, 0, -0.95], [151, 0, -0.65], [152, 0, 1.0], [234, -0.85, 0], [454, 0.85, 0],
   [61, -0.3, 0.5], [291, 0.3, 0.5], [78, -0.25, 0.5], [308, 0.25, 0.5], [13, 0, 0.47 - yawn / 2], [14, 0, 0.53 + yawn / 2], [81, -0.1, 0.47 - yawn / 2], [178, -0.1, 0.53 + yawn / 2],
   [311, 0.1, 0.47 - yawn / 2], [402, 0.1, 0.53 + yawn / 2], [0, 0, 0.4], [17, 0, 0.65], [64, -0.15, 0.25], [294, 0.15, 0.25], [172, -0.65, 0.65], [397, 0.65, 0.65],
   [50, -0.45, 0.2], [280, 0.45, 0.2], [105, -0.35, -0.45], [334, 0.35, -0.45]].forEach(([i, x, y]) => P(i, x, y));
  const names = ["_neutral", "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight", "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
    "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft",
    "eyeLookUpRight", "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "jawForward", "jawLeft", "jawOpen", "jawRight", "mouthClose", "mouthDimpleLeft",
    "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight", "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft", "mouthPressRight",
    "mouthPucker", "mouthRight", "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft",
    "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight"];
  const categories = names.map((n, index) => ({ categoryName: n, displayName: "", index,
    score: n.startsWith("eyeBlink") ? blink : n.startsWith("mouthSmile") ? 0.5 + 0.4 * Math.sin(t) * (n.endsWith("Left") ? 1 : 0.8) : rnd(index) * 0.2 }));
  const yaw = 0.3 * Math.sin(t * 0.5), c = Math.cos(yaw), sn = Math.sin(yaw);
  const data = [c, 0, -sn, 0, 0, 1, 0, 0, sn, 0, c, 0, 0, 0, -40, 1];
  return { faceLandmarks: [lms], faceBlendshapes: [{ categories }], facialTransformationMatrixes: [{ rows: 4, columns: 4, data }] };
}

function hand() {
  const t = T(), cx = 0.5 + 0.004 * Math.sin(t * 2 * Math.PI * 5), cy = 0.55, s = 0.12, curl = 0.5 + 0.5 * Math.sin(t);
  const L = [{ x: cx, y: cy + s }];
  [[-0.5, 1], [-0.25, 0], [0, 0], [0.25, 0], [0.45, 0]].forEach(([dx], fi) => {
    for (let k = 1; k <= 4; k++) {
      const bend = fi === 0 ? 0 : curl * (k - 1) * 0.15;
      L.push({ x: cx + dx * s + (fi === 0 ? -k * 0.25 * s : 0), y: cy + s * 0.3 - k * 0.32 * s + bend * s * k, z: -bend * 0.05 });
    }
  });
  const W = L.map((p) => ({ x: (p.x - cx) * 0.6, y: (p.y - cy) * 0.6, z: (p.z || 0) * 0.6 }));
  return { landmarks: [L], worldLandmarks: [W], handedness: [[{ score: 0.96, categoryName: "Right", index: 0, displayName: "" }]], handednesses: [[{ score: 0.96, categoryName: "Right" }]] };
}

function pose() {
  const t = T(), sq = 0.08 * (0.5 + 0.5 * Math.sin(t * 1.5)), jump = Math.max(0, Math.sin(t * 0.8)) > 0.95 ? 0.05 : 0;
  const pts = {
    0: [0.5, 0.18], 2: [0.48, 0.16], 5: [0.52, 0.16], 7: [0.46, 0.17], 8: [0.54, 0.17],
    11: [0.44, 0.3], 12: [0.56, 0.3], 13: [0.4, 0.42], 14: [0.6, 0.42], 15: [0.42, 0.52 - sq], 16: [0.58, 0.52 - sq],
    23: [0.46, 0.55 + sq], 24: [0.54, 0.55 + sq], 25: [0.45, 0.72], 26: [0.55, 0.72], 27: [0.45, 0.9], 28: [0.55, 0.9],
    29: [0.45, 0.92], 30: [0.55, 0.92], 31: [0.46, 0.93], 32: [0.56, 0.93],
  };
  const L = Array.from({ length: 33 }, (_, i) => {
    const p = pts[i] || [0.5 + (rnd(i) - 0.5) * 0.05, 0.17];
    return { x: p[0] + (i === 25 || i === 26 ? (i === 25 ? -sq : sq) : 0), y: p[1] - jump, z: 0, visibility: 0.95 };
  });
  const W = L.map((p) => ({ x: (p.x - 0.5) * 1.7, y: (p.y - 0.55) * 1.7, z: 0, visibility: 0.95 }));
  return { landmarks: [L], worldLandmarks: [W] };
}

export function createMockModel(name) {
  const run = (src) => {
    const W = src?.videoWidth || src?.width || 1280, H = src?.videoHeight || src?.height || 720;
    switch (name) {
      case "face": return face();
      case "hand": return hand();
      case "pose": case "poseFull": return pose();
      case "gesture": {
        const h = hand(), g = ["Open_Palm", "Closed_Fist", "Victory", "Thumb_Up"][Math.floor(T() / 2) % 4];
        return { ...h, gestures: [[{ categoryName: g, score: 0.85, index: -1, displayName: "" }]] };
      }
      case "objdet": return { detections: [
        { categories: [{ categoryName: "cell phone", score: 0.8 }], boundingBox: { originX: W * 0.2, originY: H * 0.5, width: W * 0.08, height: H * 0.25 } },
        { categories: [{ categoryName: "cup", score: 0.55 + 0.1 * Math.sin(T() * 3) }], boundingBox: { originX: W * 0.6, originY: H * 0.55, width: W * 0.1, height: H * 0.18 } },
        { categories: [{ categoryName: "person", score: 0.9 }], boundingBox: { originX: W * 0.3, originY: H * 0.1, width: W * 0.4, height: H * 0.85 } }] };
      case "classifier": return { classifications: [{ categories: [
        { categoryName: "ballpoint", score: 0.3 + 0.2 * Math.sin(T()) }, { categoryName: "fountain pen", score: 0.12 }, { categoryName: "lipstick", score: 0.05 }] }] };
      case "segmenter": {
        const w = 256, h = 144, mask = new Float32Array(w * h), cx = 0.5 + 0.2 * Math.sin(T() * 0.4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = ((x / w - cx) / 0.15) ** 2 + ((y / h - 0.6) / 0.45) ** 2 < 1 ? 0.95 : 0.02;
        return { mask, w, h };
      }
    }
    return null;
  };
  return { name, task: {}, run, setOptions: () => {} };
}
