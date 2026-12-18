// M.A.J.I.N CB  -  U2 control display  -  v7 FINAL  (live link to U1 + U3, speaker, PSP + XP look, SD card, sci-calc)
// Board: ESP32 Dev Module (Freenove FNK0114 2.8" ESP32-32E).  v6 talks to the real U1 over ESP-NOW (channel 6) and the real
// camera U3 over WiFi.  Settings > SIMULATE U1 turns the old built-in demo back on (no hardware needed).
// Speaker (Freenove amp): GPIO26 = audio, GPIO4 = amp enable (LOW = on).  UNTESTED on hardware.
// Flow: boot -> touch calibration (always) -> colour page -> PSP-style home (controller, tools, reference, games, system).
#include <SPI.h>
#include <TFT_eSPI.h>
#include <Preferences.h>
#include <SD.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
// Live camera needs the free "TJpg_Decoder" library (Library Manager, by Bodmer). Without it everything else still works.
#if __has_include(<TJpg_Decoder.h>)
  #include <TJpg_Decoder.h>
  #define HAVE_TJPG 1
#else
  #define HAVE_TJPG 0
#endif
#define RGB(r,g,b) ((uint16_t)((((r)&0xF8)<<8)|(((g)&0xFC)<<3)|((b)>>3)))

// ---- shared types (must precede all functions: Arduino auto-prototypes) ----
typedef void (*FnV)();
typedef void (*FnT)(int, int, bool);
struct FormDef {
  const char* title; uint8_t n; uint8_t kind[4];            // kind 0 = number, 1 = selector
  const char* lab[4]; const char* unit[4]; const char* def[4];
  void (*calc)(); int (*selN)(int); const char* (*selS)(int, int);
};
struct FOut { char t[3][36]; uint16_t c[3]; bool big; };
struct Un { const char* n; double f; };
struct UT { const char* n; const Un* u; int c; };
struct RefRow { const char* a; const char* b; const char* c; const char* d; };
struct Ban { float x, y, vy, r, vr; int8_t bounce; bool on; };
struct Stk { int8_t p[3], n[3]; uint8_t col; };
struct Mv { uint8_t f; bool cw; };
struct Quad { float x[4], y[4], z; uint8_t col; bool lit; };
enum { AP_UNITS, AP_OHM, AP_DIV, AP_RC, AP_AWG, AP_RES, AP_DENS, AP_WIND, AP_BASE, AP_DB, AP_TIMER, AP_SCI,
       AP_NATO, AP_SQK, AP_AWGT, AP_ATA, AP_CONST, AP_ABOUT, AP_THEME, AP_STORE,
       AP_BAN, AP_8B, AP_ROUL, AP_BJ, AP_BAC, AP_SOL, AP_CUBE, AP_N };
struct App { const char* name; FnV enter; FnT touch; FnV tick; };
struct Item { const char* name; const char* sub; int act; const char* tag; uint8_t gl; };   // act: <100 page, 100+ app, 200+ system
struct Theme { const char* name; const char* boot; uint16_t bg, bar, card, card2, line, txt, sec, ter, blue, green, orange, red, cyan, mauve, yel; };
struct KV { char k[8]; long v; };
struct SdQ { uint32_t ms; uint8_t sev; char t[30]; };
struct PV { const char* k; void* p; uint8_t t; };       // t: 0 bool, 1 int, 2 long
struct SK { const char* l1; const char* l2; const char* i1; const char* i2; };
struct Tn { uint16_t f; uint16_t ms; };                       // speaker note: f Hz (0 = rest), ms
struct __attribute__((packed)) MjState {                      // U1 -> U2  (same layout as in U1)
  uint16_t magic; uint8_t type; uint8_t ver; uint32_t seq; uint8_t state; uint8_t flags; uint8_t pos[3]; uint8_t ackSeq; uint16_t echo; uint16_t cycles; uint8_t crc; };
struct __attribute__((packed)) MjCmd {                        // U2 -> U1
  uint16_t magic; uint8_t type; uint8_t ver; uint8_t cmd; uint8_t cmdSeq; uint8_t remoteFault; int8_t trim[3]; uint16_t ping; uint8_t crc; };
void persistLoad();
void drawDock();
void playBoot();
void camStop();
void camEnter();
void camTick();
void camTouch(int x, int y, bool press);

TFT_eSPI tft = TFT_eSPI();
TFT_eSprite sprA = TFT_eSprite(&tft);
TFT_eSprite sprB = TFT_eSprite(&tft);
TFT_eSprite sprC = TFT_eSprite(&tft);
bool haveA = false, haveB = false, haveC = false;

// fonts: 1 = 8px micro, 2 = 16px, 4 = 26px (all built in)
void tx(TFT_eSPI& g, const char* s, int x, int y, uint8_t font, uint16_t col, uint8_t datum = TL_DATUM, uint8_t size = 1) {
  g.setTextFont(font); g.setTextSize(size); g.setTextColor(col); g.setTextDatum(datum); g.drawString(s, x, y);
}
int tw(TFT_eSPI& g, const char* s, uint8_t font, uint8_t size = 1) { g.setTextFont(font); g.setTextSize(size); return g.textWidth(s); }
void fitStr(TFT_eSPI& g, char* dst, size_t cap, const char* s, int maxW, uint8_t font) {
  strncpy(dst, s, cap - 1); dst[cap - 1] = 0; int n = strlen(dst);
  while (n > 2 && tw(g, dst, font) > maxW) dst[--n] = 0;
  if (n < (int)strlen(s) && n > 2) { dst[n - 1] = '.'; dst[n - 2] = '.'; }
}
uint16_t mix(uint16_t a, uint16_t b, int t) {
  if (t < 0) t = 0; if (t > 255) t = 255;
  int ar = (a >> 11) & 31, ag = (a >> 5) & 63, ab = a & 31, br = (b >> 11) & 31, bgc = (b >> 5) & 63, bb = b & 31;
  return ((ar + (br - ar) * t / 255) << 11) | ((ag + (bgc - ag) * t / 255) << 5) | (ab + (bb - ab) * t / 255);
}
// ---------- themes (5 palettes; status colours keep their meaning: green = ok, orange = warn, red = fault) ----------
uint16_t C_BG, C_BAR, C_CARD, C_CARD2, C_LINE, C_TXT, C_SEC, C_TER, C_BLUE, C_GREEN, C_ORANGE, C_RED, C_CYAN, C_DKGREEN, C_DKRED, C_DKORANGE, C_MAUVE, C_YEL;
uint16_t CATCOL[5];
int themeId = 0;
const Theme THEMES[5] = {
  {"MIDNIGHT", "PSP + XP STARTUP", RGB(0,0,0), RGB(16,16,18), RGB(26,26,29), RGB(58,58,62), RGB(52,52,57), RGB(255,255,255), RGB(142,142,147), RGB(88,88,94),
   RGB(10,132,255), RGB(48,209,88), RGB(255,159,10), RGB(255,69,58), RGB(100,210,255), RGB(191,90,242), RGB(255,214,10)},
  {"GLASS COCKPIT", "AVIONICS BIT", RGB(4,10,20), RGB(8,18,32), RGB(12,26,44), RGB(30,52,80), RGB(28,52,80), RGB(235,245,255), RGB(130,160,190), RGB(70,96,126),
   RGB(0,170,255), RGB(0,230,120), RGB(255,176,0), RGB(255,64,64), RGB(0,230,230), RGB(200,120,255), RGB(255,230,0)},
  {"TERMINAL", "BIOS POST + LOGIN", RGB(0,6,0), RGB(0,14,2), RGB(4,24,6), RGB(10,48,14), RGB(8,60,16), RGB(120,255,130), RGB(50,170,70), RGB(24,100,36),
   RGB(60,255,150), RGB(70,255,40), RGB(255,176,0), RGB(255,60,50), RGB(0,210,170), RGB(160,255,90), RGB(220,255,60)},
  {"SYNTHWAVE", "NEON HORIZON", RGB(14,4,32), RGB(22,8,48), RGB(34,14,66), RGB(64,28,110), RGB(80,36,130), RGB(255,240,255), RGB(190,150,230), RGB(120,84,170),
   RGB(255,46,170), RGB(57,255,160), RGB(255,150,40), RGB(255,60,90), RGB(40,220,255), RGB(170,90,255), RGB(255,235,80)},
  {"DAYLIGHT", "CLEAN RING", RGB(242,244,248), RGB(226,230,238), RGB(255,255,255), RGB(218,222,232), RGB(200,206,218), RGB(16,20,30), RGB(92,100,118), RGB(150,158,174),
   RGB(0,98,255), RGB(20,160,70), RGB(230,120,0), RGB(214,40,40), RGB(0,150,200), RGB(140,60,210), RGB(200,150,0)}};
void applyTheme(int id) {
  id = 0; themeId = 0; const Theme& t = THEMES[0];      // single look: the PSP + XP style (MIDNIGHT)
  C_BG = t.bg; C_BAR = t.bar; C_CARD = t.card; C_CARD2 = t.card2; C_LINE = t.line; C_TXT = t.txt; C_SEC = t.sec; C_TER = t.ter;
  C_BLUE = t.blue; C_GREEN = t.green; C_ORANGE = t.orange; C_RED = t.red; C_CYAN = t.cyan; C_MAUVE = t.mauve; C_YEL = t.yel;
  C_DKGREEN = mix(C_BG, C_GREEN, 66); C_DKRED = mix(C_BG, C_RED, 70); C_DKORANGE = mix(C_BG, C_ORANGE, 70);
  CATCOL[0] = C_BLUE; CATCOL[1] = C_ORANGE; CATCOL[2] = C_CYAN; CATCOL[3] = C_GREEN; CATCOL[4] = C_MAUVE;
}
void card(TFT_eSPI& g, int x, int y, int w, int h) { g.fillRoundRect(x, y, w, h, 8, C_CARD); g.drawRoundRect(x, y, w, h, 8, C_LINE); }
void toggle(TFT_eSPI& g, int x, int y, int w, int h, bool on, uint16_t col) {
  g.fillRoundRect(x, y, w, h, h / 2, on ? col : C_CARD2);
  g.fillCircle(on ? x + w - h / 2 : x + h / 2, y + h / 2, h / 2 - 2, C_TXT);
}
void check(TFT_eSPI& g, int cx, int cy, uint16_t c) {
  for (int o = 0; o < 2; o++) { g.drawLine(cx - 4, cy + o, cx - 1, cy + 3 + o, c); g.drawLine(cx - 1, cy + 3 + o, cx + 4, cy - 3 + o, c); }
}
void cross(TFT_eSPI& g, int cx, int cy, uint16_t c) {
  for (int o = 0; o < 2; o++) { g.drawLine(cx - 3, cy - 3 + o, cx + 3, cy + 3 + o, c); g.drawLine(cx - 3, cy + 3 + o, cx + 3, cy - 3 + o, c); }
}

// ---------- hardware ----------
const int PIN_BL = 21, LED_R = 22, LED_G = 16, LED_B = 17;
const int T_CS = 33, T_CLK = 25, T_DIN = 32, T_DOUT = 39, T_IRQ = 36;
int W = 320, H = 240;
const int CAL_M = 28, TAB_Y = 198, NT = 7;
bool swapXY = false; float xA = 0, xS = 1, yA = 0, yS = 1;
int blLevel = 255;

uint16_t xptRead(uint8_t cmd) {
  digitalWrite(T_CS, LOW);
  for (int i = 7; i >= 0; i--) { digitalWrite(T_CLK, LOW); digitalWrite(T_DIN, (cmd >> i) & 1); delayMicroseconds(2); digitalWrite(T_CLK, HIGH); delayMicroseconds(2); }
  digitalWrite(T_CLK, LOW); delayMicroseconds(2); digitalWrite(T_CLK, HIGH); delayMicroseconds(2); digitalWrite(T_CLK, LOW); delayMicroseconds(2);
  uint16_t v = 0;
  for (int i = 0; i < 16; i++) { v <<= 1; digitalWrite(T_CLK, LOW); delayMicroseconds(2); digitalWrite(T_CLK, HIGH); delayMicroseconds(2); if (digitalRead(T_DOUT)) v |= 1; }
  digitalWrite(T_CS, HIGH);
  return v >> 4;
}
bool touchRead(uint16_t &x, uint16_t &y) {
  if (digitalRead(T_IRQ) == HIGH) return false;
  xptRead(0x90); xptRead(0xD0);
  uint32_t sx = 0, sy = 0;
  for (int i = 0; i < 4; i++) { sy += xptRead(0x90); sx += xptRead(0xD0); }
  x = sx / 4; y = sy / 4; return true;
}
bool getTouch(int &x, int &y) {
  static uint32_t lastMs = 0; static int lx = 0, ly = 0; uint16_t rx, ry;
  if (touchRead(rx, ry)) {
    float a = swapXY ? ry : rx, b = swapXY ? rx : ry;
    lx = constrain((int)(CAL_M + (a - xA) * xS), 0, W - 1);
    ly = constrain((int)(CAL_M + (b - yA) * yS), 0, H - 1);
    lastMs = millis();
  }
  x = lx; y = ly;
  return millis() - lastMs <= 80;
}

// ---------- simulated U1 ----------
enum { GS_UP, GS_MOVE, GS_DOWN, GS_UNSAFE, GS_NOLINK, GS_STBY };
struct Model { bool cmdDown; float pos[3]; bool swL, swR, fault, linkOk; uint8_t state; uint32_t moveStart, cycles; int pingMs; }
  M = {false, {0,0,0}, false, false, false, false, GS_NOLINK, 0, 0, 4};
bool demo = false, soundOn = true, camOk = true;
int trim[3] = {0, 0, 0};
// ---------- SD card + saved data ----------
#define SD_SCK_PIN 18
#define SD_MISO_PIN 19
#define SD_MOSI_PIN 23
#define SD_CS_PIN 5
SPIClass sdSpi(VSPI);
bool sdOk = false;
bool sdMount() {
  sdSpi.begin(SD_SCK_PIN, SD_MISO_PIN, SD_MOSI_PIN, SD_CS_PIN);
  sdOk = SD.begin(SD_CS_PIN, sdSpi, 20000000);
  if (!sdOk) sdOk = SD.begin(SD_CS_PIN, sdSpi, 4000000);          // slower retry for long wires / fussy cards
  if (sdOk && SD.cardType() == CARD_NONE) sdOk = false;
  if (sdOk) { SD.mkdir("/MAJIN"); SD.mkdir("/MAJIN/LOG"); SD.mkdir("/MAJIN/CAM"); }
  Serial.println(sdOk ? "SD: mounted" : "SD: not mounted");
  return sdOk;
}
void sdUnmount() { SD.end(); sdOk = false; }
int sdCount(const char* dir) {            // number of plain files in a folder
  if (!sdOk) return 0;
  File d = SD.open(dir); if (!d) return 0; int n = 0;
  for (File f = d.openNextFile(); f; f = d.openNextFile()) { if (!f.isDirectory()) n++; f.close(); }
  d.close(); return n;
}
int sdClear(const char* dir) {            // delete every file in a folder, returns how many
  if (!sdOk) return 0; int n = 0;
  while (n < 600) {
    File d = SD.open(dir); if (!d) break; File f = d.openNextFile(); if (!f) { d.close(); break; }
    char p[64]; snprintf(p, sizeof p, "%s/%s", dir, f.name()); f.close(); d.close();
    if (!SD.remove(p)) break; n++;
  }
  return n;
}

KV kvT[40]; int kvN = 0; bool kvDirty = false; uint32_t kvLastW = 0;
long kvGet(const char* k, long d) { for (int i = 0; i < kvN; i++) if (!strcmp(kvT[i].k, k)) return kvT[i].v; return d; }
void kvSet(const char* k, long v) {
  for (int i = 0; i < kvN; i++) if (!strcmp(kvT[i].k, k)) { if (kvT[i].v != v) { kvT[i].v = v; kvDirty = true; } return; }
  if (kvN < 40) { strncpy(kvT[kvN].k, k, 7); kvT[kvN].k[7] = 0; kvT[kvN].v = v; kvN++; kvDirty = true; }
}
void kvParse(char* t) {
  for (char* ln = strtok(t, "\n"); ln; ln = strtok(nullptr, "\n")) { char* eq = strchr(ln, '='); if (!eq) continue; *eq = 0; if (strlen(ln) && strlen(ln) < 8) kvSet(ln, atol(eq + 1)); }
}
void kvLoad() {
  kvN = 0; char buf[700]; int n = 0;
  if (sdOk) { File f = SD.open("/MAJIN/SAVE.TXT", FILE_READ); if (f) { n = f.read((uint8_t*)buf, sizeof buf - 1); f.close(); } }
  if (n <= 0) { Preferences p; p.begin("majin-kv", true); n = (int)p.getString("kv", buf, sizeof buf - 1); p.end(); }
  if (n < 0) n = 0; buf[n] = 0; kvParse(buf); kvDirty = false;
}
void kvFlush(bool force) {
  if (!kvDirty || (!force && millis() - kvLastW < 4000)) return; kvLastW = millis();
  char buf[700]; int n = 0; for (int i = 0; i < kvN && n < 680; i++) n += snprintf(buf + n, sizeof buf - n, "%s=%ld\n", kvT[i].k, kvT[i].v);
  bool ok = false;
  if (sdOk) { File f = SD.open("/MAJIN/SAVE.TXT", FILE_WRITE); if (f) { f.write((const uint8_t*)buf, n); f.close(); ok = true; } else sdOk = false; }
  if (!ok) { Preferences p; p.begin("majin-kv", false); p.putString("kv", buf); p.end(); }
  kvDirty = false;
}

// gear / system event log -> /MAJIN/LOG/Gxxxx.CSV   (one file per power-up; newest events queue until the card is written)
SdQ sdq[16]; int sdqN = 0; char sdLogName[28] = ""; long sdLogLines = 0;
void sdLogPush(uint8_t sev, const char* t) {
  if (sdqN == 16) { memmove(&sdq[0], &sdq[1], sizeof(SdQ) * 15); sdqN = 15; }
  sdq[sdqN].ms = millis(); sdq[sdqN].sev = sev; strncpy(sdq[sdqN].t, t, 29); sdq[sdqN].t[29] = 0; sdqN++;
}
void sdLogFlush() {
  static uint32_t last = 0; if (!sdqN || !sdOk || millis() - last < 1500) return; last = millis();
  if (!sdLogName[0]) {
    snprintf(sdLogName, sizeof sdLogName, "/MAJIN/LOG/G%04ld.CSV", kvGet("sess", 1));
    if (!SD.exists(sdLogName)) { File h = SD.open(sdLogName, FILE_WRITE); if (h) { h.println("ms,severity,event"); h.close(); } }
  }
  File f = SD.open(sdLogName, FILE_APPEND); if (!f) { sdOk = false; return; }       // card removed
  static const char* SV[4] = {"INFO", "OK", "WARN", "FAULT"};
  for (int i = 0; i < sdqN; i++) { char l[64]; snprintf(l, sizeof l, "%lu,%s,%s", (unsigned long)sdq[i].ms, SV[sdq[i].sev & 3], sdq[i].t); f.println(l); sdLogLines++; }
  f.close(); sdqN = 0;
}
bool autoSnapReq = false; uint32_t autoSnapT = 0; int solWins = 0, solPlays = 0, cubeSolves = 0;
struct Ev { uint32_t ms; uint8_t sev; char txt[30]; };
Ev evs[24]; int evN = 0; bool evDirty = true; int logScroll = 0;
const int HN = 160; uint8_t hist[3][HN]; int histHead = 0;
void logEv(uint8_t sev, const char* t) {
  if (evN == 24) { memmove(&evs[0], &evs[1], sizeof(Ev) * 23); evN = 23; }
  sdLogPush(sev, t);
  evs[evN].ms = millis(); evs[evN].sev = sev; strncpy(evs[evN].txt, t, 29); evs[evN].txt[29] = 0; evN++; evDirty = true;
}
void radioGearCmd(bool down); void radioFaultToggle();
void requestGear(bool down) {
  if (!demo) { if (!M.linkOk || M.state == GS_MOVE || M.state == GS_STBY) return; radioGearCmd(down); logEv(0, down ? "EXTEND REQUESTED" : "RETRACT REQUESTED"); return; }
  if (!M.linkOk || M.state == GS_MOVE) return;
  if (M.cmdDown == down && M.state != GS_UNSAFE) return;
  M.cmdDown = down; M.moveStart = millis();
  logEv(0, down ? "EXTEND COMMANDED" : "RETRACT COMMANDED");
}
void simUpdate() {
  static uint32_t last = 0, ls = 0; uint32_t now = millis(); float dt = (now - last) / 1000.0f; last = now; if (dt > 0.1f) dt = 0.1f;
  float tgt = M.cmdDown ? 1.f : 0.f; const float spd[3] = {0.55f, 0.5f, 0.5f}; bool moving = false;
  for (int i = 0; i < 3; i++) {
    float d = tgt - M.pos[i], st = spd[i] * dt;
    if (fabsf(d) > st) { M.pos[i] += d > 0 ? st : -st; moving = true; } else M.pos[i] = tgt;
  }
  M.swL = M.pos[1] >= 0.99f; M.swR = M.pos[2] >= 0.99f && !M.fault;
  uint8_t prev = M.state;
  if (!M.linkOk) M.state = GS_NOLINK;
  else if (moving) M.state = GS_MOVE;
  else if (M.cmdDown) M.state = (M.pos[0] >= 0.99f && M.swL && M.swR) ? GS_DOWN : GS_UNSAFE;
  else M.state = GS_UP;
  if (prev != M.state && prev != GS_NOLINK && M.state != GS_NOLINK) {
    char b[30];
    if (M.state == GS_DOWN) { M.cycles++; snprintf(b, sizeof b, "DOWN+LOCKED %.1fs", (now - M.moveStart) / 1000.0f); logEv(1, b); }
    else if (M.state == GS_UP) logEv(1, "GEAR UP+STOWED");
    else if (M.state == GS_UNSAFE) { logEv(3, "R GEAR NOT LOCKED"); autoSnapReq = true; autoSnapT = millis(); }
  }
  static uint32_t pt = 0; if (now - pt > 1500) { pt = now; M.pingMs = 3 + random(0, 4); }
  if (now - ls >= 50) { ls = now; for (int i = 0; i < 3; i++) hist[i][histHead] = (uint8_t)(M.pos[i] * 100.0f + 0.5f); histHead = (histHead + 1) % HN; }
}
void demoTick() {
  if (!demo || !M.linkOk) return;
  static uint32_t t0 = millis(), us = 0; static int phase = 0; uint32_t now = millis();
  if (M.state == GS_MOVE) return;
  if (M.state == GS_UNSAFE) { if (!us) us = now; if (now - us > 2800) { M.fault = false; logEv(0, "FAULT INJECT OFF"); us = 0; } return; }
  us = 0;
  if (now - t0 > 6500) {
    t0 = now;
    if (!M.cmdDown) { phase++; if (phase % 3 == 0) { M.fault = true; logEv(2, "FAULT INJECT ON"); } requestGear(true); }
    else requestGear(false);
  }
}
// ---------- speaker (Freenove amp FM8002E: GPIO26 = audio in, GPIO4 = amp enable, LOW = on) ----------
const int SPK_PIN = 26, SPK_EN = 4, SPK_CH = 4, SPK_VOL = 90;        // SPK_VOL 0..127 (duty of the 8-bit square wave)
const Tn SND_TEST[]  = {{1000, 80}, {0, 40}, {1500, 80}, {0, 40}, {2000, 140}};
const Tn SND_READY[] = {{1000, 60}, {0, 20}, {1500, 60}};
const Tn SND_DOWN[]  = {{880, 90}, {0, 30}, {1175, 90}, {0, 30}, {1760, 170}};
const Tn SND_UP[]    = {{1320, 80}, {0, 30}, {880, 150}};
const Tn SND_ALARM[] = {{2400, 110}, {0, 80}, {2400, 110}};
const Tn SND_LOST[]  = {{1500, 150}, {0, 50}, {900, 150}, {0, 50}, {500, 280}};
const Tn SND_BACK[]  = {{700, 80}, {0, 30}, {1000, 80}, {0, 30}, {1400, 130}};
const Tn* sndSeq = nullptr; uint8_t sndN = 0, sndI = 0; uint32_t sndT = 0;
void sndInit() {
  pinMode(SPK_EN, OUTPUT); digitalWrite(SPK_EN, HIGH);               // amp shut down (its own pull-up does the same)
  ledcAttachChannel(SPK_PIN, 2000, 8, SPK_CH);                      // channel 4 = a different LEDC timer than the backlight (channel 0)
  ledcWrite(SPK_PIN, 0);
}
void sndRaw(uint16_t f) { if (f) { ledcChangeFrequency(SPK_PIN, f, 8); ledcWrite(SPK_PIN, SPK_VOL); } else ledcWrite(SPK_PIN, 0); }
void sndPlay(const Tn* q, uint8_t n) {
  if (!soundOn || !n) return;
  sndSeq = q; sndN = n; sndI = 0; sndT = millis(); digitalWrite(SPK_EN, LOW); sndRaw(q[0].f);
}
#define SND(x) sndPlay(x, sizeof(x) / sizeof(x[0]))
void sndTick() {
  if (!sndSeq) return;
  uint32_t now = millis(); if (now - sndT < sndSeq[sndI].ms) return;
  if (++sndI >= sndN) { ledcWrite(SPK_PIN, 0); digitalWrite(SPK_EN, HIGH); sndSeq = nullptr; return; }
  sndT = now; sndRaw(sndSeq[sndI].f);
}
void soundWatch() {                       // sounds follow what the screen shows, simulated or real
  static bool init = false; static uint8_t ps = GS_UP; static bool pl = false; static uint32_t alarmT = 0; uint32_t now = millis();
  if (!init) { init = true; ps = M.state; pl = M.linkOk; }
  if (M.linkOk != pl) { pl = M.linkOk; if (pl) SND(SND_BACK); else SND(SND_LOST); }
  else if (M.state != ps) { if (M.state == GS_DOWN) SND(SND_DOWN); else if (M.state == GS_UP && ps == GS_MOVE) SND(SND_UP); }
  ps = M.state;
  if (M.linkOk && M.state == GS_UNSAFE && now - alarmT > 1100) { alarmT = now; SND(SND_ALARM); }
}

