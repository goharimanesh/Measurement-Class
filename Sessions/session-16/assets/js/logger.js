/**
 * logger.js — پنل «ثبت و ذخیره‌سازی اندازه‌گیری» (مشترک بین همه داشبوردها)
 *
 * ساختار هر رکورد (دقیقاً مطابق طرح درس):
 *   timestamp      : زمان ثبت (میلی‌ثانیه از epoch)
 *   task_type      : Hand | Pose | Face
 *   confidence_avg : میانگین اطمینان نقاط کلیدی آن فریم (۰ تا ۱)
 *   metric_value   : کمیت اصلی اندازه‌گیری (زاویه / فاصله / سرعت / زمان / …)
 *   event_flag     : کد رخداد (score / miss / rep / blink / hit / ok / fail / state)
 *   valid          : اگر confidence_avg < 0.5 باشد فریم «نامعتبر» است
 *                    و از آمار حذف می‌شود (ستون valid = false).
 *
 * ذخیره‌سازی: localStorage (کلید mpcourse_<storageKey>) — برای دیدن ایده
 * «ذخیره‌سازی برای نظارت»؛ صفحه مقایسه داده کلاس همین کلیدها را می‌خواند.
 */

const LS_PREFIX = "mpcourse_";
const MAX_STORED = 2000;   // سقف رکوردهای ذخیره‌شده در localStorage
const MAX_SHOWN = 25;      // تعداد ردیف‌های نمایشی (جدیدترین‌ها)

const EVENT_LABELS = {
  score: "امتیاز",
  miss: "باخت",
  rep: "تکرار",
  blink: "پلک",
  hit: "اصابت",
  ok: "موفق",
  fail: "ناکام",
  state: "تغییر حالت",
};

