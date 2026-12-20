"""
gen_hardware.py — منبع واحد سخت‌افزار کیت میدانی زعفران (جلسه ۱۷)
از یک توصیف مدار، این خروجی‌ها ساخته می‌شود:
  hardware/kicad/saffron-kit.kicad_sch, .kicad_pro   (KiCad 7+)
  hardware/bom.csv
  assets/data/circuit.json                           (شماتیک تعاملی وب و نمایشگر سه‌بعدی)
"""
import json, uuid, csv, os, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
U = lambda: str(uuid.uuid4())
G = 2.54

# ---------------------------------------------------------------- symbols
# kind: "box" (left/right pins) | "two" (vertical 2-pin) | "power"
SYMS = {
    "ESP32_DevKitV1_30": dict(kind="box", w=30.48, ref="U", left=[
        (1, "EN"), (2, "VP/IO36"), (3, "VN/IO39"), (4, "IO34"), (5, "IO35"), (6, "IO32"), (7, "IO33"), (8, "IO25"),
        (9, "IO26"), (10, "IO27"), (11, "IO14"), (12, "IO12"), (13, "IO13"), (14, "GND"), (15, "VIN")],
        right=[(16, "IO23"), (17, "IO22/SCL"), (18, "TX0/IO1"), (19, "RX0/IO3"), (20, "IO21/SDA"), (21, "IO19"),
               (22, "IO18"), (23, "IO5"), (24, "TX2/IO17"), (25, "RX2/IO16"), (26, "IO4"), (27, "IO2"), (28, "IO15"),
               (29, "GND"), (30, "3V3")]),
    "MQ_Module": dict(kind="box", w=15.24, ref="M", left=[(1, "VCC"), (2, "GND")], right=[(3, "DO"), (4, "AO")]),
    "MLX90614_GY906": dict(kind="box", w=15.24, ref="M", left=[(1, "VIN"), (2, "GND")], right=[(3, "SCL"), (4, "SDA")]),
    "DHT22": dict(kind="box", w=15.24, ref="M", left=[(1, "VCC"), (4, "GND")], right=[(2, "DATA"), (3, "NC")]),
    "USB_C_Power": dict(kind="box", w=15.24, ref="J", left=[], right=[(1, "VBUS"), (2, "CC1"), (3, "CC2"), (4, "GND")]),
    "PMOS": dict(kind="box", w=10.16, ref="Q", left=[(1, "G")], right=[(2, "S"), (3, "D")]),
    "NMOS": dict(kind="box", w=10.16, ref="Q", left=[(1, "G")], right=[(3, "D"), (2, "S")]),
    "R": dict(kind="two", ref="R"), "C": dict(kind="two", ref="C"), "CP": dict(kind="two", ref="C"),
    "Fuse": dict(kind="two", ref="F"), "D_TVS": dict(kind="two", ref="D"),
    "+5V": dict(kind="power"), "+3V3": dict(kind="power"), "GND": dict(kind="power"),
}
PIN_TYPES = {"GND": "power_in", "VIN": "power_in", "VCC": "power_in", "3V3": "power_out", "VBUS": "power_out"}

def sym_pins(name):
    """pins -> list of (num, pname, x, y, angle, side) in symbol coords (Y up), endpoint coords."""
    s = SYMS[name]
    if s["kind"] == "two":
        return [(1, "~", 0, 3.81, 270, "top"), (2, "~", 0, -3.81, 90, "bottom")]
    if s["kind"] == "power":
        return [(1, name, 0, 0, 90 if name == "GND" else 270, "power")]
    n = max(len(s["left"]), len(s["right"]))
    top = (n - 1) / 2 * G
    out = []
    for i, (num, pn) in enumerate(s["left"]):
        out.append((num, pn, -(s["w"] / 2 + G), round(top - i * G, 2), 0, "left"))
    for i, (num, pn) in enumerate(s["right"]):
        out.append((num, pn, s["w"] / 2 + G, round(top - i * G, 2), 180, "right"))
    return out

def fnt(size=1.27, hide=False, justify=None):
    j = f" (justify {justify})" if justify else ""
    return f"(effects (font (size {size} {size})){j}{' hide' if hide else ''})"