// ---------- radio link to U1 (ESP-NOW broadcast, WiFi channel 6) ----------
#define MJ_MAGIC 0x4D4A
#define MJ_VER 1
uint8_t mjCrc(const uint8_t* d, int n) { uint8_t c = 0x5A; for (int i = 0; i < n; i++) c = (uint8_t)(((c << 1) | (c >> 7)) ^ d[i]); return c; }
static const uint8_t BC6[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
portMUX_TYPE rxMux = portMUX_INITIALIZER_UNLOCKED;
volatile bool rxNew = false; MjState rxS; volatile uint32_t rxAt = 0;
bool radioOk = false, remFault = false; uint8_t pendCmd = 0, cmdSeqU2 = 0, lastAck = 0; uint32_t pendT = 0, lastTxCmd = 0;
#if ESP_ARDUINO_VERSION_MAJOR >= 3
void onRecv(const esp_now_recv_info_t* info, const uint8_t* d, int len) {
#else
void onRecv(const uint8_t* mac, const uint8_t* d, int len) {
#endif
  if (len != (int)sizeof(MjState)) return;
  MjState s; memcpy(&s, d, sizeof s);
  if (s.magic != MJ_MAGIC || s.type != 1 || s.ver != MJ_VER || s.crc != mjCrc((const uint8_t*)&s, sizeof s - 1)) return;
  portENTER_CRITICAL(&rxMux); rxS = s; rxNew = true; rxAt = millis(); portEXIT_CRITICAL(&rxMux);
}
void radioChan() { esp_wifi_set_channel(6, WIFI_SECOND_CHAN_NONE); }
void radioInit() {
  WiFi.mode(WIFI_STA); WiFi.setSleep(false); WiFi.disconnect(false); radioChan();
  if (esp_now_init() != ESP_OK) { radioOk = false; Serial.println("ESP-NOW init FAILED"); return; }
  esp_now_register_recv_cb(onRecv);
  esp_now_peer_info_t p = {}; memcpy(p.peer_addr, BC6, 6); p.channel = 0; p.encrypt = false; p.ifidx = WIFI_IF_STA;
  radioOk = (esp_now_add_peer(&p) == ESP_OK);
  Serial.println(radioOk ? "ESP-NOW ready (channel 6)" : "ESP-NOW add_peer FAILED");
}
void radioGearCmd(bool down) { pendCmd = down ? 1 : 2; cmdSeqU2++; if (!cmdSeqU2) cmdSeqU2 = 1; pendT = millis(); lastTxCmd = 0; }
void radioFaultToggle() { remFault = !remFault; lastTxCmd = 0; }
void radioSend(uint32_t now) {
  if (!radioOk) return;
  if (now - lastTxCmd < (pendCmd ? 60u : 120u)) return;
  lastTxCmd = now;
  MjCmd c; memset(&c, 0, sizeof c);
  c.magic = MJ_MAGIC; c.type = 2; c.ver = MJ_VER; c.cmd = pendCmd; c.cmdSeq = cmdSeqU2; c.remoteFault = remFault ? 1 : 0;
  for (int i = 0; i < 3; i++) c.trim[i] = (int8_t)constrain(trim[i], -20, 20);
  c.ping = (uint16_t)now; c.crc = mjCrc((const uint8_t*)&c, sizeof c - 1);
  esp_now_send(BC6, (const uint8_t*)&c, sizeof c);
}
void modelReset() {
  M.cmdDown = false; M.pos[0] = M.pos[1] = M.pos[2] = 0; M.swL = M.swR = M.fault = false; M.cycles = 0; M.pingMs = 4;
  M.linkOk = demo; M.state = demo ? GS_UP : GS_NOLINK; pendCmd = 0;
}
void drawStatusBar();
void radioUpdate() {
  static bool had = false, prevFault = false; static uint8_t prevSt = GS_NOLINK; static uint32_t ls = 0;
  uint32_t now = millis(); radioSend(now);
  MjState s; bool got = false;
  portENTER_CRITICAL(&rxMux); if (rxNew) { s = rxS; rxNew = false; got = true; } portEXIT_CRITICAL(&rxMux);
  bool wasLink = M.linkOk;
  if (got) {
    had = true;
    M.cmdDown = s.flags & 1; M.swL = s.flags & 2; M.swR = s.flags & 4; M.fault = s.flags & 8;
    for (int i = 0; i < 3; i++) M.pos[i] = min(100, (int)s.pos[i]) / 100.0f;
    M.cycles = s.cycles; lastAck = s.ackSeq;
    uint16_t rtt = (uint16_t)now - s.echo; if (rtt < 400) M.pingMs = rtt;
    if (pendCmd && lastAck == cmdSeqU2) { pendCmd = 0; if (s.flags & 128) logEv(2, "U1 REFUSED REQUEST"); }
    uint8_t st = s.state <= GS_UNSAFE || s.state == GS_STBY ? s.state : GS_UP;
    if (prevSt != GS_NOLINK && st != prevSt) {
      char b[30];
      if (st == GS_MOVE) { M.moveStart = now; logEv(0, M.cmdDown ? "EXTENDING" : "RETRACTING"); }
      else if (st == GS_DOWN) { snprintf(b, sizeof b, "DOWN+LOCKED %.1fs", (now - M.moveStart) / 1000.0f); logEv(1, b); }
      else if (st == GS_UP) logEv(1, "GEAR UP+STOWED");
      else if (st == GS_UNSAFE) { logEv(3, "R GEAR NOT LOCKED"); autoSnapReq = true; autoSnapT = millis(); }
      else if (st == GS_STBY) logEv(2, "U1 STANDBY (S3 OFF)");
      if (prevSt == GS_STBY && st != GS_STBY) logEv(1, "U1 POWER ON");
    }
    if (M.fault != prevFault) { prevFault = M.fault; logEv(M.fault ? 2 : 0, M.fault ? "FAULT INJECT ON" : "FAULT INJECT OFF"); }
    prevSt = st; M.state = st;
  }
  M.linkOk = had && (now - rxAt < 700);
  if (!M.linkOk) { M.state = GS_NOLINK; prevSt = GS_NOLINK; }
  if (M.linkOk != wasLink) { char b[30]; if (M.linkOk) { snprintf(b, sizeof b, "U1 LINK UP %d MS", M.pingMs); logEv(1, b); } else logEv(3, "U1 LINK LOST"); drawStatusBar(); }
  if (pendCmd && now - pendT > 1500) { pendCmd = 0; logEv(2, "U1 NO ANSWER"); }
  if (now - ls >= 50) { ls = now; for (int i = 0; i < 3; i++) hist[i][histHead] = (uint8_t)(M.pos[i] * 100.0f + 0.5f); histHead = (histHead + 1) % HN; }
}
int servoAngle(int i) { return constrain((int)(M.pos[i] * 90.0f + 0.5f) + trim[i], 0, 180); }

// ---------- pages ----------
enum { PG_HOME, PG_GEAR, PG_LIVE, PG_TEST, PG_CAM, PG_LOG, PG_SET, PG_APP };
int page = PG_HOME, setSub = 0;
void freeSprites() { if (haveA) { sprA.deleteSprite(); haveA = false; } if (haveB) { sprB.deleteSprite(); haveB = false; } if (haveC) { sprC.deleteSprite(); haveC = false; } }
void allocFor(int p) {
  freeSprites();
  if (p == PG_GEAR) { haveA = sprA.createSprite(148, 166) != nullptr; haveB = sprB.createSprite(148, 166) != nullptr; }
  else if (p == PG_LIVE) { haveA = sprA.createSprite(196, 112) != nullptr; haveB = sprB.createSprite(104, 112) != nullptr; haveC = sprC.createSprite(304, 46) != nullptr; }
}

// ----- icons (centre cx,cy; ~22px box) -----
void iconFor(int i, int cx, int cy, uint16_t c) {
  if (i == 0) { tft.fillTriangle(cx - 11, cy - 1, cx, cy - 10, cx + 11, cy - 1, c); tft.fillRect(cx - 7, cy - 1, 15, 10, c); tft.fillRect(cx - 2, cy + 3, 5, 6, C_BAR); return; }
  if (i >= 1 && i <= 5) i -= 1;
  if (i == 0) { tft.fillRect(cx - 7, cy - 10, 15, 3, c); tft.fillRect(cx, cy - 7, 2, 9, c); tft.drawCircle(cx, cy + 6, 5, c); tft.drawCircle(cx, cy + 6, 4, c); }
  else if (i == 1) { int px[7] = {-10, -5, -3, 1, 4, 6, 10}, py[7] = {0, 0, -8, 8, -3, 0, 0};
    for (int k = 0; k < 6; k++) { tft.drawLine(cx + px[k], cy + py[k], cx + px[k + 1], cy + py[k + 1], c); tft.drawLine(cx + px[k], cy + py[k] + 1, cx + px[k + 1], cy + py[k + 1] + 1, c); } }
  else if (i == 2) { tft.drawCircle(cx, cy, 9, c); tft.drawCircle(cx, cy, 8, c); check(tft, cx, cy, c); }
  else if (i == 3) { tft.drawRoundRect(cx - 10, cy - 6, 20, 14, 3, c); tft.drawRoundRect(cx - 9, cy - 5, 18, 12, 3, c); tft.fillRect(cx - 3, cy - 9, 7, 3, c); tft.drawCircle(cx, cy + 1, 3, c); }
  else if (i == 4) { for (int k = 0; k < 3; k++) { tft.fillRect(cx - 9, cy - 7 + k * 6, 3, 3, c); tft.fillRect(cx - 3, cy - 7 + k * 6, 13, 3, c); } }
  else if (i == 5) { tft.drawRoundRect(cx - 11, cy - 6, 23, 14, 6, c); tft.drawRoundRect(cx - 10, cy - 5, 21, 12, 5, c); tft.fillRect(cx - 7, cy - 1, 7, 2, c); tft.fillRect(cx - 5, cy - 3, 2, 6, c); tft.fillCircle(cx + 5, cy, 1, c); tft.fillCircle(cx + 8, cy - 2, 1, c); }
  else { tft.fillRect(cx - 9, cy - 5, 19, 2, c); tft.fillRect(cx - 9, cy + 4, 19, 2, c); tft.fillCircle(cx - 3, cy - 4, 3, c); tft.fillCircle(cx + 4, cy + 5, 3, c); }
}
const char* tabName[NT] = {"HOME", "GEAR", "LIVE", "TEST", "CAM", "LOG", "SETUP"};
void drawTabBar() {
  tft.fillRect(0, TAB_Y, W, H - TAB_Y, C_BAR); tft.drawFastHLine(0, TAB_Y, W, C_LINE);
  for (int i = 0; i < NT; i++) {
    int cx = (2 * i + 1) * W / (2 * NT); bool a = (i == page); uint16_t c = a ? C_BLUE : C_SEC;
    iconFor(i, cx, TAB_Y + 18, c); tx(tft, tabName[i], cx, TAB_Y + 31, 1, c, TC_DATUM);
    if (a) tft.fillRoundRect(cx - 12, TAB_Y + 1, 24, 3, 1, C_BLUE);
  }
}
void drawStatusBar() {
  tft.fillRect(0, 0, W, 24, C_BG);
  tx(tft, "M.A.J.I.N", 8, 4, 2, C_TXT); int w = tw(tft, "M.A.J.I.N", 2); tx(tft, "CB", 8 + w + 5, 4, 2, C_BLUE);
  tft.fillRoundRect(142, 7, 15, 11, 2, sdOk ? C_GREEN : C_CARD2); tx(tft, "SD", 149, 9, 1, sdOk ? C_BG : C_TER, TC_DATUM);
  char b[12]; uint32_t s = millis() / 1000; snprintf(b, sizeof b, "%02u:%02u", (unsigned)((s / 60) % 100), (unsigned)(s % 60));
  tx(tft, b, 196, 4, 2, C_SEC, TC_DATUM);
  int bars = M.linkOk ? (M.pingMs < 7 ? 4 : 3) : 0;
  for (int k = 0; k < 4; k++) { int h = 3 + k * 3; tft.fillRect(240 + k * 5, 18 - h, 3, h, k < bars ? C_TXT : C_TER); }
  tx(tft, "U1", 264, 4, 2, M.linkOk ? C_TXT : C_RED);
  uint16_t cc = camOk ? C_GREEN : C_TER; tft.fillRoundRect(293, 7, 13, 10, 2, cc); tft.fillRect(306, 9, 3, 6, cc);
  tft.drawFastHLine(0, 23, W, C_LINE);
}

// ----- GEAR page -----
uint16_t wheelCol(int i) {
  if (!M.linkOk || M.state == GS_STBY) return C_TER;
  if (M.state == GS_MOVE) return C_ORANGE;
  bool locked = (i == 0) ? M.pos[0] >= 0.99f : (i == 1 ? M.swL : M.swR);
  if (M.cmdDown) return locked ? C_GREEN : C_RED;
  return C_SEC;
}
void wheel(TFT_eSPI& g, int cx, int cy, int i, const char* lbl) {
  float p = M.pos[i]; uint16_t col = wheelCol(i);
  if (p < 0.02f) { g.drawCircle(cx, cy, 7, C_TER); g.drawCircle(cx, cy, 6, C_TER); tx(g, lbl, cx + 1, cy - 3, 1, C_SEC, TC_DATUM); return; }
  int r = 7 + (int)(p * 3.0f + 0.5f);
  g.drawCircle(cx, cy, r + 3, mix(col, C_CARD, 150));
  g.fillCircle(cx, cy, r, col);
  tx(g, lbl, cx + 1, cy - 3, 1, C_BG, TC_DATUM);
}
void drawGearCard() {
  TFT_eSprite& g = sprA; g.fillSprite(C_BG); card(g, 0, 0, 148, 166);
  tx(g, "UNDERCARRIAGE", 10, 8, 1, C_SEC);
  uint16_t body = RGB(78,78,84), wing = RGB(50,50,56);
  g.fillTriangle(64, 56, 12, 108, 64, 94, wing); g.fillTriangle(84, 56, 136, 108, 84, 94, wing);
  g.fillTriangle(64, 92, 42, 116, 64, 110, wing); g.fillTriangle(84, 92, 106, 116, 84, 110, wing);
  g.fillRoundRect(64, 32, 20, 80, 8, body); g.fillTriangle(64, 38, 84, 38, 74, 18, body);
  g.fillRoundRect(69, 42, 10, 16, 4, RGB(14,70,120));
  wheel(g, 74, 76, 0, "N"); wheel(g, 38, 96, 1, "L"); wheel(g, 110, 96, 2, "R");
  g.drawFastHLine(10, 124, 128, C_LINE);
  const char* nm[3] = {"NOSE", "LEFT", "RIGHT"};
  for (int i = 0; i < 3; i++) {
    int cx = 25 + i * 49; char v[8]; snprintf(v, sizeof v, "%d", servoAngle(i));
    tx(g, nm[i], cx, 132, 1, C_SEC, TC_DATUM);
    tx(g, v, cx, 143, 2, wheelCol(i) == C_SEC ? C_TXT : wheelCol(i), TC_DATUM);
  }
  g.pushSprite(8, 28);
}
void drawGearPanel() {
  TFT_eSprite& g = sprB; g.fillSprite(C_BG);
  const char* word[6] = {"UP", "MOVING", "DOWN", "UNSAFE", "NO LINK", "STANDBY"};
  uint16_t wc[6] = {C_TXT, C_ORANGE, C_GREEN, C_RED, C_SEC, C_SEC};
  int st = M.state; float avg = (M.pos[0] + M.pos[1] + M.pos[2]) / 3.0f; int pct = (int)((M.cmdDown ? avg : 1.0f - avg) * 100.0f + 0.5f);
  char sub[28];
  if (st == GS_UP) snprintf(sub, sizeof sub, "STOWED");
  else if (st == GS_MOVE) snprintf(sub, sizeof sub, "IN TRANSIT %d%%", pct);
  else if (st == GS_DOWN) snprintf(sub, sizeof sub, "3 GREEN LOCKED");
  else if (st == GS_UNSAFE) snprintf(sub, sizeof sub, "GEAR DISAGREE");
  else if (st == GS_STBY) snprintf(sub, sizeof sub, "S3 POWER OFF");
  else snprintf(sub, sizeof sub, "LAST: %s", M.cmdDown ? "DOWN" : "UP");
  card(g, 0, 0, 148, 76);
  tx(g, "GEAR STATUS", 10, 8, 1, C_SEC);
  tx(g, word[st], 10, 19, 4, wc[st]);
  tx(g, sub, 10, 47, 2, C_SEC);
  g.fillRoundRect(10, 67, 128, 4, 2, C_CARD2);
  if (st == GS_MOVE) g.fillRoundRect(10, 67, max(4, pct * 128 / 100), 4, 2, C_ORANGE);
  else if (st == GS_DOWN) g.fillRoundRect(10, 67, 128, 4, 2, C_GREEN);
  else if (st == GS_UNSAFE) g.fillRoundRect(10, 67, 128, 4, 2, C_RED);
  const char* lab = st == GS_UP ? "EXTEND" : st == GS_DOWN ? "RETRACT" : st == GS_MOVE ? "MOVING" : st == GS_UNSAFE ? "RECYCLE" : st == GS_STBY ? "STANDBY" : "OFFLINE";
  uint16_t bc = (st == GS_UP || st == GS_DOWN) ? C_BLUE : (st == GS_UNSAFE ? C_ORANGE : C_CARD2);
  g.fillRoundRect(0, 84, 148, 40, 8, bc);
  tx(g, lab, 74, 107, 4, (bc == C_CARD2) ? C_SEC : C_TXT, MC_DATUM);
  card(g, 0, 132, 70, 34); tx(g, "FAULT", 8, 138, 1, C_SEC); toggle(g, 8, 150, 30, 12, M.fault, C_ORANGE);
  card(g, 78, 132, 70, 34); tx(g, "CYCLES", 86, 138, 1, C_SEC);
  char c[8]; snprintf(c, sizeof c, "%lu", (unsigned long)M.cycles); tx(g, c, 86, 148, 2, C_TXT);
  g.pushSprite(164, 28);
}

// ----- LIVE page -----
uint8_t chipState(int w, int kind) {          // 0 n/a, 1 ok, 2 transit, 3 fail
  if (!M.linkOk) return 0;
  if (kind == 0) return 1;
  if (kind == 2 && !camOk) return 0;
  if (M.state == GS_MOVE) return 2;
  if (kind == 1) { if (w == 0) return 0; bool sw = (w == 1) ? M.swL : M.swR; return (sw == M.cmdDown) ? 1 : 3; }
  bool seesDown = M.pos[w] >= 0.99f; return (seesDown == M.cmdDown) ? 1 : 3;
}
void drawScope() {
  TFT_eSprite& g = sprA; g.fillSprite(C_BG); card(g, 0, 0, 196, 112);
  tx(g, "GEAR POSITION  8 SEC", 10, 8, 1, C_SEC);
  uint16_t lc[3] = {C_BLUE, C_GREEN, C_ORANGE}; const char* ln[3] = {"N", "L", "R"};
  for (int i = 0; i < 3; i++) { g.fillRect(138 + i * 18, 8, 8, 8, lc[i]); tx(g, ln[i], 148 + i * 18 - 0, 8, 1, C_SEC); }
  const int px0 = 28, py0 = 28, py1 = 98;
  for (int k = 0; k < 3; k++) { int y = py1 - k * (py1 - py0) / 2; for (int x = px0; x < px0 + HN; x += 4) g.drawPixel(x, y, C_CARD2); }
  for (int i = 0; i < 3; i++) {
    int prevY = -1;
    for (int x = 0; x < HN; x++) {
      int idx = (histHead + x) % HN; int y = py1 - hist[i][idx] * (py1 - py0) / 100;
      if (prevY >= 0) g.drawLine(px0 + x - 1, prevY - i, px0 + x, y - i, lc[i]);
      prevY = y;
    }
  }
  tx(g, "DN", 8, py0 - 4, 1, C_TER); tx(g, "UP", 8, py1 - 4, 1, C_TER);
  g.pushSprite(8, 28);
}
void drawServoTiles() {
  TFT_eSprite& g = sprB; g.fillSprite(C_BG);
  const char* nm[3] = {"M1", "M2", "M3"}; const char* sb[3] = {"LEFT", "RIGHT", "NOSE"}; int idx[3] = {1, 2, 0};
  for (int i = 0; i < 3; i++) {
    int y = i * 39; card(g, 0, y, 104, 34);
    tx(g, nm[i], 10, y + 7, 2, C_TXT); tx(g, sb[i], 10, y + 24, 1, C_SEC);
    char v[8]; snprintf(v, sizeof v, "%d", servoAngle(idx[i]));
    int w = tw(g, v, 4); tx(g, v, 88 - w, y + 4, 4, wheelCol(idx[i]) == C_SEC ? C_TXT : wheelCol(idx[i]));
    g.drawCircle(94, y + 9, 2, C_SEC);
  }
  g.pushSprite(208, 28);
}
void drawChip(TFT_eSPI& g, int x, int y, int kind, uint8_t st, int w) {
  uint16_t fill = st == 1 ? C_DKGREEN : st == 2 ? C_DKORANGE : st == 3 ? C_DKRED : C_CARD2;
  uint16_t edge = st == 1 ? C_GREEN : st == 2 ? C_ORANGE : st == 3 ? C_RED : C_TER;
  g.fillRoundRect(x, y, 22, 18, 4, fill); g.drawRoundRect(x, y, 22, 18, 4, edge);
  int cx = x + 11, cy = y + 9;
  if (kind == 0) { if (M.cmdDown) g.fillTriangle(cx - 5, cy - 3, cx + 5, cy - 3, cx, cy + 4, C_TXT); else g.fillTriangle(cx - 5, cy + 3, cx + 5, cy + 3, cx, cy - 4, C_TXT); }
  else if (st == 1) check(g, cx, cy, C_GREEN);
  else if (st == 3) cross(g, cx, cy, C_RED);
  else if (st == 2) { g.fillCircle(cx - 4, cy, 1, C_ORANGE); g.fillCircle(cx, cy, 1, C_ORANGE); g.fillCircle(cx + 4, cy, 1, C_ORANGE); }
  else g.drawFastHLine(cx - 3, cy, 7, C_TER);
  const char* cap[3] = {"CMD", "SW", "CAM"}; tx(g, cap[kind], cx, y + 21, 1, C_SEC, TC_DATUM);
}
void drawMatrix() {
  TFT_eSprite& g = sprC; g.fillSprite(C_BG); card(g, 0, 0, 304, 46);
  const char* nm[3] = {"N", "L", "R"};
  for (int w = 0; w < 3; w++) {
    int bx = 8 + w * 98; tx(g, nm[w], bx + 4, 9, 4, C_TXT);
    for (int k = 0; k < 3; k++) drawChip(g, bx + 24 + k * 24, 8, k, chipState(w, k), w);
    if (w < 2) g.drawFastVLine(bx + 96, 8, 30, C_LINE);
  }
  g.pushSprite(8, 148);
}

// ----- TEST page -----
const char* testName[6] = {"SERVO M1  LEFT MAIN", "SERVO M2  RIGHT MAIN", "SERVO M3  NOSE", "SWITCHES  L / R", "LAMPS + BUZZER", "CAMERA LINK"};
const char* testLog[6] = {"M1 WIGGLE OK", "M2 WIGGLE OK", "M3 WIGGLE OK", "SWITCHES L/R OK", "LAMPS+BUZZER OK", "CAMERA LINK OK"};
const char* testNameR[6] = {"U1 RADIO LINK", "U1 POWER SWITCH S3", "LEFT SWITCH vs GEAR", "RIGHT SWITCH vs GEAR", "FAULT INJECT OFF", "SD CARD (LOG+PHOTOS)"};
const char* testLogR[6] = {"LINK OK", "S3 POWER ON", "LEFT SWITCH OK", "RIGHT SWITCH OK", "FAULT OFF OK", "SD CARD OK"};
const char* testBadR[6] = {"LINK FAIL", "S3 POWER OFF", "LEFT SWITCH BAD", "RIGHT SWITCH BAD", "FAULT IS ON", "NO SD CARD"};
uint8_t testRes[6] = {1, 1, 1, 1, 1, 1};
bool testRun = false, testDone = false; int testStep = -1; uint32_t testT = 0;
const int TROW0 = 66, TROWH = 21;
void drawTestCell(int i, int spin = 0) {
  int cx = 290, cy = TROW0 + i * TROWH + 10;
  tft.fillRect(cx - 11, cy - 9, 22, 19, C_CARD);
  bool done = testDone || i < testStep, running = (i == testStep && testRun);
  if (done) { bool bad = testRes[i] == 2; tft.fillCircle(cx, cy, 8, bad ? C_RED : C_GREEN); if (bad) cross(tft, cx, cy, C_BG); else check(tft, cx, cy, C_BG); }
  else if (running) { for (int k = 0; k < 8; k++) { float a = (spin - k) * 0.785f; tft.fillCircle(cx + (int)(cosf(a) * 7), cy + (int)(sinf(a) * 7), 2, mix(C_CARD, C_TXT, 255 - k * 32)); } }
  else tft.fillCircle(cx, cy, 2, C_TER);
}
void drawTestPage() {
  tft.fillRect(0, 24, W, 174, C_BG);
  int np = 0; for (int i = 0; i < 6; i++) if (testRes[i] == 1) np++;
  char pt[20]; snprintf(pt, sizeof pt, "%d OF 6 PASSED", np);
  tx(tft, "SELF-TEST", 8, 27, 4, testDone ? (np == 6 ? C_GREEN : C_RED) : C_TXT);
  tx(tft, testDone ? pt : (testRun ? "RUNNING..." : (demo ? "POWER-UP WIGGLE TEST" : "LIVE CHECKS - GEAR STILL")), 10, 54, 1, C_SEC);
  tft.fillRoundRect(214, 29, 98, 28, 8, testRun ? C_CARD2 : C_BLUE);
  tx(tft, testRun ? "WAIT" : (testDone ? "AGAIN" : "RUN"), 263, 43, 2, C_TXT, MC_DATUM);
  card(tft, 8, 64, 304, 130);
  for (int i = 0; i < 6; i++) {
    char n[4]; snprintf(n, sizeof n, "%02d", i + 1);
    tx(tft, n, 20, TROW0 + i * TROWH + 7, 1, C_TER);
    tx(tft, demo ? testName[i] : testNameR[i], 42, TROW0 + i * TROWH + 2, 2, C_TXT);
    if (i < 5) tft.drawFastHLine(20, TROW0 + i * TROWH + 20, 284, C_LINE);
    drawTestCell(i);
  }
}
bool testCheck(int i) {
  if (demo) return true;
  if (i == 0) return M.linkOk;
  if (i == 1) return M.linkOk && M.state != GS_STBY;
  if (i == 2 || i == 3) { bool sw = (i == 2) ? M.swL : M.swR; if (!M.linkOk) return false; if (M.state == GS_UP) return !sw; if (M.state == GS_DOWN) return sw; return false; }
  if (i == 4) return M.linkOk && !M.fault;
  return sdOk;
}
void testTick() {
  static uint32_t lastSp = 0; static int spin = 0; uint32_t now = millis();
  if (!testRun) return;
  if (now - testT > 1000) {
    bool ok = testCheck(testStep); testRes[testStep] = ok ? 1 : 2;
    logEv(ok ? 1 : 3, demo ? testLog[testStep] : (ok ? testLogR[testStep] : testBadR[testStep])); testStep++; testT = now; drawTestCell(testStep - 1);
    if (testStep >= 6) { testRun = false; testDone = true; int np = 0; for (int i = 0; i < 6; i++) if (testRes[i] == 1) np++; char b[30]; snprintf(b, sizeof b, np == 6 ? "SELF-TEST PASSED 6/6" : "SELF-TEST FAILED %d/6", np); logEv(np == 6 ? 1 : 3, b); drawTestPage(); return; }
    drawTestCell(testStep);
  }
  if (now - lastSp > 80) { lastSp = now; spin++; drawTestCell(testStep, spin); }
}

// ----- CAMERA page (simulated feed) -----
void bracket(TFT_eSPI& g, int cx, int cy, int hw, int hh, uint16_t c) {
  int l = 7;
  g.drawFastHLine(cx - hw, cy - hh, l, c); g.drawFastVLine(cx - hw, cy - hh, l, c);
  g.drawFastHLine(cx + hw - l + 1, cy - hh, l, c); g.drawFastVLine(cx + hw, cy - hh, l, c);
  g.drawFastHLine(cx - hw, cy + hh, l, c); g.drawFastVLine(cx - hw, cy + hh - l + 1, l, c);
  g.drawFastHLine(cx + hw - l + 1, cy + hh, l, c); g.drawFastVLine(cx + hw, cy + hh - l + 1, l, c);
}
// ----- LOG page -----
void drawLogPage() {
  tft.fillRect(0, 24, W, 174, C_BG);
  tx(tft, "EVENT LOG", 8, 27, 4, C_TXT);
  char b[20]; snprintf(b, sizeof b, "%d EVENTS", evN); tx(tft, b, 310, 33, 1, C_SEC, TR_DATUM);
  tx(tft, "DRAG TO SCROLL", 10, 54, 1, C_TER);
  { char sb[40]; if (sdOk && sdLogName[0]) snprintf(sb, sizeof sb, "SD  %s  %ld", sdLogName + 11, sdLogLines + sdqN); else if (sdOk) snprintf(sb, sizeof sb, "SD READY"); else snprintf(sb, sizeof sb, "NO SD CARD - RAM ONLY");
    tx(tft, sb, 310, 54, 1, sdOk ? C_GREEN : C_ORANGE, TR_DATUM); }
  card(tft, 8, 64, 304, 130);
  uint16_t sc[4] = {C_BLUE, C_GREEN, C_ORANGE, C_RED};
  for (int r = 0; r < 6; r++) {
    int idx = evN - 1 - logScroll - r; if (idx < 0) break;
    int y = 66 + r * 21; Ev& e = evs[idx];
    tft.fillRoundRect(16, y + 3, 3, 14, 1, sc[e.sev & 3]);
    char t[10]; uint32_t s = e.ms / 1000; snprintf(t, sizeof t, "%02u:%02u", (unsigned)((s / 60) % 100), (unsigned)(s % 60));
    char f[30]; fitStr(tft, f, sizeof f, e.txt, 215, 2);
    tx(tft, f, 26, y + 2, 2, C_TXT);
    tx(tft, t, 304, y + 2, 2, C_SEC, TR_DATUM);
    if (r < 5) tft.drawFastHLine(26, y + 20, 278, C_LINE);
  }
}

// ----- SETUP page -----
void drawSlider() {
  tft.fillRect(150, 30, 154, 30, C_CARD);
  tft.fillRoundRect(156, 43, 132, 4, 2, C_CARD2);
  int kx = 156 + (blLevel - 10) * 132 / 245; tft.fillRoundRect(156, 43, kx - 156 + 2, 4, 2, C_BLUE); tft.fillCircle(kx, 45, 9, C_TXT);
}
void drawTrim() {
  tft.fillRect(0, 24, W, 174, C_BG);
  tx(tft, "SERVO TRIM", 8, 27, 4, C_TXT);
  tft.fillRoundRect(236, 30, 76, 26, 8, C_CARD2); tx(tft, "BACK", 274, 43, 2, C_TXT, MC_DATUM);
  card(tft, 8, 64, 304, 130);
  const char* nm[3] = {"M1  LEFT MAIN", "M2  RIGHT MAIN", "M3  NOSE"};
  for (int i = 0; i < 3; i++) {
    int y = 64 + i * 43; tx(tft, nm[i], 20, y + 14, 2, C_TXT);
    tft.fillRoundRect(190, y + 6, 30, 30, 6, C_CARD2); tx(tft, "-", 205, y + 21, 4, C_TXT, MC_DATUM);
    char v[8]; snprintf(v, sizeof v, "%+d", trim[i]); tx(tft, v, 243, y + 21, 2, trim[i] ? C_BLUE : C_SEC, MC_DATUM);
    tft.fillRoundRect(266, y + 6, 30, 30, 6, C_CARD2); tx(tft, "+", 281, y + 21, 4, C_TXT, MC_DATUM);
    if (i < 2) tft.drawFastHLine(20, y + 42, 284, C_LINE);
  }
}
void drawSettings() {
  if (setSub == 1) { drawTrim(); return; }
  tft.fillRect(0, 24, W, 174, C_BG);
  card(tft, 8, 28, 304, 166);
  const char* nm[5] = {"BRIGHTNESS", "SIMULATE U1", "ALERT SOUND", "SERVO TRIM", "RECALIBRATE"};
  for (int i = 0; i < 5; i++) { int y = 28 + i * 33; tx(tft, nm[i], 20, y + 9, 2, C_TXT); if (i < 4) tft.drawFastHLine(20, y + 33, 284, C_LINE); }
  drawSlider();
  toggle(tft, 252, 28 + 33 + 5, 44, 24, demo, C_GREEN);
  toggle(tft, 252, 28 + 66 + 5, 44, 24, soundOn, C_GREEN);
  for (int r = 3; r < 5; r++) { int y = 28 + r * 33; tft.drawLine(292, y + 10, 297, y + 16, C_SEC); tft.drawLine(297, y + 16, 292, y + 22, C_SEC); tft.drawLine(291, y + 10, 296, y + 16, C_SEC); tft.drawLine(296, y + 16, 291, y + 22, C_SEC); }
}

// ----- boot + calibration -----
void corners(int x0, int y0, int x1, int y1, int l, uint16_t c) {
  tft.drawFastHLine(x0, y0, l, c); tft.drawFastVLine(x0, y0, l, c); tft.drawFastHLine(x1 - l + 1, y0, l, c); tft.drawFastVLine(x1, y0, l, c);
  tft.drawFastHLine(x0, y1, l, c); tft.drawFastVLine(x0, y1 - l + 1, l, c); tft.drawFastHLine(x1 - l + 1, y1, l, c); tft.drawFastVLine(x1, y1 - l + 1, l, c);
}
void bootScreen() {
  tft.fillScreen(C_BG);
  for (int s = 0; s <= 12; s++) { corners(24, 36, 295, 150, 14, mix(C_BG, C_CARD2, s * 255 / 12)); delay(18); }
  for (int s = 0; s <= 16; s++) { tx(tft, "M.A.J.I.N", 160, 62, 4, mix(C_BG, C_TXT, s * 255 / 16), TC_DATUM, 2); delay(26); }
  for (int s = 0; s <= 12; s++) { uint16_t c = mix(C_BG, C_BLUE, s * 255 / 12); tx(tft, "CB", 160, 118, 4, c, TC_DATUM); tft.drawFastHLine(70, 131, 64, mix(C_BG, C_CARD2, s * 255 / 12)); tft.drawFastHLine(186, 131, 64, mix(C_BG, C_CARD2, s * 255 / 12)); delay(22); }
  for (int s = 0; s <= 10; s++) { tx(tft, "LANDING GEAR CONTROL BENCH", 160, 164, 2, mix(C_BG, C_SEC, s * 255 / 10), TC_DATUM); delay(18); }
  tft.fillRoundRect(80, 196, 160, 4, 2, C_CARD2);
  const char* st[5] = {"STARTING DISPLAY", "CHECKING TOUCH PANEL", "SEARCHING FOR U1", "SEARCHING FOR CAMERA", "READY"};
  for (int i = 0; i < 5; i++) {
    tft.fillRect(0, 206, W, 18, C_BG); tx(tft, st[i], 160, 207, 2, i == 4 ? C_GREEN : C_SEC, TC_DATUM);
    for (int p = 0; p <= 10; p++) { int wdt = (i * 10 + p) * 160 / 50; tft.fillRoundRect(80, 196, max(4, wdt), 4, 2, i == 4 ? C_GREEN : C_BLUE); delay(i == 4 ? 15 : 36); }
  }
  tx(tft, "DIGI 236  SAIT", 160, 228, 1, C_TER, TC_DATUM);
  delay(300);
}
void drawTarget(int x, int y, uint32_t t, bool hitF) {
  tft.fillRect(x - 32, y - 32, 64, 64, C_BG);
  tft.drawFastHLine(x - 28, y, 56, C_LINE); tft.drawFastVLine(x, y - 28, 56, C_LINE);
  int ph = t % 1100; int r = 9 + ph * 18 / 1100; tft.drawCircle(x, y, r, mix(C_BLUE, C_BG, ph * 255 / 1100));
  tft.drawCircle(x, y, 10, C_BLUE); tft.drawCircle(x, y, 9, C_BLUE); tft.fillCircle(x, y, 3, hitF ? C_GREEN : C_TXT);
}

// ----- boot sequence: CFW text scroll -> XP-style startup -> calibration -----
bool bootSkip = false;
void bdel(uint32_t ms) {            // delay that notices a screen tap (skips the intro)
  while (ms > 0 && !bootSkip) { uint16_t a, b; if (touchRead(a, b)) bootSkip = true; uint32_t s = ms > 12 ? 12 : ms; delay(s); ms -= s; }
}
const char* PSP_L[] = {
  "M.A.J.I.N CFW 6.60 PRO-B", "(C) DIGI 236 / SAIT AVIONICS", "",
  "CHECKING BOOT ROM", "EXPLOIT HANDLER", "PATCHING KERNEL", "UNLOCKING CORE 1", "LOADING SYSMEM.PRX", "LOADING LOADCORE.PRX",
  "LOADING DISPLAY.DRV", "LOADING TOUCH.DRV", "XPT2046 SPI BUS", "BACKLIGHT PWM", "MOUNTING FLASH", "LOADING ESPNOW.PRX",
  "RADIO CHANNEL 6", "LOADING GEARLOGIC.PRX", "NOSE GEAR MODEL", "MAIN GEAR MODEL", "MICROSWITCH MAP", "SERVO TABLE",
  "FAULT MATRIX", "CAMERA LINK", "GAMES.PRX", "UI SPRITE HEAP", "SIGNING MODULES", "VERIFYING CHECKSUMS", "STARTING VSH"};
void pspBoot() {
  const int NL = sizeof(PSP_L) / sizeof(PSP_L[0]), ROWS = 28, RH = 8;
  const char* shown[ROWS]; bool okf[ROWS]; uint32_t addr[ROWS]; int cnt = 0; uint32_t seed = 0x08800000;
  tft.fillScreen(RGB(0, 0, 0));
  for (int i = 0; i < NL && !bootSkip; i++) {
    seed = seed * 1664525u + 1013904223u;
    if (cnt == ROWS) { for (int r = 1; r < ROWS; r++) { shown[r - 1] = shown[r]; okf[r - 1] = okf[r]; addr[r - 1] = addr[r]; } cnt--; }
    shown[cnt] = PSP_L[i]; okf[cnt] = false; addr[cnt] = 0x08800000 + ((seed >> 8) & 0x7FFFC); cnt++;
    tft.fillRect(0, 0, W, ROWS * RH + 4, RGB(0, 0, 0));
    for (int r = 0; r < cnt; r++) {
      int y = 2 + r * RH; bool hd = (shown[r][0] == 'M' && shown[r][1] == '.') || shown[r][0] == '(';
      if (!shown[r][0]) continue;
      if (!hd) { char a[12]; snprintf(a, sizeof a, "%08lX", (unsigned long)addr[r]); tx(tft, a, 4, y, 1, RGB(90, 90, 90)); }
      tx(tft, shown[r], hd ? 4 : 76, y, 1, hd ? RGB(255, 255, 255) : RGB(210, 210, 210));
      if (!hd && r < cnt - 1) tx(tft, "OK", W - 4, y, 1, RGB(60, 255, 90), TR_DATUM);
    }
    if (shown[cnt - 1][0] && shown[cnt - 1][0] != '(' && !(shown[cnt - 1][0] == 'M' && shown[cnt - 1][1] == '.')) {
      int pc = (i * 100) / (NL - 1); char pb[12]; snprintf(pb, sizeof pb, "%3d%%", pc);
      tx(tft, pb, W - 4, 2 + (cnt - 1) * RH, 1, RGB(120, 200, 255), TR_DATUM);
    }
    bdel((i % 5 == 3) ? 160 : (i % 3 == 0 ? 90 : 45));
    if (!bootSkip) {
      int y = 2 + (cnt - 1) * RH;
      if (shown[cnt - 1][0] && shown[cnt - 1][0] != '(' && !(shown[cnt - 1][0] == 'M' && shown[cnt - 1][1] == '.')) {
        tft.fillRect(W - 40, y, 38, RH, RGB(0, 0, 0)); tx(tft, "OK", W - 4, y, 1, RGB(60, 255, 90), TR_DATUM);
      }
    }
  }
  if (!bootSkip) { bdel(260); for (int k = 0; k < 2; k++) { tft.fillRect(0, 0, W, 4, RGB(255, 255, 255)); bdel(40); tft.fillRect(0, 0, W, 4, RGB(0, 0, 0)); bdel(40); } }
  // fast CRT-style collapse to black
  for (int r = 0; r <= 12 && !bootSkip; r++) { tft.fillRect(0, 0, W, r * 10, RGB(0, 0, 0)); tft.fillRect(0, H - r * 10, W, r * 10, RGB(0, 0, 0)); delay(8); }
  tft.fillScreen(RGB(0, 0, 0));
}
void xpBlock(int x, int y, int w, int h) {   // glossy blue block like a classic loading bar
  for (int j = 0; j < h; j++) { int d = abs(j - h / 2); int c = 255 - d * 255 / (h / 2 + 1); tft.drawFastHLine(x, y + j, w, mix(RGB(10, 36, 140), RGB(120, 170, 255), c)); }
}
void xpBoot() {
  tft.fillScreen(RGB(0, 0, 0));
  if (!bootSkip) {
    tx(tft, "M.A.J.I.N", 160, 40, 4, RGB(255, 255, 255), TC_DATUM, 2);
    tx(tft, "CB", 160, 92, 4, RGB(255, 140, 40), TC_DATUM);
    tx(tft, "LANDING GEAR CONTROL BENCH", 160, 128, 2, RGB(190, 190, 190), TC_DATUM);
    tft.drawFastHLine(0, 170, W, RGB(40, 90, 200)); tft.drawFastHLine(0, 171, W, RGB(20, 50, 130));
    tx(tft, "DIGI 236  SAIT", 8, 222, 1, RGB(150, 150, 150));
    tx(tft, "AVIONICS TECHNOLOGY", 312, 222, 1, RGB(150, 150, 150), TR_DATUM);
  }
  const int bx = 100, by = 184, bw = 120, bh = 16, blk = 10, gap = 2;
  tft.drawRoundRect(bx, by, bw, bh, 6, RGB(170, 170, 170)); tft.drawRoundRect(bx + 1, by + 1, bw - 2, bh - 2, 5, RGB(90, 90, 90));
  uint32_t t0 = millis();
  while (!bootSkip && millis() - t0 < 4200) {
    int pos = ((millis() - t0) / 14) % (bw + 40);   // blocks travel across and wrap
    tft.fillRect(bx + 4, by + 3, bw - 8, bh - 6, RGB(0, 0, 0));
    for (int k = 0; k < 3; k++) { int x = bx + 4 + pos - 40 + (2 - k) * (blk + gap); if (x >= bx + 4 && x + blk <= bx + bw - 4) xpBlock(x, by + 3, blk, bh - 6); }
    bdel(16);
  }
  // welcome screen: dark bands top and bottom, soft blue middle
  for (int y = 0; y < H; y++) {
    uint16_t c;
    if (y < 44) c = RGB(0, 36 + y / 4, 156); else if (y < 46) c = RGB(230, 160, 70); else if (y < 194) c = mix(RGB(90, 126, 220), RGB(70, 108, 205), (y - 46) * 255 / 148);
    else if (y < 196) c = RGB(230, 160, 70); else c = RGB(0, 36 + (H - y) / 4, 156);
    tft.drawFastHLine(0, y, W, c);
  }
  tx(tft, "welcome", 160, 92, 4, RGB(255, 255, 255), TC_DATUM, 2);
  tx(tft, "TOUCH SETUP STARTING", 160, 212, 2, RGB(255, 255, 255), TC_DATUM);
  bdel(1700);
  // curtain closes into the calibration screen
  for (int r = 0; r <= 12; r++) { tft.fillRect(0, 0, W, r * 10, C_BG); tft.fillRect(0, H - r * 10, W, r * 10, C_BG); delay(14); }
  tft.fillScreen(C_BG);
}

// ----- per-theme boot animations + themed boot menu -----
void glassHorizon(int cx, int cy, int R, float roll, int pitch) {
  uint16_t sky = mix(C_BG, C_BLUE, 170), gnd = RGB(112, 72, 30); float tn = tanf(roll);
  for (int dx = -R; dx <= R; dx++) {
    int half = (int)sqrtf((float)(R * R - dx * dx)); int top = cy - half, bot = cy + half;
    int yh = constrain((int)(cy + pitch + dx * tn), top, bot);
    if (yh > top) tft.drawFastVLine(cx + dx, top, yh - top, sky);
    if (bot > yh) tft.drawFastVLine(cx + dx, yh, bot - yh + 1, gnd);
  }
  tft.drawCircle(cx, cy, R + 1, C_LINE); tft.drawCircle(cx, cy, R + 2, C_LINE);
  tft.fillRect(cx - 26, cy - 1, 16, 3, C_YEL); tft.fillRect(cx + 11, cy - 1, 16, 3, C_YEL); tft.fillRect(cx - 2, cy - 2, 5, 5, C_YEL);
}
void bootGlass() {
  tft.fillScreen(C_BG); tft.fillRect(0, 0, W, 20, C_BAR); tft.drawFastHLine(0, 20, W, C_LINE);
  tx(tft, "M.A.J.I.N", 8, 3, 2, C_TXT); tx(tft, "CB", 8 + tw(tft, "M.A.J.I.N", 2) + 5, 3, 2, C_BLUE); tx(tft, "BUILT-IN TEST", W - 8, 6, 1, C_CYAN, TR_DATUM);
  const char* lab[8] = {"DISPLAY U2", "TOUCH PANEL", "SD STORAGE", "U1 GEAR LINK", "U3 CAMERA", "NOSE GEAR", "MAIN GEAR L / R", "FAULT LOGIC"};
  for (int k = 0; k < 8 && !bootSkip; k++) {
    int y = 30 + k * 22; tx(tft, lab[k], 12, y, 2, C_TXT);
    uint32_t t0 = millis(); tft.fillRect(150, y, 70, 16, C_BG); tx(tft, "WAIT", 150, y, 2, C_ORANGE);
    float amp = (1.0f - k / 8.0f);
    while (!bootSkip && millis() - t0 < 300) { float ph = (millis() - t0) * 0.014f + k * 1.3f; glassHorizon(262, 100, 48, amp * 0.55f * sinf(ph), (int)(amp * 9 * cosf(ph * 0.8f))); bdel(8); }
    tft.fillRect(150, y, 70, 16, C_BG);
    bool sdk = (k == 2), sim = (k == 3 || k == 4 || k == 5 || k == 6);
    if (sdk && !sdOk) tx(tft, "NO CARD", 150, y, 2, C_ORANGE); else if (sim) tx(tft, "SIM", 150, y, 2, C_CYAN); else tx(tft, "PASS", 150, y, 2, C_GREEN);
  }
  if (!bootSkip) { glassHorizon(262, 100, 48, 0, 0); tft.drawFastHLine(0, 204, W, C_LINE); tx(tft, "BIT COMPLETE", 160, 214, 2, C_GREEN, TC_DATUM); bdel(700); }
  tft.fillScreen(C_BG);
}
void bootTerm() {
  tft.fillScreen(C_BG); int y = 4;
  auto L = [&](const char* s, uint16_t c, uint32_t d) { tx(tft, s, 4, y, 1, c); y += 10; bdel(d); };
  L("M.A.J.I.N BIOS V5.0    (C) DIGI 236 / SAIT AVIONICS", C_TXT, 90); y += 4;
  L("CPU   XTENSA LX6 DUAL CORE  240 MHZ", C_SEC, 50);
  for (int k = 0; k <= 520 && !bootSkip; k += 40) { char b[40]; snprintf(b, sizeof b, "RAM   TEST %4d KB", k > 520 ? 520 : k); tft.fillRect(4, y, 200, 8, C_BG); tx(tft, b, 4, y, 1, C_SEC); bdel(22); }
  tx(tft, "OK", 150, y, 1, C_GREEN); y += 10;
  L("FLASH 4 MB                          OK", C_SEC, 40);
  L("VIDEO ST7789 320x240                OK", C_SEC, 40);
  L("TOUCH XPT2046 BIT-BANG SPI          OK", C_SEC, 40);
  if (sdOk) { char b[52]; snprintf(b, sizeof b, "STORE SD CARD %llu MB FAT32        OK", (unsigned long long)(SD.cardSize() / 1048576ULL)); L(b, C_SEC, 60); }
  else L("STORE NO SD CARD - USING FLASH      WARN", C_ORANGE, 60);
  L("RADIO ESP-NOW CH6 ........ READY", C_SEC, 40);
  L("CAM   WIFI MAJIN-CAM ..... U3 ON DEMAND", C_SEC, 40); y += 4;
  L("BOOTING KERNEL M.A.J.I.N 5.0", C_TXT, 80);
  const char* kl[6] = {"[  0.012] MOUNT /MAJIN", "[  0.044] GEAR MODEL LOADED", "[  0.071] FAULT MATRIX ARMED", "[  0.103] UI THEME: ", "[  0.131] TOOLS 12  GAMES 7", "[  0.160] STARTING USER INTERFACE"};
  for (int i = 0; i < 6 && !bootSkip; i++) { char b[60]; if (i == 3) snprintf(b, sizeof b, "%s%s", kl[i], THEMES[themeId].name); else snprintf(b, sizeof b, "%s", kl[i]); L(b, C_TER, 55); }
  y += 6; tx(tft, "LOGIN: GEAR_OPS", 4, y, 2, C_TXT);
  for (int k = 0; k < 8 && !bootSkip; k++) { tft.fillRect(4 + tw(tft, "LOGIN: GEAR_OPS", 2) + 4, y, 9, 14, (k & 1) ? C_BG : C_TXT); bdel(110); }
  tft.fillScreen(C_BG);
}
void bootSynth() {
  const int HZN = 134; tft.fillScreen(C_BG);
  for (int y = 0; y < HZN; y++) tft.drawFastHLine(0, y, W, mix(C_BG, C_BLUE, y * y * 120 / (HZN * HZN)));
  uint32_t t0 = millis(); int frame = 0;
  while (!bootSkip && millis() - t0 < 3200) {
    float u = (millis() - t0) / 3200.0f; int sunCy = HZN + 50 - (int)(min(1.0f, u * 2.2f) * 92);
    for (int y = 46; y < HZN; y++) tft.drawFastHLine(96, y, 128, mix(C_BG, C_BLUE, y * y * 120 / (HZN * HZN)));
    for (int y = sunCy - 46; y <= sunCy + 46 && y < HZN; y++) {
      if (y < 0) continue; int dy = y - sunCy; int half = (int)sqrtf(46.0f * 46 - dy * dy);
      int rel = y - (sunCy - 46); if (rel > 50 && ((rel / 3) % 5) < (rel - 50) / 8 + 1) continue;
      tft.drawFastHLine(160 - half, y, 2 * half, mix(C_YEL, C_BLUE, rel * 255 / 92));
    }
    tft.drawFastHLine(0, HZN, W, C_CYAN);
    tft.fillRect(0, HZN + 1, W, H - HZN - 1, mix(C_BG, C_MAUVE, 40));
    float off = fmodf(u * 5.0f, 1.0f);
    for (int i = 0; i < 9; i++) { float z = (i + off) / 9.0f; int yy = HZN + 1 + (int)(z * z * (H - HZN - 2)); tft.drawFastHLine(0, yy, W, mix(C_BG, C_MAUVE, 90 + (int)(z * 160))); }
    for (int v = -9; v <= 9; v++) tft.drawLine(160 + v * 5, HZN + 1, 160 + v * 46, H - 1, mix(C_BG, C_MAUVE, 150));
    int ti = min(9, (int)(u * 14)); char title[12]; strncpy(title, "M.A.J.I.N", ti); title[ti] = 0;
    if (ti) { tx(tft, title, 162, 12, 4, C_MAUVE, TC_DATUM, 2); tx(tft, title, 160, 10, 4, C_TXT, TC_DATUM, 2); }
    if (u > 0.55f) { tx(tft, "CB", 162, 66, 4, C_CYAN, TC_DATUM); tx(tft, "CB", 160, 64, 4, C_BLUE, TC_DATUM); }
    int pw = (int)(u * 200); tft.fillRoundRect(60, 226, 200, 4, 2, C_CARD2); tft.fillRoundRect(60, 226, max(4, pw), 4, 2, C_BLUE);
    frame++; bdel(6);
  }
  tft.fillScreen(C_BG);
}
void bootDay() {
  tft.fillScreen(C_BG);
  for (int s = 0; s <= 14 && !bootSkip; s++) { tx(tft, "M.A.J.I.N", 160, 52, 4, mix(C_BG, C_TXT, s * 255 / 14), TC_DATUM, 2); bdel(24); }
  for (int s = 0; s <= 10 && !bootSkip; s++) { tx(tft, "CB", 160, 108, 4, mix(C_BG, C_BLUE, s * 255 / 10), TC_DATUM); bdel(24); }
  tx(tft, "LANDING GEAR CONTROL BENCH", 160, 146, 2, C_SEC, TC_DATUM);
  const int N = 16, cx = 160, cy = 192, R = 18;
  for (int k = 0; k < N; k++) { float a = k * 6.2832f / N - 1.5708f; tft.fillCircle(cx + (int)(R * cosf(a)), cy + (int)(R * sinf(a)), 3, C_CARD2); }
  for (int k = 0; k < N * 2 && !bootSkip; k++) {
    int j = k % N; float a = j * 6.2832f / N - 1.5708f; uint16_t c = (k < N) ? C_BLUE : C_GREEN;
    tft.fillCircle(cx + (int)(R * cosf(a)), cy + (int)(R * sinf(a)), 3, c); bdel(38);
  }
  if (!bootSkip) { tx(tft, "READY", 160, 222, 1, C_GREEN, TC_DATUM); bdel(500); }
  tft.fillScreen(C_BG);
}
void playBoot() {
  bootSkip = false;
  pspBoot(); xpBoot();
  bootSkip = false; tft.fillScreen(C_BG);
}

// boot menu: shown after touch calibration; auto-starts after 6 s unless touched
void bmRow(int i, const char* l, const char* v, bool hot) {
  int y = 60 + i * 38, x = 12, w = 296, h = 32; tft.fillRect(0, y - 2, W, h + 4, C_BG);
  switch (themeId) {
    case 1: tft.fillRoundRect(x, y, w, h, 3, C_CARD); tft.drawRoundRect(x, y, w, h, 3, hot ? C_CYAN : C_LINE);
      tft.fillRoundRect(x + 4, y + 5, 26, 22, 3, C_BLUE); { char f[4]; snprintf(f, sizeof f, "F%d", i + 1); tx(tft, f, x + 17, y + 9, 2, C_BG, TC_DATUM); }
      tx(tft, l, x + 38, y + 8, 2, C_TXT); tx(tft, v, x + w - 8, y + 8, 2, C_CYAN, TR_DATUM); break;
    case 2: if (hot) tft.fillRect(x, y, w, h, C_TXT);
      { char p[40]; snprintf(p, sizeof p, "%s[%d] %s", hot ? ">" : " ", i + 1, l); tx(tft, p, x + 4, y + 8, 2, hot ? C_BG : C_TXT); }
      tx(tft, v, x + w - 6, y + 8, 2, hot ? C_BG : C_SEC, TR_DATUM); break;
    case 3: tft.fillRoundRect(x, y, w, h, 6, hot ? C_CARD2 : C_CARD); tft.drawRoundRect(x, y, w, h, 6, hot ? C_BLUE : C_MAUVE); tft.drawRoundRect(x + 1, y + 1, w - 2, h - 2, 5, hot ? C_CYAN : C_LINE);
      tx(tft, l, x + 14, y + 8, 2, C_TXT); tx(tft, v, x + w - 12, y + 8, 2, hot ? C_YEL : C_CYAN, TR_DATUM); break;
    case 4: tft.fillRoundRect(x, y, w, h, 10, hot ? C_BLUE : C_CARD); tft.drawRoundRect(x, y, w, h, 10, hot ? C_BLUE : C_LINE);
      tx(tft, l, x + 14, y + 8, 2, hot ? C_CARD : C_TXT); tx(tft, v, x + w - 12, y + 8, 2, hot ? C_CARD : C_SEC, TR_DATUM); break;
    default: card(tft, x, y, w, h); if (hot) tft.drawRoundRect(x, y, w, h, 8, C_BLUE);
      tx(tft, l, x + 14, y + 8, 2, C_TXT); tx(tft, v, x + w - 12, y + 8, 2, hot ? C_BLUE : C_SEC, TR_DATUM);
  }
}
void bmDraw(int cd, int hot) {
  tft.fillScreen(C_BG);
  switch (themeId) {
    case 1: tft.fillRect(0, 0, W, 24, C_BAR); tft.drawFastHLine(0, 24, W, C_LINE); tx(tft, "M.A.J.I.N CB", 10, 4, 2, C_TXT); tx(tft, "BOOT MENU", W - 10, 8, 1, C_CYAN, TR_DATUM); break;
    case 2: tx(tft, "M.A.J.I.N BIOS SETUP UTILITY", 12, 10, 2, C_TXT); tft.drawFastHLine(12, 32, 296, C_TER); tft.drawFastHLine(12, 34, 296, C_TER); break;
    case 3: tx(tft, "BOOT MENU", 162, 15, 4, C_CYAN, TC_DATUM); tx(tft, "BOOT MENU", 160, 13, 4, C_TXT, TC_DATUM); break;
    case 4: tx(tft, "M.A.J.I.N", 12, 10, 4, C_TXT); tx(tft, "CB", 12 + tw(tft, "M.A.J.I.N", 4) + 8, 10, 4, C_BLUE); tx(tft, "BOOT MENU", W - 12, 18, 2, C_SEC, TR_DATUM); break;
    default: tx(tft, "BOOT MENU", 12, 8, 4, C_TXT); tx(tft, "M.A.J.I.N CB", W - 12, 18, 2, C_BLUE, TR_DATUM);
  }
  char v[4][32]; snprintf(v[0], 32, "START"); snprintf(v[1], 32, "PSP + XP");
  if (sdOk) snprintf(v[2], 32, "SD %llu MB", (unsigned long long)(SD.cardSize() / 1048576ULL)); else snprintf(v[2], 32, "NO CARD - RETRY");
  snprintf(v[3], 32, "%s", THEMES[themeId].boot);
  const char* lb[4] = {"START SYSTEM", "STYLE", "STORAGE", "REPLAY BOOT"};
  for (int i = 0; i < 4; i++) bmRow(i, lb[i], v[i], i == hot);
  char f[32]; if (cd >= 0) snprintf(f, sizeof f, "AUTO START IN %d", cd); else snprintf(f, sizeof f, "TAP AN OPTION");
  tx(tft, f, 160, 218, 2, themeId == 2 ? C_SEC : C_TER, TC_DATUM);
}
void bootMenu() {
  uint32_t t0 = millis(); bool held = false; int lastCd = -2; int x, y; bool was = true;
  while (true) {
    uint32_t el = millis() - t0; int cd = held ? -1 : max(0, 6 - (int)(el / 1000));
    if (cd != lastCd) { lastCd = cd; bmDraw(cd, 0); }
    if (!held && el >= 6000) return;
    bool d = getTouch(x, y);
    if (d && !was) {
      held = true;
      int row = (y - 60) / 38; if (y < 58 || row < 0 || row > 3) { lastCd = -2; was = d; continue; }
      if (row == 0) return;
      if (row == 2) { sdUnmount(); sdMount(); if (sdOk) { kvLoad(); } }
      if (row == 3) playBoot();
      lastCd = -2;
    }
    was = d; delay(15);
  }
}

void calibrateUI() {
  int tx_[3] = {CAL_M, W - CAL_M, CAL_M}, ty_[3] = {CAL_M, CAL_M, H - CAL_M}; uint16_t rx[3], ry[3];
  for (int i = 0; i < 3; i++) {
    tft.fillScreen(C_BG);
    tx(tft, "CALIBRATE TOUCH", 160, 82, 4, C_TXT, TC_DATUM);
    char b[24]; snprintf(b, sizeof b, "STEP %d OF 3", i + 1); tx(tft, b, 160, 114, 2, C_BLUE, TC_DATUM);
    tx(tft, "TAP THE TARGET", 160, 136, 2, C_SEC, TC_DATUM);
    for (int k = 0; k < 3; k++) tft.fillRoundRect(142 + k * 14, 200, 10, 4, 2, k < i ? C_GREEN : (k == i ? C_BLUE : C_CARD2));
    uint16_t a, c; uint32_t t0 = millis();
    while (touchRead(a, c)) delay(10);
    while (!touchRead(a, c)) { drawTarget(tx_[i], ty_[i], millis() - t0, false); delay(16); }
    delay(70); touchRead(a, c); rx[i] = a; ry[i] = c;
    drawTarget(tx_[i], ty_[i], 0, true);
    for (int r = 12; r <= 26; r += 3) { tft.drawCircle(tx_[i], ty_[i], r, C_GREEN); delay(14); }
    uint16_t qa, qb; while (touchRead(qa, qb)) delay(10);
    delay(180);
  }
  swapXY = abs((int)rx[1] - (int)rx[0]) < abs((int)ry[1] - (int)ry[0]);
  float a0 = swapXY ? ry[0] : rx[0], a1 = swapXY ? ry[1] : rx[1], b0 = swapXY ? rx[0] : ry[0], b2 = swapXY ? rx[2] : ry[2];
  if (a1 == a0) a1 = a0 + 1; if (b2 == b0) b2 = b0 + 1;
  xA = a0; xS = (float)(W - 2 * CAL_M) / (a1 - a0); yA = b0; yS = (float)(H - 2 * CAL_M) / (b2 - b0);
  tft.fillScreen(C_BG);
  for (int r = 4; r <= 30; r += 2) { tft.fillCircle(160, 90, r, C_GREEN); delay(10); }
  for (int o = 0; o < 3; o++) { tft.drawLine(148, 91 + o, 156, 99 + o, C_BG); tft.drawLine(156, 99 + o, 173, 80 + o, C_BG); delay(60); }
  tx(tft, "CALIBRATED", 160, 140, 4, C_TXT, TC_DATUM);
  tx(tft, "TOUCH IS READY", 160, 176, 2, C_SEC, TC_DATUM);
  delay(900);
}


// ----- display colour fix (saved in flash) -----
Preferences prefs; bool cfInv = false, cfBgr = false;
void applyColor() {
  tft.invertDisplay(cfInv);
  tft.writecommand(0x36); tft.writedata(0x60 | (cfBgr ? 0x08 : 0x00));   // MADCTL for rotation 1 (MX|MV) + colour-order bit
}
void colorLoad() { prefs.begin("majin", true); cfInv = prefs.getBool("inv", false); cfBgr = prefs.getBool("bgr", false); prefs.end(); applyColor(); }
void colorSave() { prefs.begin("majin", false); prefs.putBool("inv", cfInv); prefs.putBool("bgr", cfBgr); prefs.end(); }
void cfDraw() {
  tft.fillScreen(C_BG);
  tx(tft, "DISPLAY COLOR", 160, 6, 4, C_TXT, TC_DATUM);
  tx(tft, "EACH BAR SHOULD MATCH ITS NAME", 160, 36, 1, C_SEC, TC_DATUM);
  const uint16_t sw[6] = {0xF800, 0x07E0, 0x001F, 0xFFE0, 0xFFFF, 0x0000};
  const char* nm[6] = {"RED", "GRN", "BLU", "YEL", "WHT", "BLK"};
  for (int i = 0; i < 6; i++) {
    int x = 10 + i * 51; tft.fillRoundRect(x, 50, 47, 46, 6, sw[i]); tft.drawRoundRect(x, 50, 47, 46, 6, C_LINE);
    tx(tft, nm[i], x + 23, 102, 1, C_SEC, TC_DATUM);
  }
  for (int x = 0; x < 300; x++) { uint8_t v = x * 255 / 299; tft.drawFastVLine(10 + x, 116, 8, RGB(v, v, v)); }
  card(tft, 10, 130, 300, 28); tx(tft, "INVERT COLORS", 20, 137, 2, C_TXT); toggle(tft, 252, 136, 46, 16, cfInv, C_BLUE);
  card(tft, 10, 162, 300, 28); tx(tft, "SWAP RED / BLUE", 20, 169, 2, C_TXT); toggle(tft, 252, 168, 46, 16, cfBgr, C_BLUE);
  tft.fillRoundRect(10, 196, 300, 34, 8, C_GREEN); tx(tft, "LOOKS RIGHT - CONTINUE", 160, 205, 2, C_BG, TC_DATUM);
}
void colorFixUI() {
  cfDraw(); int x, y; bool was = true;
  while (true) {
    bool d = getTouch(x, y);
    if (d && !was) {
      if (y >= 130 && y < 158) { cfInv = !cfInv; applyColor(); cfDraw(); }
      else if (y >= 162 && y < 190) { cfBgr = !cfBgr; applyColor(); cfDraw(); }
      else if (y >= 196) { colorSave(); return; }
    }
    was = d; delay(15);
  }
}

// ======== Tools.h ========
// ===== Tools.h : shared helpers + avionics / electronics tools =====
void enterPage(int p);
void tu(TFT_eSPI& g, const char* s, int x, int y, uint8_t font, uint16_t col, uint8_t datum = TL_DATUM, uint8_t size = 1) {
  char b[72]; size_t i = 0; for (; s[i] && i < sizeof b - 1; i++) b[i] = (s[i] >= 'a' && s[i] <= 'z') ? s[i] - 32 : s[i]; b[i] = 0; tx(g, b, x, y, font, col, datum, size);
}
void box(TFT_eSPI& g, int x, int y, int w, int h, uint16_t f, uint16_t e) { g.fillRoundRect(x, y, w, h, 5, f); g.drawRoundRect(x, y, w, h, 5, e); }
void hdr(const char* s) { tu(tft, s, 10, 28, 1, C_SEC); }
bool inR(int x, int y, int rx, int ry, int rw, int rh) { return x >= rx && x < rx + rw && y >= ry && y < ry + rh; }
uint32_t ledOffAt = 0;
void gLed(bool r, bool g, bool b, uint32_t ms) { digitalWrite(LED_R, !r); digitalWrite(LED_G, !g); digitalWrite(LED_B, !b); ledOffAt = millis() + ms; }
void gLedTick() { if (ledOffAt && millis() > ledOffAt) { digitalWrite(LED_R, HIGH); digitalWrite(LED_G, HIGH); digitalWrite(LED_B, HIGH); ledOffAt = 0; } }
void goHome();   // defined in the home section

// ---- number formatting ----
void fnum(char* o, size_t n, double v) { if (!std::isfinite(v)) { snprintf(o, n, "err"); return; } snprintf(o, n, "%.6g", v); }
void eng(char* o, size_t n, double v, const char* u) {
  if (!std::isfinite(v)) { snprintf(o, n, "err"); return; }
  if (v == 0) { snprintf(o, n, "0 %s", u); return; }
  static const char* P[8] = {"p", "n", "u", "m", "", "k", "meg", "gig"};
  int e = (int)floor(log10(fabs(v)) / 3.0); if (e < -4) e = -4; if (e > 3) e = 3;
  double s = v / pow(10.0, 3 * e);
  if (fabs(s) >= 999.95 && e < 3) { e++; s = v / pow(10.0, 3 * e); }
  snprintf(o, n, "%.4g %s%s", s, P[e + 4], u);
}

// =====================================================================
//  generic calculator form: up to 4 rows (number entry or selector) + keypad
// =====================================================================
FOut fo;
const FormDef* FD = nullptr;
char fb[4][14]; double fv[4]; bool fh[4]; uint32_t fst[4]; int fsel = 0, fsl[4]; uint32_t fedit = 0;
char fdt[4][16]; bool fdr[4];
void foClear() { for (int i = 0; i < 3; i++) { fo.t[i][0] = 0; fo.c[i] = C_TXT; } fo.big = false; for (int i = 0; i < 4; i++) fdr[i] = false; }
void foSet(int i, uint16_t c, const char* fmt, ...) { va_list a; va_start(a, fmt); vsnprintf(fo.t[i], sizeof fo.t[i], fmt, a); va_end(a); fo.c[i] = c; }
void formParse() {
  for (int i = 0; i < FD->n; i++) {
    if (FD->kind[i] == 1) { fv[i] = fsl[i]; fh[i] = true; continue; }
    const char* s = fb[i]; bool dig = false; for (; *s; s++) if (*s >= '0' && *s <= '9') dig = true;
    fh[i] = dig; fv[i] = dig ? atof(fb[i]) : 0;
  }
}
void formRecalc() { formParse(); foClear(); if (FD->calc) FD->calc(); }

const int FY0 = 40, FRH = 25;
void formDrawField(int i) {
  int y = FY0 + i * FRH; bool sel = (i == fsel); const int x = 6, w = 178;
  box(tft, x, y, w, FRH - 3, sel ? C_CARD2 : C_CARD, sel ? C_BLUE : C_LINE);
  tu(tft, FD->lab[i], x + 4, y + 7, 1, sel ? C_BLUE : C_SEC);
  if (FD->kind[i] == 1) {
    tu(tft, "<", x + 52, y + 3, 2, C_TER); tu(tft, ">", x + w - 12, y + 3, 2, C_TER);
    tu(tft, FD->selS(i, fsl[i]), x + (w + 40) / 2, y + 3, 2, C_TXT, TC_DATUM);
    return;
  }
  char v[16]; uint16_t col = C_TXT;
  if (fdr[i]) { snprintf(v, sizeof v, "%s", fdt[i]); col = C_CYAN; } else if (fb[i][0]) snprintf(v, sizeof v, "%s", fb[i]); else { snprintf(v, sizeof v, "-"); col = C_TER; }
  int ux = x + w - 4; tu(tft, FD->unit[i], ux, y + 7, 1, C_TER, TR_DATUM);
  int vx = ux - tw(tft, FD->unit[i], 1) - 6; tu(tft, v, vx, y + 3, 2, col, TR_DATUM);
  if (sel && !fdr[i] && (millis() / 500) % 2 == 0) tft.fillRect(vx + 2, y + 4, 3, 13, C_BLUE);
}
void formDrawOut() {
  int y0 = FY0 + FD->n * FRH + 1; box(tft, 6, y0, 178, 196 - y0, C_CARD, C_LINE);
  int ly = y0 + 3;
  for (int i = 0; i < 3; i++) {
    if (!fo.t[i][0]) continue;
    if (i == 0 && fo.big) { tu(tft, fo.t[i], 10, ly, 4, fo.c[i]); ly += 28; continue; }
    char b[40]; fitStr(tft, b, sizeof b, fo.t[i], 168, 2); tu(tft, b, 10, ly, 2, fo.c[i]); ly += 17;
  }
}
const char* KP[5][3] = {{"7", "8", "9"}, {"4", "5", "6"}, {"1", "2", "3"}, {".", "0", "<"}, {"+/-", "clr", "next"}};
void formDrawKeys() {
  for (int r = 0; r < 5; r++) for (int c = 0; c < 3; c++) {
    int x = 190 + c * 42, y = 28 + r * 33; bool op = (r == 4) || (r == 3 && c != 1);
    box(tft, x, y, 40, 31, op ? C_CARD2 : C_CARD, C_LINE);
    tu(tft, KP[r][c], x + 20, op && r == 4 ? y + 8 : y + (r == 3 && c == 2 ? 8 : 3), r == 4 || (r == 3 && c == 2) ? 2 : 4, op ? C_BLUE : C_TXT, TC_DATUM);
  }
}
void formDrawAll() {
  tft.fillRect(0, 24, W, 174, C_BG);
  hdr(FD->title);
  for (int i = 0; i < FD->n; i++) formDrawField(i);
  formDrawOut(); formDrawKeys();
}
void formUpdate() { formRecalc(); for (int i = 0; i < FD->n; i++) formDrawField(i); formDrawOut(); }
void formOpen(const FormDef* f) {
  FD = f; fedit = 0; fsel = 0; for (int i = 0; i < 4; i++) { fb[i][0] = 0; fst[i] = 0; fsl[i] = 0; fdr[i] = false; if (f->def[i] && f->kind[i] == 0) snprintf(fb[i], sizeof fb[i], "%s", f->def[i]); else if (f->def[i] && f->kind[i] == 1) fsl[i] = atoi(f->def[i]); }
  for (int i = 0; i < f->n; i++) if (fb[i][0]) fst[i] = ++fedit;
  for (int i = 0; i < f->n; i++) if (f->kind[i] == 0) { fsel = i; break; }
  formRecalc(); formDrawAll();
}
void formKey(int r, int c) {
  if (FD->kind[fsel] != 0) return;
  char* b = fb[fsel]; int n = strlen(b); const char* k = KP[r][c];
  if (fdr[fsel]) { b[0] = 0; n = 0; }
  if (!strcmp(k, "next")) { int j = fsel; for (int t = 0; t < FD->n; t++) { j = (j + 1) % FD->n; if (FD->kind[j] == 0) break; } fsel = j; formUpdate(); return; }
  if (!strcmp(k, "clr")) { b[0] = 0; fst[fsel] = 0; }
  else if (!strcmp(k, "<")) { if (n) b[n - 1] = 0; }
  else if (!strcmp(k, "+/-")) { if (b[0] == '-') memmove(b, b + 1, n); else if (n < 12) { memmove(b + 1, b, n + 1); b[0] = '-'; } }
  else if (!strcmp(k, ".")) { if (!strchr(b, '.') && n < 12) { if (n == 0 || (n == 1 && b[0] == '-')) { b[n] = '0'; b[n + 1] = 0; n++; } b[strlen(b) + 1] = 0; b[strlen(b)] = '.'; } }
  else { if (n < 12) { if (n == 1 && b[0] == '0') n = 0; if (n == 2 && b[0] == '-' && b[1] == '0') n = 1; b[n] = k[0]; b[n + 1] = 0; } }
  fst[fsel] = ++fedit;
  formUpdate();
}
void formTouch(int x, int y, bool press) {
  if (!press) return;
  for (int i = 0; i < FD->n; i++) if (inR(x, y, 6, FY0 + i * FRH, 178, FRH - 3)) {
    if (FD->kind[i] == 1) {
      int n = FD->selN(i), old = fsl[i]; fsl[i] = (fsl[i] + (x < 100 ? n - 1 : 1)) % n;
      if (i == 0 && fsl[0] != old) { fsl[1] = 0; fsl[2] = 1; }
      fsel = i; formUpdate(); for (int j = 0; j < FD->n; j++) formDrawField(j);
    } else { fsel = i; for (int j = 0; j < FD->n; j++) formDrawField(j); }
    return;
  }
  for (int r = 0; r < 5; r++) for (int c = 0; c < 3; c++) if (inR(x, y, 190 + c * 42, 28 + r * 33, 40, 31)) formKey(r, c);
}
void formTick() { static int ls = -1; int s = (millis() / 500) % 2; if (s != ls && FD && FD->kind[fsel] == 0) { ls = s; formDrawField(fsel); } }

// ---------------- ohm's law (enter any two) ----------------
void calcOhm() {
  int a = -1, b = -1;
  for (int i = 0; i < 4; i++) if (fh[i]) { if (a < 0 || fst[i] > fst[a]) { b = a; a = i; } else if (b < 0 || fst[i] > fst[b]) b = i; }
  if (a < 0 || b < 0) { foSet(0, C_SEC, "enter any two values"); foSet(1, C_TER, "v  i  r  p solve live"); return; }
  double V = fv[0], I = fv[1], R = fv[2], P = fv[3]; int lo = min(a, b), hi = max(a, b); bool ok = true;
  if (lo == 0 && hi == 1) { ok = I != 0; if (ok) { R = V / I; P = V * I; } }
  else if (lo == 0 && hi == 2) { ok = R != 0; if (ok) { I = V / R; P = V * V / R; } }
  else if (lo == 0 && hi == 3) { ok = V != 0; if (ok) { I = P / V; R = V * V / P; ok = P != 0; } }
  else if (lo == 1 && hi == 2) { V = I * R; P = I * I * R; }
  else if (lo == 1 && hi == 3) { ok = I != 0; if (ok) { V = P / I; R = P / (I * I); } }
  else { ok = (R > 0 && P >= 0); if (ok) { V = sqrt(P * R); I = sqrt(P / R); } }
  if (!ok) { foSet(0, C_RED, "undefined (divide by 0)"); return; }
  double o[4] = {V, I, R, P};
  for (int i = 0; i < 4; i++) if (i != a && i != b) { fdr[i] = true; fnum(fdt[i], sizeof fdt[i], o[i]); }
  const char* nm = "virp"; foSet(0, C_GREEN, "solved from %c + %c", nm[lo], nm[hi]);
  char t[24]; eng(t, sizeof t, P, "w"); foSet(1, C_SEC, "power  %s", t); eng(t, sizeof t, I, "a"); foSet(2, C_SEC, "current %s", t);
}
const FormDef F_OHM = {"ohm's law  (any two)", 4, {0, 0, 0, 0}, {"voltage", "current", "resist.", "power"}, {"v", "a", "ohm", "w"}, {0, 0, 0, 0}, calcOhm, 0, 0};

// ---------------- voltage divider ----------------
void calcDiv() {
  if (!(fh[0] && fh[1] && fh[2]) || fv[1] + fv[2] == 0) { foSet(0, C_SEC, "enter vin, r1, r2"); return; }
  double vo = fv[0] * fv[2] / (fv[1] + fv[2]), i = fv[0] / (fv[1] + fv[2]); char t[24];
  eng(t, sizeof t, vo, "v"); foSet(0, C_GREEN, "vout %s", t); fo.big = false;
  eng(t, sizeof t, i, "a"); foSet(1, C_SEC, "current %s", t); eng(t, sizeof t, fv[0] * i, "w"); foSet(2, C_SEC, "power %s", t);
}
const FormDef F_DIV = {"voltage divider", 3, {0, 0, 0}, {"vin", "r1 top", "r2 bottom"}, {"v", "ohm", "ohm"}, {"5", "10000", "10000"}, calcDiv, 0, 0};

// ---------------- rc time constant ----------------
void calcRC() {
  if (!(fh[0] && fh[1]) || fv[0] <= 0 || fv[1] <= 0) { foSet(0, C_SEC, "enter r and c"); return; }
  double tau = fv[0] * fv[1] * 1e-6; char t[24];
  eng(t, sizeof t, tau, "s"); foSet(0, C_GREEN, "tau  %s", t);
  eng(t, sizeof t, 1.0 / (2 * M_PI * tau), "hz"); foSet(1, C_SEC, "fc   %s", t);
  eng(t, sizeof t, 5 * tau, "s"); foSet(2, C_SEC, "5tau %s (99%%)", t);
}
const FormDef F_RC = {"rc time constant / cutoff", 2, {0, 0}, {"resistance", "capacitance"}, {"ohm", "uf"}, {"10000", "1"}, calcRC, 0, 0};

// ---------------- decibels ----------------
void calcDB() {
  int d = (fh[0] && fh[1]) ? (fst[0] > fst[1] ? 0 : 1) : (fh[0] ? 0 : (fh[1] ? 1 : -1));
  if (d < 0) { foSet(0, C_SEC, "enter ratio or db"); return; }
  double pr, db;
  if (d == 0) { if (fv[0] <= 0) { foSet(0, C_RED, "ratio must be > 0"); return; } pr = fv[0]; db = 10 * log10(pr); fdr[1] = true; fnum(fdt[1], sizeof fdt[1], db); }
  else { db = fv[1]; pr = pow(10.0, db / 10.0); fdr[0] = true; fnum(fdt[0], sizeof fdt[0], pr); }
  char t[24]; fnum(t, sizeof t, pow(10.0, db / 20.0)); foSet(0, C_GREEN, "voltage ratio %s", t);
  eng(t, sizeof t, 0.001 * pr, "w"); foSet(1, C_SEC, "as dbm: %s", t); foSet(2, C_TER, "10log p / 20log v");
}
const FormDef F_DB = {"decibels", 2, {0, 0}, {"power ratio", "decibels"}, {"x", "db"}, {0, 0}, calcDB, 0, 0};

// ---------------- awg wire ----------------
double awgDia(int n) { return 0.127 * pow(92.0, (36.0 - n) / 39.0); }
double awgR1k(int n) { double d = awgDia(n), A = M_PI / 4 * d * d; return 5.2548 / A; }   // ohm per 1000 ft, copper 20C
void calcAWG() {
  if (!fh[0] || fv[0] < 0 || fv[0] > 40) { foSet(0, C_SEC, "gauge 0 to 40"); return; }
  int g = (int)(fv[0] + 0.5); double d = awgDia(g), A = M_PI / 4 * d * d, r = awgR1k(g); char t[24];
  foSet(0, C_GREEN, "%.3f mm  %.3f mm2", d, A); foSet(1, C_SEC, "%.3g ohm / 1000 ft", r);
  if (fh[1] && fh[2]) { double rr = 2 * fv[1] * r / 1000.0, v = rr * fv[2]; eng(t, sizeof t, v, "v"); char p[16]; eng(p, sizeof p, v * fv[2], "w"); foSet(2, v > 0.05 * 28 ? C_ORANGE : C_SEC, "drop %s %s", t, p); }
  else foSet(2, C_TER, "add length + current");
}
const FormDef F_AWG = {"awg copper wire", 3, {0, 0, 0}, {"gauge", "length 1-way", "current"}, {"awg", "ft", "a"}, {"22", "10", "1"}, calcAWG, 0, 0};

// ---------------- density altitude ----------------
void calcDA() {
  if (!(fh[0] && fh[1] && fh[2])) { foSet(0, C_SEC, "enter elev, qnh, oat"); return; }
  double pa = fv[0] + (29.92 - fv[1]) * 1000.0, isa = 15.0 - 1.98 * pa / 1000.0, dev = fv[2] - isa, da = pa + 118.8 * dev;
  foSet(0, C_GREEN, "density alt %.0f ft", da); foSet(1, C_SEC, "pressure alt %.0f ft", pa); foSet(2, dev > 0 ? C_ORANGE : C_SEC, "isa dev %+.1f c", dev);
}
const FormDef F_DA = {"density altitude", 3, {0, 0, 0}, {"field elev", "altimeter", "oat"}, {"ft", "inhg", "c"}, {"0", "29.92", "15"}, calcDA, 0, 0};

// ---------------- wind components ----------------
void calcWind() {
  if (!(fh[0] && fh[1] && fh[2])) { foSet(0, C_SEC, "enter rwy hdg, wind"); return; }
  double a = fv[1] - fv[0]; while (a > 180) a -= 360; while (a <= -180) a += 360;
  double r = a * M_PI / 180.0, head = fv[2] * cos(r), cross = fv[2] * sin(r);
  foSet(0, head >= 0 ? C_GREEN : C_ORANGE, "%s %.0f kt", head >= 0 ? "headwind" : "tailwind", fabs(head));
  foSet(1, fabs(cross) > 15 ? C_ORANGE : C_SEC, "crosswind %.0f kt", fabs(cross)); foSet(2, C_TER, "from %s, %.0f deg", cross >= 0 ? "right" : "left", fabs(a));
}
const FormDef F_WIND = {"wind components", 3, {0, 0, 0}, {"runway hdg", "wind from", "wind speed"}, {"deg", "deg", "kt"}, {"270", "300", "15"}, calcWind, 0, 0};

// ---------------- unit converter ----------------
const Un U_LEN[] = {{"m", 1}, {"ft", 0.3048}, {"in", 0.0254}, {"mm", 0.001}, {"km", 1000}, {"nmi", 1852}, {"mi", 1609.344}};
const Un U_SPD[] = {{"kt", 0.514444}, {"km/h", 0.277778}, {"mph", 0.44704}, {"m/s", 1}, {"ft/min", 0.00508}};
const Un U_PRS[] = {{"inhg", 3386.389}, {"hpa", 100}, {"psi", 6894.757}, {"kpa", 1000}, {"mmhg", 133.3224}};
const Un U_TMP[] = {{"c", 1}, {"f", 1}, {"k", 1}};
const Un U_MAS[] = {{"kg", 1}, {"lb", 0.45359237}, {"g", 0.001}, {"oz", 0.0283495}};
const Un U_VOL[] = {{"l", 1}, {"gal us", 3.785411784}, {"gal uk", 4.54609}, {"ml", 0.001}, {"qt us", 0.946352946}};
const Un U_TRQ[] = {{"n.m", 1}, {"in.lb", 0.112984829}, {"ft.lb", 1.355817948}};
const UT UTY[7] = {{"length", U_LEN, 7}, {"speed", U_SPD, 5}, {"pressure", U_PRS, 5}, {"temperature", U_TMP, 3}, {"mass", U_MAS, 4}, {"volume", U_VOL, 5}, {"torque", U_TRQ, 3}};
int uSelN(int i) { return i == 0 ? 7 : UTY[fsl[0]].c; }
const char* uSelS(int i, int k) { return i == 0 ? UTY[k].n : UTY[fsl[0]].u[k].n; }
double uConv(int t, int a, int b, double v) {
  if (t == 3) { double c = a == 0 ? v : (a == 1 ? (v - 32) * 5 / 9 : v - 273.15); return b == 0 ? c : (b == 1 ? c * 9 / 5 + 32 : c + 273.15); }
  return v * UTY[t].u[a].f / UTY[t].u[b].f;
}
void calcUnits() {
  int t = fsl[0], a = fsl[1], b = fsl[2]; if (a >= UTY[t].c) a = fsl[1] = 0; if (b >= UTY[t].c) b = fsl[2] = 1;
  if (!fh[3]) { foSet(0, C_SEC, "enter a value"); return; }
  char r[20]; fnum(r, sizeof r, uConv(t, a, b, fv[3]));
  fo.big = false; foSet(0, C_GREEN, "%s %s", r, UTY[t].u[b].n);
  fnum(r, sizeof r, uConv(t, a, b, 1)); foSet(1, C_SEC, "1 %s = %s %s", UTY[t].u[a].n, r, UTY[t].u[b].n);
  fnum(r, sizeof r, uConv(t, b, a, 1)); foSet(2, C_TER, "1 %s = %s %s", UTY[t].u[b].n, r, UTY[t].u[a].n);
}
const FormDef F_UNITS = {"unit converter", 4, {1, 1, 1, 0}, {"type", "from", "to", "value"}, {"", "", "", ""}, {"1", "0", "1", "1000"}, calcUnits, uSelN, uSelS};

// =====================================================================
//  resistor colour code
// =====================================================================
const char* RC_N[12] = {"black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white", "gold", "silver"};
const uint16_t RC_C[12] = {RGB(24, 24, 28), RGB(140, 84, 40), RGB(230, 60, 60), RGB(245, 150, 50), RGB(240, 224, 70), RGB(70, 180, 80), RGB(70, 110, 230), RGB(160, 80, 210), RGB(150, 150, 160), RGB(240, 240, 245), RGB(214, 174, 64), RGB(196, 200, 210)};
const double RC_TOL[12] = {0, 1, 2, 0, 0, 0.5, 0.25, 0.1, 0.05, 0, 5, 10};
bool rc5 = false; int rcBand[5] = {4, 7, 2, 10, 0}; int rcSel = 0;
int rcNB() { return rc5 ? 5 : 4; }
bool rcValid(int band, int col) {
  int nb = rcNB(); if (band < nb - 2) return col <= 9;
  if (band == nb - 2) return true; return RC_TOL[col] > 0;
}
double rcOhms(char* tolOut, size_t tn) {
  int nb = rcNB(), nd = nb - 2; double n = 0; for (int i = 0; i < nd; i++) n = n * 10 + rcBand[i];
  int m = rcBand[nb - 2]; double mult = m <= 9 ? pow(10.0, m) : (m == 10 ? 0.1 : 0.01); int t = rcBand[nb - 1];
  snprintf(tolOut, tn, "%g%%", RC_TOL[t]); return n * mult;
}
void rcDraw() {
  tft.fillRect(0, 24, W, 174, C_BG);
  hdr("resistor colour code");
  tft.fillRect(10, 62, 24, 4, C_SEC); tft.fillRect(286, 62, 24, 4, C_SEC);
  tft.fillRect(34, 46, 252, 36, RGB(222, 190, 140)); tft.drawRect(34, 46, 252, 36, RGB(150, 120, 80));
  int nb = rcNB(); int bx[5];
  for (int i = 0; i < nb; i++) bx[i] = (i == nb - 1) ? 252 : 62 + i * (nb == 5 ? 38 : 46);
  for (int i = 0; i < nb; i++) {
    tft.fillRect(bx[i], 47, 14, 34, RC_C[rcBand[i]]);
    if (i == rcSel) { tft.drawRect(bx[i] - 3, 43, 20, 42, C_BLUE); tft.drawRect(bx[i] - 4, 42, 22, 44, C_BLUE); }
  }
  char tol[10]; double o = rcOhms(tol, sizeof tol); char v[24]; eng(v, sizeof v, o, "ohm");
  tu(tft, v, 160, 92, 4, C_TXT, TC_DATUM); char t2[40]; snprintf(t2, sizeof t2, "tolerance %s", tol); tu(tft, t2, 160, 122, 2, C_SEC, TC_DATUM);
  const char* bn[5] = {"1st digit", "2nd digit", "3rd digit", "multiplier", "tolerance"};
  int role = rcSel < nb - 2 ? rcSel : (rcSel == nb - 2 ? 3 : 4);
  char sl[40]; snprintf(sl, sizeof sl, "band %d  %s  %s", rcSel + 1, bn[role], RC_N[rcBand[rcSel]]); tu(tft, sl, 160, 142, 1, C_BLUE, TC_DATUM);
  for (int c = 0; c < 12; c++) {
    int x = 8 + c * 26, y = 156; bool ok = rcValid(rcSel, c);
    box(tft, x, y, 24, 22, ok ? RC_C[c] : C_CARD, c == rcBand[rcSel] ? C_BLUE : C_LINE);
    if (!ok) { tft.drawLine(x + 3, y + 3, x + 20, y + 18, C_TER); }
    if (c <= 9) { char d[3]; snprintf(d, sizeof d, "%d", c); tu(tft, d, x + 12, y + 7, 1, (c == 0 || c == 1 || c == 5 || c == 6 || c == 7 || c == 2) ? C_TXT : C_BG, TC_DATUM); }
  }
  box(tft, 8, 180, 84, 16, C_CARD2, C_LINE); tu(tft, rc5 ? "5 band" : "4 band", 50, 184, 1, C_BLUE, TC_DATUM);
  tu(tft, "tap a band, then a colour", 312, 184, 1, C_TER, TR_DATUM);
}
void rcEnter() { rc5 = false; rcBand[0] = 4; rcBand[1] = 7; rcBand[2] = 2; rcBand[3] = 10; rcBand[4] = 0; rcSel = 0; rcDraw(); }
void rcTouch(int x, int y, bool press) {
  if (!press) return; int nb = rcNB();
  if (inR(x, y, 8, 180, 84, 16)) { rc5 = !rc5; if (rc5) { rcBand[0] = 4; rcBand[1] = 7; rcBand[2] = 0; rcBand[3] = 2; rcBand[4] = 10; } else { rcBand[0] = 4; rcBand[1] = 7; rcBand[2] = 2; rcBand[3] = 10; } rcSel = 0; rcDraw(); return; }
  if (inR(x, y, 34, 40, 252, 48)) { int bx[5]; for (int i = 0; i < nb; i++) bx[i] = (i == nb - 1) ? 252 : 62 + i * (nb == 5 ? 38 : 46); int best = 0, bd = 999; for (int i = 0; i < nb; i++) { int d = abs(x - (bx[i] + 7)); if (d < bd) { bd = d; best = i; } } rcSel = best; rcDraw(); return; }
  if (y >= 156 && y < 178) { int c = (x - 8) / 26; if (c >= 0 && c < 12 && rcValid(rcSel, c)) { rcBand[rcSel] = c; rcDraw(); } }
}

// =====================================================================
//  number base converter
// =====================================================================
uint32_t bv = 0; int bBase = 0; char bbuf[34] = "";
const int BRAD[4] = {10, 16, 8, 2};
void bvFromBuf() { bv = 0; for (const char* p = bbuf; *p; p++) { int d = (*p <= '9') ? *p - '0' : *p - 'A' + 10; bv = bv * BRAD[bBase] + d; } }
void bsFmt(char* o, size_t n, uint32_t v, int base) {
  if (v == 0) { snprintf(o, n, "0"); return; }
  char t[40]; int k = 0; while (v) { int d = v % base; t[k++] = d < 10 ? '0' + d : 'A' + d - 10; v /= base; }
  int j = 0; while (k && (size_t)j < n - 1) o[j++] = t[--k]; o[j] = 0;
}
const char* BKP[5][4] = {{"7", "8", "9", "A"}, {"4", "5", "6", "B"}, {"1", "2", "3", "C"}, {"0", "D", "E", "F"}, {"del", "", "clr", ""}};
void baseDraw() {
  tft.fillRect(0, 24, W, 174, C_BG);
  hdr("base converter");
  const char* nm[3] = {"dec", "hex", "oct"}; const int ord[3] = {0, 1, 2};
  for (int i = 0; i < 3; i++) {
    int y = 40 + i * 25; bool sel = (bBase == ord[i]); box(tft, 6, y, 178, 22, sel ? C_CARD2 : C_CARD, sel ? C_BLUE : C_LINE);
    tu(tft, nm[i], 10, y + 7, 1, sel ? C_BLUE : C_SEC);
    char v[40]; bsFmt(v, sizeof v, bv, BRAD[ord[i]]); if (sel && bbuf[0] == 0) snprintf(v, sizeof v, "0"); tu(tft, v, 180, y + 3, 2, sel ? C_TXT : C_CYAN, TR_DATUM);
  }
  int y = 115; bool sel = (bBase == 3); box(tft, 6, y, 178, 81, sel ? C_CARD2 : C_CARD, sel ? C_BLUE : C_LINE);
  tu(tft, "bin", 10, y + 4, 1, sel ? C_BLUE : C_SEC); tu(tft, "msb                      lsb", 40, y + 4, 1, C_TER);
  for (int r = 0; r < 4; r++) {
    char b[16]; for (int k = 0; k < 8; k++) b[k] = (bv >> (31 - r * 8 - k)) & 1 ? '1' : '0'; b[4] = b[4]; b[8] = 0;
    char s[12]; snprintf(s, sizeof s, "%c%c%c%c %c%c%c%c", b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]); tu(tft, s, 40, y + 14 + r * 16, 2, sel ? C_TXT : C_CYAN);
    char lb[8]; snprintf(lb, sizeof lb, "b%d", 31 - r * 8); tu(tft, lb, 14, y + 18 + r * 16, 1, C_TER);
  }
  for (int r = 0; r < 5; r++) for (int c = 0; c < 4; c++) {
    const char* k = BKP[r][c]; if (!k[0]) continue; bool wide = (r == 4);
    int x = 190 + c * 31, w = wide ? 61 : 29; if (wide && c == 2) x = 190 + 2 * 31; if (wide && c == 0) x = 190;
    int yy = 28 + r * 33; bool ok = true; if (!wide) { int d = (k[0] <= '9') ? k[0] - '0' : k[0] - 'A' + 10; ok = d < BRAD[bBase]; }
    box(tft, x, yy, w, 31, wide ? C_CARD2 : C_CARD, C_LINE); tu(tft, k, x + w / 2, yy + 8, 2, wide ? C_BLUE : (ok ? C_TXT : C_TER), TC_DATUM);
  }
}
void baseEnter() { bv = 0; bBase = 0; bbuf[0] = 0; baseDraw(); }
void baseTouch(int x, int y, bool press) {
  if (!press) return;
  for (int i = 0; i < 3; i++) if (inR(x, y, 6, 40 + i * 25, 178, 22)) { bBase = i; bbuf[0] = 0; char t[40]; bsFmt(t, sizeof t, bv, BRAD[i]); if (bv) snprintf(bbuf, sizeof bbuf, "%s", t); baseDraw(); return; }
  if (inR(x, y, 6, 115, 178, 81)) { bBase = 3; bbuf[0] = 0; char t[40]; bsFmt(t, sizeof t, bv, 2); if (bv) snprintf(bbuf, sizeof bbuf, "%s", t); baseDraw(); return; }
  for (int r = 0; r < 5; r++) for (int c = 0; c < 4; c++) {
    const char* k = BKP[r][c]; if (!k[0]) continue; bool wide = (r == 4);
    int bx = wide ? (c == 0 ? 190 : 252) : 190 + c * 31, w = wide ? 61 : 29;
    if (!inR(x, y, bx, 28 + r * 33, w, 31)) continue;
    int n = strlen(bbuf);
    if (!strcmp(k, "del")) { if (n) bbuf[n - 1] = 0; }
    else if (!strcmp(k, "clr")) bbuf[0] = 0;
    else { int d = (k[0] <= '9') ? k[0] - '0' : k[0] - 'A' + 10; if (d < BRAD[bBase] && n < 32) { if (n == 1 && bbuf[0] == '0') n = 0; bbuf[n] = k[0]; bbuf[n + 1] = 0; uint32_t save = bv; bvFromBuf(); (void)save; } }
    bvFromBuf(); baseDraw(); return;
  }
}

// =====================================================================
//  stopwatch / countdown
// =====================================================================
bool tmCount = false, tmRun = false; uint32_t tmAcc = 0, tmT0 = 0, tmSet = 300000; uint32_t tmLap[3] = {0, 0, 0}; int tmLapN = 0; bool tmAlarm = false; uint32_t tmAlT = 0;
uint32_t tmElapsed() { return tmAcc + (tmRun ? millis() - tmT0 : 0); }
void tmFmt(char* o, size_t n, uint32_t ms) { uint32_t s = ms / 1000; snprintf(o, n, "%02u:%02u.%u", (unsigned)(s / 60 % 100), (unsigned)(s % 60), (unsigned)(ms % 1000 / 100)); }
void tmDrawStatic() {
  tft.fillRect(0, 24, W, 174, C_BG);
  hdr("timer");
  for (int i = 0; i < 2; i++) { bool a = (tmCount == (i == 1)); box(tft, 8 + i * 100, 40, 96, 22, a ? C_BLUE : C_CARD, a ? C_BLUE : C_LINE); tu(tft, i ? "countdown" : "stopwatch", 56 + i * 100, 46, 2, a ? C_BG : C_SEC, TC_DATUM); }
  if (tmCount) for (int i = 0; i < 5; i++) { const char* nm[5] = {"1m", "5m", "10m", "15m", "30m"}; box(tft, 8 + i * 61, 150, 57, 20, C_CARD, C_LINE); tu(tft, nm[i], 36 + i * 61, 154, 2, C_SEC, TC_DATUM); }
  tft.fillRect(8, 174, 150, 22, tmRun ? C_RED : C_GREEN); tu(tft, tmRun ? "stop" : "start", 83, 178, 2, C_BG, TC_DATUM);
  box(tft, 162, 174, 150, 22, C_CARD2, C_LINE); tu(tft, tmCount ? "reset" : (tmRun ? "lap" : "reset"), 237, 178, 2, C_TXT, TC_DATUM);
}
void tmDrawTime() {
  uint32_t e = tmElapsed(); uint32_t shown = tmCount ? (e >= tmSet ? 0 : tmSet - e) : e; char t[16]; tmFmt(t, sizeof t, shown);
  bool al = tmCount && tmAlarm && ((millis() / 250) % 2); box(tft, 8, 68, 304, 76, al ? C_RED : C_CARD, C_LINE);
  tu(tft, t, 160, 78, 4, al ? C_BG : (tmRun ? C_GREEN : C_TXT), TC_DATUM, 2);
  if (!tmCount) for (int i = 0; i < tmLapN; i++) { char l[24], f[16]; tmFmt(f, sizeof f, tmLap[i]); snprintf(l, sizeof l, "lap %d  %s", tmLapN - i, f); tu(tft, l, 16 + (i % 3) * 100, 132, 1, C_SEC); }
}
void timerEnter() { tmCount = false; tmRun = false; tmAcc = 0; tmLapN = 0; tmAlarm = false; tmDrawStatic(); tmDrawTime(); }
void timerTouch(int x, int y, bool press) {
  if (!press) return;
  if (inR(x, y, 8, 40, 96, 22)) { tmCount = false; tmRun = false; tmAcc = 0; tmAlarm = false; tmLapN = 0; tmDrawStatic(); tmDrawTime(); return; }
  if (inR(x, y, 108, 40, 96, 22)) { tmCount = true; tmRun = false; tmAcc = 0; tmAlarm = false; tmDrawStatic(); tmDrawTime(); return; }
  if (tmCount && y >= 150 && y < 170) { int i = (x - 8) / 61; const uint32_t pr[5] = {60, 300, 600, 900, 1800}; if (i >= 0 && i < 5) { tmSet = pr[i] * 1000UL; tmAcc = 0; tmRun = false; tmAlarm = false; tmDrawStatic(); tmDrawTime(); } return; }
  if (inR(x, y, 8, 174, 150, 22)) { if (tmRun) { tmAcc = tmElapsed(); tmRun = false; } else { tmT0 = millis(); tmRun = true; tmAlarm = false; if (tmCount && tmAcc >= tmSet) tmAcc = 0; } tmDrawStatic(); tmDrawTime(); return; }
  if (inR(x, y, 162, 174, 150, 22)) {
    if (!tmCount && tmRun) { for (int i = 2; i > 0; i--) tmLap[i] = tmLap[i - 1]; tmLap[0] = tmElapsed(); if (tmLapN < 3) tmLapN++; }
    else { tmRun = false; tmAcc = 0; tmAlarm = false; tmLapN = 0; }
    tmDrawStatic(); tmDrawTime();
  }
}
void timerTick() {
  static uint32_t last = 0; uint32_t now = millis(); if (now - last < 100) return; last = now;
  if (tmCount && tmRun && tmElapsed() >= tmSet) { tmAcc = tmSet; tmRun = false; tmAlarm = true; tmAlT = now; gLed(1, 0, 0, 3000); tmDrawStatic(); }
  if (tmAlarm && now - tmAlT > 6000) { tmAlarm = false; tmDrawStatic(); }
  tmDrawTime();
}

// =====================================================================
//  reference viewer (scrolling list)
// =====================================================================
const RefRow* rr = nullptr; int rn = 0, rtop = 0; bool rTwo = false; const char* rTitle = ""; uint16_t rAcc = C_BLUE;
const int RY0 = 42, RRH = 17, RVIS = 9; bool rTab = false;
void refDraw() {
  tft.fillRect(0, 24, W, 174, C_BG); hdr(rTitle);
  for (int i = 0; i < RVIS; i++) {
    int k = rtop + i; if (k >= rn) break; int y = RY0 + i * RRH; const RefRow& r = rr[k];
    if (!r.a) { tu(tft, r.b, 10, y + 1, 1, C_TER); continue; }
    if (rTab) { bool h = r.a[0] == '~'; uint16_t c1 = h ? C_TER : rAcc, c2 = h ? C_TER : C_TXT; tu(tft, h ? r.a + 1 : r.a, 10, y, h ? 1 : 2, c1); tu(tft, r.b, 46, y, h ? 1 : 2, c2); tu(tft, r.c, 150, y, h ? 1 : 2, c2); tu(tft, r.d, 236, y, h ? 1 : 2, h ? C_TER : C_ORANGE); continue; }
    tu(tft, r.a, 10, y, 2, rAcc); tu(tft, r.b, rTwo ? 34 : 56, y, 2, C_TXT);
    if (r.c) { tu(tft, r.c, 166, y, 2, rAcc); tu(tft, r.d, 190, y, 2, C_TXT); }
  }
  int sh = 150 * RVIS / max(rn, RVIS); int sy = 42 + (rn > RVIS ? 150 * rtop / rn : 0); tft.fillRect(316, 42, 2, 150, C_CARD2); tft.fillRect(316, sy, 2, max(8, sh), C_BLUE);
  if (rn > RVIS) tu(tft, "drag to scroll", 312, 28, 1, C_TER, TR_DATUM);
}
void refOpen(const RefRow* r, int n, bool two, const char* title, uint16_t acc) { rr = r; rn = n; rTwo = two; rTitle = title; rAcc = acc; rtop = 0; rTab = false; refDraw(); }
void refTouch(int x, int y, bool press) {
  static int ly = 0; if (press) ly = y; int dy = y - ly;
  if (abs(dy) >= RRH) { int step = -dy / RRH; rtop = constrain(rtop + step, 0, max(0, rn - RVIS)); ly = y; refDraw(); }
}
const RefRow R_NATO[] = {{"A", "alfa", "N", "november"}, {"B", "bravo", "O", "oscar"}, {"C", "charlie", "P", "papa"}, {"D", "delta", "Q", "quebec"}, {"E", "echo", "R", "romeo"}, {"F", "foxtrot", "S", "sierra"}, {"G", "golf", "T", "tango"},
  {"H", "hotel", "U", "uniform"}, {"I", "india", "V", "victor"}, {"J", "juliett", "W", "whiskey"}, {"K", "kilo", "X", "x-ray"}, {"L", "lima", "Y", "yankee"}, {"M", "mike", "Z", "zulu"},
  {"0", "zero", "5", "fife"}, {"1", "wun", "6", "six"}, {"2", "too", "7", "seven"}, {"3", "tree", "8", "ait"}, {"4", "fower", "9", "niner"}};
const RefRow R_SQK[] = {{"7500", "unlawful interference", 0, 0}, {"7600", "radio failure", 0, 0}, {"7700", "general emergency", 0, 0}, {"1200", "vfr (n. america)", 0, 0}, {"7000", "vfr (icao default)", 0, 0}, {"2000", "ifr, no atc code given", 0, 0},
  {0, "tip: 75 hijack, 76 comms, 77 mayday", 0, 0}, {0, "always follow atc instructions first", 0, 0}};
const RefRow R_ATA[] = {{"05", "time limits / checks", 0, 0}, {"12", "servicing", 0, 0}, {"20", "standard practices", 0, 0}, {"21", "air conditioning", 0, 0}, {"22", "auto flight", 0, 0}, {"23", "communications", 0, 0}, {"24", "electrical power", 0, 0},
  {"25", "equipment / furnishings", 0, 0}, {"26", "fire protection", 0, 0}, {"27", "flight controls", 0, 0}, {"28", "fuel", 0, 0}, {"29", "hydraulic power", 0, 0}, {"30", "ice and rain protection", 0, 0}, {"31", "indicating / recording", 0, 0},
  {"32", "landing gear", 0, 0}, {"33", "lights", 0, 0}, {"34", "navigation", 0, 0}, {"35", "oxygen", 0, 0}, {"36", "pneumatic", 0, 0}, {"38", "water / waste", 0, 0}, {"45", "central maintenance sys", 0, 0},
  {"46", "information systems", 0, 0}, {"49", "auxiliary power unit", 0, 0}, {"52", "doors", 0, 0}, {"53", "fuselage", 0, 0}, {"55", "stabilizers", 0, 0}, {"56", "windows", 0, 0}, {"57", "wings", 0, 0}, {"61", "propellers", 0, 0},
  {"71", "power plant", 0, 0}, {"72", "engine", 0, 0}, {"73", "engine fuel / control", 0, 0}, {"74", "ignition", 0, 0}, {"76", "engine controls", 0, 0}, {"77", "engine indicating", 0, 0}, {"79", "oil", 0, 0}, {"80", "starting", 0, 0}};
const RefRow R_CON[] = {{0, "isa sea level", 0, 0}, {"15", "degrees c", 0, 0}, {"1013", "hpa  (29.92 inhg)", 0, 0}, {"1.225", "kg/m3 density", 0, 0}, {"661", "kt speed of sound", 0, 0}, {"1.98", "c per 1000 ft lapse", 0, 0}, {"36089", "ft tropopause", 0, 0},
  {0, "conversions", 0, 0}, {"1 nmi", "1852 m", 0, 0}, {"1 kt", "1.852 km/h", 0, 0}, {"1 ft", "0.3048 m", 0, 0}, {"1 lb", "0.4536 kg", 0, 0}, {"1 inhg", "33.86 hpa", 0, 0}, {"1 gal", "3.785 l (us)", 0, 0},
  {0, "electrical", 0, 0}, {"28", "v dc typical bus", 0, 0}, {"115", "v ac 400 hz", 0, 0}, {"v=ir", "p=vi=i2r", 0, 0}};
char awgA[12][8], awgB[12][14], awgC[12][12], awgD[12][10]; RefRow R_AWG[14];
void awgBuild() {
  const int g[11] = {10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30}; const char* am[11] = {"55 A", "41 A", "32 A", "22 A", "16 A", "11 A", "7 A", "3.5 A", "2.2 A", "1.4 A", "0.86 A"};
  R_AWG[0] = {"~AWG", "DIA", "OHM / 1000 FT", "CHASSIS AMPS"};
  for (int i = 0; i < 11; i++) { snprintf(awgA[i], 8, "%d", g[i]); snprintf(awgB[i], 14, "%.3f MM", awgDia(g[i])); snprintf(awgC[i], 12, "%.2f", awgR1k(g[i])); snprintf(awgD[i], 10, "%s", am[i]); R_AWG[i + 1] = {awgA[i], awgB[i], awgC[i], awgD[i]}; }
  R_AWG[12] = {0, "approx. chassis wiring only - check ac 43.13", 0, 0};
}
void enNato() { refOpen(R_NATO, sizeof R_NATO / sizeof *R_NATO, true, "phonetic alphabet", C_BLUE); }
void enSqk() { refOpen(R_SQK, sizeof R_SQK / sizeof *R_SQK, false, "transponder codes", C_ORANGE); }
void enAta() { refOpen(R_ATA, sizeof R_ATA / sizeof *R_ATA, false, "ata 100 chapters", C_MAUVE); }
void enCon() { refOpen(R_CON, sizeof R_CON / sizeof *R_CON, false, "constants + conversions", C_CYAN); }
void enAwgT() { awgBuild(); refOpen(R_AWG, 13, false, "awg table (copper)", C_GREEN); rTab = true; refDraw(); }
const RefRow R_ABOUT[] = {{0, "m.a.j.i.n cb  u2 console", 0, 0}, {"fw", "v7 final (live u1 + u3 camera)", 0, 0}, {"mcu", "esp32-32e  240 mhz", 0, 0}, {"lcd", "st7789 320x240", 0, 0}, {"touch", "xpt2046 resistive", 0, 0},
  {"radio", "esp-now to u1, ch 6", 0, 0}, {0, "digi 236 - sait avionics", 0, 0}, {0, "tools are aids, not approved data.", 0, 0}, {0, "verify with maintenance manuals.", 0, 0}};
void enAbout() { refOpen(R_ABOUT, sizeof R_ABOUT / sizeof *R_ABOUT, false, "about", C_GREEN); }

// form app wrappers
void enOhm() { formOpen(&F_OHM); } void enDiv() { formOpen(&F_DIV); } void enRC() { formOpen(&F_RC); } void enDB() { formOpen(&F_DB); }
void enAwg() { formOpen(&F_AWG); } void enDA() { formOpen(&F_DA); } void enWind() { formOpen(&F_WIND); } void enUnits() { formOpen(&F_UNITS); }
void noTick() {}
// ======== Cards.h ========
// ===== Cards.h : blackjack, baccarat, video poker, solitaire =====
const char* RNK[13] = {"A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"};
inline int cRank(int c) { return c % 13; }
inline int cSuit(int c) { return c / 13; }          // 0 spades 1 hearts 2 diamonds 3 clubs
inline bool cRed(int c) { int s = c / 13; return s == 1 || s == 2; }
const uint16_t CD_FACE = RGB(244, 244, 247), CD_RED = RGB(215, 38, 56), CD_BLK = RGB(28, 28, 34);

void suitGlyph(TFT_eSPI& g, int cx, int cy, int r, int s, uint16_t col) {
  int rr = max(1, (r * 11) / 20);
  if (s == 1) { g.fillCircle(cx - rr, cy - rr / 2, rr, col); g.fillCircle(cx + rr, cy - rr / 2, rr, col); g.fillTriangle(cx - 2 * rr, cy - rr / 2 + rr / 3, cx + 2 * rr, cy - rr / 2 + rr / 3, cx, cy + r, col); }
  else if (s == 2) { int hw = max(1, (r * 3) / 4); g.fillTriangle(cx, cy - r, cx - hw, cy, cx + hw, cy, col); g.fillTriangle(cx, cy + r, cx - hw, cy, cx + hw, cy, col); }
  else if (s == 0) { g.fillCircle(cx - rr, cy + rr / 2, rr, col); g.fillCircle(cx + rr, cy + rr / 2, rr, col); g.fillTriangle(cx - 2 * rr, cy + rr / 2 - rr / 3, cx + 2 * rr, cy + rr / 2 - rr / 3, cx, cy - r, col); g.fillTriangle(cx, cy + rr / 2, cx - rr, cy + r, cx + rr, cy + r, col); }
  else { g.fillCircle(cx, cy - rr, rr, col); g.fillCircle(cx - rr, cy + rr / 3, rr, col); g.fillCircle(cx + rr, cy + rr / 3, rr, col); g.fillTriangle(cx, cy, cx - rr, cy + r, cx + rr, cy + r, col); }
}
// strip = true: only the top strip of the card will be visible (solitaire stacks)
void drawCard(TFT_eSPI& g, int x, int y, int w, int h, int c, bool up, bool sel = false) {
  if (!up) {
    g.fillRoundRect(x, y, w, h, 4, RGB(44, 70, 150)); g.drawRoundRect(x, y, w, h, 4, sel ? C_BLUE : RGB(150, 170, 230));
    { int w2 = w - 4, h2 = h - 4; for (int d = 0; d < w2 + h2; d += 5) { int ya = max(0, d - (w2 - 1)), yb = min(h2 - 1, d); g.drawLine(x + 2 + d - ya, y + 2 + ya, x + 2 + d - yb, y + 2 + yb, RGB(90, 120, 210)); } }
    return;
  }
  uint16_t ink = cRed(c) ? CD_RED : CD_BLK;
  g.fillRoundRect(x, y, w, h, 4, CD_FACE); g.drawRoundRect(x, y, w, h, 4, sel ? C_BLUE : RGB(150, 150, 160)); if (sel) g.drawRoundRect(x + 1, y + 1, w - 2, h - 2, 3, C_BLUE);
  bool big = w >= 44;
  tx(g, RNK[cRank(c)], x + 3, y + 3, big ? 2 : 1, ink);
  int rw = tw(g, RNK[cRank(c)], big ? 2 : 1);
  suitGlyph(g, x + 3 + rw + 5, y + (big ? 10 : 7), big ? 4 : 3, cSuit(c), ink);
  if (h >= 36) suitGlyph(g, x + w / 2, y + h / 2 + (big ? 6 : 5), big ? min(w / 4 + 1, 11) : 7, cSuit(c), ink);
}

// ---------- shared shoe ----------
uint8_t shoe[416]; int shoeN = 0, shoeI = 0, shoeDecks = 1;
void shoeShuffle(int decks) {
  shoeDecks = decks; shoeN = 52 * decks;
  for (int i = 0; i < shoeN; i++) shoe[i] = i % 52;
  for (int i = shoeN - 1; i > 0; i--) { int j = random(0, i + 1); uint8_t t = shoe[i]; shoe[i] = shoe[j]; shoe[j] = t; }
  shoeI = 0;
}
uint8_t shoeDraw() { if (shoeI >= shoeN) shoeShuffle(shoeDecks); return shoe[shoeI++]; }
void smallBtn(int x, int y, int w, int h, const char* t, uint16_t bg, uint16_t fg, uint8_t font = 2) { box(tft, x, y, w, h, bg, bg == C_CARD2 ? C_LINE : bg); tu(tft, t, x + w / 2, y + (h - (font == 2 ? 14 : 8)) / 2, font, fg, TC_DATUM); }

// =====================================================================
//  BLACKJACK
// =====================================================================
const int BJ_ST[5] = {10, 20, 50, 100, 250};
int bjSt = 0;                       // 0 bet, 1 player, 2 dealer, 3 done
uint8_t bjP[12], bjD[12]; int bjNP = 0, bjND = 0, bjStakeI = 1; long bjBank = 1000, bjBet = 0; bool bjHole = false;
char bjMsg[32] = ""; uint16_t bjMsgC = C_SEC; uint32_t bjT = 0;
int handVal(const uint8_t* h, int n, bool* soft = nullptr) {
  int t = 0, a = 0; for (int i = 0; i < n; i++) { int r = h[i] % 13; if (r == 0) { a++; t += 11; } else t += (r >= 9) ? 10 : r + 1; }
  while (t > 21 && a) { t -= 10; a--; } if (soft) *soft = a > 0; return t;
}
void bjDraw() {
  tft.fillRect(0, 24, W, 174, C_BG);
  tu(tft, "BLACKJACK  3:2", 10, 28, 1, C_SEC); char b[24]; snprintf(b, sizeof b, "$%ld", bjBank); tu(tft, b, 310, 26, 2, C_GREEN, TR_DATUM);
  int st = bjND > 7 ? 18 : 24; for (int i = 0; i < bjND; i++) drawCard(tft, 12 + i * st, 46, 34, 46, bjD[i], !(i == 1 && !bjHole));
  int sp = bjNP > 7 ? 18 : 24; for (int i = 0; i < bjNP; i++) drawCard(tft, 12 + i * sp, 102, 34, 46, bjP[i], true);
  if (bjND) { char t[12]; if (bjHole) snprintf(t, sizeof t, "%d", handVal(bjD, bjND)); else snprintf(t, sizeof t, "%d", handVal(bjD, 1)); tu(tft, "DEALER", 300, 50, 1, C_SEC, TR_DATUM); tu(tft, t, 300, 62, 4, C_TXT, TR_DATUM); }
  if (bjNP) { bool soft; int v = handVal(bjP, bjNP, &soft); char t[12]; snprintf(t, sizeof t, "%d", v); tu(tft, "YOU", 300, 106, 1, C_SEC, TR_DATUM); tu(tft, t, 300, 118, 4, v > 21 ? C_RED : (v == 21 ? C_GREEN : C_TXT), TR_DATUM); if (soft && v <= 21) tu(tft, "SOFT", 300, 146, 1, C_TER, TR_DATUM); }
  if (bjMsg[0]) tu(tft, bjMsg, 160, 150, 2, bjMsgC, TC_DATUM);
  if (bjSt == 0 || bjSt == 3) {
    smallBtn(8, 168, 28, 26, "-", C_CARD2, C_TXT); char s[12]; snprintf(s, sizeof s, "$%d", BJ_ST[bjStakeI]); box(tft, 40, 168, 64, 26, C_CARD, C_LINE); tu(tft, s, 72, 173, 2, C_TXT, TC_DATUM);
    smallBtn(108, 168, 28, 26, "+", C_CARD2, C_TXT); smallBtn(144, 168, 168, 26, bjSt == 3 ? "DEAL AGAIN" : "DEAL", C_GREEN, C_BG);
  } else if (bjSt == 1) {
    smallBtn(8, 168, 96, 26, "HIT", C_BLUE, C_BG); smallBtn(112, 168, 96, 26, "STAND", C_CARD2, C_TXT); bool can = (bjNP == 2 && bjBank >= bjBet); smallBtn(216, 168, 96, 26, "DOUBLE", can ? C_ORANGE : C_CARD, can ? C_BG : C_TER);
  } else { tu(tft, "DEALER PLAYS...", 160, 174, 2, C_SEC, TC_DATUM); }
}
void bjFinish(int mode) {     // 0 lose, 1 win, 2 push, 3 blackjack
  bjHole = true; bjSt = 3;
  if (mode == 1) { bjBank += 2 * bjBet; snprintf(bjMsg, sizeof bjMsg, "YOU WIN +$%ld", bjBet); bjMsgC = C_GREEN; gLed(0, 1, 0, 300); }
  else if (mode == 3) { bjBank += bjBet * 5 / 2; snprintf(bjMsg, sizeof bjMsg, "BLACKJACK +$%ld", bjBet * 3 / 2); bjMsgC = C_YEL; gLed(1, 1, 0, 400); }
  else if (mode == 2) { bjBank += bjBet; snprintf(bjMsg, sizeof bjMsg, "PUSH"); bjMsgC = C_SEC; }
  else { snprintf(bjMsg, sizeof bjMsg, "YOU LOSE -$%ld", bjBet); bjMsgC = C_RED; gLed(1, 0, 0, 300); }
  if (bjBank < BJ_ST[0]) bjBank = 1000;
  bjDraw();
}
void bjDeal() {
  if (bjBank < BJ_ST[bjStakeI]) bjStakeI = 0; if (bjBank < BJ_ST[bjStakeI]) bjBank = 1000;
  if (shoeN == 0 || shoeI > shoeN - 40) shoeShuffle(4);
  bjBet = BJ_ST[bjStakeI]; bjBank -= bjBet; bjNP = bjND = 0; bjHole = false; bjMsg[0] = 0;
  bjP[bjNP++] = shoeDraw(); bjD[bjND++] = shoeDraw(); bjP[bjNP++] = shoeDraw(); bjD[bjND++] = shoeDraw();
  bool pbj = handVal(bjP, 2) == 21, dbj = handVal(bjD, 2) == 21; bjSt = 1;
  if (pbj || dbj) { bjHole = true; if (pbj && dbj) bjFinish(2); else if (pbj) bjFinish(3); else bjFinish(0); return; }
  bjDraw();
}
void bjDealerStep() {
  bjHole = true; bjSt = 2; bjT = millis(); bjDraw();
}
void bjResolve() {
  int p = handVal(bjP, bjNP), d = handVal(bjD, bjND);
  if (d > 21 || p > d) bjFinish(1); else if (p == d) bjFinish(2); else bjFinish(0);
}
void bjTouch(int x, int y, bool press) {
  if (!press) return;
  if (bjSt == 0 || bjSt == 3) {
    if (inR(x, y, 8, 168, 28, 26)) { if (bjStakeI > 0) bjStakeI--; bjDraw(); }
    else if (inR(x, y, 108, 168, 28, 26)) { if (bjStakeI < 4 && BJ_ST[bjStakeI + 1] <= bjBank) bjStakeI++; bjDraw(); }
    else if (inR(x, y, 144, 168, 168, 26)) bjDeal();
  } else if (bjSt == 1) {
    if (inR(x, y, 8, 168, 96, 26)) { bjP[bjNP++] = shoeDraw(); int v = handVal(bjP, bjNP); if (v > 21) { bjHole = true; bjFinish(0); } else if (v == 21) bjDealerStep(); else bjDraw(); }
    else if (inR(x, y, 112, 168, 96, 26)) bjDealerStep();
    else if (inR(x, y, 216, 168, 96, 26) && bjNP == 2 && bjBank >= bjBet) { bjBank -= bjBet; bjBet *= 2; bjP[bjNP++] = shoeDraw(); if (handVal(bjP, bjNP) > 21) { bjHole = true; bjFinish(0); } else bjDealerStep(); }
  }
}
void bjTick() { if (bjSt == 2 && millis() - bjT > 650) { bjT = millis(); if (handVal(bjD, bjND) < 17) { bjD[bjND++] = shoeDraw(); bjDraw(); } else bjResolve(); } }
void enBJ() { bjSt = 0; bjNP = bjND = 0; bjMsg[0] = 0; bjHole = false; if (bjBank < BJ_ST[0]) bjBank = 1000; bjDraw(); }

// =====================================================================
//  BACCARAT (punto banco)
// =====================================================================
const int BC_ST[5] = {20, 40, 100, 200, 500};
uint8_t bcPl[3], bcBk[3]; int bcNP = 0, bcNB = 0, bcSeq[6], bcSeqN = 0, bcShown = 0, bcSt = 0, bcBet = 0, bcStakeI = 1, bcWin = -1; long bcBank = 1000; uint32_t bcT = 0;
uint8_t bcHist[14]; int bcHN = 0; char bcMsg[40] = ""; uint16_t bcMsgC = C_SEC; long bcBetAmt = 0;
int bcVal(int c) { int r = c % 13; return r >= 9 ? 0 : r + 1; }
int bcTot(const uint8_t* h, int n) { int t = 0; for (int i = 0; i < n; i++) t += bcVal(h[i]); return t % 10; }
void bcRun() {          // plays the whole coup into arrays + reveal order
  bcNP = bcNB = 0; bcSeqN = 0;
  bcPl[bcNP++] = shoeDraw(); bcSeq[bcSeqN++] = 0x00; bcBk[bcNB++] = shoeDraw(); bcSeq[bcSeqN++] = 0x10;
  bcPl[bcNP++] = shoeDraw(); bcSeq[bcSeqN++] = 0x01; bcBk[bcNB++] = shoeDraw(); bcSeq[bcSeqN++] = 0x11;
  int pt = bcTot(bcPl, 2), bt = bcTot(bcBk, 2);
  if (pt >= 8 || bt >= 8) return;
  int p3 = -1; if (pt <= 5) { bcPl[bcNP++] = shoeDraw(); bcSeq[bcSeqN++] = 0x02; p3 = bcVal(bcPl[2]); }
  bool draw;
  if (p3 < 0) draw = (bt <= 5);
  else if (bt <= 2) draw = true; else if (bt == 3) draw = (p3 != 8); else if (bt == 4) draw = (p3 >= 2 && p3 <= 7); else if (bt == 5) draw = (p3 >= 4 && p3 <= 7); else if (bt == 6) draw = (p3 == 6 || p3 == 7); else draw = false;
  if (draw) { bcBk[bcNB++] = shoeDraw(); bcSeq[bcSeqN++] = 0x12; }
}
int bcOutcome() { int p = bcTot(bcPl, bcNP), b = bcTot(bcBk, bcNB); return p > b ? 0 : (b > p ? 1 : 2); }
void bcDraw() {
  tft.fillRect(0, 24, W, 174, C_BG);
  tu(tft, "BACCARAT", 10, 28, 1, C_SEC); char b[24]; snprintf(b, sizeof b, "$%ld", bcBank); tu(tft, b, 310, 26, 2, C_GREEN, TR_DATUM);
  for (int i = 0; i < bcHN; i++) { int v = bcHist[bcHN - 1 - i]; tft.fillCircle(100 + i * 11, 33, 4, v == 0 ? C_BLUE : (v == 1 ? C_RED : C_GREEN)); }
  tu(tft, "PLAYER", 12, 46, 1, C_BLUE); tu(tft, "BANKER", 172, 46, 1, C_RED);
  for (int i = 0; i < 3; i++) { int s = bcShown; bool shP = false, shB = false; for (int k = 0; k < s; k++) { if (bcSeq[k] == i) shP = true; if (bcSeq[k] == (0x10 | i)) shB = true; }
    if (i < bcNP && shP) drawCard(tft, 12 + i * 36, 56, 32, 44, bcPl[i], true); else if (i < bcNP || i < 2) tft.drawRoundRect(12 + i * 36, 56, 32, 44, 4, C_CARD2);
    if (i < bcNB && shB) drawCard(tft, 172 + i * 36, 56, 32, 44, bcBk[i], true); else if (i < bcNB || i < 2) tft.drawRoundRect(172 + i * 36, 56, 32, 44, 4, C_CARD2); }
  if (bcShown > 0) { int np = 0, nb = 0; for (int k = 0; k < bcShown; k++) { if (bcSeq[k] < 0x10) np++; else nb++; } uint8_t hp[3], hb[3]; for (int i = 0; i < np; i++) hp[i] = bcPl[i]; for (int i = 0; i < nb; i++) hb[i] = bcBk[i];
    char t[8]; snprintf(t, sizeof t, "%d", bcTot(hp, np)); tu(tft, t, 12 + 118, 62, 4, C_BLUE, TR_DATUM); snprintf(t, sizeof t, "%d", bcTot(hb, nb)); tu(tft, t, 172 + 118, 62, 4, C_RED, TR_DATUM); }
  if (bcMsg[0]) tu(tft, bcMsg, 160, 106, 2, bcMsgC, TC_DATUM);
  const char* nm[3] = {"PLAYER 1:1", "BANKER .95", "TIE 8:1"}; uint16_t col[3] = {C_BLUE, C_RED, C_GREEN};
  for (int i = 0; i < 3; i++) { bool sel = (bcBet == i); box(tft, 8 + i * 102, 128, 98, 30, sel ? col[i] : C_CARD, sel ? C_TXT : C_LINE); tu(tft, nm[i], 57 + i * 102, 136, 2, sel ? C_BG : C_TXT, TC_DATUM); }
  if (bcSt != 1) {
    smallBtn(8, 168, 28, 26, "-", C_CARD2, C_TXT); char s[12]; snprintf(s, sizeof s, "$%d", BC_ST[bcStakeI]); box(tft, 40, 168, 64, 26, C_CARD, C_LINE); tu(tft, s, 72, 173, 2, C_TXT, TC_DATUM);
    smallBtn(108, 168, 28, 26, "+", C_CARD2, C_TXT); smallBtn(144, 168, 168, 26, bcSt == 2 ? "NEW COUP" : "DEAL", C_GREEN, C_BG);
  } else tu(tft, "DEALING...", 160, 174, 2, C_SEC, TC_DATUM);
}
void bcDeal() {
  if (bcBank < BC_ST[bcStakeI]) bcStakeI = 0; if (bcBank < BC_ST[0]) bcBank = 1000;
  if (shoeN == 0 || shoeI > shoeN - 20) shoeShuffle(8);
  bcBetAmt = BC_ST[bcStakeI]; bcBank -= bcBetAmt; bcRun(); bcShown = 0; bcSt = 1; bcT = millis(); bcMsg[0] = 0; bcDraw();
}
void bcSettle() {
  int o = bcOutcome(), p = bcTot(bcPl, bcNP), b = bcTot(bcBk, bcNB); long pay = 0;
  if (o == bcBet) { if (o == 0) pay = 2 * bcBetAmt; else if (o == 1) pay = bcBetAmt + bcBetAmt * 95 / 100; else pay = 9 * bcBetAmt; }
  else if (o == 2) pay = bcBetAmt;            // tie: player/banker bets push
  bcBank += pay; if (bcHN < 14) bcHist[bcHN++] = o; else { memmove(bcHist, bcHist + 1, 13); bcHist[13] = o; }
  const char* w = o == 0 ? "PLAYER" : (o == 1 ? "BANKER" : "TIE");
  if (pay > bcBetAmt) { snprintf(bcMsg, sizeof bcMsg, "%s %d-%d  +$%ld", w, p, b, pay - bcBetAmt); bcMsgC = C_GREEN; gLed(0, 1, 0, 300); }
  else if (pay == bcBetAmt) { snprintf(bcMsg, sizeof bcMsg, "%s %d-%d  PUSH", w, p, b); bcMsgC = C_SEC; }
  else { snprintf(bcMsg, sizeof bcMsg, "%s %d-%d  -$%ld", w, p, b, bcBetAmt); bcMsgC = C_RED; gLed(1, 0, 0, 300); }
  bcSt = 2; bcDraw();
}
void bcTouch(int x, int y, bool press) {
  if (!press || bcSt == 1) return;
  for (int i = 0; i < 3; i++) if (inR(x, y, 8 + i * 102, 128, 98, 30)) { bcBet = i; bcDraw(); return; }
  if (inR(x, y, 8, 168, 28, 26)) { if (bcStakeI > 0) bcStakeI--; bcDraw(); }
  else if (inR(x, y, 108, 168, 28, 26)) { if (bcStakeI < 4 && BC_ST[bcStakeI + 1] <= bcBank) bcStakeI++; bcDraw(); }
  else if (inR(x, y, 144, 168, 168, 26)) { if (bcSt == 2) { bcSt = 0; bcNP = bcNB = 0; bcShown = 0; bcMsg[0] = 0; } bcDeal(); }
}
void bcTick() { if (bcSt == 1 && millis() - bcT > 650) { bcT = millis(); if (bcShown < bcSeqN) { bcShown++; bcDraw(); } else bcSettle(); } }
void enBC() { bcSt = 0; bcNP = bcNB = 0; bcShown = 0; bcMsg[0] = 0; if (bcBank < BC_ST[0]) bcBank = 1000; bcDraw(); }

// =====================================================================
//  SOLITAIRE (klondike, draw 1)
// =====================================================================
const int SCW = 38, SCH = 40, STY = 76;
uint8_t sStk[24], sWst[24], sTab[7][20]; int sNS = 0, sNW = 0, sTN[7], sTF[7], sFnd[4]; int sSelK = 0, sSelC = 0, sSelI = 0; uint32_t sMoves = 0; bool sWin = false, sAuto = false; uint32_t sAutoT = 0;
inline int sX(int c) { return 6 + c * 44; }
void solNew() {
  solPlays++;
  uint8_t d[52]; for (int i = 0; i < 52; i++) d[i] = i; for (int i = 51; i > 0; i--) { int j = random(0, i + 1); uint8_t t = d[i]; d[i] = d[j]; d[j] = t; }
  int k = 0; for (int c = 0; c < 7; c++) { sTN[c] = c + 1; sTF[c] = c; for (int r = 0; r <= c; r++) sTab[c][r] = d[k++]; }
  sNS = 0; for (; k < 52; k++) sStk[sNS++] = d[k]; sNW = 0; for (int i = 0; i < 4; i++) sFnd[i] = 0; sSelK = 0; sMoves = 0; sWin = false; sAuto = false;
}
bool solCanTab(int card, int c) { if (sTN[c] == 0) return cRank(card) == 12; int top = sTab[c][sTN[c] - 1]; return cRed(top) != cRed(card) && cRank(top) == cRank(card) + 1; }
bool solCanFnd(int card) { return sFnd[cSuit(card)] == cRank(card); }
int solColY(int c, int k) {
  int nd = sTF[c], nu = sTN[c] - sTF[c], avail = 196 - STY - SCH, dn = 3; int up = nu > 1 ? constrain((avail - dn * nd) / (nu - 1), 3, 12) : 0;
  return k < nd ? STY + k * dn : STY + nd * dn + (k - nd) * up;
}
void solDrawCol(int c) {
  tft.fillRect(sX(c) - 2, STY - 2, SCW + 4, 198 - STY + 2, C_BG);
  if (sTN[c] == 0) { tft.drawRoundRect(sX(c), STY, SCW, SCH, 4, C_CARD2); return; }
  for (int k = 0; k < sTN[c]; k++) { bool sel = (sSelK == 2 && sSelC == c && k >= sSelI); drawCard(tft, sX(c), solColY(c, k), SCW, SCH, sTab[c][k], k >= sTF[c], sel); }
}
void solDrawTop() {
  tft.fillRect(0, 26, W, 48, C_BG);
  if (sNS) drawCard(tft, sX(0), 28, SCW, SCH, 0, false); else { tft.drawRoundRect(sX(0), 28, SCW, SCH, 4, C_CARD2); tu(tft, "RESET", sX(0) + SCW / 2, 44, 1, C_TER, TC_DATUM); }
  if (sNW) drawCard(tft, sX(1), 28, SCW, SCH, sWst[sNW - 1], true, sSelK == 1); else tft.drawRoundRect(sX(1), 28, SCW, SCH, 4, C_CARD2);
  smallBtn(sX(2), 28, SCW, 19, "NEW", C_CARD2, C_TXT, 1); smallBtn(sX(2), 49, SCW, 19, "AUTO", C_CARD2, C_BLUE, 1);
  for (int s = 0; s < 4; s++) { int x = sX(3 + s); if (sFnd[s]) drawCard(tft, x, 28, SCW, SCH, s * 13 + sFnd[s] - 1, true); else { tft.drawRoundRect(x, 28, SCW, SCH, 4, C_CARD2); suitGlyph(tft, x + SCW / 2, 48, 7, s, C_CARD2); } }
}
void solDrawAll() {
  tft.fillRect(0, 24, W, 174, C_BG); solDrawTop(); for (int c = 0; c < 7; c++) solDrawCol(c);
  if (sWin) { box(tft, 60, 100, 200, 40, C_CARD, C_YEL); tu(tft, "YOU WIN!", 160, 108, 4, C_YEL, TC_DATUM); }
}
void solFlip(int c) { if (sTN[c] > 0 && sTF[c] >= sTN[c]) sTF[c] = sTN[c] - 1; }
void solCheckWin() { int t = 0; for (int i = 0; i < 4; i++) t += sFnd[i]; if (t == 52 && !sWin) { sWin = true; solWins++; gLed(1, 1, 0, 1500); } }
bool solToFnd() {         // move selected single card to its foundation
  int card = -1;
  if (sSelK == 1 && sNW) card = sWst[sNW - 1]; else if (sSelK == 2 && sSelI == sTN[sSelC] - 1) card = sTab[sSelC][sSelI];
  if (card < 0 || !solCanFnd(card)) return false;
  sFnd[cSuit(card)]++; if (sSelK == 1) sNW--; else { sTN[sSelC]--; solFlip(sSelC); }
  sMoves++; return true;
}
bool solToTab(int dc) {
  if (sSelK == 1) { if (!sNW || !solCanTab(sWst[sNW - 1], dc)) return false; int card = sWst[--sNW]; if (sTN[dc] == 0) sTF[dc] = 0; sTab[dc][sTN[dc]++] = card; sMoves++; return true; }
  if (sSelK == 2 && sSelC != dc) { int first = sTab[sSelC][sSelI]; if (!solCanTab(first, dc)) return false; if (sTN[dc] == 0) sTF[dc] = 0; for (int k = sSelI; k < sTN[sSelC]; k++) sTab[dc][sTN[dc]++] = sTab[sSelC][k]; sTN[sSelC] = sSelI; solFlip(sSelC); sMoves++; return true; }
  return false;
}
bool solAutoStep() {
  if (sNW && solCanFnd(sWst[sNW - 1])) { sSelK = 1; solToFnd(); sSelK = 0; return true; }
  for (int c = 0; c < 7; c++) if (sTN[c] && solCanFnd(sTab[c][sTN[c] - 1])) { sSelK = 2; sSelC = c; sSelI = sTN[c] - 1; solToFnd(); sSelK = 0; return true; }
  return false;
}
void solTap(int x, int y) {
  if (sWin) { solNew(); solDrawAll(); return; }
  int c = (x - 6) / 44; if (c < 0) c = 0; if (c > 6) c = 6; bool inCol = (x - 6) % 44 < SCW + 3;
  if (y < STY - 3) {                                       // top row
    if (y < 28 || !inCol) return;
    if (c == 0) { sSelK = 0; if (sNS) { sWst[sNW++] = sStk[--sNS]; } else { while (sNW) sStk[sNS++] = sWst[--sNW]; } sMoves++; solDrawTop(); return; }
    if (c == 1) { if (!sNW) return; if (sSelK == 1) { if (solToFnd()) { sSelK = 0; solCheckWin(); solDrawAll(); return; } sSelK = 0; } else sSelK = 1; solDrawAll(); return; }
    if (c == 2) { if (y < 48) { solNew(); solDrawAll(); } else { sAuto = true; sAutoT = 0; } return; }
    if (sSelK && solToFnd()) { sSelK = 0; solCheckWin(); solDrawAll(); } else { sSelK = 0; solDrawAll(); }
    return;
  }
  if (!inCol) return;
  // tableau
  int hit = -1; for (int k = sTN[c] - 1; k >= 0; k--) { int yy = solColY(c, k); int hh = (k == sTN[c] - 1) ? SCH : (solColY(c, k + 1) - yy); if (y >= yy && y < yy + hh) { hit = k; break; } }
  if (sSelK) {
    if (sSelK == 2 && sSelC == c) { if (solToFnd()) { sSelK = 0; solCheckWin(); solDrawAll(); return; } sSelK = 0; solDrawAll(); return; }
    int sc = sSelC, k0 = sSelK; if (solToTab(c)) { sSelK = 0; solDrawAll(); (void)sc; (void)k0; return; }
    sSelK = 0; if (hit >= 0 && hit >= sTF[c]) { sSelK = 2; sSelC = c; sSelI = hit; } solDrawAll(); return;
  }
  if (hit >= 0 && hit >= sTF[c]) { sSelK = 2; sSelC = c; sSelI = hit; solDrawAll(); }
}
void solTouch(int x, int y, bool press) { if (press) solTap(x, y); }
void solTick() { if (sAuto && millis() - sAutoT > 90) { sAutoT = millis(); if (solAutoStep()) { solCheckWin(); solDrawAll(); } else sAuto = false; } }
void enSol() { solNew(); solDrawAll(); }
// ======== Games.h ========
// ===== Games.h  -  banana dispenser / magic 8-ball / roulette =====
// Goes in its own tab next to the main sketch. Uses helpers from the main sketch.
enum { GM_MENU, GM_BANANA, GM_8BALL, GM_ROUL };
int gmode = GM_MENU;
void backPill() {
  tft.fillRoundRect(8, 28, 64, 22, 6, C_CARD2);
  tft.drawLine(20, 39, 26, 33, C_TXT); tft.drawLine(20, 39, 26, 45, C_TXT); tft.drawLine(21, 39, 27, 33, C_TXT); tft.drawLine(21, 39, 27, 45, C_TXT);
  tx(tft, "HOME", 32, 31, 2, C_TXT);
}
int wrapLines(TFT_eSPI& g, const char* s, uint8_t font, int maxW, char out[][24], int maxLines) {
  int n = 0; char cur[24] = ""; char word[24]; const char* p = s;
  while (*p && n < maxLines) {
    int wl = 0; while (*p && *p != ' ' && wl < 23) word[wl++] = *p++; word[wl] = 0; while (*p == ' ') p++;
    char test[48]; if (cur[0]) snprintf(test, sizeof test, "%s %s", cur, word); else snprintf(test, sizeof test, "%s", word);
    if (cur[0] && tw(g, test, font) > maxW) { strncpy(out[n++], cur, 23); out[n - 1][23] = 0; strncpy(cur, word, 23); cur[23] = 0; }
    else { strncpy(cur, test, 23); cur[23] = 0; }
  }
  if (cur[0] && n < maxLines) { strncpy(out[n++], cur, 23); out[n - 1][23] = 0; }
  return n;
}

// ---------------- banana ----------------
void drawBanana(TFT_eSPI& g, int cx, int cy, float rot, float sc) {
  const int N = 16; float cr = cosf(rot), sr = sinf(rot); int px[N + 1], py[N + 1], pw[N + 1];
  for (int k = 0; k <= N; k++) {
    float t = (float)k / N, a = 0.35f + t * 2.45f;
    float x = 22.0f * cosf(a) * sc, y = (22.0f * sinf(a) - 10.0f) * sc;
    px[k] = cx + (int)(x * cr - y * sr); py[k] = cy + (int)(x * sr + y * cr);
    pw[k] = (int)((1.5f + 5.5f * powf(sinf(3.14159f * t), 0.7f)) * sc + 0.5f);
  }
  for (int k = 0; k <= N; k++) g.fillCircle(px[k], py[k], pw[k] + 1, RGB(196,146,0));
  for (int k = 0; k <= N; k++) g.fillCircle(px[k], py[k], pw[k], RGB(255,214,10));
  for (int k = 3; k <= N - 3; k++) g.fillCircle(px[k] - 1, py[k] - 1, max(1, pw[k] / 3), RGB(255,242,150));
  g.fillCircle(px[0], py[0], max(1, (int)(2.4f * sc)), RGB(96,64,20));
  g.fillCircle(px[N], py[N], max(1, (int)(2.0f * sc)), RGB(60,40,16));
}
Ban bans[14]; uint32_t banTotal = 0, banPressMs = 0, banMsgMs = 0; char banMsg[32] = "";
const char* banLines[10] = {"FRESH BANANA", "PEEL RESPONSIBLY", "A+ BANANA", "THIS IS BANANAS", "POTASSIUM +1", "BANANA SECURED", "HAND PICKED", "EXTRA RIPE", "GRADE: PERFECT", "ENJOY"};
void banHeader() {
  tft.fillRect(0, 26, W, 26, C_BG); backPill();
  tx(tft, "BANANA DISPENSER", 190, 33, 1, C_SEC, TC_DATUM);
  char b[20]; snprintf(b, sizeof b, "%lu", (unsigned long)banTotal); tx(tft, b, 312, 27, 4, C_YEL, TR_DATUM);
}
void banSpawn(int n) {
  for (int k = 0; k < n; k++) {
    int slot = -1; for (int i = 0; i < 14; i++) if (!bans[i].on) { slot = i; break; }
    if (slot < 0) { memmove(&bans[0], &bans[1], sizeof(Ban) * 13); slot = 13; }
    bans[slot] = {(float)(30 + random(0, 245)), (float)(-20 - k * 22), 0, (float)random(0, 628) / 100.0f, (float)(random(-60, 60)) / 10.0f, 0, true};
  }
}
void banPress() {
  banTotal++; banPressMs = millis(); gLed(1, 1, 0, 160);
  if (banTotal % 10 == 0) { banSpawn(8); snprintf(banMsg, sizeof banMsg, "BANANA OVERLOAD"); }
  else if (banTotal == 25) { banSpawn(3); snprintf(banMsg, sizeof banMsg, "PROFESSOR APPROVED"); }
  else { banSpawn(1); snprintf(banMsg, sizeof banMsg, "%s", banLines[random(0, 10)]); }
  banMsgMs = millis(); banHeader();
}
void banDraw() {
  static uint32_t last = 0; uint32_t now = millis(); float dt = (now - last) / 1000.0f; last = now; if (dt > 0.08f) dt = 0.08f;
  TFT_eSprite& g = sprA; g.fillSprite(C_BG);
  int ps = (now - banPressMs < 130) ? 1 : 0; int cx = 152, cy = 98 + ps * 3, R = 34 - ps * 2;
  float pulse = 0.5f + 0.5f * sinf(now / 380.0f);
  g.drawCircle(cx, cy, R + 8 + (int)(3 * pulse), mix(C_CARD2, C_BG, 120 + (int)(100 * pulse)));
  for (int r = R; r > 2; r -= 2) g.fillCircle(cx - (R - r) / 5, cy - (R - r) / 4, r, mix(RGB(120,14,14), ps ? RGB(220,50,44) : RGB(255,92,80), (R - r) * 255 / R));
  tx(g, "PRESS", cx, cy - 8, 2, C_TXT, TC_DATUM);
  g.drawFastHLine(10, 140, 284, C_CARD2);
  for (int i = 0; i < 14; i++) if (bans[i].on) {
    Ban& b = bans[i];
    if (b.bounce < 3) { b.vy += 520.0f * dt; b.y += b.vy * dt; b.r += b.vr * dt; if (b.y > 124) { b.y = 124; b.vy = -b.vy * 0.42f; b.vr *= 0.5f; b.bounce++; } }
    drawBanana(g, (int)b.x, (int)b.y, b.r, 1.0f);
  }
  if (banMsg[0] && now - banMsgMs < 1500) { int a = (int)(255 - 255 * (now - banMsgMs) / 1500); tx(g, banMsg, 152, 4, 2, mix(C_BG, C_TXT, a), TC_DATUM); }
  else if (!banTotal) tx(g, "PRESS THE BUTTON FOR A BANANA", 152, 4, 1, C_SEC, TC_DATUM);
  g.pushSprite(8, 52);
}

// ---------------- magic 8-ball ----------------
const char* B8[20] = {"IT IS CERTAIN", "IT IS DECIDEDLY SO", "WITHOUT A DOUBT", "YES DEFINITELY", "YOU MAY RELY ON IT", "AS I SEE IT YES", "MOST LIKELY", "OUTLOOK GOOD", "YES", "SIGNS POINT TO YES",
                      "REPLY HAZY TRY AGAIN", "ASK AGAIN LATER", "BETTER NOT TELL YOU NOW", "CANNOT PREDICT NOW", "CONCENTRATE AND ASK AGAIN",
                      "DONT COUNT ON IT", "MY REPLY IS NO", "MY SOURCES SAY NO", "OUTLOOK NOT SO GOOD", "VERY DOUBTFUL"};
int b8State = 0, b8Ans = -1, b8Hist[3] = {-1, -1, -1}; uint32_t b8T0 = 0; bool b8Dirty = true;
uint16_t b8Col(int a) { return a < 10 ? C_GREEN : (a < 15 ? C_ORANGE : C_RED); }
void b8Panel() {
  card(tft, 164, 52, 148, 142);
  tx(tft, "MAGIC 8-BALL", 174, 60, 1, C_SEC);
  tft.fillRect(170, 72, 136, 60, C_CARD);
  char ln[4][24];
  if (b8Ans >= 0 && b8State == 3) { int n = wrapLines(tft, B8[b8Ans], 2, 130, ln, 4); for (int i = 0; i < n; i++) tx(tft, ln[i], 174, 74 + i * 17, 2, b8Col(b8Ans)); }
  else if (b8State == 0) { int n = wrapLines(tft, "ASK A YES OR NO QUESTION", 2, 130, ln, 3); for (int i = 0; i < n; i++) tx(tft, ln[i], 174, 74 + i * 17, 2, C_SEC); }
  else tx(tft, "CONSULTING...", 174, 74, 2, C_BLUE);
  tft.drawFastHLine(174, 128, 128, C_LINE);
  tx(tft, "HISTORY", 174, 133, 1, C_TER);
  for (int i = 0; i < 3; i++) { if (b8Hist[i] >= 0) tft.fillCircle(246 + i * 14, 137, 4, b8Col(b8Hist[i])); else tft.drawCircle(246 + i * 14, 137, 4, C_CARD2); }
}
void b8Draw() {
  uint32_t now = millis(); TFT_eSprite& g = sprA; g.fillSprite(C_BG);
  int ox = 0, oy = 0; float tt = (now - b8T0);
  if (b8State == 1) { ox = random(-6, 7); oy = random(-4, 5); if (tt > 1500) { b8State = 2; b8Ans = random(0, 20); b8T0 = now; } }
  else { oy = (int)(1.5f * sinf(now / 500.0f)); }
  int cx = 75 + ox, cy = 68 + oy, R = 58;
  g.fillCircle(75, 134, 26, RGB(10,10,12));
  for (int r = R; r > 3; r -= 2) { float t = (float)(R - r) / R; g.fillCircle(cx - (int)((R - r) * 0.33f), cy - (int)((R - r) * 0.38f), r, mix(RGB(6,6,8), RGB(150,156,172), (int)(t * t * 255))); }
  g.fillCircle(cx, cy + 6, 31, RGB(40,50,120)); g.fillCircle(cx, cy + 6, 29, RGB(8,12,48));
  if (b8State == 0 || b8State == 1) { g.fillCircle(cx, cy + 6, 15, C_TXT); tx(g, "8", cx, cy + 3, 4, C_BG, TC_DATUM); }
  else {
    float a = (b8State == 2) ? min(1.0f, (now - b8T0) / 500.0f) : 1.0f; uint16_t col = mix(RGB(8,12,48), RGB(190,215,255), (int)(a * 255));
    char ln[4][24]; int n = wrapLines(g, B8[b8Ans], 1, 62, ln, 4); int y0 = cy + 6 - n * 5;
    for (int i = 0; i < n; i++) tx(g, ln[i], cx, y0 + i * 10, 1, col, TC_DATUM);
    if (b8State == 2 && now - b8T0 > 500) { b8State = 3; for (int i = 2; i > 0; i--) b8Hist[i] = b8Hist[i - 1]; b8Hist[0] = b8Ans; b8Dirty = true; gLed(b8Ans < 10, b8Ans >= 10 && b8Ans < 15, 0, 300); if (b8Ans >= 15) gLed(1, 0, 0, 300); }
  }
  g.pushSprite(8, 52);
}
void b8Draw_static() {
  tft.fillRect(0, 26, W, 172, C_BG); backPill();
  tx(tft, "MAGIC 8-BALL", 190, 33, 1, C_SEC, TC_DATUM);
  b8Panel();
  bool busy = b8State == 1 || b8State == 2;
  tft.fillRoundRect(174, 152, 128, 34, 8, busy ? C_CARD2 : C_BLUE); tx(tft, busy ? "SHAKING" : "SHAKE", 238, 169 + 3, 4, busy ? C_SEC : C_TXT, MC_DATUM);
}

// ---------------- roulette ----------------
const uint8_t WHEEL[37] = {0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26};
bool isRed(int n) { static const uint8_t R[18] = {1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}; for (int i = 0; i < 18; i++) if (R[i] == n) return true; return false; }
uint16_t numCol(int n) { return n == 0 ? RGB(0,140,70) : (isRed(n) ? RGB(200,28,36) : RGB(24,24,28)); }
int rState = 0, rResult = -1, rIdx = 0, betType = 0, betNum = 17, stakeIdx = 1, rHist[4] = {-1, -1, -1, -1};
long bank = 1000; float rWheel = 0, rWend = 0, rPhi = 0; uint32_t rT0 = 0, rMsgMs = 0; char rMsg[28] = ""; uint16_t rMsgCol = C_SEC; bool rWon = false;
const int STAKES[6] = {5, 10, 25, 50, 100, 250};
const char* betName[6] = {"RED", "BLACK", "ODD", "EVEN", "1-18", "19-36"};
const float PI2 = 6.2831853f, DPK = 6.2831853f / 37.0f;
void rBank() {
  card(tft, 164, 52, 148, 30);
  char b[20]; snprintf(b, sizeof b, "$%ld", bank); tx(tft, b, 172, 60, 2, bank > 1000 ? C_GREEN : (bank < 1000 ? C_ORANGE : C_TXT));
  for (int i = 0; i < 4; i++) { int x = 250 + i * 15; if (rHist[i] >= 0) { tft.fillRoundRect(x, 58, 13, 18, 3, numCol(rHist[i])); tft.drawRoundRect(x, 58, 13, 18, 3, RGB(214,180,90)); char n[4]; snprintf(n, sizeof n, "%d", rHist[i]); tx(tft, n, x + 7, 63, 1, C_TXT, TC_DATUM); } else tft.drawRoundRect(x, 58, 13, 18, 3, C_CARD2); }
}
void rBets() {
  for (int i = 0; i < 6; i++) {
    int x = 164 + (i % 2) * 76, y = 86 + (i / 2) * 29; bool sel = (betType == i);
    uint16_t bg = i == 0 ? RGB(110,18,24) : (i == 1 ? RGB(30,30,34) : C_CARD2); if (sel) bg = i == 0 ? RGB(200,28,36) : (i == 1 ? RGB(60,60,66) : C_BLUE);
    tft.fillRoundRect(x, y, 72, 25, 6, bg); if (sel) tft.drawRoundRect(x, y, 72, 25, 6, C_TXT);
    tx(tft, betName[i], x + 36, y + 5, 2, C_TXT, TC_DATUM);
  }
  bool sel = betType == 6;
  tft.fillRoundRect(164, 174, 148, 22, 6, C_CARD);
  tft.fillRoundRect(164, 174, 28, 22, 6, C_CARD2); tx(tft, "-", 178, 176, 2, C_TXT, TC_DATUM);
  tft.fillRoundRect(284, 174, 28, 22, 6, C_CARD2); tx(tft, "+", 298, 176, 2, C_TXT, TC_DATUM);
  tft.fillRoundRect(194, 174, 88, 22, 4, sel ? C_BLUE : C_CARD); char n[16]; snprintf(n, sizeof n, "NUMBER %d", betNum); tx(tft, n, 238, 176, 2, C_TXT, TC_DATUM);
}
void rStake() {
  tft.fillRect(8, 170, 100, 24, C_BG);
  tft.fillRoundRect(8, 170, 24, 24, 6, C_CARD2); tx(tft, "-", 20, 174, 2, C_TXT, TC_DATUM);
  char s[16]; snprintf(s, sizeof s, "$%d", STAKES[stakeIdx]); tx(tft, s, 56, 174, 2, C_TXT, TC_DATUM);
  tft.fillRoundRect(80, 170, 24, 24, 6, C_CARD2); tx(tft, "+", 92, 174, 2, C_TXT, TC_DATUM);
}
void rButtons() {
  bool busy = rState == 1;
  tft.fillRoundRect(108, 170, 50, 24, 6, busy ? C_CARD2 : C_GREEN); tx(tft, busy ? "..." : "SPIN", 133, 174, 2, busy ? C_SEC : C_BG, TC_DATUM);
}
void rStatic() { tft.fillRect(0, 26, W, 172, C_BG); rBank(); rBets(); rStake(); rButtons(); }
void rDraw() {
  uint32_t now = millis(); TFT_eSprite& g = sprA; g.fillSprite(C_BG);
  const int cx = 68, cy = 68; float ang = rWheel, ballA = 0, ballR = 63; bool showBall = false;
  if (rState == 1) {
    float u = (now - rT0) / 5500.0f; if (u >= 1.0f) { u = 1.0f; }
    float q = (1 - u) * (1 - u); rWheel = rWend - PI2 * 2.5f * q; ang = rWheel; ballA = rPhi + PI2 * 6.0f * q; showBall = true;
    if (u < 0.72f) ballR = 63; else if (u < 0.92f) { float s = (u - 0.72f) / 0.2f; ballR = 63 - 15 * s * s * (3 - 2 * s); } else ballR = 48 + 2.5f * sinf((u - 0.92f) * 90.0f) * (1.0f - u) * 12.0f;
    if (u >= 1.0f) {
      rState = 2; rT0 = now; rResult = WHEEL[rIdx]; for (int i = 3; i > 0; i--) rHist[i] = rHist[i - 1]; rHist[0] = rResult;
      int n = rResult, mult = 1; bool win = false;
      switch (betType) { case 0: win = n && isRed(n); break; case 1: win = n && !isRed(n); break; case 2: win = n && (n % 2); break; case 3: win = n && !(n % 2); break; case 4: win = n >= 1 && n <= 18; break; case 5: win = n >= 19; break; default: win = (n == betNum); mult = 35; }
      rWon = win; if (win) { bank += (long)STAKES[stakeIdx] * (mult + 1); snprintf(rMsg, sizeof rMsg, "WIN +$%ld", (long)STAKES[stakeIdx] * mult); rMsgCol = C_GREEN; gLed(0, 1, 0, 400); }
      else { snprintf(rMsg, sizeof rMsg, "LOST $%d", STAKES[stakeIdx]); rMsgCol = C_RED; gLed(1, 0, 0, 400); }
      rMsgMs = now; rBank(); rButtons();
    }
  } else if (rState == 2) { ballA = rPhi; showBall = true; ballR = 48; if (now - rT0 > 3500) { rState = 0; rButtons(); } }
  else { rWheel += 0.012f; ang = rWheel; }
  g.fillCircle(cx, cy, 67, RGB(88,64,40)); g.fillCircle(cx, cy, 64, RGB(18,15,14)); g.fillCircle(cx, cy, 58, RGB(150,120,60));
  const float ro = 56, ri = 39;
  for (int i = 0; i < 37; i++) {
    float a0 = ang + i * DPK, a1 = a0 + DPK; uint16_t c = numCol(WHEEL[i]);
    int x0 = cx + (int)(ro * cosf(a0)), y0 = cy + (int)(ro * sinf(a0)), x1 = cx + (int)(ro * cosf(a1)), y1 = cy + (int)(ro * sinf(a1));
    int x2 = cx + (int)(ri * cosf(a1)), y2 = cy + (int)(ri * sinf(a1)), x3 = cx + (int)(ri * cosf(a0)), y3 = cy + (int)(ri * sinf(a0));
    g.fillTriangle(x0, y0, x1, y1, x2, y2, c); g.fillTriangle(x0, y0, x2, y2, x3, y3, c); g.drawLine(x0, y0, x3, y3, RGB(214,180,90));
  }
  g.drawCircle(cx, cy, 56, RGB(214,180,90)); g.drawCircle(cx, cy, 39, RGB(214,180,90));
  g.fillCircle(cx, cy, 38, RGB(34,26,20));
  for (int k = 0; k < 4; k++) { float a = ang * 2 + k * 1.5708f; for (int w = -1; w <= 1; w++) g.drawLine(cx + w, cy, cx + (int)(34 * cosf(a)) + w, cy + (int)(34 * sinf(a)), RGB(214,180,90)); g.fillCircle(cx + (int)(34 * cosf(a)), cy + (int)(34 * sinf(a)), 3, RGB(240,205,110)); }
  g.fillCircle(cx, cy, 12, RGB(214,180,90)); g.fillCircle(cx - 2, cy - 2, 7, RGB(250,225,150));
  if (rState == 2 || (rState == 0 && rResult >= 0 && now - rMsgMs < 2500)) {
    g.fillCircle(cx, cy, 24, numCol(rResult)); g.drawCircle(cx, cy, 24, C_TXT); g.drawCircle(cx, cy, 25, C_TXT);
    char n[6]; snprintf(n, sizeof n, "%d", rResult); tx(g, n, cx, cy - 10, 4, C_TXT, TC_DATUM);
  }
  if (showBall) { int bx = cx + (int)(ballR * cosf(ballA)), by = cy + (int)(ballR * sinf(ballA)); g.fillCircle(bx, by, 4, RGB(245,245,250)); g.fillCircle(bx - 1, by - 1, 1, C_TXT); }
  if (rMsg[0] && now - rMsgMs < 3500 && rState != 1) { int w = tw(g, rMsg, 2) + 16; g.fillRoundRect(cx - w / 2, 0, w, 20, 8, C_CARD); g.drawRoundRect(cx - w / 2, 0, w, 20, 8, rMsgCol); tx(g, rMsg, cx, 2, 2, rMsgCol, TC_DATUM); }
  g.pushSprite(15, 28);
}
void rSpin() {
  if (rState == 1) return;
  if (bank <= 0) { bank = 1000; snprintf(rMsg, sizeof rMsg, "BANK RELOADED"); }
  if (STAKES[stakeIdx] > bank) { stakeIdx = 0; while (stakeIdx < 5 && STAKES[stakeIdx + 1] <= bank) stakeIdx++; }
  if (STAKES[stakeIdx] > bank) return;
  bank -= STAKES[stakeIdx]; rIdx = random(0, 37); rWend = (float)random(0, 628) / 100.0f; rPhi = rWend + (rIdx + 0.5f) * DPK;
  rState = 1; rT0 = millis(); rMsg[0] = 0; rResult = -1; rBank(); rButtons(); rStake();
}

// ---------------- menu ----------------
void iconBanana(int cx, int cy) { drawBanana(tft, cx, cy + 4, 0.0f, 1.35f); }
void icon8(int cx, int cy) { for (int r = 26; r > 3; r -= 2) { float t = (float)(26 - r) / 26; tft.fillCircle(cx - (int)((26 - r) * 0.33f), cy - (int)((26 - r) * 0.38f), r, mix(RGB(6,6,8), RGB(150,156,172), (int)(t * t * 255))); } tft.fillCircle(cx, cy + 2, 11, C_TXT); tx(tft, "8", cx, cy - 6, 4, C_BG, TC_DATUM); }
void iconRoul(int cx, int cy) {
  tft.fillCircle(cx, cy, 27, RGB(88,64,40));
  for (int i = 0; i < 16; i++) { float a0 = i * 0.3927f, a1 = a0 + 0.3927f; uint16_t c = i == 0 ? numCol(0) : (i % 2 ? numCol(1) : numCol(2));
    tft.fillTriangle(cx + (int)(24 * cosf(a0)), cy + (int)(24 * sinf(a0)), cx + (int)(24 * cosf(a1)), cy + (int)(24 * sinf(a1)), cx, cy, c); }
  tft.fillCircle(cx, cy, 9, RGB(214,180,90)); tft.fillCircle(cx + 15, cy - 14, 3, C_TXT);
}
void gamesStart(int g) {
  gmode = g; freeSprites();
  if (g == GM_BANANA) { haveA = sprA.createSprite(304, 146) != nullptr; for (int i = 0; i < 14; i++) bans[i].on = false; tft.fillRect(0, 24, W, 174, C_BG); banHeader(); }
  else if (g == GM_8BALL) { haveA = sprA.createSprite(150, 146) != nullptr; b8State = 0; b8Ans = -1; b8Draw_static(); }
  else if (g == GM_ROUL) { haveA = sprA.createSprite(136, 136) != nullptr; rState = 0; rStatic(); }
}
void gamesTouch(int x, int y, bool press) {
  if (!press) return;
  if (gmode == GM_MENU) return;
  if (inR(x, y, 8, 28, 64, 22)) { goHome(); return; }
  if (gmode == GM_BANANA) { if (y >= 54 && y < 198) banPress(); }
  else if (gmode == GM_8BALL) {
    if ((inR(x, y, 174, 152, 128, 34) || inR(x, y, 30, 60, 100, 100)) && b8State != 1 && b8State != 2) { b8State = 1; b8T0 = millis(); b8Ans = -1; gLed(0, 0, 1, 1500); b8Draw_static(); }
  } else if (gmode == GM_ROUL) {
    if (inR(x, y, 108, 170, 50, 24)) { rSpin(); return; }
    if (inR(x, y, 8, 170, 24, 24)) { if (stakeIdx > 0) stakeIdx--; rStake(); return; }
    if (inR(x, y, 80, 170, 24, 24)) { if (stakeIdx < 5) stakeIdx++; rStake(); return; }
    for (int i = 0; i < 6; i++) if (inR(x, y, 164 + (i % 2) * 76, 86 + (i / 2) * 29, 72, 25)) { betType = i; rBets(); return; }
    if (inR(x, y, 164, 174, 28, 22)) { betNum = (betNum + 36) % 37; betType = 6; rBets(); return; }
    if (inR(x, y, 284, 174, 28, 22)) { betNum = (betNum + 1) % 37; betType = 6; rBets(); return; }
    if (inR(x, y, 194, 174, 88, 22)) { betType = 6; rBets(); return; }
  }
}
void gamesTick() {
  static uint32_t last = 0; uint32_t now = millis(); gLedTick();
  if (gmode == GM_MENU || !haveA) return;
  if (now - last < 33) return; last = now;
  if (gmode == GM_BANANA) banDraw();
  else if (gmode == GM_8BALL) { int s0 = b8State; b8Draw(); if (b8State != s0 || b8Dirty) { b8Dirty = false; b8Draw_static(); } }
  else if (gmode == GM_ROUL) {
    rDraw();
  }
}

void enBanana() { gamesStart(GM_BANANA); } void en8Ball() { gamesStart(GM_8BALL); } void enRoul() { gamesStart(GM_ROUL); }
// ======== Cube.h ========
// ===== Cube.h : 3D rubik's cube that scrambles and solves itself =====
// Every sticker keeps an integer position/normal in {-1,0,1}; a move rotates the stickers of one layer.
Stk cube[54];
const uint16_t CUBE_COL[6] = {RGB(250, 250, 250), RGB(255, 214, 10), RGB(255, 69, 58), RGB(255, 140, 0), RGB(48, 209, 88), RGB(10, 132, 255)};  // U white, D yellow, F red, B orange, R green, L blue  (index by face id below)
// face ids: 0 U(+y) 1 D(-y) 2 F(+z) 3 B(-z) 4 R(+x) 5 L(-x)
const int8_t FN[6][3] = {{0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}, {1, 0, 0}, {-1, 0, 0}};
const char FCH[6] = {'U', 'D', 'F', 'B', 'R', 'L'};
void cubeReset() {
  int k = 0;
  for (int f = 0; f < 6; f++) for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    Stk& s = cube[k++]; for (int i = 0; i < 3; i++) { s.n[i] = FN[f][i]; s.p[i] = FN[f][i]; }
    int ax = FN[f][0] ? 0 : (FN[f][1] ? 1 : 2); int u = ax == 0 ? 1 : 0, v = ax == 2 ? 1 : 2; s.p[u] = a; s.p[v] = b; s.col = f;
  }
}
// quarter-turn rotation of a vector about axis, dir = +1 (right-hand rule) or -1
void rotV(int8_t* v, int axis, int dir) {
  int8_t x = v[0], y = v[1], z = v[2];
  if (axis == 0) { if (dir > 0) { v[1] = -z; v[2] = y; } else { v[1] = z; v[2] = -y; } }
  else if (axis == 1) { if (dir > 0) { v[0] = z; v[2] = -x; } else { v[0] = -z; v[2] = x; } }
  else { if (dir > 0) { v[0] = -y; v[1] = x; } else { v[0] = y; v[1] = -x; } }
  (void)x; (void)y; (void)z;
}
// face move: f = 0..5 (U D F B R L), cw = true for clockwise as seen looking at that face
void faceAxis(int f, int& axis, int& slice, int& dirCW) {
  axis = f < 2 ? 1 : (f < 4 ? 2 : 0); slice = FN[f][axis]; dirCW = -slice;      // cw seen from outside = -90 deg about the outward axis
}
void cubeMove(int f, bool cw) {
  int axis, slice, d; faceAxis(f, axis, slice, d); if (!cw) d = -d;
  for (int i = 0; i < 54; i++) if (cube[i].p[axis] == slice) { rotV(cube[i].p, axis, d); rotV(cube[i].n, axis, d); }
}
bool cubeSolved() {
  int8_t seen[6][3]; bool have[6] = {false}; int8_t colOf[6]; for (int f = 0; f < 6; f++) colOf[f] = -1;
  for (int i = 0; i < 54; i++) { int f = 0; for (; f < 6; f++) if (cube[i].n[0] == FN[f][0] && cube[i].n[1] == FN[f][1] && cube[i].n[2] == FN[f][2]) break; if (colOf[f] < 0) colOf[f] = cube[i].col; else if (colOf[f] != cube[i].col) return false; }
  (void)seen; (void)have; return true;
}
// ---- move history (every move that reaches the cube is recorded; solving = replaying the inverse) ----
Mv cHist[96]; int cHN = 0; Mv cQ[96]; int cQN = 0, cQI = 0;
void histPush(int f, bool cw) {
  if (cHN && cHist[cHN - 1].f == f && cHist[cHN - 1].cw != cw) { cHN--; return; }      // X then X' cancels
  if (cHN >= 96) { memmove(cHist, cHist + 1, sizeof(Mv) * 95); cHN = 95; }
  cHist[cHN++] = {(uint8_t)f, cw};
}
// compress: runs of the same face collapse mod 4 quarter turns, cancellations cascade
int histCompressed(Mv* out) {
  int n = 0; int cnt[96];
  for (int i = 0; i < cHN; i++) {
    int q = cHist[i].cw ? 1 : 3;
    if (n && out[n - 1].f == cHist[i].f) { cnt[n - 1] = (cnt[n - 1] + q) % 4; if (cnt[n - 1] == 0) n--; }
    else { out[n].f = cHist[i].f; cnt[n] = q; n++; }
  }
  int m = 0; static Mv tmp[96];
  for (int i = 0; i < n; i++) { int c = cnt[i]; if (c == 1) tmp[m++] = {out[i].f, true}; else if (c == 3) tmp[m++] = {out[i].f, false}; else { tmp[m++] = {out[i].f, true}; tmp[m++] = {out[i].f, true}; } }
  memcpy(out, tmp, sizeof(Mv) * m); return m;
}
// ---- 3D view ----
float cYaw = -0.62f, cPitch = 0.42f;                      // view angles
int cAnimF = -1; bool cAnimCW = true; uint32_t cAnimT0 = 0; int cAnimMs = 260; bool cScr = false, cSolving = false; uint32_t cTotal = 0; int cScrLeft = 0;
char cMsg[28] = "";
void vproj(float X, float Y, float Z, float& sx, float& sy, float& sz) {
  float cy = cosf(cYaw), sy_ = sinf(cYaw), cp = cosf(cPitch), sp = sinf(cPitch);
  float x1 = X * cy + Z * sy_, z1 = -X * sy_ + Z * cy; float y1 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp;
  sx = x1; sy = -y1; sz = z2;
}
void cubeRender(TFT_eSPI& g, int cx, int cy, float scale) {
  static Quad q[54]; int nq = 0;
  float ang = 0; int aAxis = 0, aSlice = 0, aDir = 1;
  if (cAnimF >= 0) { int d; faceAxis(cAnimF, aAxis, aSlice, d); if (!cAnimCW) d = -d; aDir = d; float u = constrain((float)(millis() - cAnimT0) / cAnimMs, 0.f, 1.f); u = u * u * (3 - 2 * u); ang = u * 1.5708f * aDir; }
  for (int i = 0; i < 54; i++) {
    const Stk& s = cube[i]; float c3[3] = {s.p[0] * 2.0f, s.p[1] * 2.0f, s.p[2] * 2.0f}; float nrm[3] = {(float)s.n[0], (float)s.n[1], (float)s.n[2]};
    bool mv = (cAnimF >= 0 && s.p[aAxis] == aSlice);
    // sticker corners: centre + outward 1 unit (cube spans -3..3) +- tangent
    int ax = s.n[0] ? 0 : (s.n[1] ? 1 : 2); int u = ax == 0 ? 1 : 0, v = ax == 2 ? 1 : 2; float ctr[3] = {c3[0] + nrm[0], c3[1] + nrm[1], c3[2] + nrm[2]};
    float corner[4][3]; const int sg[4][2] = {{-1, -1}, {1, -1}, {1, 1}, {-1, 1}};
    for (int k = 0; k < 4; k++) { for (int a = 0; a < 3; a++) corner[k][a] = ctr[a]; corner[k][u] += sg[k][0] * 0.88f; corner[k][v] += sg[k][1] * 0.88f; }
    float cn[3] = {nrm[0], nrm[1], nrm[2]};
    if (mv) {                       // rotate about axis by ang
      float ca = cosf(ang), sa = sinf(ang);
      auto rot = [&](float* p) { float a = p[(aAxis + 1) % 3], b = p[(aAxis + 2) % 3]; p[(aAxis + 1) % 3] = a * ca - b * sa; p[(aAxis + 2) % 3] = a * sa + b * ca; };
      for (int k = 0; k < 4; k++) rot(corner[k]); rot(cn);
    }
    float nx, ny, nz; vproj(cn[0], cn[1], cn[2], nx, ny, nz); if (nz < 0.02f) continue;     // back-face cull (viewer looks down -z after projection => visible faces have nz>0)
    Quad& Q = q[nq++]; float zs = 0;
    for (int k = 0; k < 4; k++) { float sx, sy, sz; vproj(corner[k][0], corner[k][1], corner[k][2], sx, sy, sz); Q.x[k] = cx + sx * scale; Q.y[k] = cy + sy * scale; zs += sz; }
    Q.z = zs; Q.col = s.col; Q.lit = mv;
  }
  // also draw the dark cube body behind: a filled hexagon-ish via black quads handled by sticker gaps (painter sort)
  for (int i = 1; i < nq; i++) { Quad t = q[i]; int j = i - 1; while (j >= 0 && q[j].z > t.z) { q[j + 1] = q[j]; j--; } q[j + 1] = t; }
  for (int i = 0; i < nq; i++) {
    Quad& Q = q[i]; uint16_t c = CUBE_COL[Q.col];
    // body (slightly larger black quad) for the grid lines
    float mx = (Q.x[0] + Q.x[1] + Q.x[2] + Q.x[3]) / 4, my = (Q.y[0] + Q.y[1] + Q.y[2] + Q.y[3]) / 4; int X[4], Y[4];
    for (int k = 0; k < 4; k++) { X[k] = (int)(mx + (Q.x[k] - mx) * 1.14f); Y[k] = (int)(my + (Q.y[k] - my) * 1.14f); }
    g.fillTriangle(X[0], Y[0], X[1], Y[1], X[2], Y[2], RGB(14, 14, 16)); g.fillTriangle(X[0], Y[0], X[2], Y[2], X[3], Y[3], RGB(14, 14, 16));
    g.fillTriangle((int)Q.x[0], (int)Q.y[0], (int)Q.x[1], (int)Q.y[1], (int)Q.x[2], (int)Q.y[2], c); g.fillTriangle((int)Q.x[0], (int)Q.y[0], (int)Q.x[2], (int)Q.y[2], (int)Q.x[3], (int)Q.y[3], c);
  }
}
void cubeQueue(const Mv* m, int n) { memcpy(cQ, m, sizeof(Mv) * n); cQN = n; cQI = 0; }
void cubePanel() {
  tft.fillRect(206, 28, 106, 168, C_BG);
  char b[24]; snprintf(b, sizeof b, "MOVES %lu", (unsigned long)cTotal); tu(tft, b, 258, 28, 1, C_SEC, TC_DATUM);
  bool ok = cubeSolved(); tu(tft, cSolving ? "SOLVING" : (cScr ? "SCRAMBLING" : (ok ? "SOLVED" : "SCRAMBLED")), 258, 40, 2, cSolving ? C_ORANGE : (ok ? C_GREEN : C_TXT), TC_DATUM);
  bool busy = cScr || cSolving;
  smallBtn(208, 62, 50, 26, "MIX", busy ? C_CARD : C_BLUE, busy ? C_TER : C_BG); smallBtn(262, 62, 50, 26, "SOLVE", busy ? C_CARD : (ok ? C_CARD2 : C_GREEN), busy ? C_TER : (ok ? C_TER : C_BG), 2);
  for (int f = 0; f < 6; f++) { int x = 208 + (f % 3) * 36, y = 96 + (f / 3) * 30; char t[3] = {FCH[f], 0, 0}; box(tft, x, y, 34, 28, C_CARD, C_LINE); tu(tft, t, x + 17, y + 6, 2, C_TXT, TC_DATUM); }
  static const char* pn[2] = {"CW", "CCW"}; (void)pn;
  box(tft, 208, 158, 104, 24, C_CARD2, C_LINE); tu(tft, "drag to rotate", 260, 166, 1, C_SEC, TC_DATUM);
}
bool cPrimeBtn = false;
void cubeDrawAll() { tft.fillRect(0, 24, W, 174, C_BG); cubePanel(); }
void cubeEnter() { cubeReset(); cHN = 0; cTotal = 0; cAnimF = -1; cScr = cSolving = false; cQN = cQI = 0; cYaw = -0.62f; cPitch = 0.42f; haveA = sprA.createSprite(196, 168) != nullptr; cubeDrawAll(); }
void cubeStartMix() {
  Mv m[22]; int last = -1, n = 0; for (int i = 0; i < 20; i++) { int f; do { f = random(0, 6); } while (f == last); last = f; m[n++] = {(uint8_t)f, random(0, 2) == 1}; }
  cubeQueue(m, n); cScr = true; cSolving = false;
}
void cubeStartSolve() {
  if (cubeSolved()) return;
  static Mv comp[96]; int n = histCompressed(comp); static Mv inv[96]; for (int i = 0; i < n; i++) inv[i] = {comp[n - 1 - i].f, !comp[n - 1 - i].cw};
  cubeQueue(inv, n); cSolving = true; cScr = false; cAnimMs = 200;
}
void cubeTouch(int x, int y, bool press) {
  static int lx = 0, ly = 0; static bool drag = false;
  if (press) { lx = x; ly = y; drag = (x < 204); if (!drag) {
      if (cScr || cSolving) return;
      if (inR(x, y, 208, 62, 50, 26)) { cubeStartMix(); cubePanel(); return; }
      if (inR(x, y, 262, 62, 50, 26)) { cubeStartSolve(); cubePanel(); return; }
      for (int f = 0; f < 6; f++) if (inR(x, y, 208 + (f % 3) * 36, 96 + (f / 3) * 30, 34, 28) && cAnimF < 0) { bool cw = !cPrimeBtn; Mv m = {(uint8_t)f, cw}; cubeQueue(&m, 1); cAnimMs = 260; return; }
    }
    return; }
  if (drag) { cYaw += (x - lx) * 0.02f; cPitch = constrain(cPitch + (y - ly) * 0.02f, -1.3f, 1.3f); lx = x; ly = y; }
}
void cubeTick() {
  static uint32_t last = 0; uint32_t now = millis(); if (now - last < 33) return; last = now;
  if (cAnimF >= 0 && now - cAnimT0 >= (uint32_t)cAnimMs) {          // finish the move
    cubeMove(cAnimF, cAnimCW); if (!cSolving) histPush(cAnimF, cAnimCW); cTotal++; cAnimF = -1; cubePanel();
    if (cQI >= cQN && (cScr || cSolving)) { bool wasSolve = cSolving; cScr = cSolving = false; if (wasSolve) { cHN = 0; cubeSolves++; } cubePanel(); }
  }
  if (cAnimF < 0 && cQI < cQN) { cAnimF = cQ[cQI].f; cAnimCW = cQ[cQI].cw; cQI++; cAnimT0 = now; if (cSolving) { cAnimMs = 190; } else if (cScr) cAnimMs = 150; }
  if (haveA) {
    TFT_eSprite& g = sprA; g.fillSprite(C_BG);
    if (cAnimF < 0) {}
    cubeRender(g, 98, 86, 14.5f); g.pushSprite(4, 28);
  }
  static int lp = -1; int st = (cScr ? 1 : 0) + (cSolving ? 2 : 0) + (cubeSolved() ? 4 : 0); if (st != lp) { lp = st; cubePanel(); }
}
void enCube() { cubeEnter(); }
// ======== Home.h ========
// ===== scientific calculator =====
char scE[56] = ""; char scRes[30] = ""; bool scDeg = true, scSecond = false, scDone = false, scErr = false; double scAns = 0;
const char* scP; bool scBad;
const SK SCF[15] = {
  {"sin", "asin", "sin(", "asin("}, {"cos", "acos", "cos(", "acos("}, {"tan", "atan", "tan(", "atan("},
  {"ln", "e^x", "ln(", "exp("}, {"log", "10^x", "log(", "10^("}, {"sqrt", "cbrt", "sqrt(", "cbrt("},
  {"x2", "x3", "^2", "^3"}, {"^", "^", "^", "^"}, {"1/x", "n!", "1/(", "!"},
  {"pi", "pi", "pi", "pi"}, {"e", "e", "e", "e"}, {"EXP", "EXP", "E", "E"},
  {"2nd", "2nd", "", ""}, {"DEG", "DEG", "", ""}, {"ANS", "ANS", "ANS", "ANS"}};
