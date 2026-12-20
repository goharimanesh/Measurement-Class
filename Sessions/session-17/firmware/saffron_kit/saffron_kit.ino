/*
 * Saffron Field Kit — ESP32 firmware (Session 17, Measurement & Control Systems)
 * University of Torbat Heydarieh — Instructor: Dr. Masoud Goharimanesh
 *
 * Board: ESP32 Dev Module (DevKit V1, 30-pin)  | Arduino-ESP32 core 2.x / 3.x
 * Library: "DHT sensor library" (Adafruit) + "Adafruit Unified Sensor"
 *
 * Wiring = schematic hardware/kicad/saffron-kit.kicad_sch
 *   MQ-135 AO -> 10k/20k divider -> GPIO34 (ADC1_CH6)
 *   MQ-3   AO -> 10k/20k divider -> GPIO35 (ADC1_CH7)
 *   MQ-137 AO -> 10k/20k divider -> GPIO32 (ADC1_CH4)
 *   MLX90614 SDA/SCL -> GPIO21/GPIO22 (I2C, addr 0x5A)
 *   DHT22 DATA -> GPIO4
 *   HEAT_EN -> GPIO26 -> 2N7002 -> AO3401 (HIGH = heaters ON)
 *
 * Output: one JSON line per second on USB serial (115200) -> Android phone / Web Serial dashboard
 * Commands (newline terminated):  H1 / H0  heaters on/off   |  CAL  store R0 in clean air   |  P<ms> period
 */
#include <WiFi.h>
#include <Wire.h>
#include <Preferences.h>
#include <DHT.h>

#define PIN_MQ135 34
#define PIN_MQ3   35
#define PIN_MQ137 32
#define PIN_HEAT  26
#define PIN_DHT   4
#define MLX_ADDR  0x5A

const float DIV_RATIO = 1.5f;     // (10k + 20k) / 20k  -> V_AO = V_ADC * 1.5
const float VC_MQ     = 5.0f;     // MQ module supply (heater + RL divider)
const float RL_KOHM   = 1.0f;     // load resistor on the module (check: "102" = 1k, "103" = 10k)
const uint32_t WARMUP_MS = 180000UL;  // 3 min warm-up after heater ON (datasheet burn-in: >24 h for new sensors)

DHT dht(PIN_DHT, DHT22);
Preferences prefs;
float R0[3] = {10.0f, 10.0f, 10.0f};   // kOhm in clean air (set with CAL)
uint32_t heatOnAt = 0, periodMs = 1000;
bool heater = true;

// ---------- MLX90614: SMBus read, RAM 0x06 = T_ambient, 0x07 = T_object1 (LSB = 0.02 K)
float mlxRead(uint8_t reg) {
  Wire.beginTransmission(MLX_ADDR);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return NAN;
  if (Wire.requestFrom((uint8_t)MLX_ADDR, (uint8_t)3) != 3) return NAN;
  uint8_t lo = Wire.read(), hi = Wire.read();   // جدا خوانده شوند: ترتیب ارزیابی عملوندها در C++ تعریف‌نشده است
  uint16_t raw = lo | (hi << 8);
  Wire.read();                                  // PEC (not checked here — exercise!)
  if (raw & 0x8000) return NAN;                 // error flag
  return raw * 0.02f - 273.15f;
}

// ---------- MQ: calibrated millivolts (eFuse Vref) + oversampling
float mqMilliVolts(int pin, int n = 16) {
  uint32_t s = 0;
  for (int i = 0; i < n; i++) { s += analogReadMilliVolts(pin); delayMicroseconds(200); }
  return (float)s / n;
}
float mqRs(float mvAdc) {                        // Rs = RL * (Vc - Vout) / Vout
  float vout = mvAdc * DIV_RATIO / 1000.0f;
  if (vout < 0.01f) vout = 0.01f;
  return RL_KOHM * (VC_MQ - vout) / vout;
}

void setHeater(bool on) {
  heater = on;
  digitalWrite(PIN_HEAT, on ? HIGH : LOW);
  if (on) heatOnAt = millis();
}

void handleSerial() {
  static String cmd;
  while (Serial.available()) {
    char c = Serial.read();
    if (c != '\n') { cmd += c; continue; }
    cmd.trim();
    if (cmd == "H1") setHeater(true);
    else if (cmd == "H0") setHeater(false);
    else if (cmd.startsWith("P")) periodMs = constrain(cmd.substring(1).toInt(), 200, 60000);
    else if (cmd == "CAL") {                    // clean-air calibration of R0 (heaters warm!)
      int pins[3] = {PIN_MQ135, PIN_MQ3, PIN_MQ137};
      for (int k = 0; k < 3; k++) { float a = 0; for (int i = 0; i < 20; i++) { a += mqRs(mqMilliVolts(pins[k])); delay(50); } R0[k] = a / 20; }
      prefs.putBytes("r0", R0, sizeof(R0));
      Serial.printf("{\"cal\":[%.2f,%.2f,%.2f]}\n", R0[0], R0[1], R0[2]);
    }
    cmd = "";
  }
}

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_OFF);                          // no radio: lower current, quieter supply
  btStop();
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);               // ~150..2450 mV recommended range (ESP32)
  Wire.begin(21, 22, 100000);                   // MLX90614 SMBus max 100 kHz
  dht.begin();
  pinMode(PIN_HEAT, OUTPUT);
  setHeater(true);
  prefs.begin("saffron", false);
  prefs.getBytes("r0", R0, sizeof(R0));
}

void loop() {
  handleSerial();
  static uint32_t last = 0;
  if (millis() - last < periodMs) return;
  last = millis();

  static float tObjF = NAN;                     // EMA filter on object temperature
  float tObj = mlxRead(0x07), tAmbIR = mlxRead(0x06);
  if (!isnan(tObj)) tObjF = isnan(tObjF) ? tObj : 0.8f * tObjF + 0.2f * tObj;

  float tAir = dht.readTemperature(), rh = dht.readHumidity();   // DHT22: >= 2 s between real reads (library caches)
  float mv[3] = {mqMilliVolts(PIN_MQ135), mqMilliVolts(PIN_MQ3), mqMilliVolts(PIN_MQ137)};
  bool warmed = heater && (millis() - heatOnAt > WARMUP_MS);

  Serial.printf("{\"ms\":%lu,\"t_obj\":%.2f,\"t_amb_ir\":%.2f,\"t_air\":%.1f,\"rh\":%.1f,"
                "\"mq135_mv\":%.0f,\"mq3_mv\":%.0f,\"mq137_mv\":%.0f,"
                "\"mq135_ratio\":%.3f,\"mq3_ratio\":%.3f,\"mq137_ratio\":%.3f,"
                "\"heater\":%s,\"warmed\":%s}\n",
                millis(), tObjF, tAmbIR, tAir, rh, mv[0], mv[1], mv[2],
                mqRs(mv[0]) / R0[0], mqRs(mv[1]) / R0[1], mqRs(mv[2]) / R0[2],
                heater ? "true" : "false", warmed ? "true" : "false");
}