def lib_symbol(name):
    s = SYMS[name]; full = f"SaffronKit:{name}"
    L = []
    if s["kind"] == "power":
        y = -1.27 if name == "GND" else 1.27
        L.append(f'(symbol "{full}" (power) (pin_names (offset 0)) (in_bom yes) (on_board yes)')
        L.append(f'(property "Reference" "#PWR" (at 0 {-3.81 if name=="GND" else 3.81} 0) {fnt(hide=True)})')
        L.append(f'(property "Value" "{name}" (at 0 {-3.81 if name=="GND" else 3.81} 0) {fnt()})')
        L.append(f'(property "Footprint" "" (at 0 0 0) {fnt(hide=True)})')
        L.append(f'(property "Datasheet" "" (at 0 0 0) {fnt(hide=True)})')
        if name == "GND":
            gfx = '(polyline (pts (xy 0 0) (xy 0 -1.27) (xy 1.27 -1.27) (xy 0 -2.54) (xy -1.27 -1.27) (xy 0 -1.27)) (stroke (width 0) (type default)) (fill (type none)))'
        else:
            gfx = '(polyline (pts (xy -0.762 1.27) (xy 0 2.54) (xy 0.762 1.27)) (stroke (width 0) (type default)) (fill (type none))) (polyline (pts (xy 0 0) (xy 0 2.54)) (stroke (width 0) (type default)) (fill (type none)))'
        L.append(f'(symbol "{name}_0_1" {gfx})')
        L.append(f'(symbol "{name}_1_1" (pin power_in line (at 0 0 {270 if name=="GND" else 90}) (length 0) hide (name "{name}" {fnt()}) (number "1" {fnt()})))')
        L.append(")")
        return "\n".join(L)
    pins = sym_pins(name)
    L.append(f'(symbol "{full}"' + (' (pin_numbers hide) (pin_names (offset 0) hide)' if s["kind"] == "two" else ' (pin_names (offset 1.016))') + ' (in_bom yes) (on_board yes)')
    if s["kind"] == "two":
        L.append(f'(property "Reference" "{s["ref"]}" (at 2.54 1.27 0) {fnt(justify="left")})')
        L.append(f'(property "Value" "{name}" (at 2.54 -1.27 0) {fnt(justify="left")})')
        L.append(f'(property "Footprint" "" (at 0 0 0) {fnt(hide=True)})')
        L.append(f'(property "Datasheet" "~" (at 0 0 0) {fnt(hide=True)})')
        if name == "D_TVS":
            body = '(polyline (pts (xy -1.27 1.27) (xy 1.27 1.27)) (stroke (width 0.254) (type default)) (fill (type none))) (polyline (pts (xy -1.27 -1.27) (xy 1.27 -1.27) (xy 0 1.27) (xy -1.27 -1.27)) (stroke (width 0.254) (type default)) (fill (type none)))'
        elif name in ("C", "CP"):
            body = '(polyline (pts (xy -1.524 0.508) (xy 1.524 0.508)) (stroke (width 0.3048) (type default)) (fill (type none))) (polyline (pts (xy -1.524 -0.508) (xy 1.524 -0.508)) (stroke (width 0.3048) (type default)) (fill (type none))) (polyline (pts (xy 0 2.54) (xy 0 0.508)) (stroke (width 0) (type default)) (fill (type none))) (polyline (pts (xy 0 -0.508) (xy 0 -2.54)) (stroke (width 0) (type default)) (fill (type none)))'
            if name == "CP":
                body += ' (polyline (pts (xy -1.016 1.524) (xy -0.508 1.524)) (stroke (width 0) (type default)) (fill (type none)))'
        else:
            body = '(rectangle (start -1.016 -2.54) (end 1.016 2.54) (stroke (width 0.254) (type default)) (fill (type none)))'
            if name == "Fuse":
                body += ' (polyline (pts (xy 0 2.54) (xy 0 -2.54)) (stroke (width 0) (type default)) (fill (type none)))'
        L.append(f'(symbol "{name}_0_1" {body})')
        pl = " ".join(f'(pin passive line (at {x} {y} {a}) (length 1.27) (name "~" {fnt()}) (number "{n}" {fnt()}))' for n, pn, x, y, a, side in pins)
        L.append(f'(symbol "{name}_1_1" {pl})')
        L.append(")")
        return "\n".join(L)
    n = max(len(s["left"]), len(s["right"]))
    h = n * G + G
    L.append(f'(property "Reference" "{s["ref"]}" (at 0 {h/2 + 1.27:.2f} 0) {fnt()})')
    L.append(f'(property "Value" "{name}" (at 0 {-h/2 - 1.27:.2f} 0) {fnt()})')
    L.append(f'(property "Footprint" "" (at 0 0 0) {fnt(hide=True)})')
    L.append(f'(property "Datasheet" "" (at 0 0 0) {fnt(hide=True)})')
    L.append(f'(symbol "{name}_0_1" (rectangle (start {-s["w"]/2} {h/2:.2f}) (end {s["w"]/2} {-h/2:.2f}) (stroke (width 0.254) (type default)) (fill (type background))))')
    pl = []
    for num, pn, x, y, a, side in pins:
        t = PIN_TYPES.get(pn, "bidirectional" if pn.startswith("IO") or pn in ("SDA", "SCL", "DATA") else "passive")
        if pn in ("AO", "DO"): t = "output"
        if pn == "NC": t = "no_connect"
        pl.append(f'(pin {t} line (at {x} {y} {a}) (length 2.54) (name "{pn}" {fnt()}) (number "{num}" {fnt()}))')
    L.append(f'(symbol "{name}_1_1" ' + " ".join(pl) + ")")
    L.append(")")
    return "\n".join(L)