const char* SCN[20] = {"(", ")", "DEL", "AC", "7", "8", "9", "/", "4", "5", "6", "x", "1", "2", "3", "-", "0", ".", "=", "+"};
const char* SCI[20] = {"(", ")", "", "", "7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "", "+"};

void scSkip() { while (*scP == ' ') scP++; }
double scExpr();
double scTrig(double x) { return scDeg ? x * M_PI / 180.0 : x; }
double scOut(double r) { if (fabs(r) < 1e-14) r = 0; return scDeg ? r * 180.0 / M_PI : r; }
double scFact(double x) { if (x < 0 || x > 170 || x != floor(x)) { scBad = true; return 0; } double r = 1; for (int i = 2; i <= (int)x; i++) r *= i; return r; }
double scPrim() {
  scSkip();
  if (*scP == '(') { scP++; double v = scExpr(); scSkip(); if (*scP == ')') scP++; return v; }
  if ((*scP >= '0' && *scP <= '9') || *scP == '.') {
    char b[32]; int n = 0;
    while (((*scP >= '0' && *scP <= '9') || *scP == '.') && n < 30) b[n++] = *scP++;
    if (*scP == 'E' && ((scP[1] >= '0' && scP[1] <= '9') || ((scP[1] == '-' || scP[1] == '+') && scP[2] >= '0' && scP[2] <= '9'))) { b[n++] = *scP++; if (*scP == '-' || *scP == '+') b[n++] = *scP++; while (*scP >= '0' && *scP <= '9' && n < 30) b[n++] = *scP++; }
    b[n] = 0; return atof(b);
  }
  if ((*scP >= 'a' && *scP <= 'z') || (*scP >= 'A' && *scP <= 'Z')) {
    char id[8]; int n = 0; while (((*scP >= 'a' && *scP <= 'z') || (*scP >= 'A' && *scP <= 'Z')) && n < 7) id[n++] = tolower(*scP++); id[n] = 0;
    if (!strcmp(id, "pi")) return M_PI; if (!strcmp(id, "e")) return M_E; if (!strcmp(id, "ans")) return scAns;
    scSkip(); if (*scP != '(') { scBad = true; return 0; }
    scP++; double v = scExpr(); scSkip(); if (*scP == ')') scP++;
    if (!strcmp(id, "sin")) return fabs(sin(scTrig(v))) < 1e-14 ? 0 : sin(scTrig(v));
    if (!strcmp(id, "cos")) return fabs(cos(scTrig(v))) < 1e-14 ? 0 : cos(scTrig(v));
    if (!strcmp(id, "tan")) { double c = cos(scTrig(v)); if (fabs(c) < 1e-12) { scBad = true; return 0; } return tan(scTrig(v)); }
    if (!strcmp(id, "asin")) { if (v < -1 || v > 1) { scBad = true; return 0; } return scOut(asin(v)); }
    if (!strcmp(id, "acos")) { if (v < -1 || v > 1) { scBad = true; return 0; } return scOut(acos(v)); }
    if (!strcmp(id, "atan")) return scOut(atan(v));
    if (!strcmp(id, "ln")) { if (v <= 0) { scBad = true; return 0; } return log(v); }
    if (!strcmp(id, "log")) { if (v <= 0) { scBad = true; return 0; } return log10(v); }
    if (!strcmp(id, "exp")) return exp(v);
    if (!strcmp(id, "sqrt")) { if (v < 0) { scBad = true; return 0; } return sqrt(v); }
    if (!strcmp(id, "cbrt")) return cbrt(v);
    if (!strcmp(id, "abs")) return fabs(v);
    scBad = true; return 0;
  }
  scBad = true; return 0;
}
double scPost() { double v = scPrim(); scSkip(); while (*scP == '!') { v = scFact(v); scP++; scSkip(); } return v; }
double scUnary();
double scPow() { double b = scPost(); scSkip(); if (*scP == '^') { scP++; double e = scUnary(); double r = pow(b, e); if (!std::isfinite(r)) scBad = true; return r; } return b; }
double scUnary() { scSkip(); if (*scP == '-') { scP++; return -scUnary(); } if (*scP == '+') { scP++; return scUnary(); } return scPow(); }
double scTerm() {
  double v = scUnary();
  for (;;) {
    scSkip();
    if (*scP == '*') { scP++; v *= scUnary(); }
    else if (*scP == '/') { scP++; double d = scUnary(); if (d == 0) { scBad = true; return 0; } v /= d; }
    else if (*scP == '(' || (*scP >= 'a' && *scP <= 'z') || (*scP >= 'A' && *scP <= 'Z')) v *= scUnary();       // 2pi, 3(4+1), 2sin(30)
    else return v;
  }
}
double scExpr() { double v = scTerm(); for (;;) { scSkip(); if (*scP == '+') { scP++; v += scTerm(); } else if (*scP == '-') { scP++; v -= scTerm(); } else return v; } }
bool scEval(const char* s, double* out) {
  scP = s; scBad = false; double v = scExpr(); scSkip(); if (*scP) scBad = true;
  if (scBad || !std::isfinite(v)) return false; *out = v; return true;
}

void scKey(int x, int y, int w, int h, const char* l, uint16_t bg, uint16_t fg, uint16_t ed) { box(tft, x, y, w, h, bg, ed); tu(tft, l, x + w / 2, y + (h - 16) / 2 + 1, 2, fg, TC_DATUM); }
void scDisp() {
  card(tft, 4, 26, 312, 48);
  int n = strlen(scE); const char* s = scE; char t[40]; if (n > 30) { s = scE + n - 30; } snprintf(t, sizeof t, "%s", s);
  tft.fillRect(8, 29, 304, 17, C_CARD); tx(tft, t, 308, 29, 2, C_SEC, TR_DATUM);
  tft.fillRect(8, 46, 304, 26, C_CARD);
  tx(tft, scErr ? "ERROR" : scRes, 308, 46, 4, scErr ? C_RED : (scDone ? C_GREEN : C_TXT), TR_DATUM);
  if (scSecond) tx(tft, "2ND", 10, 31, 1, C_BLUE);
  tx(tft, scDeg ? "DEG" : "RAD", 10, 60, 1, C_TER);
}
void scKeys(int pressed) {
  for (int i = 0; i < 20; i++) {
    int c = i % 4, r = i / 4, x = 4 + c * 45, y = 76 + r * 24; const char* l = SCN[i]; bool op = (i == 7 || i == 11 || i == 15 || i == 19);
    uint16_t bg = op ? C_ORANGE : (i == 18 ? C_GREEN : (i == 3 ? C_DKRED : (i < 3 ? C_CARD : C_CARD2))), fg = (op || i == 18) ? C_BG : (i == 3 ? C_RED : C_TXT);
    if (i == pressed) { bg = C_BLUE; fg = C_BG; }
    scKey(x, y, 43, 22, l, bg, fg, C_LINE);
  }
  for (int i = 0; i < 15; i++) {
    int c = i % 3, r = i / 3, x = 186 + c * 44, y = 76 + r * 24; const SK& k = SCF[i];
    const char* l = scSecond ? k.l2 : k.l1; if (i == 13) l = scDeg ? "DEG" : "RAD";
    uint16_t bg = C_CARD, fg = C_CYAN;
    if (i == 12 && scSecond) { bg = C_BLUE; fg = C_BG; }
    scKey(x, y, 42, 22, l, bg, fg, C_LINE);
  }
}
void scDraw() { tft.fillRect(0, 24, W, 174, C_BG); scDisp(); scKeys(-1); }
void scClear() { scE[0] = 0; scRes[0] = 0; scDone = false; scErr = false; }
void scAdd(const char* t) {
  if (scDone || scErr) { bool op = (t[0] == '+' || t[0] == '-' || t[0] == '*' || t[0] == '/' || t[0] == '^' || t[0] == '!'); double keep = scAns; bool wasErr = scErr; scClear(); scAns = keep; if (op && !wasErr) strcpy(scE, "ANS"); }
  if (strlen(scE) + strlen(t) < sizeof scE - 1) strcat(scE, t);
  scRes[0] = 0;
}
void scDel() {
  int n = strlen(scE); if (scDone || scErr) { scClear(); return; } if (!n) return;
  if (scE[n - 1] == '(') { n--; while (n > 0 && isalpha((unsigned char)scE[n - 1])) n--; scE[n] = 0; return; }
  if (isalpha((unsigned char)scE[n - 1]) && scE[n - 1] != 'E') { while (n > 0 && isalpha((unsigned char)scE[n - 1])) n--; scE[n] = 0; return; }
  scE[n - 1] = 0;
}
void scEquals() {
  if (!scE[0]) return; double v;
  if (!scEval(scE, &v)) { scErr = true; scDone = false; return; }
  scAns = v; scDone = true; scErr = false; snprintf(scRes, sizeof scRes, "%.10g", v);
  if (sdOk) { File f = SD.open("/MAJIN/CALC.TXT", FILE_APPEND); if (f) { char l[96]; snprintf(l, sizeof l, "%s = %s", scE, scRes); f.println(l); f.close(); } }
}
void scTouch(int x, int y, bool press) {
  if (!press) return;
  if (y >= 76 && y < 196) {
    int r = (y - 76) / 24;
    if (x >= 4 && x < 184) {
      int c = (x - 4) / 45; if (c > 3) return; int i = r * 4 + c; if (i > 19) return;
      scKeys(i);
      if (i == 3) scClear(); else if (i == 2) scDel(); else if (i == 18) scEquals(); else scAdd(SCI[i]);
      scKeys(-1); scDisp(); return;
    }
    if (x >= 186 && x < 318) {
      int c = (x - 186) / 44; if (c > 2) return; int i = r * 3 + c; if (i > 14) return;
      if (i == 12) { scSecond = !scSecond; scKeys(-1); scDisp(); return; }
      if (i == 13) { scDeg = !scDeg; scKeys(-1); scDisp(); return; }
      const SK& k = SCF[i]; scAdd(scSecond ? k.i2 : k.i1); if (scSecond && i != 14) scSecond = false;
      scKeys(-1); scDisp();
    }
  }
}
void scEnter() { scClear(); scSecond = false; scDraw(); }

// ---------- U3 camera: live MJPEG over WiFi, snapshots + gallery on the SD card ----------
#define CAM_SSID "MAJIN-CAM"
#define CAM_PASS "********"
#define CAMX 80
#define CAMY 24
#define CAM_W 240
#define CAM_H 174
#define CAM_BUF 30000
enum { CS_OFF, CS_JOIN, CS_HDR, CS_PART, CS_BODY, CS_RETRY };
uint8_t* camBuf = nullptr; int camLen = 0;                       // last complete JPEG
int csSt = CS_OFF, camNeed = 0, camPos = 0, camFrames = 0, camLn = 0, camBad = 0;
WiFiClient camCl; char camLine[80]; char camMsg[26] = "";
uint32_t camT = 0, camRx = 0, camFpsT = 0, camPanT = 0, camToast = 0, camSimT = 0;
float camFps = 0; bool camLive = false, camSim = false, camGal = false, camHave = false, camDirty = true, camSkip = false;
int galN = 0, galIdx = 0; uint16_t galNum[150]; char galKind[150];

#if HAVE_TJPG
bool camOut(int16_t x, int16_t y, uint16_t w, uint16_t h, uint16_t* bmp) {
  if (y >= TAB_Y) return true; if (y + (int)h > TAB_Y) h = TAB_Y - y;
  tft.pushImage(x, y, w, h, bmp); return true;
}
#endif
bool camDecode() {                                                 // draw camBuf[0..camLen) into the video window
#if HAVE_TJPG
  uint16_t jw = 0, jh = 0; if (TJpgDec.getJpgSize(&jw, &jh, camBuf, camLen) != 0 || !jw || !jh) return false;
  int sc = 1; if (jw > CAM_W || jh > CAM_H) sc = 2; if (jw > 2 * CAM_W || jh > 2 * CAM_H) sc = 4;
  TJpgDec.setJpgScale(sc); int w = jw / sc, h = jh / sc;
  TJpgDec.drawJpg(CAMX + (CAM_W - w) / 2, CAMY + (CAM_H - h) / 2, camBuf, camLen);
  return true;
#else
  return false;
#endif
}
void camClearVideo() { tft.fillRect(CAMX, CAMY, CAM_W, CAM_H, mix(C_BG, C_CARD, 120)); }

// scene shown when there is no live feed (U3 off / not found)
void camSimScene() {
  if (!haveA) return;
  TFT_eSprite& g = sprA; const int w = 204, h = 166; uint32_t now = millis();
  for (int y = 0; y < h; y++) g.drawFastHLine(0, y, w, mix(RGB(26,34,46), RGB(8,10,14), y * 255 / h));
  int px[3] = {102, 48, 156}, py[3] = {50, 112, 112}; const char* lb[3] = {"N", "L", "R"};
  for (int i = 0; i < 3; i++) {
    g.fillRoundRect(px[i] - 22, py[i] - 20, 44, 40, 8, RGB(12,14,18));
    float p = M.pos[i];
    if (p > 0.05f) { int r = (int)(6 + p * 9); g.fillCircle(px[i], py[i], r, RGB(34,34,38)); g.drawCircle(px[i], py[i], r, RGB(120,120,128)); g.fillCircle(px[i], py[i], r / 3, RGB(150,150,158)); }
    if (p >= 0.99f) { bool ok = (i == 2) ? M.swR : true; uint16_t c = ok ? C_GREEN : C_RED; char b[12]; snprintf(b, sizeof b, "%s %d%%", lb[i], ok ? 96 + (int)((now / 700 + i) % 3) : 41);
      bracket(g, px[i], py[i], 20, 18, c); tx(g, b, px[i], py[i] + 22, 1, c, TC_DATUM); }
  }
  for (int k = 0; k < 30; k++) g.drawPixel(random(0, w), random(0, h), RGB(60,70,84));
  int sy = (now / 14) % h; g.drawFastHLine(0, sy, w, RGB(40,60,80)); g.drawFastHLine(0, (sy + 1) % h, w, RGB(24,36,50));
  tx(g, "NO LIVE FEED", 10, 8, 2, C_ORANGE); tx(g, "SIMULATED VIEW", 10, h - 16, 1, RGB(150,160,170));
  const int r = 10;
  for (int dy = 0; dy < r; dy++) for (int dx = 0; dx < r; dx++) { int ex = r - dx, ey = r - dy;
    if (ex * ex + ey * ey > r * r) { g.drawPixel(dx, dy, C_BG); g.drawPixel(w - 1 - dx, dy, C_BG); g.drawPixel(dx, h - 1 - dy, C_BG); g.drawPixel(w - 1 - dx, h - 1 - dy, C_BG); } }
  g.pushSprite(CAMX + 18, CAMY + 4);
}
void camSimOn(bool on) {
  if (on == camSim) return; camSim = on;
  if (on) { haveA = sprA.createSprite(204, 166) != nullptr; camClearVideo(); } else { if (haveA) { sprA.deleteSprite(); haveA = false; } camClearVideo(); }
  camDirty = true;
}

// ---- right-hand panel (SNAP / PHOTOS, status, gear lamps) ----
void camPanel() {
  if (!haveB) return; TFT_eSprite& g = sprB; g.fillSprite(C_BG); card(g, 2, 2, 76, 170);
  const char* st = camGal ? "PHOTOS" : camLive ? "LIVE" : (csSt == CS_JOIN ? "JOINING" : (camSim ? "NO FEED" : "NO SIGNAL"));
  uint16_t sc = camGal ? C_CYAN : camLive ? C_GREEN : (csSt == CS_JOIN ? C_ORANGE : C_RED);
  g.fillRoundRect(8, 8, 64, 16, 4, sc); tx(g, st, 40, 12, 1, C_BG, TC_DATUM);
  if (camGal) {
    char b[20]; snprintf(b, sizeof b, "%d / %d", galN ? galIdx + 1 : 0, galN); tx(g, b, 40, 30, 2, C_TXT, TC_DATUM);
    if (galN) { char n[14]; snprintf(n, sizeof n, "%c%04u", galKind[galIdx], galNum[galIdx]); tx(g, n, 40, 48, 1, C_SEC, TC_DATUM); }
    box(g, 8, 62, 64, 26, C_CARD2, C_LINE); tx(g, "BACK", 40, 70, 2, C_TXT, TC_DATUM);
    box(g, 8, 92, 30, 28, C_CARD2, C_LINE); tx(g, "<", 23, 98, 2, C_TXT, TC_DATUM); box(g, 42, 92, 30, 28, C_CARD2, C_LINE); tx(g, ">", 57, 98, 2, C_TXT, TC_DATUM);
    box(g, 8, 124, 64, 26, C_DKRED, C_RED); tx(g, "DELETE", 40, 131, 1, C_RED, TC_DATUM);
  } else {
    char b[16]; if (camLive) snprintf(b, sizeof b, "%.0f FPS", camFps); else snprintf(b, sizeof b, "-- FPS"); tx(g, b, 40, 30, 2, camLive ? C_TXT : C_TER, TC_DATUM);
    if (camLive) { snprintf(b, sizeof b, "%d DBM", WiFi.RSSI()); tx(g, b, 40, 48, 1, C_SEC, TC_DATUM); } else tx(g, "U3 CAMERA", 40, 48, 1, C_TER, TC_DATUM);
    bool can = camLive && sdOk && camLen > 0;
    box(g, 8, 62, 64, 30, can ? C_BLUE : C_CARD2, can ? C_BLUE : C_LINE); tx(g, "SNAP", 40, 70, 2, can ? C_BG : C_TER, TC_DATUM);
    box(g, 8, 96, 64, 24, C_CARD2, C_LINE); tx(g, "PHOTOS", 40, 104, 1, C_TXT, TC_DATUM);
    const char* lb[3] = {"N", "L", "R"}; bool ok[3] = {M.pos[0] >= 0.99f, M.swL, M.swR};
    for (int i = 0; i < 3; i++) { int cx = 18 + i * 22; uint16_t c = ok[i] ? C_GREEN : (M.cmdDown && M.state != GS_MOVE ? C_RED : C_CARD2); g.fillCircle(cx, 138, 8, c); tx(g, lb[i], cx + 1, 134, 1, ok[i] ? C_BG : C_TXT, TC_DATUM); }
  }
  tx(g, camMsg[0] ? camMsg : (sdOk ? "SD READY" : "NO SD CARD"), 40, 156, 1, camMsg[0] ? C_YEL : (sdOk ? C_GREEN : C_ORANGE), TC_DATUM);
  g.pushSprite(0, 24); camPanT = millis(); camDirty = false;
}
void camToastSet(const char* m) { strncpy(camMsg, m, sizeof camMsg - 1); camMsg[sizeof camMsg - 1] = 0; camToast = millis(); camDirty = true; }

// ---- snapshots ----
bool camSave(char kind) {
  if (!sdOk || !camLen || !camBuf) return false;
  long n = kvGet("snap", 0) + 1; char p[40]; snprintf(p, sizeof p, "/MAJIN/CAM/%c%04ld.JPG", kind, n);
  File f = SD.open(p, FILE_WRITE); if (!f) { sdOk = false; return false; }
  size_t w = f.write(camBuf, camLen); f.close(); if ((int)w != camLen) return false;
  kvSet("snap", n); char m[24]; snprintf(m, sizeof m, "SAVED %c%04ld", kind, n); camToastSet(m);
  snprintf(m, sizeof m, "SNAPSHOT %c%04ld", kind, n); logEv(1, m); return true;
}
// ---- gallery ----
void galScan() {
  galN = 0; if (!sdOk) return; File d = SD.open("/MAJIN/CAM"); if (!d) return;
  for (File f = d.openNextFile(); f && galN < 150; f = d.openNextFile()) {
    const char* nm = f.name(); if (!f.isDirectory() && (nm[0] == 'S' || nm[0] == 'F') && strlen(nm) >= 5) { galKind[galN] = nm[0]; galNum[galN] = (uint16_t)atoi(nm + 1); galN++; } f.close();
  }
  d.close();
  for (int i = 1; i < galN; i++) { uint16_t n = galNum[i]; char k = galKind[i]; int j = i - 1; while (j >= 0 && galNum[j] > n) { galNum[j + 1] = galNum[j]; galKind[j + 1] = galKind[j]; j--; } galNum[j + 1] = n; galKind[j + 1] = k; }
}
void galShow() {
  camClearVideo();
  if (!galN) { tx(tft, "NO PHOTOS YET", CAMX + CAM_W / 2, CAMY + 70, 2, C_SEC, TC_DATUM); tx(tft, "TAP SNAP ON THE LIVE VIEW", CAMX + CAM_W / 2, CAMY + 96, 1, C_TER, TC_DATUM); return; }
  char p[40]; snprintf(p, sizeof p, "/MAJIN/CAM/%c%04u.JPG", galKind[galIdx], galNum[galIdx]);
  File f = SD.open(p, FILE_READ); if (!f) { tx(tft, "CANNOT READ FILE", CAMX + CAM_W / 2, CAMY + 80, 2, C_RED, TC_DATUM); return; }
  size_t n = f.size(); if (n > CAM_BUF) { f.close(); tx(tft, "FILE TOO LARGE", CAMX + CAM_W / 2, CAMY + 80, 2, C_ORANGE, TC_DATUM); return; }
  camLen = f.read(camBuf, n); f.close();
#if HAVE_TJPG
  if (!camDecode()) tx(tft, "BAD JPEG", CAMX + CAM_W / 2, CAMY + 80, 2, C_RED, TC_DATUM);
#else
  tx(tft, "INSTALL TJpg_Decoder", CAMX + CAM_W / 2, CAMY + 80, 2, C_ORANGE, TC_DATUM);
#endif
}

// ---- WiFi + stream ----
void camStop() {
  camCl.stop(); WiFi.disconnect(false); radioChan(); csSt = CS_OFF; camLive = false;
  if (camBuf) { free(camBuf); camBuf = nullptr; } camLen = 0; camSim = false; camGal = false;
}
void camEnter() {
  camBuf = (uint8_t*)malloc(CAM_BUF); camLen = 0; camHave = false; camLive = false; camSim = false; camFrames = 0; camFps = 0; camMsg[0] = 0; camSkip = false;
  haveB = sprB.createSprite(80, 174) != nullptr; camClearVideo();
  if (camGal) { galScan(); galIdx = max(0, galN - 1); camDirty = true; galShow(); return; }
#if HAVE_TJPG
  TJpgDec.setSwapBytes(true); TJpgDec.setCallback(camOut);
  if (camBuf) { WiFi.begin(CAM_SSID, CAM_PASS, 6); csSt = CS_JOIN; camT = millis(); }
  else camSimOn(true);
#else
  camSimOn(true);
#endif
  camDirty = true;
}
void camFrameDone() {                                              // one full JPEG is in camBuf
  camLen = camPos;
  if (camSim) camSimOn(false);
  if (!camLive) { camLive = true; camClearVideo(); logEv(1, "U3 CAMERA LIVE"); camDirty = true; }
  camDecode(); camHave = true;
  tft.fillRoundRect(CAMX + 4, CAMY + 4, 30, 12, 3, C_BG); tft.fillCircle(CAMX + 10, CAMY + 10, 3, C_RED); tx(tft, "LIVE", CAMX + 15, CAMY + 7, 1, C_TXT);
  camFrames++; uint32_t now = millis(); camRx = now;
  if (now - camFpsT >= 1000) { camFps = camFrames * 1000.0f / (now - camFpsT); camFrames = 0; camFpsT = now; camDirty = true; }
  if (autoSnapReq && sdOk) { autoSnapReq = false; camSave('F'); }
}
void camTick() {
  uint32_t now = millis();
  if (camGal) { if (camDirty || now - camPanT > 1500) camPanel(); return; }
  if (autoSnapReq && now - autoSnapT > 10000) autoSnapReq = false;
  if (camMsg[0] && now - camToast > 2200) { camMsg[0] = 0; camDirty = true; }
#if HAVE_TJPG
  switch (csSt) {
    case CS_JOIN:
      if (WiFi.status() == WL_CONNECTED) {
        if (camCl.connect(IPAddress(192, 168, 4, 1), 80)) { camCl.setNoDelay(true); camCl.print("GET /stream HTTP/1.1\r\nHost: 192.168.4.1\r\nConnection: close\r\n\r\n"); csSt = CS_HDR; camLn = 0; camNeed = 0; camRx = now; }
        else { csSt = CS_RETRY; camT = now; }
      } else if (now - camT > 9000) { camSimOn(true); if (now - camT > 16000) { WiFi.disconnect(); WiFi.begin(CAM_SSID, CAM_PASS, 6); camT = now; } }
      break;
    case CS_RETRY: if (now - camT > 1500) { camCl.stop(); csSt = CS_JOIN; camT = now - 6000; } break;
    default: {
      uint32_t t0 = millis();
      while (millis() - t0 < 14 && camCl.available()) {
        if (csSt == CS_BODY) {
          int want = camNeed - camPos; uint8_t tmp[256];
          if (camSkip) { int n = camCl.read(tmp, want > 256 ? 256 : want); if (n <= 0) break; camPos += n; }
          else { int n = camCl.read(camBuf + camPos, want); if (n <= 0) break; camPos += n; }
          if (camPos >= camNeed) { if (!camSkip) camFrameDone(); camNeed = 0; camSkip = false; csSt = CS_PART; camLn = 0; }
        } else {
          int c = camCl.read(); if (c < 0) break; camRx = now;
          if (c == '\r') continue;
          if (c != '\n') { if (camLn < (int)sizeof camLine - 1) camLine[camLn++] = (char)c; continue; }
          camLine[camLn] = 0; bool blank = (camLn == 0); camLn = 0;
          if (csSt == CS_HDR) { if (blank) csSt = CS_PART; }
          else if (csSt == CS_PART) {
            if (!strncasecmp(camLine, "Content-Length:", 15)) camNeed = atoi(camLine + 15);
            else if (blank && camNeed > 0) { camPos = 0; camSkip = camNeed > CAM_BUF; csSt = CS_BODY; }
          }
        }
      }
      if (!camCl.connected() && !camCl.available()) { csSt = CS_RETRY; camT = now; if (camLive) { camLive = false; logEv(2, "U3 CAMERA LOST"); camDirty = true; } }
      else if (now - camRx > 4000) { camCl.stop(); csSt = CS_RETRY; camT = now; if (camLive) { camLive = false; logEv(2, "U3 CAMERA LOST"); camDirty = true; } }
    }
  }
  if (!camLive && csSt != CS_JOIN && now - camT > 8000 && !camSim) camSimOn(true);
#endif
  if (camSim && now - camSimT >= 66) { camSimT = now; camSimScene(); }
  if (camDirty || now - camPanT > 1000) camPanel();
}
void camTouch(int x, int y, bool press) {
  if (!press) return;
  if (camGal) {
    if (inR(x, y, 8, 24 + 62, 64, 26)) { camGal = false; camStop(); enterPage(PG_CAM); return; }
    if (inR(x, y, 8, 24 + 92, 30, 28) && galN) { galIdx = (galIdx + galN - 1) % galN; camDirty = true; galShow(); camPanel(); }
    else if (inR(x, y, 42, 24 + 92, 30, 28) && galN) { galIdx = (galIdx + 1) % galN; camDirty = true; galShow(); camPanel(); }
    else if (inR(x, y, 8, 24 + 124, 64, 26) && galN) {
      char p[40]; snprintf(p, sizeof p, "/MAJIN/CAM/%c%04u.JPG", galKind[galIdx], galNum[galIdx]); SD.remove(p);
      galScan(); if (galIdx >= galN) galIdx = max(0, galN - 1); galShow(); camToastSet("DELETED"); camPanel();
    }
    return;
  }
  if (inR(x, y, 8, 24 + 62, 64, 30)) { if (camLive && sdOk && camLen) { camSave('S'); gLed(0, 1, 0, 120); } else camToastSet(!sdOk ? "NO SD CARD" : "NO LIVE FEED"); camPanel(); }
  else if (inR(x, y, 8, 24 + 96, 64, 24)) { if (!sdOk) { camToastSet("NO SD CARD"); camPanel(); return; } camStop(); camGal = true; camEnter(); camPanel(); }
}

// ===== THEMES page =====
void themeDraw() {
  tft.fillRect(0, 24, W, 174, C_BG);
  tx(tft, "THEMES", 8, 27, 4, C_TXT);
  box(tft, 196, 28, 116, 24, C_CARD2, C_LINE); tx(tft, "PREVIEW BOOT", 254, 36, 1, C_TXT, TC_DATUM);
  for (int i = 0; i < 5; i++) {
    int y = 56 + i * 28; const Theme& t = THEMES[i]; bool cur = (i == themeId);
    tft.fillRoundRect(8, y, 304, 26, 7, t.card); tft.drawRoundRect(8, y, 304, 26, 7, cur ? t.blue : t.line); if (cur) tft.drawRoundRect(9, y + 1, 302, 24, 6, t.blue);
    uint16_t sw[6] = {t.bg, t.card2, t.blue, t.green, t.orange, t.red};
    for (int k = 0; k < 6; k++) { tft.fillRoundRect(16 + k * 13, y + 8, 10, 10, 3, sw[k]); tft.drawRoundRect(16 + k * 13, y + 8, 10, 10, 3, t.line); }
    tx(tft, t.name, 100, y + 5, 2, t.txt); tx(tft, t.boot, 304, y + 9, 1, t.sec, TR_DATUM);
  }
}
void themeSet(int i) { applyTheme(i); kvSet("theme", i); kvFlush(true); logEv(0, "THEME CHANGED"); tft.fillScreen(C_BG); drawStatusBar(); drawDock(); themeDraw(); }
void themeTouch(int x, int y, bool press) {
  if (!press) return;
  if (inR(x, y, 196, 28, 116, 24)) { playBoot(); tft.fillScreen(C_BG); drawStatusBar(); drawDock(); themeDraw(); return; }
  for (int i = 0; i < 5; i++) if (inR(x, y, 8, 56 + i * 28, 304, 26)) { if (i != themeId) themeSet(i); return; }
}
void themeEnter() { themeDraw(); }

// ===== STORAGE page =====
uint32_t stArm = 0; int stArmK = 0; char stMsg[32] = ""; uint32_t stMsgT = 0;
void storeDraw() {
  tft.fillRect(0, 24, W, 174, C_BG);
  tx(tft, "STORAGE", 8, 27, 4, C_TXT);
  card(tft, 8, 58, 304, 56);
  tft.fillCircle(24, 76, 6, sdOk ? C_GREEN : C_ORANGE); tx(tft, sdOk ? "SD CARD READY" : "NO SD CARD", 38, 69, 2, sdOk ? C_TXT : C_ORANGE);
  char b[48];
  if (sdOk) {
    snprintf(b, sizeof b, "%.1f GB", SD.cardSize() / 1073741824.0); tx(tft, b, 304, 69, 2, C_SEC, TR_DATUM);
    snprintf(b, sizeof b, "LOGS %d   PHOTOS %d   SESSION %ld", sdCount("/MAJIN/LOG"), sdCount("/MAJIN/CAM"), kvGet("sess", 1)); tx(tft, b, 18, 92, 1, C_SEC);
    tx(tft, "SETTINGS + GAME DATA SAVE TO THE CARD", 18, 102, 1, C_TER);
  } else { tx(tft, "INSERT A FAT32 CARD, THEN REMOUNT", 18, 92, 1, C_SEC); tx(tft, "SETTINGS STILL SAVE TO FLASH", 18, 102, 1, C_TER); }
  if (stMsg[0]) tx(tft, stMsg, 160, 118, 2, C_YEL, TC_DATUM);
  const char* lb[6] = {"REMOUNT", "FREE SPACE", "PHOTOS", "CLEAR LOGS", "CLEAR PHOTOS", "SAVE NOW"};
  for (int i = 0; i < 6; i++) {
    int x = 8 + (i % 3) * 102, y = 138 + (i / 3) * 31; bool arm = (stArmK == i + 1 && millis() - stArm < 3000);
    box(tft, x, y, 98, 27, arm ? C_RED : (i == 3 || i == 4 ? C_DKRED : C_CARD2), (i == 3 || i == 4) ? C_RED : C_LINE);
    tx(tft, arm ? "SURE?" : lb[i], x + 49, y + 6, 2, arm ? C_BG : ((i == 3 || i == 4) ? C_RED : C_TXT), TC_DATUM);
  }
}
void storeMsg(const char* m) { strncpy(stMsg, m, 31); stMsg[31] = 0; stMsgT = millis(); }
void storeTouch(int x, int y, bool press) {
  if (!press || y < 138) return;
  int i = (x - 8) / 102 + ((y - 138) / 31) * 3; if (x < 8 || i < 0 || i > 5 || ((y - 138) % 31) > 27) return;
  if (i == 0) { sdUnmount(); sdMount(); storeMsg(sdOk ? "CARD MOUNTED" : "NO CARD FOUND"); }
  else if (i == 1) { if (!sdOk) storeMsg("NO CARD"); else { tft.fillRect(8, 116, 304, 20, C_BG); tx(tft, "COUNTING...", 160, 118, 2, C_SEC, TC_DATUM); uint64_t t = SD.totalBytes(), u = SD.usedBytes(); char m[32]; snprintf(m, sizeof m, "%.1f GB FREE", (t - u) / 1073741824.0); storeMsg(m); } }
  else if (i == 2) { if (!sdOk) storeMsg("NO CARD"); else { camGal = true; enterPage(PG_CAM); return; } }
  else if (i == 5) { kvFlush(true); sdLogFlush(); storeMsg("SAVED"); }
  else {                                                                   // clear logs / photos: tap twice
    if (stArmK == i + 1 && millis() - stArm < 3000) { int n = sdClear(i == 3 ? "/MAJIN/LOG" : "/MAJIN/CAM"); if (i == 3) { sdLogName[0] = 0; sdLogLines = 0; } char m[32]; snprintf(m, sizeof m, "DELETED %d FILES", n); storeMsg(m); stArmK = 0; }
    else { stArmK = i + 1; stArm = millis(); storeDraw(); return; }
  }
  storeDraw();
}
void storeEnter() { stArmK = 0; stMsg[0] = 0; storeDraw(); }
void storeTick() { if (stMsg[0] && millis() - stMsgT > 2500) { stMsg[0] = 0; storeDraw(); } if (stArmK && millis() - stArm > 3000) { stArmK = 0; storeDraw(); } }

// ===== Home.h : PSP-style cross-bar home, app registry, launcher =====
const App APPS[AP_N] = {
  {"UNITS", enUnits, formTouch, formTick}, {"OHM'S LAW", enOhm, formTouch, formTick}, {"DIVIDER", enDiv, formTouch, formTick}, {"RC FILTER", enRC, formTouch, formTick},
  {"AWG WIRE", enAwg, formTouch, formTick}, {"RESISTOR", rcEnter, rcTouch, noTick}, {"DENSITY ALT", enDA, formTouch, formTick}, {"WIND", enWind, formTouch, formTick},
  {"BASE CONV", baseEnter, baseTouch, noTick}, {"DECIBELS", enDB, formTouch, formTick}, {"TIMER", timerEnter, timerTouch, timerTick}, {"SCI CALC", scEnter, scTouch, noTick},
  {"PHONETIC", enNato, refTouch, noTick}, {"SQUAWK", enSqk, refTouch, noTick}, {"AWG TABLE", enAwgT, refTouch, noTick}, {"ATA CHAPTERS", enAta, refTouch, noTick}, {"CONSTANTS", enCon, refTouch, noTick}, {"ABOUT", enAbout, refTouch, noTick},
  {"THEMES", themeEnter, themeTouch, noTick}, {"STORAGE", storeEnter, storeTouch, storeTick},
  {"BANANA", enBanana, gamesTouch, gamesTick}, {"8-BALL", en8Ball, gamesTouch, gamesTick}, {"ROULETTE", enRoul, gamesTouch, gamesTick},
  {"BLACKJACK", enBJ, bjTouch, bjTick}, {"BACCARAT", enBC, bcTouch, bcTick}, {"SOLITAIRE", enSol, solTouch, solTick}, {"CUBE", enCube, cubeTouch, cubeTick}};
int appId = 0;

#define APP(x) (100 + (x))
const Item I_CTL[] = {{"UNDERCARRIAGE", "GEAR STATUS + CONTROL", PG_GEAR, "GR", 0}, {"LIVE DATA", "SCOPE, SERVOS, MATRIX", PG_LIVE, "LV", 0}, {"SELF-TEST", "POWER-UP WIGGLE TEST", PG_TEST, "ST", 0},
  {"CAMERA", "LIVE FEED + SNAPSHOTS", PG_CAM, "CM", 0}, {"EVENT LOG", "SAVED TO SD CARD", PG_LOG, "LG", 0}};
const Item I_TOOL[] = {{"SCIENTIFIC CALC", "TRIG, LOG, POWERS, ANS", APP(AP_SCI), "SCI", 0}, {"UNIT CONVERTER", "ALT, SPEED, PRESSURE, TORQUE", APP(AP_UNITS), "CV", 0}, {"OHM'S LAW", "ENTER ANY TWO OF V I R P", APP(AP_OHM), "OHM", 0}, {"VOLTAGE DIVIDER", "VOUT, CURRENT, POWER", APP(AP_DIV), "DIV", 0},
  {"RC FILTER", "TIME CONSTANT + CUTOFF", APP(AP_RC), "RC", 0}, {"AWG WIRE", "SIZE, DROP, POWER LOSS", APP(AP_AWG), "AWG", 0}, {"RESISTOR CODE", "4 / 5 BAND DECODER", APP(AP_RES), "RES", 0},
  {"DENSITY ALTITUDE", "PRESSURE + ISA DEVIATION", APP(AP_DENS), "DA", 0}, {"WIND COMPONENTS", "HEAD / CROSSWIND", APP(AP_WIND), "WND", 0}, {"BASE CONVERTER", "DEC HEX OCT BIN", APP(AP_BASE), "HEX", 0},
  {"DECIBELS", "RATIO, DB, DBM", APP(AP_DB), "DB", 0}, {"TIMER", "STOPWATCH + COUNTDOWN", APP(AP_TIMER), "TMR", 0}};
const Item I_REF[] = {{"PHONETIC ALPHABET", "ICAO SPELLING", APP(AP_NATO), "ABC", 0}, {"SQUAWK CODES", "7500 / 7600 / 7700", APP(AP_SQK), "SQK", 0}, {"AWG TABLE", "DIAMETER, OHMS, AMPS", APP(AP_AWGT), "AWG", 0},
  {"ATA CHAPTERS", "ATA 100 SYSTEM NUMBERS", APP(AP_ATA), "ATA", 0}, {"CONSTANTS", "ISA + CONVERSIONS", APP(AP_CONST), "ISA", 0}};
const Item I_GAME[] = {{"BANANA", "TAP FOR FRUIT", APP(AP_BAN), "", 1}, {"MAGIC 8-BALL", "ASK ANYTHING", APP(AP_8B), "", 2}, {"ROULETTE", "BET THE BANK", APP(AP_ROUL), "", 3},
  {"BLACKJACK", "BEAT THE DEALER", APP(AP_BJ), "", 4}, {"BACCARAT", "PUNTO BANCO", APP(AP_BAC), "", 5},
  {"SOLITAIRE", "KLONDIKE, DRAW ONE", APP(AP_SOL), "", 7}, {"RUBIK'S CUBE", "SCRAMBLES + SOLVES ITSELF", APP(AP_CUBE), "", 8}};
const Item I_SYS[] = {{"SETUP", "BRIGHTNESS, TRIM, DEMO", PG_SET, "SET", 0}, {"STORAGE", "SD CARD, LOGS, PHOTOS", APP(AP_STORE), "SD", 0}, {"CALIBRATE TOUCH", "3-POINT TOUCH SETUP", 200, "CAL", 0}, {"DISPLAY COLOUR", "INVERT / SWAP RED + BLUE", 201, "CLR", 0},
  {"REPLAY INTRO", "BOOT ANIMATION", 202, "BOOT", 0}, {"ABOUT", "BUILD INFO", APP(AP_ABOUT), "i", 0}};
const Item* CATI[5] = {I_CTL, I_TOOL, I_REF, I_GAME, I_SYS};
const int CATN[5] = {5, 12, 5, 7, 6};
const char* CATNAME[5] = {"CONTROLLER", "TOOLS", "REFERENCE", "GAMES", "SYSTEM"};

static bool hArmed = false;
int hCat = 0, hSel[5] = {0, 0, 0, 0, 0}; float hCatPos = 0, hItemPos = 0, hFade = 1;
const int XMB_ICY = 66, XMB_SELY = 132, XMB_ROW = 30;
inline uint16_t dimc(uint16_t c, int a) { return mix(C_BG, c, a); }

void catIcon(TFT_eSPI& g, int cat, int cx, int cy, float s, uint16_t c) {
  auto R = [&](float x, float y, float w, float h) { g.fillRect(cx + (int)(x * s), cy + (int)(y * s), max(1, (int)(w * s + 0.5f)), max(1, (int)(h * s + 0.5f)), c); };
  if (cat == 0) { R(-7, -11, 15, 3); R(-1, -8, 3, 11); g.drawCircle(cx, cy + (int)(7 * s), (int)(6 * s), c); g.drawCircle(cx, cy + (int)(7 * s), max(1, (int)(5 * s)), c); R(-9, 3, 4, 2); R(6, 3, 4, 2); }
  else if (cat == 1) { g.drawRoundRect(cx - (int)(9 * s), cy - (int)(11 * s), (int)(18 * s), (int)(22 * s), 3, c); R(-6, -8, 12, 5); for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) R(-6 + i * 5, -0.5f + j * 4.5f, 2.5f, 2.5f); }
  else if (cat == 2) { R(-10, -8, 9, 16); R(1, -8, 9, 16); g.drawLine(cx, cy - (int)(8 * s), cx, cy + (int)(8 * s), C_BG); for (int i = 0; i < 3; i++) { g.drawFastHLine(cx - (int)(8 * s), cy + (int)((-4 + i * 4) * s), (int)(5 * s), C_BG); g.drawFastHLine(cx + (int)(3 * s), cy + (int)((-4 + i * 4) * s), (int)(5 * s), C_BG); } }
  else if (cat == 3) { g.drawRoundRect(cx - (int)(12 * s), cy - (int)(7 * s), (int)(24 * s), (int)(15 * s), (int)(6 * s), c); R(-8, -1, 7, 2); R(-5.5f, -4, 2, 8); g.fillCircle(cx + (int)(5 * s), cy, max(1, (int)(1.6f * s)), c); g.fillCircle(cx + (int)(8 * s), cy - (int)(2.5f * s), max(1, (int)(1.6f * s)), c); }
  else { R(-10, -6, 20, 2); R(-10, 4, 20, 2); g.fillCircle(cx - (int)(3 * s), cy - (int)(5 * s), max(2, (int)(3.5f * s)), c); g.fillCircle(cx + (int)(4 * s), cy + (int)(5 * s), max(2, (int)(3.5f * s)), c); }
}
// 24x24 app tile
void itemTile(TFT_eSPI& g, int cx, int cy, const Item& it, bool sel, uint16_t acc, int a) {
  uint16_t bg = sel ? acc : dimc(C_CARD2, a), fg = sel ? C_BG : dimc(acc, a);
  g.fillRoundRect(cx - 12, cy - 12, 24, 24, 6, bg); if (!sel) g.drawRoundRect(cx - 12, cy - 12, 24, 24, 6, dimc(acc, a * 2 / 3));
  switch (it.gl) {
    case 0: tx(g, it.tag, cx, cy - 4, 1, fg, TC_DATUM); break;
    case 1: drawBanana(g, cx, cy + 2, 0, 0.42f); break;
    case 2: g.fillCircle(cx, cy, 9, RGB(8, 8, 12)); g.fillCircle(cx, cy, 4, C_TXT); tx(g, "8", cx, cy - 3, 1, C_BG, TC_DATUM); break;
    case 3: g.fillCircle(cx, cy, 10, RGB(200, 28, 36)); g.fillCircle(cx, cy, 6, RGB(24, 24, 28)); g.fillCircle(cx, cy, 2, RGB(214, 180, 90)); g.fillCircle(cx + 6, cy - 6, 1, C_TXT); break;
    case 4: suitGlyph(g, cx, cy, 8, 0, sel ? C_BG : C_TXT); break;
    case 5: suitGlyph(g, cx, cy, 8, 2, sel ? C_BG : C_RED); break;
    case 6: suitGlyph(g, cx, cy, 8, 1, sel ? C_BG : C_RED); break;
    case 7: suitGlyph(g, cx, cy, 8, 3, sel ? C_BG : C_TXT); break;
    case 8: { g.fillTriangle(cx, cy - 10, cx - 9, cy - 5, cx, cy, RGB(250, 250, 250)); g.fillTriangle(cx, cy - 10, cx + 9, cy - 5, cx, cy, RGB(250, 250, 250));
      g.fillTriangle(cx - 9, cy - 5, cx, cy, cx, cy + 10, C_RED); g.fillTriangle(cx - 9, cy - 5, cx - 9, cy + 5, cx, cy + 10, C_RED); g.fillTriangle(cx + 9, cy - 5, cx, cy, cx, cy + 10, C_GREEN); g.fillTriangle(cx + 9, cy - 5, cx + 9, cy + 5, cx, cy + 10, C_GREEN);
      g.drawLine(cx, cy, cx, cy + 10, C_BG); g.drawLine(cx - 9, cy - 5, cx, cy, C_BG); g.drawLine(cx + 9, cy - 5, cx, cy, C_BG); break; }
  }
}
void xmbRender(TFT_eSprite& g, int oy) {
  float t = millis() * 0.001f; uint16_t acc = CATCOL[hCat];
  for (int y = 0; y < 108; y++) g.drawFastHLine(0, y, 320, mix(C_BG, acc, 6 + ((y + oy - 24) * 20) / 216));
  for (int r = 0; r < 3; r++) {
    float base = 150 + r * 26, amp = 11 + r * 3, fr = 0.020f + r * 0.006f, sp = 0.5f + r * 0.28f, ph = r * 1.9f; int th = 20 + r * 6;
    for (int x = 0; x < 320; x += 2) {
      float y0 = base + amp * sinf(x * fr + t * sp + ph) + 6 * sinf(x * fr * 2.3f - t * sp * 0.7f); int ly = (int)y0 - oy;
      if (ly + th < 0 || ly > 108) continue;
      g.fillRect(x, ly, 2, th, mix(C_BG, acc, 22 + r * 8)); g.drawFastVLine(x, ly, 1, mix(C_BG, acc, 80 + r * 20)); g.drawFastVLine(x + 1, ly, 1, mix(C_BG, acc, 80 + r * 20));
    }
  }
  // header
  tx(g, CATNAME[hCat], 10, 27 - oy, 2, acc); char cn[12]; snprintf(cn, sizeof cn, "%d / %d", hSel[hCat] + 1, CATN[hCat]); tx(g, cn, 312, 31 - oy, 1, C_SEC, TR_DATUM);
  // category row
  for (int k = 0; k < 5; k++) {
    float d = k - hCatPos; float ad = fabsf(d); float close = max(0.f, 1.f - ad); int x = 64 + (int)(d * 62);
    if (x < -20 || x > 340) continue; float s = 0.95f + 0.6f * close; uint16_t col = mix(C_TER, C_TXT, (int)(close * 255)); if (k == hCat && close > 0.5f) col = CATCOL[k];
    if (close > 0.3f) { g.drawCircle(x, XMB_ICY - oy, (int)(21 + 3 * close), dimc(CATCOL[k], (int)(90 * close))); g.drawCircle(x, XMB_ICY - oy, (int)(22 + 3 * close), dimc(CATCOL[k], (int)(45 * close))); }
    catIcon(g, k, x, XMB_ICY - oy, s, col);
  }
  // items
  for (int k = -1; k <= 5; k++) {
    int idx = (int)floorf(hItemPos) + k; if (idx < 0 || idx >= CATN[hCat]) continue; float off = idx - hItemPos;
    int yc = XMB_SELY + (int)(off * XMB_ROW); if (off < 0) yc -= (int)(off * XMB_ROW * 0.25f) * 0; if (yc < 108 || yc > 232) continue;
    float ad = fabsf(off); int a = (int)(255 * hFade * max(0.f, 1.f - ad * 0.17f)); if (a <= 4) continue; bool sel = ad < 0.5f;
    const Item& it = CATI[hCat][idx];
    if (sel) { g.fillRoundRect(16, yc - 15 - oy, 288, 30, 6, mix(C_BG, acc, 46)); g.drawRoundRect(16, yc - 15 - oy, 288, 30, 6, dimc(acc, 150)); g.fillRect(16, yc - 11 - oy, 3, 22, acc); }
    itemTile(g, 38, yc - oy, it, sel, acc, a);
    if (sel) { tx(g, it.name, 62, yc - 12 - oy, 2, C_TXT); tx(g, it.sub, 62, yc + 5 - oy, 1, mix(C_BG, acc, 230)); }
    else tx(g, it.name, 62, yc - 7 - oy, 2, dimc(C_SEC, a));
  }
}
void homeFrame() {
  if (!haveA) return;
  xmbRender(sprA, 24); sprA.pushSprite(0, 24); xmbRender(sprA, 132); sprA.pushSprite(0, 132);
}
void enterHome() {
  hArmed = false; page = PG_HOME; setSub = 0; freeSprites(); haveA = sprA.createSprite(320, 108) != nullptr; hCatPos = hCat; hItemPos = hSel[hCat]; hFade = 1;
  tft.fillRect(0, 24, W, H - 24, C_BG); homeFrame();
}
void goHome() { enterPage(PG_HOME); }
void homeSetCat(int c) { c = constrain(c, 0, 4); if (c == hCat) return; hCat = c; hItemPos = hSel[c]; hFade = 0; }
void homeSetItem(int i) { hSel[hCat] = constrain(i, 0, CATN[hCat] - 1); }

