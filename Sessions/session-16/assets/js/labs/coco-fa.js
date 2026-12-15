/** نام فارسی کلاس‌های پرکاربرد COCO (آشکارساز EfficientDet-Lite0) */
const MAP = {
  person: "شخص", bicycle: "دوچرخه", car: "خودرو", motorcycle: "موتورسیکلت", bus: "اتوبوس", truck: "کامیون",
  "traffic light": "چراغ راهنمایی", bench: "نیمکت", bird: "پرنده", cat: "گربه", dog: "سگ",
  backpack: "کوله‌پشتی", umbrella: "چتر", handbag: "کیف دستی", tie: "کراوات", suitcase: "چمدان",
  "sports ball": "توپ", bottle: "بطری", "wine glass": "جام", cup: "لیوان", fork: "چنگال", knife: "چاقو",
  spoon: "قاشق", bowl: "کاسه", banana: "موز", apple: "سیب", orange: "پرتقال", carrot: "هویج",
  chair: "صندلی", couch: "مبل", "potted plant": "گلدان گیاه", bed: "تخت", "dining table": "میز",
  tv: "نمایشگر/تلویزیون", laptop: "لپ‌تاپ", mouse: "ماوس", remote: "کنترل از راه دور", keyboard: "صفحه‌کلید",
  "cell phone": "گوشی همراه", microwave: "مایکروویو", oven: "فر", sink: "سینک", refrigerator: "یخچال",
  book: "کتاب", clock: "ساعت", vase: "گلدان", scissors: "قیچی", "teddy bear": "عروسک", "hair drier": "سشوار",
  toothbrush: "مسواک",
};
export const cocoFa = (n) => MAP[n] || n;