# ---------------------------------------------------------------- circuit
FP = {
    "R": "Resistor_SMD:R_0805_2012Metric", "C": "Capacitor_SMD:C_0805_2012Metric", "CP": "Capacitor_Tantalum_SMD:CP_EIA-3528-21_Kemet-B",
    "Fuse": "Fuse:Fuse_1206_3216Metric", "D_TVS": "Diode_SMD:D_SMB", "PMOS": "Package_TO_SOT_SMD:SOT-23", "NMOS": "Package_TO_SOT_SMD:SOT-23",
    "USB_C_Power": "Connector_USB:USB_C_Receptacle_HRO_TYPE-C-31-M-12", "ESP32_DevKitV1_30": "SaffronKit:ESP32_DevKitV1_30pin_2x15_P2.54",
    "MQ_Module": "Connector_PinHeader_2.54mm:PinHeader_1x04_P2.54mm_Vertical", "MLX90614_GY906": "Connector_PinHeader_2.54mm:PinHeader_1x04_P2.54mm_Vertical",
    "DHT22": "Connector_PinHeader_2.54mm:PinHeader_1x04_P2.54mm_Vertical",
}
# (ref, symbol, value, (x, y), {pin: net}, desc_fa, block)
C = [
    ("J1", "USB_C_Power", "USB-C 5V in", (50.8, 60.96), {1: "VBUS_IN", 2: "CC1", 3: "CC2", 4: "GND"},
     "ورودی تغذیه USB-C فقط برق (از پاوربانک یا شارژر ۵ ولت). مقاومت‌های ۵٫۱k روی CC به منبع USB-C می‌گویند «من یک مصرف‌کننده‌ام» تا ۵ ولت را روشن کند.", "power"),
    ("R13", "R", "5.1k", (73.66, 60.96), {1: "CC1", 2: "GND"}, "پایین‌کش CC1 — شناسایی مصرف‌کننده در استاندارد USB-C (Rd = 5.1kΩ).", "power"),
    ("R14", "R", "5.1k", (86.36, 60.96), {1: "CC2", 2: "GND"}, "پایین‌کش CC2 — برای کابل وارونه.", "power"),
    ("F1", "Fuse", "PTC 0.75A", (101.6, 60.96), {1: "VBUS_IN", 2: "+5V"}, "فیوز قابل‌بازگشت (PTC): اگر جریان از حد بگذرد گرم و پرمقاومت می‌شود و پس از سرد شدن دوباره وصل می‌کند.", "power"),
    ("D1", "D_TVS", "SMBJ5.0A", (116.84, 60.96), {1: "+5V", 2: "GND"}, "دیود TVS: ضربه‌های ولتاژ (ESD، اتصال کابل) را به زمین می‌برد تا ESP32 و منبع آسیب نبینند.", "power"),
    ("C1", "CP", "100uF", (132.08, 60.96), {1: "+5V", 2: "GND"}, "خازن حجیم ورودی: افت ولتاژ لحظه‌ای هنگام روشن شدن هیترها و ارسال WiFi را جبران می‌کند.", "power"),
    ("C2", "C", "100nF", (147.32, 60.96), {1: "+5V", 2: "GND"}, "خازن دکوپلینگ فرکانس بالا روی ریل ۵ ولت.", "power"),

    ("Q1", "PMOS", "AO3401", (73.66, 160.02), {1: "Q1_GATE", 2: "+5V", 3: "HEAT_5V"},
     "سوییچ سمت بالای (high-side) هیترهای MQ: ماسفت کانال P. وقتی گیت پایین کشیده شود، ۵ ولت به هیترها می‌رسد.", "heater"),
    ("R1", "R", "10k", (53.34, 149.86), {1: "+5V", 2: "Q1_GATE"}, "بالاکش گیت Q1 به ۵ ولت: در حالت پیش‌فرض (بوت، ریست) هیترها خاموش می‌مانند.", "heater"),
    ("Q2", "NMOS", "2N7002", (48.26, 182.88), {1: "Q2_GATE", 2: "GND", 3: "Q1_GATE"},
     "مبدل سطح: خروجی ۳٫۳ ولتی ESP32 نمی‌تواند گیت ماسفت P را که به ۵ ولت بالاکش شده مستقیم کنترل کند؛ Q2 گیت Q1 را به زمین می‌کشد.", "heater"),
    ("R2", "R", "1k", (27.94, 182.88), {1: "HEAT_EN", 2: "Q2_GATE"}, "مقاومت سری گیت: محدودکردن جریان شارژ خازن گیت و نوسان.", "heater"),
    ("R3", "R", "100k", (38.1, 198.12), {1: "Q2_GATE", 2: "GND"}, "پایین‌کش گیت Q2: وقتی پایه ESP32 هنوز تعریف نشده (بوت) Q2 خاموش بماند.", "heater"),
    ("C3", "CP", "47uF", (96.52, 167.64), {1: "HEAT_5V", 2: "GND"}, "خازن نزدیک سنسورها برای جریان هجومی هیترها (Inrush).", "heater"),

    ("U1", "ESP32_DevKitV1_30", "ESP32 DevKit V1 (30-pin)", (203.2, 127.0),
     {4: "ADC_MQ135", 5: "ADC_MQ3", 6: "ADC_MQ137", 9: "HEAT_EN", 14: "GND", 15: "+5V",
      17: "I2C_SCL", 20: "I2C_SDA", 26: "DHT_DATA", 29: "GND", 30: "+3V3"},
     "مغز کیت: ESP32-WROOM-32 روی DevKit V1 با مبدل USB-UART و رگولاتور 3.3V داخلی. سنسورهای آنالوگ فقط روی ADC1 نشسته‌اند تا با WiFi تداخل نکنند.", "mcu"),
    ("C7", "C", "10uF", (243.84, 165.1), {1: "+3V3", 2: "GND"}, "خازن ذخیره ریل 3.3V برای جریان‌های لحظه‌ای سنسورها.", "mcu"),
    ("C8", "C", "100nF", (254.0, 165.1), {1: "+3V3", 2: "GND"}, "دکوپلینگ 3.3V نزدیک سنسورهای I2C.", "mcu"),

    ("M1", "MQ_Module", "MQ-135", (337.82, 55.88), {1: "HEAT_5V", 2: "GND", 3: None, 4: "MQ135_AO"},
     "ماژول MQ-135 (کیفیت هوا/NH3/VOC). هیتر داخلی ۵ ولت ~۱۵۰mA. خروجی AO ولتاژ روی مقاومت بار RL است و تا ۵ ولت بالا می‌رود.", "sensors"),
    ("R4", "R", "10k", (299.72, 50.8), {1: "MQ135_AO", 2: "ADC_MQ135"}, "بالای تقسیم‌کننده: ۵V × 20/(10+20) = 3.33V — محافظت ورودی 3.3V ESP32.", "sensors"),
    ("R5", "R", "20k", (284.48, 63.5), {1: "ADC_MQ135", 2: "GND"}, "پایین تقسیم‌کننده ولتاژ MQ-135.", "sensors"),
    ("C4", "C", "100nF", (274.32, 63.5), {1: "ADC_MQ135", 2: "GND"}, "با مقاومت معادل ۶٫۷k یک فیلتر پایین‌گذر RC با فرکانس قطع ~۲۴۰Hz و ذخیره بار برای نمونه‌بردار ADC می‌سازد.", "sensors"),
    ("M2", "MQ_Module", "MQ-3", (337.82, 101.6), {1: "HEAT_5V", 2: "GND", 3: None, 4: "MQ3_AO"},
     "ماژول MQ-3 (الکل/ترکیبات فرار). همان ساختار MQ-135 با لایه حسگر متفاوت.", "sensors"),
    ("R6", "R", "10k", (299.72, 96.52), {1: "MQ3_AO", 2: "ADC_MQ3"}, "تقسیم‌کننده ولتاژ MQ-3 (بالا).", "sensors"),
    ("R7", "R", "20k", (284.48, 109.22), {1: "ADC_MQ3", 2: "GND"}, "تقسیم‌کننده ولتاژ MQ-3 (پایین).", "sensors"),
    ("C5", "C", "100nF", (274.32, 109.22), {1: "ADC_MQ3", 2: "GND"}, "فیلتر RC ورودی ADC (MQ-3).", "sensors"),
    ("M3", "MQ_Module", "MQ-137", (337.82, 147.32), {1: "HEAT_5V", 2: "GND", 3: None, 4: "MQ137_AO"},
     "ماژول MQ-137 (آمونیاک NH3).", "sensors"),
    ("R8", "R", "10k", (299.72, 142.24), {1: "MQ137_AO", 2: "ADC_MQ137"}, "تقسیم‌کننده ولتاژ MQ-137 (بالا).", "sensors"),
    ("R9", "R", "20k", (284.48, 154.94), {1: "ADC_MQ137", 2: "GND"}, "تقسیم‌کننده ولتاژ MQ-137 (پایین).", "sensors"),
    ("C6", "C", "100nF", (274.32, 154.94), {1: "ADC_MQ137", 2: "GND"}, "فیلتر RC ورودی ADC (MQ-137).", "sensors"),

    ("M4", "MLX90614_GY906", "MLX90614 (GY-906)", (337.82, 203.2), {1: "+3V3", 2: "GND", 3: "I2C_SCL", 4: "I2C_SDA"},
     "دماسنج فروسرخ بدون تماس. خروجی دیجیتال SMBus (سازگار با I2C) با آدرس پیش‌فرض 0x5A. ماژول GY-906 رگولاتور و مقاومت‌های بالاکش دارد.", "sensors"),
    ("R10", "R", "4.7k", (297.18, 190.5), {1: "+3V3", 2: "I2C_SCL"}, "بالاکش SCL — خط I2C از نوع درین‌باز است. اگر ماژول خودش بالاکش دارد، این قطعه نصب نشود (DNP).", "sensors"),
    ("R11", "R", "4.7k", (307.34, 190.5), {1: "+3V3", 2: "I2C_SDA"}, "بالاکش SDA (اختیاری/DNP).", "sensors"),
    ("M5", "DHT22", "DHT22 / AM2302", (337.82, 236.22), {1: "+3V3", 2: "DHT_DATA", 3: None, 4: "GND"},
     "سنسور دما و رطوبت هوا با پروتکل تک‌سیمه اختصاصی؛ حداقل ۲ ثانیه بین دو خوانش.", "sensors"),
    ("R12", "R", "10k", (307.34, 226.06), {1: "+3V3", 2: "DHT_DATA"}, "بالاکش خط داده DHT22.", "sensors"),
]