void drawDock() {
  tft.fillRect(0, TAB_Y, W, H - TAB_Y, C_BAR); tft.drawFastHLine(0, TAB_Y, W, C_LINE);
  tft.fillRoundRect(8, TAB_Y + 6, 92, 30, 8, C_BLUE);
  tft.fillTriangle(24, TAB_Y + 18, 36, TAB_Y + 9, 48, TAB_Y + 18, C_BG); tft.fillRect(28, TAB_Y + 18, 16, 10, C_BG); tft.fillRect(34, TAB_Y + 22, 5, 6, C_BLUE);
  tx(tft, "HOME", 58, TAB_Y + 14, 2, C_BG);
  tx(tft, APPS[appId].name, 112, TAB_Y + 14, 2, C_TXT);
}
void enterApp(int id) {
  page = PG_APP; appId = id; setSub = 0; freeSprites(); tft.fillRect(0, 24, W, 174, C_BG); drawDock(); APPS[id].enter();
}
void launch(const Item& it) {
  int a = it.act;
  if (a < 100) { enterPage(a); return; }
  if (a < 200) { enterApp(a - 100); return; }
  uint16_t qa, qb; while (touchRead(qa, qb)) delay(10);
  if (a == 200) calibrateUI(); else if (a == 201) colorFixUI(); else if (a == 202) { playBoot(); }
  tft.fillScreen(C_BG); drawStatusBar(); enterHome();
}
static int hX0, hY0, hLX, hLY; static bool hMoved = false;
void homeTap(int x, int y) {
  if (y >= 38 && y < 96) { for (int k = 0; k < 5; k++) { int cx = 64 + (int)((k - hCatPos) * 62); if (abs(x - cx) < 31) { homeSetCat(k); return; } } }
  for (int k = -1; k <= 4; k++) { int idx = hSel[hCat] + k; if (idx < 0 || idx >= CATN[hCat]) continue; int yc = XMB_SELY + k * XMB_ROW; if (yc < 108 || yc > 232) continue;
    if (abs(y - yc) < XMB_ROW / 2) { if (k == 0) launch(CATI[hCat][idx]); else homeSetItem(idx); return; } }
}
void homeTouch(int x, int y, bool press) {
  if (press) { hX0 = hLX = x; hY0 = hLY = y; hMoved = false; hArmed = true; }
  if (!hArmed) return;
  if (abs(x - hX0) > 12 || abs(y - hY0) > 12) hMoved = true;
  int dx = x - hLX, dy = y - hLY;
  if (abs(dx) >= 34 && abs(dx) >= abs(dy)) { homeSetCat(hCat + (dx < 0 ? 1 : -1)); hLX = x; hLY = y; }
  else if (abs(dy) >= 24 && abs(dy) > abs(dx)) { homeSetItem(hSel[hCat] + (dy < 0 ? 1 : -1)); hLX = x; hLY = y; }
}
void homeRelease() { bool a = hArmed; hArmed = false; if (a && !hMoved) homeTap(hX0, hY0); }
void homeTick() {
  static uint32_t last = 0; uint32_t now = millis(); if (now - last < 40) return; last = now;
  hCatPos += (hCat - hCatPos) * 0.42f; if (fabsf(hCat - hCatPos) < 0.01f) hCatPos = hCat;
  hItemPos += (hSel[hCat] - hItemPos) * 0.42f; if (fabsf(hSel[hCat] - hItemPos) < 0.01f) hItemPos = hSel[hCat];
  if (hFade < 1) hFade = min(1.f, hFade + 0.12f);
  homeFrame();
}

