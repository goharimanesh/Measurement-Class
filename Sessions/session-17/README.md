# جلسه هفدهم — سیستم‌های اندازه‌گیری و کنترل
## کیت میدانی زعفران با ESP32

مدرس: دکتر مسعود گوهری‌منش — دانشیار گروه مهندسی مکانیک، دانشگاه تربت حیدریه

### اجرا
- **محلی:** در همین پوشه `python -m http.server 8000` و سپس `http://localhost:8000` (باز کردن مستقیم فایل با دوبار کلیک، بارگذاری JSON و STL را مسدود می‌کند).
- **GitHub Pages:** کل پوشه را در مخزن (مثلاً `Measurement-Class/session-17/`) قرار دهید. فایل `.nojekyll` از قبل هست.
- کتابخانه‌ها از jsDelivr با نسخه ثابت بارگذاری می‌شوند: GSAP + ScrollTrigger، Lenis، ECharts، Swiper، Three.js، KaTeX، highlight.js.

### نقشه فایل‌ها
| مسیر | محتوا |
|---|---|
| `index.html` | صفحه اصلی (۱۵ بخش، ۱۳ اسلاید، ۹ داشبورد) |
| `assets/js/data.js` | داده‌های تاریخچه، سنسورها، دیتاشیت‌ها، منحنی‌های MQ، زیبایان خفته |
| `assets/js/dashboards.js` | ۹ داشبورد ECharts |
| `assets/js/pinout.js` | پین‌اوت تعاملی ESP32 DevKit V1 |
| `assets/js/schematic.js` | شماتیک تعاملی (کلیک روی قطعه/پایه/شبکه) |
| `assets/js/kit3d.js` | نمایشگر سه‌بعدی کیت + STL، ۱۳ نقطه داغ، کلیک روی پایه‌ها |
| `assets/data/circuit.json` | منبع واحد اتصالات (تولیدشده از `gen_hardware.py`) |
| `hardware/kicad/` | پروژه KiCad 7 (فایل `.kicad_pro` را باز کنید) |
| `hardware/saffron-kit-schematic.pdf` · `saffron-kit.net` · `bom.csv` | خروجی‌های شماتیک، نت‌لیست و فهرست قطعات |
| `hardware/stl/` | بدنه، درب و مکعب کالیبراسیون (همه watertight) |
| `hardware/tools/` | اسکریپت‌های تولید KiCad/JSON و STL |
| `firmware/saffron_kit/saffron_kit.ino` | فرم‌ور Arduino-ESP32 (خروجی JSON روی سریال) |

### بازتولید سخت‌افزار
```bash
pip install manifold3d trimesh numpy
python hardware/tools/gen_hardware.py .   # schematic + circuit.json + BOM (run from the site root)
python hardware/tools/gen_stl.py .        # STL + enclosure.json
kicad-cli sch export pdf hardware/kicad/saffron-kit.kicad_sch
```

### چاپ سه‌بعدی
PETG یا ASA (برای فضای باز)، لایه ۰٫۲ mm، دیواره ۳ خط، پرشدگی ۲۵٪؛ درب را برعکس چاپ کنید. ابتدا مکعب ۲۰ mm را برای کالیبراسیون ابعادی چاپ کنید.

### نکته‌ها
- ضرایب منحنی‌های MQ از نمودارهای دیتاشیت برداشت شده و تقریبی‌اند؛ برای اندازه‌گیری واقعی باید سنسور کالیبره شود.
- منحنی‌های ADC در داشبورد مدل آموزشی‌اند، نه داده اندازه‌گیری‌شده.
- برای اتصال به ESP32 واقعی در بخش فرم‌ور، Chrome یا Edge دسکتاپ (Web Serial) لازم است.