NET_DESC = {
    "VBUS_IN": "۵ ولت خام کانکتور USB-C پیش از فیوز.",
    "+5V": "ریل اصلی ۵ ولت پس از فیوز و TVS؛ تغذیه VIN برد ESP32 و ورودی سوییچ هیتر.",
    "HEAT_5V": "۵ ولت سوییچ‌شده هیترهای سه سنسور MQ (~۴۵۰mA در مجموع).",
    "Q1_GATE": "گیت ماسفت P؛ HIGH = هیتر خاموش، LOW = روشن.",
    "Q2_GATE": "گیت ماسفت N مبدل سطح.",
    "HEAT_EN": "فرمان روشن‌کردن هیترها از GPIO26 (HIGH = روشن).",
    "MQ135_AO": "خروجی آنالوگ MQ-135 (۰ تا ۵ ولت).", "MQ3_AO": "خروجی آنالوگ MQ-3 (۰ تا ۵ ولت).", "MQ137_AO": "خروجی آنالوگ MQ-137 (۰ تا ۵ ولت).",
    "ADC_MQ135": "ولتاژ تقسیم‌شده (حداکثر ۳٫۳۳V) به GPIO34 / ADC1_CH6.",
    "ADC_MQ3": "ولتاژ تقسیم‌شده به GPIO35 / ADC1_CH7.", "ADC_MQ137": "ولتاژ تقسیم‌شده به GPIO32 / ADC1_CH4.",
    "I2C_SDA": "داده I2C (GPIO21).", "I2C_SCL": "کلاک I2C (GPIO22).", "DHT_DATA": "خط داده تک‌سیمه DHT22 (GPIO4).",
    "+3V3": "خروجی رگولاتور 3.3V روی برد DevKit؛ تغذیه MLX و DHT22.", "GND": "زمین مشترک همه مدارها.",
    "CC1": "پایه پیکربندی USB-C ۱.", "CC2": "پایه پیکربندی USB-C ۲.",
}
POWER_NETS = {"+5V", "+3V3", "GND"}