// ----- navigation -----
void enterPage(int p) {
  if (page == PG_CAM && p != PG_CAM) camStop();
  if (p == PG_HOME) { enterHome(); return; }
  page = p; if (p != PG_SET) setSub = 0; allocFor(p);
  tft.fillRect(0, 24, W, 174, C_BG); drawTabBar();
  if (p == PG_TEST) drawTestPage(); else if (p == PG_LOG) drawLogPage(); else if (p == PG_SET) drawSettings(); else if (p == PG_CAM) camEnter();
}
void fullRedraw() { tft.fillScreen(C_BG); drawStatusBar(); enterPage(page); }

void pageTouch(int x, int y, bool press) {
  if (page == PG_GEAR) {
    if (press && x >= 164 && x < 312 && y >= 112 && y < 152) { if (M.state == GS_UP) requestGear(true); else if (M.state == GS_DOWN || M.state == GS_UNSAFE) requestGear(false); }
    if (press && x >= 164 && x < 234 && y >= 160 && y < 194) { if (demo) { M.fault = !M.fault; logEv(M.fault ? 2 : 0, M.fault ? "FAULT INJECT ON" : "FAULT INJECT OFF"); } else if (M.linkOk) radioFaultToggle(); }
  } else if (page == PG_TEST) {
    if (press && x >= 214 && x < 312 && y >= 30 && y < 58 && !testRun) { testRun = true; testDone = false; testStep = 0; testT = millis(); memset(testRes, 0, sizeof testRes); logEv(0, "SELF-TEST STARTED"); drawTestPage(); }
  } else if (page == PG_LOG) {
    static int ly = 0; if (press) ly = y;
    int dy = y - ly;
    if (abs(dy) >= 14) { logScroll = constrain(logScroll + (dy < 0 ? 1 : -1), 0, max(0, evN - 6)); ly = y; drawLogPage(); }
  } else if (page == PG_CAM) {
    camTouch(x, y, press);
  } else if (page == PG_HOME) {
    homeTouch(x, y, press);
  } else if (page == PG_APP) {
    if (y < TAB_Y) APPS[appId].touch(x, y, press);
  } else if (page == PG_SET) {
    if (setSub == 1) {
      if (press && x >= 236 && y >= 30 && y < 56) { setSub = 0; drawSettings(); return; }
      if (press) for (int i = 0; i < 3; i++) { int yy = 64 + i * 43 + 6;
        if (y >= yy && y < yy + 30) { if (x >= 190 && x < 220) trim[i] = max(-15, trim[i] - 1); else if (x >= 266 && x < 296) trim[i] = min(15, trim[i] + 1); else continue; drawTrim(); } }
      return;
    }
    if (y >= 28 && y < 61 && x >= 140 && x < 312) { blLevel = constrain((int)map(x, 156, 288, 10, 255), 10, 255); ledcWrite(PIN_BL, blLevel); drawSlider(); }
    if (press && y >= 61 && y < 127) { if (y < 94) { demo = !demo; modelReset(); logEv(1, demo ? "SIMULATING U1" : "LIVE U1 LINK"); drawStatusBar(); } else { soundOn = !soundOn; if (soundOn) SND(SND_TEST); } drawSettings(); }
    if (press && y >= 127 && y < 160) { setSub = 1; drawSettings(); }
    if (press && y >= 160 && y < 194) { calibrateUI(); fullRedraw(); }
  }
}


