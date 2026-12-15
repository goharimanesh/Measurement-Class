/** geom.js — ثابت‌ها و توابع هندسی بدون وابستگی به CDN (مشترک بین core.js و lab-core.js) */

/* اتصالات ۲۱ نقطه‌ای دست */
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],           // شست
  [0, 5], [5, 6], [6, 7], [7, 8],           // اشاره
  [5, 9], [9, 10], [10, 11], [11, 12],      // middle
  [9, 13], [13, 14], [14, 15], [15, 16],    // ring
  [13, 17], [17, 18], [18, 19], [19, 20],   // pinky
  [0, 17],                                   // کف دست
];

/* اتصالات ۳۳ نقطه‌ای بدن (زیرمجموعه رسم استاندارد) */
export const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [15, 17], [15, 19], [15, 21], [17, 19],
  [16, 18], [16, 20], [16, 22], [18, 20],
  [23, 25], [24, 26], [25, 27], [26, 28],
  [27, 29], [28, 30], [27, 31], [28, 32],
  [29, 31], [30, 32],
  [23, 27], [24, 28],
];

/* ---------- توابع کمکی ریاضی ---------- */
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** زاویه داخلی مفصل b بین دو استخوان a→b و b→c (بر حسب درجه) */
export function angleAt(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const m1 = Math.hypot(v1.x, v1.y) || 1e-6;
  const m2 = Math.hypot(v2.x, v2.y) || 1e-6;
  return (Math.acos(clamp(dot / (m1 * m2), -1, 1)) * 180) / Math.PI;
}

/**
 * فیلتر One Euro — فیلتر هموارسازی تطبیقی با تأخیر کم؛
 * برای نشان دادن مفهوم «فیلتر هموارسازی» در داشبورد پدال دست استفاده می‌شود.
 */
export class OneEuroFilter {
  constructor(freq = 30, minCutoff = 1.0, beta = 0.02, dCutoff = 1.0) {
    this.freq = freq; this.minCutoff = minCutoff;
    this.beta = beta; this.dCutoff = dCutoff;
    this.xPrev = null; this.dxPrev = 0; this.tPrev = null;
  }
  #alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(x, tSec) {
    if (this.xPrev === null) { this.xPrev = x; this.tPrev = tSec; return x; }
    const dt = Math.max(tSec - this.tPrev, 1e-4);
    const dx = (x - this.xPrev) / dt;
    const edx = this.dCutoff === null ? dx : this.dxPrev + this.#alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.xPrev + this.#alpha(cutoff, dt) * (x - this.xPrev);
    this.xPrev = out; this.dxPrev = edx; this.tPrev = tSec;
    return out;
  }
}