# ---- pin descriptions for web (ESP32 + modules)
ESP_PIN_DESC = {
    1: ("EN", "ریست (Enable). LOW = ریست تراشه. روی DevKit به دکمه EN و یک شبکه RC وصل است.", "ctrl"),
    2: ("GPIO36 / VP", "ورودی فقط؛ ADC1_CH0؛ بدون مقاومت pull داخلی. در این کیت آزاد.", "adc1"),
    3: ("GPIO39 / VN", "ورودی فقط؛ ADC1_CH3؛ بدون pull داخلی. آزاد.", "adc1"),
    4: ("GPIO34", "ورودی فقط؛ ADC1_CH6. در کیت: ولتاژ تقسیم‌شده MQ-135.", "used"),
    5: ("GPIO35", "ورودی فقط؛ ADC1_CH7. در کیت: MQ-3.", "used"),
    6: ("GPIO32", "ADC1_CH4، Touch9، اتصال کریستال 32kHz. در کیت: MQ-137.", "used"),
    7: ("GPIO33", "ADC1_CH5، Touch8. آزاد برای سنسور آنالوگ چهارم (مثلاً رطوبت خاک).", "adc1"),
    8: ("GPIO25", "DAC1 (۸ بیتی)، ADC2_CH8. ADC2 هنگام روشن بودن WiFi قابل استفاده نیست.", "adc2"),
    9: ("GPIO26", "DAC2، ADC2_CH9. در کیت: HEAT_EN — فرمان روشن/خاموش هیترها (خروجی دیجیتال، پس مشکلی با WiFi ندارد).", "used"),
    10: ("GPIO27", "ADC2_CH7، Touch7. آزاد.", "adc2"),
    11: ("GPIO14", "ADC2_CH6، HSPI CLK. در لحظه بوت سیگنال PWM خروجی می‌دهد.", "adc2"),
    12: ("GPIO12 / MTDI", "پایه Strapping: سطح آن در بوت ولتاژ فلش را تعیین می‌کند. اگر در بوت HIGH باشد، ممکن است برد بوت نشود. بالاکش نکنید.", "strap"),
    13: ("GPIO13", "ADC2_CH4، HSPI MOSI. آزاد.", "adc2"),
    14: ("GND", "زمین.", "pwr"),
    15: ("VIN", "ورودی ۵ ولت به رگولاتور داخلی (معمولاً AMS1117-3.3). در کیت به ریل +5V وصل است.", "used"),
    16: ("GPIO23", "VSPI MOSI. آزاد.", "gpio"),
    17: ("GPIO22", "SCL پیش‌فرض I2C در Arduino. در کیت: کلاک MLX90614.", "used"),
    18: ("TX0 / GPIO1", "UART0 TX — به مبدل USB متصل است و جریان JSON به گوشی از همین مسیر می‌رود. استفاده نکنید.", "uart"),
    19: ("RX0 / GPIO3", "UART0 RX — مسیر برنامه‌ریزی و فرمان از گوشی.", "uart"),
    20: ("GPIO21", "SDA پیش‌فرض I2C. در کیت: داده MLX90614.", "used"),
    21: ("GPIO19", "VSPI MISO. آزاد.", "gpio"),
    22: ("GPIO18", "VSPI CLK. آزاد.", "gpio"),
    23: ("GPIO5", "پایه Strapping (زمان‌بندی SDIO) و VSPI CS؛ در بوت PWM می‌دهد.", "strap"),
    24: ("TX2 / GPIO17", "UART2 TX — مناسب برای ماژول GPS یا LoRa.", "uart"),
    25: ("RX2 / GPIO16", "UART2 RX.", "uart"),
    26: ("GPIO4", "ADC2_CH0، Touch0. در کیت: داده DHT22.", "used"),
    27: ("GPIO2", "پایه Strapping؛ LED آبی روی برد. برای ورود به حالت دانلود باید LOW یا شناور باشد.", "strap"),
    28: ("GPIO15 / MTDO", "پایه Strapping؛ کنترل لاگ بوت روی UART0.", "strap"),
    29: ("GND", "زمین.", "pwr"),
    30: ("3V3", "خروجی رگولاتور 3.3 ولت برد. در کیت: تغذیه MLX90614 و DHT22. هرگز ۵ ولت به این پایه ندهید.", "used"),
}
MOD_PIN_DESC = {
    "MQ_Module": {1: "VCC — تغذیه ۵ ولت هیتر و مدار مقایسه‌گر.", 2: "GND — زمین.",
                  3: "DO — خروجی دیجیتال مقایسه‌گر LM393 با آستانه پتانسیومتر روی ماژول. در کیت استفاده نشده.",
                  4: "AO — خروجی آنالوگ: ولتاژ روی مقاومت بار RL. با افزایش گاز، Rs کم و AO زیاد می‌شود."},
    "MLX90614_GY906": {1: "VIN — تغذیه (ماژول GY-906 رگولاتور دارد؛ اینجا 3.3V).", 2: "GND — زمین.",
                       3: "SCL — کلاک SMBus/I2C، حداکثر 100kHz.", 4: "SDA — داده SMBus/I2C؛ آدرس پیش‌فرض 0x5A."},
    "DHT22": {1: "VCC — تغذیه 3.3 تا 6 ولت.", 2: "DATA — خط داده تک‌سیمه با بالاکش 10kΩ.", 3: "NC — بدون اتصال.", 4: "GND — زمین."},
}