// ---------- saved data: settings + game banks + stats (SD card, or flash when there is no card) ----------
const PV PVS[] = {{"theme", &themeId, 1}, {"bjbank", &bjBank, 2}, {"bcbank", &bcBank, 2}, {"rlbank", &bank, 2}, {"bl", &blLevel, 1}, {"snd", &soundOn, 0}, {"demo", &demo, 0},
  {"trm0", &trim[0], 1}, {"trm1", &trim[1], 1}, {"trm2", &trim[2], 1}, {"deg", &scDeg, 0}, {"solw", &solWins, 1}, {"solp", &solPlays, 1}, {"cubes", &cubeSolves, 1}};
const int PVN = sizeof PVS / sizeof PVS[0];
long pvGet(const PV& e) { return e.t == 0 ? *(bool*)e.p : (e.t == 1 ? *(int*)e.p : *(long*)e.p); }
void pvSet(const PV& e, long v) { if (e.t == 0) *(bool*)e.p = v != 0; else if (e.t == 1) *(int*)e.p = (int)v; else *(long*)e.p = v; }
void persistLoad() {
  for (int i = 0; i < PVN; i++) pvSet(PVS[i], kvGet(PVS[i].k, pvGet(PVS[i])));
  blLevel = constrain(blLevel, 10, 255); for (int i = 0; i < 3; i++) trim[i] = constrain(trim[i], -15, 15);
  if (bjBank < 10) bjBank = 1000; if (bcBank < 20) bcBank = 1000; if (bank < 10) bank = 1000;
  applyTheme(themeId); ledcWrite(PIN_BL, blLevel);
}
void persistSync() {
  static uint32_t t = 0; if (millis() - t < 700) return; t = millis();
  for (int i = 0; i < PVN; i++) kvSet(PVS[i].k, pvGet(PVS[i]));
}

