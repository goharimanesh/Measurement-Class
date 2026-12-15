/**
 * face-util.js — توابع مشترک آزمایشگاه‌های چهره
 * شماره‌گذاری نقاط مطابق مش ۴۷۸ نقطه‌ای MediaPipe (چپ/راست = چپ/راست خود شخص)
 */
import { dpx, deg } from "../lab-core.js";

export const IRIS_MM = 11.7;            // قطر افقی عنبیه انسان ≈ 11.7 ± 0.5 mm
export const IRIS_MM_U = 0.5;
export const R_IRIS = [468, 469, 470, 471, 472];   // مرکز + ۴ نقطه محیط (چشم راست شخص)
export const L_IRIS = [473, 474, 475, 476, 477];

/** قطر عنبیه بر حسب پیکسل: زوج نقطه افقی‌تر انتخاب می‌شود */
export function irisPx(lms, W, H) {
  const one = ([, a, b, c, d]) => {
    const h1 = dpx(lms[a], lms[c], W, H), h2 = dpx(lms[b], lms[d], W, H);
    const dx1 = Math.abs(lms[a].x - lms[c].x) * W, dx2 = Math.abs(lms[b].x - lms[d].x) * W;
    return dx1 >= dx2 ? h1 : h2;
  };
  const r = one(R_IRIS), l = one(L_IRIS);
  return { r, l, mean: (r + l) / 2 };
}

/** نسبت ابعادی چشم (EAR) — Soukupová & Čech 2016 */
const EYE_R = [33, 160, 158, 133, 153, 144];
const EYE_L = [362, 385, 387, 263, 373, 380];
export function ear(lms, W, H) {
  const f = ([p1, p2, p3, p4, p5, p6]) =>
    (dpx(lms[p2], lms[p6], W, H) + dpx(lms[p3], lms[p5], W, H)) / (2 * dpx(lms[p1], lms[p4], W, H) || 1e-9);
  const r = f(EYE_R), l = f(EYE_L);
  return { r, l, mean: (r + l) / 2 };
}
/** نسبت ابعادی دهان (MAR) */
export function mar(lms, W, H) {
  const v = (dpx(lms[13], lms[14], W, H) + dpx(lms[81], lms[178], W, H) + dpx(lms[311], lms[402], W, H)) / 3;
  return v / (dpx(lms[78], lms[308], W, H) || 1e-9);
}

/**
 * زوایای اویلر از ماتریس تبدیل ۴×۴ چهره (ستون‌اول: data[col*4+row])
 * خروجی بر حسب درجه: pitch (بالا/پایین)، yaw (چپ/راست)، roll (کج شدن)
 */
export function eulerFromMatrix(m) {
  if (!m?.data) return null;
  const d = m.data, r = (row, col) => d[col * 4 + row];
  const pitch = deg(Math.atan2(r(2, 1), r(2, 2)));
  const yaw = deg(Math.atan2(-r(2, 0), Math.hypot(r(2, 1), r(2, 2))));
  const roll = deg(Math.atan2(r(1, 0), r(0, 0)));
  return { pitch, yaw, roll, tz: r(2, 3) };
}

/** فهرست فاصله‌های مهم (انسان‌سنجی تقریبی) */
export const FACE_DISTANCES = [
  { key: "ipd",    a: 468, b: 473, label: "فاصله مردمک‌ها (IPD)", color: "#22d3ee" },
  { key: "icd",    a: 133, b: 362, label: "فاصله گوشه داخلی چشم‌ها", color: "#a78bfa" },
  { key: "ocd",    a: 33,  b: 263, label: "فاصله گوشه خارجی چشم‌ها", color: "#60a5fa" },
  { key: "eyeR",   a: 33,  b: 133, label: "پهنای چشم راست", color: "#34d399" },
  { key: "eyeL",   a: 362, b: 263, label: "پهنای چشم چپ", color: "#34d399" },
  { key: "nose",   a: 64,  b: 294, label: "پهنای بینی (تقریبی)", color: "#fbbf24" },
  { key: "noseL",  a: 168, b: 2,   label: "طول بینی (ریشه تا زیر بینی)", color: "#fb923c" },
  { key: "mouth",  a: 61,  b: 291, label: "پهنای دهان", color: "#f472b6" },
  { key: "lips",   a: 0,   b: 17,  label: "ارتفاع لب‌ها", color: "#f87171" },
  { key: "faceH",  a: 10,  b: 152, label: "ارتفاع صورت (پیشانی تا چانه)", color: "#e8eefc" },
  { key: "faceW",  a: 234, b: 454, label: "پهنای صورت (گونه‌ها)", color: "#e8eefc" },
  { key: "jaw",    a: 172, b: 397, label: "پهنای فک (تقریبی)", color: "#93a4c3" },
];