BLOCKS = [("POWER INPUT: USB-C 5V, PTC fuse, TVS, bulk caps", 25.4, 38.1, 157.48, 76.2),
          ("MQ HEATER HIGH-SIDE SWITCH (GPIO26 -> 2N7002 -> AO3401)", 15.24, 132.08, 111.76, 213.36),
          ("ESP32 DevKit V1 (30-pin): ADC1 for analog, I2C 21/22", 160.02, 78.74, 264.16, 175.26),
          ("GAS SENSORS: MQ-135 / MQ-3 / MQ-137 + 10k/20k divider + 100nF", 264.16, 35.56, 365.76, 170.18),
          ("IR TEMPERATURE (I2C 0x5A) + AIR T/RH (DHT22)", 284.48, 180.34, 365.76, 248.92)]

# ---------------------------------------------------------------- write schematic
def r(v): return round(v, 2)

def build_sch():
    root = U()
    lib_names = sorted({c[1] for c in C} | {"+5V", "+3V3", "GND"})
    parts = ['(kicad_sch (version 20230121) (generator eeschema)', f'(uuid {root})', '(paper "A3")',
             '(title_block (title "Saffron Field Kit - ESP32 Sensor Carrier") (date "2026-12-20") (rev "1.0")'
             ' (company "University of Torbat Heydarieh - Measurement & Control Systems, Session 17")'
             ' (comment 1 "Instructor: Dr. Masoud Goharimanesh") (comment 2 "Label-based connectivity: equal net labels are connected")'
             ' (comment 3 "MQ analog outputs pass 10k/20k dividers (5V -> 3.33V max) + 100nF RC before ADC1"))',
             "(lib_symbols"] + [lib_symbol(n) for n in lib_names] + [")"]
    pwr_i = [0]
    netpins = {}

    def place_power(net, x, y):
        pwr_i[0] += 1
        ref = f"#PWR{pwr_i[0]:02d}"
        ry = -3.81 if net == "GND" else 3.81
        return (f'(symbol (lib_id "SaffronKit:{net}") (at {r(x)} {r(y)} 0) (unit 1) (in_bom yes) (on_board yes) (dnp no) (uuid {U()})'
                f' (property "Reference" "{ref}" (at {r(x)} {r(y - ry)} 0) {fnt(hide=True)})'
                f' (property "Value" "{net}" (at {r(x)} {r(y - ry)} 0) {fnt()})'
                f' (property "Footprint" "" (at {r(x)} {r(y)} 0) {fnt(hide=True)})'
                f' (property "Datasheet" "" (at {r(x)} {r(y)} 0) {fnt(hide=True)})'
                f' (pin "1" (uuid {U()}))'
                f' (instances (project "saffron-kit" (path "/{root}" (reference "{ref}") (unit 1)))))')

    for ref, sym, val, (X, Y), conn, desc, block in C:
        pins = sym_pins(sym)
        s = SYMS[sym]
        if s["kind"] == "two":
            refat, valat = (X + 2.54, Y - 1.27), (X + 2.54, Y + 1.27)
        else:
            n = max(len(s["left"]), len(s["right"])); h = n * G + G
            refat, valat = (X, Y - h / 2 - 1.27), (X, Y + h / 2 + 1.27)
        just = ' (justify left)' if s["kind"] == "two" else ''
        parts.append(
            f'(symbol (lib_id "SaffronKit:{sym}") (at {r(X)} {r(Y)} 0) (unit 1) (in_bom yes) (on_board yes) (dnp {"yes" if ref in ("R10","R11") else "no"}) (uuid {U()})'
            f' (property "Reference" "{ref}" (at {r(refat[0])} {r(refat[1])} 0) (effects (font (size 1.27 1.27)){just}))'
            f' (property "Value" "{val}" (at {r(valat[0])} {r(valat[1])} 0) (effects (font (size 1.27 1.27)){just}))'
            f' (property "Footprint" "{FP.get(sym, "")}" (at {r(X)} {r(Y)} 0) {fnt(hide=True)})'
            f' (property "Datasheet" "" (at {r(X)} {r(Y)} 0) {fnt(hide=True)})'
            + "".join(f' (pin "{p[0]}" (uuid {U()}))' for p in pins)
            + f' (instances (project "saffron-kit" (path "/{root}" (reference "{ref}") (unit 1)))))')
        for num, pn, px, py, ang, side in pins:
            ex, ey = X + px, Y - py   # endpoint in schematic coords
            net = conn.get(num, "__nc__") if num in conn else None
            if net is None or net == "__nc__":
                if sym == "ESP32_DevKitV1_30" or net is None:
                    parts.append(f'(no_connect (at {r(ex)} {r(ey)}) (uuid {U()}))')
                continue
            netpins.setdefault(net, []).append((ref, num))
            dx, dy = {"left": (-G, 0), "right": (G, 0), "top": (0, -G), "bottom": (0, G)}[side]
            sx, sy = ex + dx, ey + dy
            parts.append(f'(wire (pts (xy {r(ex)} {r(ey)}) (xy {r(sx)} {r(sy)})) (stroke (width 0) (type default)) (uuid {U()}))')
            if net in POWER_NETS:
                parts.append(place_power(net, sx, sy))
            else:
                ang_l = {"left": 180, "right": 0, "top": 90, "bottom": 270}[side]
                jl = "right bottom" if ang_l in (180, 270) else "left bottom"
                parts.append(f'(label "{net}" (at {r(sx)} {r(sy)} {ang_l}) (fields_autoplaced) (effects (font (size 1.27 1.27)) (justify {jl})) (uuid {U()}))')

    # block frames + titles
    blocks = BLOCKS
    for title, x1, y1, x2, y2 in blocks:
        parts.append(f'(rectangle (start {x1} {y1}) (end {x2} {y2}) (stroke (width 0.254) (type dash) (color 72 72 180 1)) (fill (type none)) (uuid {U()}))')
        parts.append(f'(text "{title}" (at {x1 + 1.27} {y1 + 2.54} 0) (effects (font (size 1.778 1.778) bold) (justify left bottom)) (uuid {U()}))')
    parts.append(f'(text "Saffron Field Kit v1.0 - all analog sensors on ADC1 (WiFi-safe). Never feed 5V into ESP32 GPIO." (at 25.4 279.4 0) (effects (font (size 2.54 2.54)) (justify left bottom)) (uuid {U()}))')
    parts.append('(sheet_instances (path "/" (page "1")))')
    parts.append(")")
    return "\n".join(parts), netpins