void setup() {
  Serial.begin(115200); delay(200);
  pinMode(LED_R, OUTPUT); pinMode(LED_G, OUTPUT); pinMode(LED_B, OUTPUT); digitalWrite(LED_R, HIGH); digitalWrite(LED_G, HIGH); digitalWrite(LED_B, HIGH);
  pinMode(T_CS, OUTPUT); digitalWrite(T_CS, HIGH); pinMode(T_CLK, OUTPUT); pinMode(T_DIN, OUTPUT); pinMode(T_DOUT, INPUT); pinMode(T_IRQ, INPUT);
  applyTheme(0);
  tft.init(); tft.setRotation(1); W = tft.width(); H = tft.height(); colorLoad();
  ledcAttach(PIN_BL, 5000, 8); ledcWrite(PIN_BL, 255);
  sdMount(); kvLoad(); kvSet("sess", kvGet("sess", 0) + 1); persistLoad();
  demo = false; modelReset(); sndInit(); radioInit();                               // always start on the real link     // card + saved settings first, so the boot uses your theme
  playBoot();
  calibrateUI();
  bootMenu();
  colorFixUI();
  logEv(1, "BOOT COMPLETE"); logEv(sdOk ? 1 : 2, sdOk ? "SD CARD MOUNTED" : "NO SD CARD"); logEv(radioOk ? 1 : 3, radioOk ? "RADIO READY CH6" : "RADIO INIT FAILED");
  randomSeed((uint32_t)micros() ^ ((uint32_t)analogRead(34) << 12) ^ millis());
  tft.fillScreen(C_BG); drawStatusBar(); enterPage(PG_HOME); SND(SND_READY);
}