export function initLogger(config) {
  const { storageKey, taskType, metricLabel, eventLabels = {} } = config;
  const labels = { ...EVENT_LABELS, ...eventLabels };

  const lsKey = LS_PREFIX + storageKey;
  let rows = load();
  let shown = 0;

  /* ---------- ساخت DOM پنل ---------- */
  const panel = document.getElementById("logger-panel");
  panel.innerHTML = `
    <summary>پنل ثبت و ذخیره‌سازی اندازه‌گیری
      <span class="count-badge" data-role="total-badge"></span>
    </summary>
    <div class="logger-body">
      <div class="logger-note">
        قاعده اعتبارسنجی داده: اگر <b>confidence_avg &lt; 0.5</b> باشد، آن فریم
        «<b>نامعتبر</b>» علامت‌گذاری می‌شود و از همه آمارها (میانگین اطمینان و میانگین کمیت)
        <b>حذف</b> می‌گردد؛ اما رکورد آن برای بحث کیفیت داده در جدول باقی می‌ماند.
      </div>
      <div class="stats-row">
        <div class="stat-box"><div class="v" data-role="n-total">0</div><div class="l">کل رکوردها</div></div>
        <div class="stat-box valid"><div class="v" data-role="n-valid">0</div><div class="l">معتبر (نمونه مؤثر)</div></div>
        <div class="stat-box invalid"><div class="v" data-role="n-invalid">0</div><div class="l">نامعتبر (حذف‌شده)</div></div>
        <div class="stat-box"><div class="v" data-role="avg-conf">—</div><div class="l">میانگین اطمینان (معتبر)</div></div>
        <div class="stat-box"><div class="v" data-role="avg-metric">—</div><div class="l">میانگین ${metricLabel} (معتبر)</div></div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>timestamp</th><th>task_type</th><th>confidence_avg</th>
              <th>metric_value (${metricLabel})</th><th>event_flag</th><th>وضعیت</th>
            </tr>
          </thead>
          <tbody data-role="tbody"></tbody>
        </table>
      </div>
      <div class="logger-actions">
        <button class="btn small" data-role="csv">⬇ خروجی CSV</button>
        <button class="btn small danger" data-role="clear">🗑 پاک کردن داده‌ها</button>
      </div>
    </div>`;

  const $ = (r) => panel.querySelector(`[data-role="${r}"]`);
  const tbody = $("tbody");

  function load() {
    try { return JSON.parse(localStorage.getItem(lsKey) || "[]"); }
    catch { return []; }
  }
  function save() {
    try {
      localStorage.setItem(lsKey, JSON.stringify(rows.slice(-MAX_STORED)));
    } catch (e) { console.warn("ذخیره‌سازی محلی ناموفق:", e); }
  }

  /* ---------- رندر جدول و آمار ---------- */
  function fmtRowHtml(r) {
    const ev = r.event_flag ? (labels[r.event_flag] || r.event_flag) : "—";
    const validTag = r.valid
      ? '<span class="tag-valid">معتبر</span>'
      : '<span class="tag-invalid">نامعتبر (حذف از آمار)</span>';
    return `<tr class="${r.valid ? "" : "invalid-row"}">
      <td>${r.timestamp}</td>
      <td>${r.task_type}</td>
      <td>${r.confidence_avg.toFixed(3)}</td>
      <td>${r.metric_value === null ? "—" : r.metric_value}</td>
      <td class="event-cell">${ev}</td>
      <td>${validTag}</td>
    </tr>`;
  }

  function render() {
    const total = rows.length;
    const valid = rows.filter((r) => r.valid);
    const invalid = total - valid.length;
    $("n-total").textContent = toFa(total);
    $("n-valid").textContent = toFa(valid.length);
    $("n-invalid").textContent = toFa(invalid);
    $("total-badge").textContent = `${toFa(total)} رکورد`;
    $("avg-conf").textContent = valid.length
      ? (valid.reduce((s, r) => s + r.confidence_avg, 0) / valid.length).toFixed(3) : "—";
    $("avg-metric").textContent = valid.length
      ? (valid.reduce((s, r) => s + (r.metric_value || 0), 0) / valid.length).toFixed(2) : "—";

    const recent = rows.slice(-MAX_SHOWN).reverse();
    tbody.innerHTML = recent.map(fmtRowHtml).join("") ||
      '<tr><td colspan="6" style="color:var(--muted)">هنوز رکوردی ثبت نشده است — بازی را شروع کنید.</td></tr>';
  }

  /** تبدیل ارقام به فارسی فقط برای نمایش (داده خام لاتین می‌ماند) */
  function toFa(n) {
    return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
  }

  /* ---------- ثبت رکورد ---------- */
  /**
   * record({ confidenceAvg, metricValue, eventFlag })
   * metricValue به دو رقم اعشار گرد می‌شود؛ eventFlag کد لاتین رخداد است.
   */
  function record({ confidenceAvg = null, metricValue = null, eventFlag = "" }) {
    const conf = typeof confidenceAvg === "number" ? confidenceAvg : 0;
    const valid = conf >= 0.5; // قاعده درس: آستانه اطمینان 0.5
    rows.push({
      timestamp: Date.now(),
      task_type: taskType,
      confidence_avg: +conf.toFixed(4),
      metric_value: metricValue === null ? null : +(+metricValue).toFixed(2),
      event_flag: eventFlag || "",
      valid,
    });
    if (rows.length > MAX_STORED) rows = rows.slice(-MAX_STORED);
    save();
    render();
  }

  /* ---------- خروجی CSV ---------- */
  function exportCSV() {
    const header = "timestamp,task_type,confidence_avg,metric_value,event_flag,valid";
    const lines = rows.map((r) =>
      [r.timestamp, r.task_type, r.confidence_avg, r.metric_value ?? "", r.event_flag, r.valid].join(",")
    );
    // BOM برای باز شدن درست فارسی در Excel
    const blob = new Blob(["\uFEFF" + header + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${storageKey}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /* ---------- دکمه‌ها ---------- */
  $("csv").addEventListener("click", exportCSV);
  $("clear").addEventListener("click", () => {
    if (confirm("همه داده‌های ثبت‌شدهٔ این داشبورد پاک شود؟")) {
      rows = [];
      save();
      render();
    }
  });

  render();

  return {
    record,
    exportCSV,
    rows: () => rows,
    validRows: () => rows.filter((r) => r.valid),
    stats: () => {
      const valid = rows.filter((r) => r.valid);
      return {
        total: rows.length,
        valid: valid.length,
        invalid: rows.length - valid.length,
        avgConfidence: valid.length ? valid.reduce((s, r) => s + r.confidence_avg, 0) / valid.length : null,
        avgMetric: valid.length ? valid.reduce((s, r) => s + (r.metric_value || 0), 0) / valid.length : null,
      };
    },
  };
}