def main():
    os.makedirs(f"{OUT}/hardware/kicad", exist_ok=True); os.makedirs(f"{OUT}/assets/data", exist_ok=True)
    sch, netpins = build_sch()
    open(f"{OUT}/hardware/kicad/saffron-kit.kicad_sch", "w").write(sch)
    pro = {"meta": {"filename": "saffron-kit.kicad_pro", "version": 1}, "schematic": {"legacy_lib_dir": "", "legacy_lib_list": []},
           "sheets": [[str(uuid.uuid4()), ""]], "text_variables": {}, "boards": [], "libraries": {"pinned_footprint_libs": [], "pinned_symbol_libs": []},
           "net_settings": {"classes": [{"name": "Default", "clearance": 0.2, "track_width": 0.25, "via_diameter": 0.6, "via_drill": 0.3},
                                        {"name": "Power", "clearance": 0.25, "track_width": 0.6, "via_diameter": 0.8, "via_drill": 0.4}],
                            "meta": {"version": 3}, "netclass_patterns": [{"netclass": "Power", "pattern": n} for n in ["+5V", "HEAT_5V", "GND", "VBUS_IN"]]}}
    json.dump(pro, open(f"{OUT}/hardware/kicad/saffron-kit.kicad_pro", "w"), indent=2)
    # BOM
    with open(f"{OUT}/hardware/bom.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f); w.writerow(["Reference", "Value", "Footprint", "Block", "Description (FA)"])
        for ref, sym, val, pos, conn, desc, block in C:
            w.writerow([ref, val, FP.get(sym, ""), block, desc])
    # JSON for web
    comps = []
    for ref, sym, val, (X, Y), conn, desc, block in C:
        pins = []
        for num, pn, px, py, ang, side in sym_pins(sym):
            if sym == "ESP32_DevKitV1_30":
                name, pdesc, cat = ESP_PIN_DESC[num]
            elif sym in MOD_PIN_DESC:
                name, pdesc, cat = pn, MOD_PIN_DESC[sym][num], "mod"
            else:
                name, pdesc, cat = str(num), "", "pass"
            pins.append({"num": num, "name": name, "label": pn, "x": px, "y": py, "side": side, "net": conn.get(num), "desc": pdesc, "cat": cat})
        comps.append({"ref": ref, "sym": sym, "value": val, "x": X, "y": Y, "desc": desc, "block": block, "fp": FP.get(sym, ""),
                      "w": SYMS[sym].get("w", 0), "kind": SYMS[sym]["kind"], "pins": pins})
    json.dump({"blocks": [dict(t=t, x1=x1, y1=y1, x2=x2, y2=y2) for t, x1, y1, x2, y2 in BLOCKS], "components": comps, "nets": {k: {"desc": NET_DESC.get(k, ""), "pins": v} for k, v in netpins.items()}},
              open(f"{OUT}/assets/data/circuit.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("components", len(comps), "nets", len(netpins))

main()
