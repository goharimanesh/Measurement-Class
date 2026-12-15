/**
 * registry.js — فهرست ۲۰ آزمایشگاه کاربردی جلسه ۱۶
 * این فهرست در index.html (کارت‌ها)، lab.html (ناوبری قبلی/بعدی) و compare.html (کلیدهای داده) استفاده می‌شود.
 * group: face | hand | pose | scene | signal
 */
export const LABS = [
  { id: 1,  key: "lab01_facemesh",   group: "face",   type: "Face",    icon: "🧬", title: "اطلس ۴۷۸ لندمارک چهره",               desc: "نمایش همه ۴۷۸ نقطه، شماره هر نقطه، شبکه مثلثی و نواحی چهره؛ اندازه‌گیری نویز ایستای یک نقطه (تکرارپذیری).", concept: "تکرارپذیری و نویز ایستا" },
  { id: 2,  key: "lab02_facecaliper", group: "face",  type: "Face",    icon: "📏", title: "کولیس چهره: فاصله لندمارک‌ها بر حسب mm", desc: "۱۲ فاصله مهم (فاصله مردمک‌ها، پهنای دهان، ارتفاع صورت…) با کالیبراسیون قطر عنبیه ۱۱٫۷ میلی‌متر و بودجه عدم قطعیت.", concept: "مرجع مقیاس و انتشار عدم قطعیت" },
  { id: 3,  key: "lab03_irisdepth",  group: "face",   type: "Face",    icon: "🎯", title: "فاصله‌سنج دوربین با عنبیه",             desc: "تخمین فاصله صورت تا دوربین با مدل دوربین سوراخ‌سوزنی؛ جدول کالیبراسیون استاتیک، رگرسیون و R².", concept: "کالیبراسیون استاتیک" },
  { id: 4,  key: "lab04_penhand",    group: "scene",  type: "Hand+Cls", icon: "🖊️", title: "خودکار در دست من است؟",               desc: "دست را پیدا می‌کند، ناحیه اطراف آن را برش می‌دهد و با طبقه‌بند تصویر، خودکار/مداد/گوشی را تشخیص می‌دهد؛ ماتریس TP/FP.", concept: "حسگر دودویی: دقت و فراخوانی" },
  { id: 5,  key: "lab05_objects",    group: "scene",  type: "Object",  icon: "📦", title: "شمارش و اندازه‌گیری اشیاء روی میز",      desc: "آشکارساز EfficientDet با ۸۰ کلاس COCO؛ شمارش، نرخ پرش شمارش و اندازه‌گیری طول اشیاء با یک شیء مرجع.", concept: "آستانه تصمیم و پایداری خروجی" },
  { id: 6,  key: "lab06_goniometer", group: "pose",   type: "Pose",    icon: "📐", title: "گونیامتر دیجیتال مفاصل",               desc: "زاویه آرنج، زانو، شانه و لگن؛ مقایسه زاویه دوبعدی تصویری با زاویه سه‌بعدی مختصات جهانی و ثبت دامنه حرکتی.", concept: "خطای تصویر (Projection)" },
  { id: 7,  key: "lab07_posture",    group: "pose",   type: "Pose",    icon: "🪑", title: "پایش ارگونومی نشستن پشت میز",           desc: "کالیبراسیون وضعیت درست، اندازه‌گیری انحراف سر و شانه، تایمر وضعیت نامناسب و هشدار صوتی.", concept: "پایش پیوسته و آلارم" },
  { id: 8,  key: "lab08_reps",       group: "pose",   type: "Pose",    icon: "🏋️", title: "شمارنده تمرین و تمپو",                 desc: "اسکات، جلوبازو و پرس سرشانه با ماشین حالت هیسترزیسی؛ ثبت مدت هر تکرار و عمق حرکت.", concept: "ماشین حالت و هیسترزیس" },
  { id: 9,  key: "lab09_jump",       group: "pose",   type: "Pose",    icon: "🦘", title: "اندازه‌گیری ارتفاع پرش",                 desc: "دو روش مستقل: زمان پرواز h = g·t²/8 و جابجایی لگن با مقیاس قد؛ عدم قطعیت ناشی از نرخ فریم.", concept: "دو روش مستقل برای یک کمیت" },
  { id: 10, key: "lab10_fingerrom",  group: "hand",   type: "Hand",    icon: "✋", title: "دامنه حرکتی ۱۵ مفصل انگشتان",            desc: "زاویه خمش MCP/PIP/DIP هر پنج انگشت از مختصات سه‌بعدی، نمودار میله‌ای زنده و جدول ROM.", concept: "اندازه‌گیری چندکاناله" },
  { id: 11, key: "lab11_handruler",  group: "hand",   type: "Hand",    icon: "📏", title: "خط‌کش دست با مختصات جهانی",             desc: "طول انگشتان، پهنای کف و وجب بر حسب سانتی‌متر از worldLandmarks؛ مقایسه با پیکسل و خط‌کش واقعی.", concept: "تغییرناپذیری مقیاس و خطای سیستماتیک" },
  { id: 12, key: "lab12_tremor",     group: "signal", type: "Hand",    icon: "〰️", title: "تحلیل لرزش دست با FFT",                  desc: "سری زمانی نوک انگشت، بازنمونه‌برداری یکنواخت، پنجره هنینگ و طیف؛ شبیه‌سازی آلیاسینگ با کاهش نرخ نمونه‌برداری.", concept: "نایکوئیست و آلیاسینگ" },
  { id: 13, key: "lab13_control",    group: "signal", type: "Hand",    icon: "🎛️", title: "حلقه کنترل PID با دست",                  desc: "فاصله نیشگون = نقطه کار؛ کنترل سطح مخزن شبیه‌سازی‌شده با PID؛ زمان خیز، فراجهش، زمان نشست و IAE.", concept: "سنسور در حلقه کنترل" },
  { id: 14, key: "lab14_headpose",   group: "face",   type: "Face",    icon: "🧭", title: "جهت سر و پایش توجه راننده",              desc: "Yaw/Pitch/Roll از ماتریس تبدیل چهره، صفرکردن، زمان نگاه خارج از جاده و قاعده ۲ ثانیه.", concept: "صفر کردن (Tare) و پنجره زمانی" },
  { id: 15, key: "lab15_drowsy",     group: "face",   type: "Face",    icon: "😴", title: "پایش خواب‌آلودگی: EAR، PERCLOS، خمیازه",   desc: "نسبت ابعادی چشم از ۶ نقطه، مقایسه با blendshape پلک، PERCLOS در پنجره ۶۰ ثانیه و تشخیص ریزخواب.", concept: "دو حسگر برای یک کمیت" },
  { id: 16, key: "lab16_blendshapes", group: "face",  type: "Face",    icon: "🎭", title: "۵۲ شاخص بیان چهره و تقارن",               desc: "نمودار زنده ۵۲ ضریب blendshape، انتخاب یک شاخص برای سری زمانی و شاخص عدم تقارن چپ/راست.", concept: "اندازه‌گیری غیرمستقیم" },
  { id: 17, key: "lab17_gaze",       group: "face",   type: "Face",    icon: "👁️", title: "ردیاب نگاه با کالیبراسیون ۹ نقطه‌ای",     desc: "موقعیت عنبیه درون چشم، کالیبراسیون ۹ نقطه‌ای با حداقل مربعات و اندازه‌گیری خطای نگاه روی صفحه.", concept: "کالیبراسیون چندنقطه‌ای" },
  { id: 18, key: "lab18_presence",   group: "scene",  type: "Segment", icon: "🚪", title: "حسگر حضور تصویری در برابر PIR",          desc: "سگمنت‌کردن بدن (حضور) در مقابل انرژی حرکت (شبیه PIR)؛ ثبت ورود و خروج و زمان اشغال.", concept: "اصل عملکرد حسگر" },
  { id: 19, key: "lab19_rppg",       group: "signal", type: "Face",    icon: "❤️", title: "ضربان قلب بدون تماس (rPPG)",             desc: "میانگین رنگ پوست پیشانی و گونه‌ها، روش‌های GREEN و CHROM، فیلتر باندگذر و قله طیف بر حسب ضربه در دقیقه.", concept: "استخراج سیگنال ضعیف از نویز" },
  { id: 20, key: "lab20_gesture",    group: "hand",   type: "Gesture", icon: "🤟", title: "ارزیابی طبقه‌بند ژست: ماتریس درهم‌ریختگی", desc: "پروتکل آزمون با برچسب واقعی، ماتریس درهم‌ریختگی ۸×۸، دقت، فراخوانی، F1، کاپای کوهن و تأخیر تشخیص.", concept: "ارزیابی سامانه طبقه‌بندی" },
];

export const GROUPS = {
  face:   { title: "چهره (Face Landmarker — ۴۷۸ نقطه + ۵۲ blendshape)", badge: "face" },
  hand:   { title: "دست (Hand Landmarker / Gesture Recognizer — ۲۱ نقطه)", badge: "hand" },
  pose:   { title: "بدن (Pose Landmarker — ۳۳ نقطه)", badge: "pose" },
  scene:  { title: "شیء و صحنه (Object Detector / Image Classifier / Segmenter)", badge: "concept" },
  signal: { title: "سیگنال و کنترل (FFT، rPPG، PID)", badge: "concept" },
};
