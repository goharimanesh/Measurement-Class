"""
gen_stl.py — جعبه کیت میدانی زعفران (مختصات مونتاژ، میلی‌متر)
بدنه: 120×80×36 ، درب: 2.4 + لبه 3 ، مکعب کالیبراسیون 20mm با سوراخ M3
خروجی‌ها در مختصات مونتاژ هستند (برای نمایشگر سه‌بعدی). درب را برای چاپ برعکس کنید.
"""
import sys, os, json
import numpy as np, trimesh
from manifold3d import Manifold, CrossSection

OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
os.makedirs(f"{OUT}/hardware/stl", exist_ok=True)
SEG = 48

L, Wd, H = 120.0, 80.0, 36.0      # بدنه
T, FLOOR, R = 2.4, 2.4, 5.0       # دیواره، کف، شعاع گوشه
LID_T, LIP_H, LIP_T, CLR = 2.4, 3.0, 1.2, 0.2

def cyl(r, h, x, y, z=0.0, seg=SEG):
    return Manifold.cylinder(h, r, r, seg).translate([x, y, z])

def box(x0, y0, z0, x1, y1, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])

def rrect(x0, y0, x1, y1, r, z0, z1):
    pts = [cyl(r, z1 - z0, x, y, z0) for x, y in [(x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)]]
    return Manifold.batch_hull(pts)

BOSS = [(5.5, 5.5), (L - 5.5, 5.5), (5.5, Wd - 5.5), (L - 5.5, Wd - 5.5)]
PCB = dict(x0=5.0, y0=5.0, x1=115.0, y1=75.0, z=7.4, t=1.6, notch=5.0)
STANDOFF = [(12.0, 12.0), (108.0, 12.0), (12.0, 68.0), (108.0, 68.0)]

# ---- ویژگی‌ها (برای نمایشگر سه‌بعدی هم صادر می‌شوند)
F = {
    "usb_esp_slot": dict(wall="-x", y=56.25, z=20.2, w=12.0, h=8.0, desc="شیار کابل USB برد ESP32 (داده به گوشی)"),
    "usbc_slot": dict(wall="-x", y=20.0, z=10.8, w=10.5, h=5.0, desc="شیار USB-C ورودی تغذیه"),
    "mlx_window": dict(wall="+x", y=25.75, z=20.5, d=10.0, desc="پنجره MLX90614 (FOV ماژول BAA = ۹۰°)"),
    "dht_vents": dict(wall="+x", y0=46.0, y1=70.0, z0=12.0, z1=26.0, n=6, desc="شیارهای تهویه DHT22"),
    "lid_grille": [dict(cx=cx, y0=14.0, y1=34.0, n=5) for cx in (20.0, 44.0, 68.0)],
}

def body():
    outer = rrect(0, 0, L, Wd, R, 0, H)
    inner = rrect(T, T, L - T, Wd - T, R - T, FLOOR, H + 1)
    b = outer - inner
    for x, y in BOSS:                                   # پایه پیچ درب
        b = b + (cyl(3.5, H - FLOOR, x, y, FLOOR) - cyl(1.25, 14, x, y, H - 14 + 0.01))
    for x, y in STANDOFF:                               # پایه PCB
        b = b + (cyl(3.0, PCB["z"] - FLOOR, x, y, FLOOR) - cyl(1.25, 10, x, y, FLOOR + 0.6))
    # شیار USB برد ESP32 و USB-C
    for k in ("usb_esp_slot", "usbc_slot"):
        f = F[k]; b = b - box(-1, f["y"] - f["w"] / 2, f["z"] - f["h"] / 2, T + 1, f["y"] + f["w"] / 2, f["z"] + f["h"] / 2)
    # پنجره MLX
    f = F["mlx_window"]
    b = b - Manifold.cylinder(T + 2, f["d"] / 2, f["d"] / 2, SEG).rotate([0, 90, 0]).translate([L - T - 1, f["y"], f["z"]])
    # شیارهای تهویه DHT
    f = F["dht_vents"]; step = (f["y1"] - f["y0"]) / f["n"]
    for i in range(f["n"]):
        yc = f["y0"] + step * (i + 0.5)
        b = b - box(L - T - 1, yc - 1.0, f["z0"], L + 1, yc + 1.0, f["z1"])
    # شکاف تسمه در کف (برای بستن به میخ مزرعه)
    for y in (22.0, 58.0):
        b = b - box(50, y - 1.5, -1, 70, y + 1.5, FLOOR + 1)
    return b

def lid():
    plate = rrect(0, 0, L, Wd, R, H, H + LID_T)
    lo = rrect(T + CLR, T + CLR, L - T - CLR, Wd - T - CLR, R - T - CLR, H - LIP_H, H)
    li = rrect(T + CLR + LIP_T, T + CLR + LIP_T, L - T - CLR - LIP_T, Wd - T - CLR - LIP_T, max(R - T - CLR - LIP_T, 0.5), H - LIP_H - 1, H + 0.01)
    lip = lo - li
    for x, y in BOSS:
        lip = lip - cyl(4.0, LIP_H + 2, x, y, H - LIP_H - 1)
    d = plate + lip
    for x, y in BOSS:   # سوراخ پیچ + خزینه
        d = d - cyl(1.7, LID_T + 4, x, y, H - 1) - Manifold.cylinder(1.2, 1.7, 3.1, SEG).translate([x, y, H + LID_T - 1.2 + 0.01])
    for g in F["lid_grille"]:   # گریل بالای سنسورهای MQ
        for i in range(g["n"]):
            x = g["cx"] - 8 + i * 4
            d = d - box(x - 1.0, g["y0"], H - 2, x + 1.0, g["y1"], H + LID_T + 1)
    return d

def calib_cube():
    c = Manifold.cube([20, 20, 20]) - cyl(1.6, 22, 10, 10, -1)          # M3 عبوری 3.2
    c = c - Manifold.cylinder(22, 1.25, 1.25, SEG).rotate([0, 90, 0]).translate([-1, 10, 10])  # M3 رزوه‌خور 2.5
    return c

def save(m, name):
    mesh = m.to_mesh()
    tm = trimesh.Trimesh(vertices=np.asarray(mesh.vert_properties)[:, :3], faces=np.asarray(mesh.tri_verts), process=True)
    tm.export(f"{OUT}/hardware/stl/{name}")
    print(name, "faces", len(tm.faces), "watertight", tm.is_watertight, "bounds", np.round(tm.bounds, 2).tolist(), "vol cm3", round(tm.volume / 1000, 1))

save(body(), "enclosure_body.stl")
save(lid(), "enclosure_lid.stl")
save(calib_cube(), "calibration_cube_20mm.stl")
os.makedirs(f"{OUT}/assets/data", exist_ok=True)
json.dump({"L": L, "W": Wd, "H": H, "T": T, "FLOOR": FLOOR, "LID_T": LID_T, "PCB": PCB, "STANDOFF": STANDOFF, "BOSS": BOSS, "F": F},
          open(f"{OUT}/assets/data/enclosure.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