void loop() {
  static bool wasDown = false; static uint32_t lastSb = 0, lastA = 0, lastB = 0, lastC = 0;
  int x = 0, y = 0; bool down = getTouch(x, y); bool press = down && !wasDown; uint32_t now = millis();
  if (press && y >= TAB_Y && page != PG_HOME) {
    if (page == PG_APP) { if (x < 104) goHome(); }
    else { int p = min(x * NT / W, NT - 1); if (p != page || (p == PG_SET && setSub)) { setSub = 0; enterPage(p); } }
  }
  else if (press && y < 24 && x >= 228 && demo) { M.linkOk = !M.linkOk; logEv(M.linkOk ? 1 : 3, M.linkOk ? "U1 LINK RESTORED" : "U1 LINK LOST"); drawStatusBar(); }
  else if (down) pageTouch(x, y, press);
  if (!down && wasDown && page == PG_HOME) homeRelease();
  wasDown = down;

  if (demo) { simUpdate(); demoTick(); } else radioUpdate();
  soundWatch(); sndTick();
  if (now - lastSb > 1000) { lastSb = now; drawStatusBar(); }
  if (page == PG_GEAR && haveA && haveB) {
    if (now - lastA >= (M.state == GS_MOVE ? 33u : 100u)) { lastA = now; drawGearCard(); }
    if (now - lastB >= 100) { lastB = now; drawGearPanel(); }
  } else if (page == PG_LIVE && haveA && haveB && haveC) {
    if (now - lastA >= 60) { lastA = now; drawScope(); }
    if (now - lastB >= 120) { lastB = now; drawServoTiles(); }
    if (now - lastC >= 150) { lastC = now; drawMatrix(); }
  } else if (page == PG_TEST) testTick();
  else if (page == PG_CAM) {
    camTick();
  } else if (page == PG_HOME) homeTick();
  else if (page == PG_APP) APPS[appId].tick();
  else if (page == PG_LOG && evDirty) { drawLogPage(); }
  gLedTick(); kvFlush(false); sdLogFlush(); persistSync();
  evDirty = false;
  delay(5);
}
