// =====================================================================
// M.A.J.I.N CB  -  U1 HUB  -  firmware v7 FINAL      (ESP32-WROOM-32 DevKit V1, 30-pin)
//
// Board in Arduino IDE : "ESP32 Dev Module"      (core esp32 3.x; also builds on 2.0.x)
// Libraries            : ESP32Servo (by Kevin Harrington / John K. Bennett)  - nothing else to install
//
// What U1 does
//   * Owns the gear: lever (GPIO4) + microswitches (GPIO5 / GPIO14) + 3 servos + 6 lamps.
//   * Talks to U2 (touch screen) over ESP-NOW on WiFi channel 6:
//       U1 -> U2 : state packet 10x per second (25x per second while the gear moves)
//       U2 -> U1 : requests (gear up/down), servo trim, remote fault, ping
//     U1 checks every request (power switch ON, gear not moving) and may refuse it.
//     The physical lever always wins: its next movement overrides a screen request.
//   * Hosts the WiFi network "MAJIN-CB-Gear" with a read-only phone dashboard at http://192.168.4.1/
//   * U3 (camera) is separate: it makes its own WiFi "MAJIN-CAM"; U2 joins it to show video.
//     U1 does not talk to U3.
//
// Wiring (see wiring diagram v8):
//   J1 3-pin : 1 GPIO16 power switch S3 | 2 GPIO21 fault switch F | 3 GPIO4 gear lever S   (switch to GND = active)
//   J2 7-pin : 1 common GND | 2 GPIO18 nose | 3 GPIO25 left | 4 GPIO22 right | 5 GPIO32 red | 6 GPIO27 yellow | 7 GPIO26 blue
//   J3 7-pin : 1 5V (servos) | 2 GND | 3 GPIO5 sensor A (left) | 4 GPIO14 sensor B (right) | 5 GPIO13 M1 | 6 GPIO19 M2 | 7 GPIO23 M3 (nose)
//
// FIRST RUN: open Serial Monitor at 115200. You will see a line every second with the full state.
// UNTESTED on hardware.  Tunables are all in the block just below.
// =====================================================================
#include <WiFi.h>
#include <WebServer.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <ESP32Servo.h>

// ----------------------------- tunables --------------------------------
#define USE_POWER_SWITCH 1        // 1 = S3 (GPIO16) is a real power/standby switch. 0 = ignore S3 (always ON)
#define LEVER_DOWN_WHEN_CLOSED 1  // 1 = lever switch CLOSED (to GND) means gear DOWN.  If your lever works backwards, set 0.
#define ALLOW_SCREEN_COMMANDS  1  // 1 = the touch screen (U2) may also request gear UP/DOWN.  0 = the lever is the only control.
#define RUN_BIT          1        // 1 = lamp chase + servo sweep at power-up
const char* AP_SSID = "MAJIN-CB-Gear";
const char* AP_PASS = "********";            // 8+ characters
const int   RADIO_CH = 6;                      // U2 and U3 are on channel 6 too: do not change one without the others

// Servo angles (what the servo is told) at gear UP and gear DOWN.  index 0 nose, 1 left, 2 right.
// Nose: 180 -> 90 (unchanged, works).  Left and right now turn the OTHER way: UP rests at 90 (servo centre), DOWN is 0 (left) / 180 (right).
// Re-seat each main-gear horn with the servo powered at gear UP (the servo is then at its centre, 90).
// To flip a servo's direction just swap its two numbers in a row.
const int SERVO_UP_DEG[3] = { 180, 90, 90 };
const int SERVO_DN_DEG[3] = {  90,  0, 180 };
const int  LOGICAL_UP = 0, LOGICAL_DOWN = 90;      // degrees of travel
const int  STEP_MS = 5;                            // 5 ms per degree = 0.45 s travel (was 10 ms = 0.9 s)
const int  SETTLE_MS = 500;                        // yellow keeps flashing this long after the servos arrive
const int  YELLOW_FLASH_MS = 150, RED_FLASH_MS = 75;

// ------------------------------- pins ----------------------------------
const int P_LEVER = 4, P_SENS_L = 5, P_SENS_R = 14, P_FAULT = 21, P_POWER = 16;
const int P_SERVO[3] = { 23, 13, 19 };             // 0 nose M3, 1 left M1, 2 right M2
// NOTE: blue and red are swapped on purpose (your controller has them crossed): blue lamp = GPIO32, red lamp = GPIO26.  Swap the two numbers back if you rewire.
const int P_BLUE = 32, P_YELLOW = 27, P_GREEN_L = 25, P_GREEN_R = 22, P_GREEN_N = 18, P_RED = 26;
const int LAMP_PINS[6] = { P_BLUE, P_YELLOW, P_GREEN_L, P_GREEN_R, P_GREEN_N, P_RED };

// ------------------------- radio packets (same in U2) ---------------------
#define MJ_MAGIC 0x4D4A
#define MJ_VER   1
enum { GS_UP, GS_MOVE, GS_DOWN, GS_UNSAFE, GS_NOLINK, GS_STBY };
struct __attribute__((packed)) MjState {      // U1 -> U2
  uint16_t magic; uint8_t type; uint8_t ver;  // type 1
  uint32_t seq;
  uint8_t  state;                             // GS_*
  uint8_t  flags;                             // b0 cmdDown  b1 leftSensor  b2 rightSensor  b3 fault  b4 leverDown  b5 power  b6 remoteFault  b7 lastRequestRefused
  uint8_t  pos[3];                            // 0..100 %   nose, left, right
  uint8_t  ackSeq;                            // last request number U1 has seen
  uint16_t echo;                              // U2's ping value, returned
  uint16_t cycles;
  uint8_t  crc;
};
struct __attribute__((packed)) MjCmd {        // U2 -> U1
  uint16_t magic; uint8_t type; uint8_t ver;  // type 2
  uint8_t  cmd;                               // 0 none, 1 gear DOWN, 2 gear UP
  uint8_t  cmdSeq;                            // changes with every new request
  uint8_t  remoteFault;                       // 1 = fault injected from the screen
  int8_t   trim[3];                           // degrees: nose, left, right
  uint16_t ping;
  uint8_t  crc;
};
struct Deb { uint8_t pin; bool st; bool raw; uint32_t t; };   // (types must come before the first function: Arduino auto-prototypes)
uint8_t mjCrc(const uint8_t* d, int n) { uint8_t c = 0x5A; for (int i = 0; i < n; i++) c = (uint8_t)(((c << 1) | (c >> 7)) ^ d[i]); return c; }

// ------------------------------- state ---------------------------------
Deb dLever, dSensL, dSensR, dFault, dPower;
void debInit(Deb& d, uint8_t pin) { d.pin = pin; pinMode(pin, INPUT_PULLUP); delay(10); d.raw = d.st = (digitalRead(pin) == LOW); d.t = millis(); }
bool debUpdate(Deb& d, uint32_t now) {        // true when the stable value changed
  bool r = (digitalRead(d.pin) == LOW);
  if (r != d.raw) { d.raw = r; d.t = now; }
  if (d.st != d.raw && now - d.t >= 25) { d.st = d.raw; return true; }
  return false;
}

Servo servo[3];
int  lp = 0;                       // logical servo position 0..90
bool cmdDown = false;              // what the gear has been told to do
bool settling = false; uint32_t settleT = 0, stepT = 0;
bool leverEdge = false;            // lever moved since last time we looked
bool powerOn = true;
int8_t trim[3] = { 0, 0, 0 };
bool remoteFault = false;
uint8_t lastCmdSeq = 0; bool lastRefused = false;
uint16_t lastPing = 0, cycles = 0;
uint32_t txSeq = 0;
bool lampOn[6] = { false, false, false, false, false, false };
uint8_t prevState = GS_UP;

volatile bool cmdNew = false; MjCmd cmdBuf; volatile uint32_t lastU2 = 0;
portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static const uint8_t BCAST[6] = { 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF };
bool nowOk = false;
WebServer server(80);

// ----------------------------- helpers ---------------------------------
bool faultActive()  { return dFault.st || remoteFault; }
bool sensLeftOk()   { return dSensL.st; }
bool sensRightOk()  { return dSensR.st && !faultActive(); }
bool leverDown()    { return LEVER_DOWN_WHEN_CLOSED ? dLever.st : !dLever.st; }
int  targetLP()     { return cmdDown ? LOGICAL_DOWN : LOGICAL_UP; }
bool u2Alive()      { return lastU2 != 0 && millis() - lastU2 < 2000; }

void writeServos() {
  for (int i = 0; i < 3; i++) {
    int L = constrain(lp + trim[i], 0, 180);                       // logical travel 0 (UP) .. 90 (DOWN); trim pushes toward DOWN
    int a = SERVO_UP_DEG[i] + (SERVO_DN_DEG[i] - SERVO_UP_DEG[i]) * L / 90;
    servo[i].write(constrain(a, 0, 180));
  }
}
void setLamps(bool blue, bool yellow, bool gl, bool gr, bool gn, bool red) {
  bool v[6] = { blue, yellow, gl, gr, gn, red };
  for (int i = 0; i < 6; i++) { lampOn[i] = v[i]; digitalWrite(LAMP_PINS[i], v[i] ? HIGH : LOW); }
}
uint8_t gearState() {
  if (!powerOn) return GS_STBY;
  if (lp != targetLP() || settling) return GS_MOVE;
  if (cmdDown) return (sensLeftOk() && sensRightOk()) ? GS_DOWN : GS_UNSAFE;
  return GS_UP;
}
const char* stName(uint8_t s) {
  switch (s) { case GS_UP: return "UP"; case GS_MOVE: return "MOVING"; case GS_DOWN: return "DOWN+LOCKED";
               case GS_UNSAFE: return "UNSAFE"; case GS_STBY: return "STANDBY"; default: return "?"; }
}

// ------------------------------- radio ---------------------------------
#if ESP_ARDUINO_VERSION_MAJOR >= 3
void onRecv(const esp_now_recv_info_t* info, const uint8_t* d, int len) {
#else
void onRecv(const uint8_t* mac, const uint8_t* d, int len) {
#endif
  if (len != (int)sizeof(MjCmd)) return;
  MjCmd c; memcpy(&c, d, sizeof c);
  if (c.magic != MJ_MAGIC || c.type != 2 || c.ver != MJ_VER) return;
  if (c.crc != mjCrc((const uint8_t*)&c, sizeof c - 1)) return;
  portENTER_CRITICAL(&mux); cmdBuf = c; cmdNew = true; lastU2 = millis(); portEXIT_CRITICAL(&mux);
}

void radioInit() {
  WiFi.mode(WIFI_AP_STA);
  WiFi.setSleep(false);
  bool ap = WiFi.softAP(AP_SSID, AP_PASS, RADIO_CH, 0, 4);
  esp_wifi_set_channel(RADIO_CH, WIFI_SECOND_CHAN_NONE);
  Serial.printf("AP \"%s\" ch %d: %s   IP %s\n", AP_SSID, RADIO_CH, ap ? "OK" : "FAILED", WiFi.softAPIP().toString().c_str());
  Serial.print("U1 MAC (AP): "); Serial.println(WiFi.softAPmacAddress());
  if (esp_now_init() != ESP_OK) { Serial.println("ESP-NOW init FAILED"); nowOk = false; return; }
  esp_now_register_recv_cb(onRecv);
  esp_now_peer_info_t p = {};
  memcpy(p.peer_addr, BCAST, 6); p.channel = 0; p.encrypt = false; p.ifidx = WIFI_IF_AP;
  if (esp_now_add_peer(&p) != ESP_OK) { Serial.println("ESP-NOW add_peer FAILED"); nowOk = false; return; }
  nowOk = true; Serial.println("ESP-NOW ready (broadcast, channel 6)");
}

void sendState(uint32_t now) {
  static uint32_t lastTx = 0, lastSig = 0xFFFFFFFF;
  if (!nowOk) return;
  uint8_t st = gearState();
  uint8_t fl = (cmdDown ? 1 : 0) | (sensLeftOk() ? 2 : 0) | (sensRightOk() ? 4 : 0) | (faultActive() ? 8 : 0) |
               (leverDown() ? 16 : 0) | (powerOn ? 32 : 0) | (remoteFault ? 64 : 0) | (lastRefused ? 128 : 0);
  uint32_t sig = (uint32_t)st | ((uint32_t)fl << 8) | ((uint32_t)lastCmdSeq << 16);
  uint32_t period = (st == GS_MOVE) ? 40 : 100;
  if (now - lastTx < period && !(sig != lastSig && now - lastTx >= 15)) return;
  lastTx = now; lastSig = sig;
  MjState s; memset(&s, 0, sizeof s);
  s.magic = MJ_MAGIC; s.type = 1; s.ver = MJ_VER; s.seq = ++txSeq; s.state = st; s.flags = fl;
  uint8_t pct = (uint8_t)((lp * 100 + 45) / 90); s.pos[0] = s.pos[1] = s.pos[2] = pct;
  s.ackSeq = lastCmdSeq; s.echo = lastPing; s.cycles = cycles;
  s.crc = mjCrc((const uint8_t*)&s, sizeof s - 1);
  esp_now_send(BCAST, (const uint8_t*)&s, sizeof s);
}

void processCmd() {
  if (!cmdNew) return;
  MjCmd c; portENTER_CRITICAL(&mux); c = cmdBuf; cmdNew = false; portEXIT_CRITICAL(&mux);
  remoteFault = (c.remoteFault != 0);
  bool tChanged = false;
  for (int i = 0; i < 3; i++) { int8_t t = (int8_t)constrain((int)c.trim[i], -20, 20); if (t != trim[i]) { trim[i] = t; tChanged = true; } }
  lastPing = c.ping;
  if (c.cmdSeq != lastCmdSeq && c.cmd != 0) {
    lastCmdSeq = c.cmdSeq; lastRefused = false;
    bool wantDown = (c.cmd == 1);
    if (!ALLOW_SCREEN_COMMANDS || !powerOn || lp != targetLP() || settling) { lastRefused = true; Serial.println("U2 request REFUSED (standby, gear moving, or screen control off)"); }
    else if (cmdDown != wantDown) { cmdDown = wantDown; Serial.printf("U2 request accepted: gear %s\n", wantDown ? "DOWN" : "UP"); }
  } else if (c.cmdSeq != lastCmdSeq) lastCmdSeq = c.cmdSeq;      // new number but no command: just remember it
  if (tChanged && powerOn) writeServos();
}

// ----------------------------- gear logic ------------------------------
void updateGear(uint32_t now) {
  if (leverEdge && lp == targetLP() && !settling) { leverEdge = false; cmdDown = leverDown(); }
  int tgt = targetLP();
  if (lp != tgt) {
    settling = false;
    if (now - stepT >= (uint32_t)STEP_MS) {
      stepT = now; lp += (tgt > lp) ? 1 : -1; writeServos();
      if (lp == tgt && cmdDown) { settling = true; settleT = now; }
    }
  } else if (settling && now - settleT >= (uint32_t)SETTLE_MS) settling = false;
}

void updateLamps(uint32_t now) {
  if (!powerOn) { setLamps(false, false, false, false, false, false); return; }      // standby: every lamp dark (blue means gear UP, nothing else)
  uint8_t st = gearState();
  bool yel = ((now / YELLOW_FLASH_MS) % 2) == 0;
  bool red = ((now / RED_FLASH_MS) % 2) == 0;
  switch (st) {
    case GS_UP:     setLamps(true, false, false, false, false, false); break;
    case GS_MOVE:   setLamps(false, yel, false, false, false, false); break;
    case GS_DOWN:   setLamps(false, false, true, true, true, false); break;
    case GS_UNSAFE: setLamps(false, false, sensLeftOk(), sensRightOk(), true, red); break;
    default:        setLamps(false, false, false, false, false, false); break;
  }
}

// ----------------------------- dashboard -------------------------------
const char PAGE[] PROGMEM = R"rawliteral(
<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAJIN CB</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;background:#0b0f14;color:#e6edf3}
.w{max-width:520px;margin:0 auto;padding:18px 16px 40px}.top{display:flex;align-items:center;margin-bottom:14px}
.brand{letter-spacing:.14em;color:#8aa0b4;font-weight:600}.ro{margin-left:auto;font-size:.68em;letter-spacing:.12em;color:#5d7285;border:1px solid #243342;border-radius:10px;padding:3px 8px}
.hero{background:#111a23;border:1px solid #223140;border-radius:16px;padding:18px;text-align:center}
.big{font-size:1.6em;font-weight:700;letter-spacing:.06em}.sub{font-size:.8em;color:#7b90a4;margin-top:4px}
.up{color:#4a8dff}.tr{color:#ffc93c}.dn{color:#2ecc71}.un{color:#ff5a5f}.sb{color:#8aa0b4}
svg{width:100%;max-width:320px;display:block;margin:10px auto 0}
.wh{fill:#1b2631;stroke:#33485b;stroke-width:2}.wh.g{fill:#2ecc71;stroke:#8dffb5}.wh.y{fill:#e0b400}.wh.r{fill:#e0343c}
.wl{fill:#8aa0b4;font-size:11px;text-anchor:middle}
.leds{display:flex;justify-content:center;gap:16px;margin:12px 0}.c{display:flex;flex-direction:column;align-items:center;font-size:.66em;color:#7b90a4;letter-spacing:.08em}
.l{width:40px;height:40px;border-radius:50%;background:#1b2631;border:3px solid #2a3a4a;margin-bottom:6px}
.l.blue{background:#2a6df4;box-shadow:0 0 16px #2a6df4}.l.yellow{background:#e0b400;box-shadow:0 0 16px #e0b400}.l.green{background:#2ecc40;box-shadow:0 0 16px #2ecc40}.l.red{background:#e0343c;box-shadow:0 0 16px #e0343c}
.card{background:#111a23;border:1px solid #223140;border-radius:16px;overflow:hidden}.r{display:flex;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #1b2733;font-size:.88em}.r:last-child{border:0}
.n{font-size:.72em;color:#5d7285;text-align:center;margin-top:18px;line-height:1.5}
</style></head><body><div class="w">
<div class="top"><div class="brand">M.A.J.I.N CB</div><div class="ro">READ-ONLY</div></div>
<div class="hero"><div class="big" id="st">--</div><div class="sub" id="sub">connecting...</div></div>
<svg viewBox="0 0 320 230"><path d="M160 14 L172 70 L292 150 L292 168 L190 150 L184 214 L214 226 L160 218 L106 226 L136 214 L130 150 L28 168 L28 150 L148 70 Z" fill="#1b2a38" stroke="#33485b" stroke-width="2"/>
<circle class="wh" id="wn" cx="160" cy="104" r="12"/><text class="wl" x="160" y="132">NOSE</text>
<circle class="wh" id="wl" cx="108" cy="172" r="12"/><text class="wl" x="108" y="200">LEFT</text>
<circle class="wh" id="wr" cx="212" cy="172" r="12"/><text class="wl" x="212" y="200">RIGHT</text></svg>
<div class="leds"><div class="c"><div class="l" id="blue"></div>UP</div><div class="c"><div class="l" id="yellow"></div>TRANSIT</div><div class="c"><div class="l" id="green"></div>DOWN</div><div class="c"><div class="l" id="red"></div>UNSAFE</div></div>
<div class="card"><div class="r"><span>Lever</span><b id="lev">--</b></div><div class="r"><span>Power switch</span><b id="pw">--</b></div>
<div class="r"><span>Left sensor</span><b id="sl">--</b></div><div class="r"><span>Right sensor</span><b id="sr">--</b></div>
<div class="r"><span>Fault inject</span><b id="fa">--</b></div><div class="r"><span>Touch screen (U2)</span><b id="u2">--</b></div></div>
<div class="n">This page only reads. The gear moves with the lever on the controller (or the touch screen).<br>Camera: join WiFi "MAJIN-CAM" and open http://192.168.4.1/</div>
</div><script>
const $=i=>document.getElementById(i);
async function p(){try{const s=await(await fetch('/status',{cache:'no-store'})).json();
const m={UP:['GEAR UP','up','Lever is UP'],MOVING:['IN TRANSIT','tr','Gear moving'],DOWN:['DOWN AND LOCKED','dn','Both switches confirm'],UNSAFE:['UNSAFE','un','Gear not confirmed down'],STANDBY:['STANDBY','sb','Power switch is OFF']}[s.state]||['--','',''];
$('st').textContent=m[0];$('st').className='big '+m[1];$('sub').textContent=m[2];
['blue','yellow','green','red'].forEach(k=>$(k).className='l'+(s[k]?' '+k:''));
const w=(id,on)=>$(id).setAttribute('class','wh'+(on?' g':(s.yellow?' y':(s.red?' r':''))));w('wn',s.greenN);w('wl',s.greenL);w('wr',s.greenR);
$('lev').textContent=s.lever;$('pw').textContent=s.power?'ON':'OFF';$('sl').textContent=s.sensL?'confirmed':'not confirmed';$('sr').textContent=s.sensR?'confirmed':'not confirmed';
$('fa').textContent=s.fault?'ACTIVE':'off';$('u2').textContent=s.u2?'linked':'not linked';}catch(e){$('sub').textContent='hub offline';}setTimeout(p,250);}p();
</script></body></html>
)rawliteral";

void handleStatus() {
  uint8_t st = gearState();
  char j[420];
  snprintf(j, sizeof j,
    "{\"state\":\"%s\",\"lever\":\"%s\",\"power\":%d,\"blue\":%d,\"yellow\":%d,\"green\":%d,\"greenL\":%d,\"greenR\":%d,\"greenN\":%d,\"red\":%d,"
    "\"sensL\":%d,\"sensR\":%d,\"fault\":%d,\"u2\":%d}",
    stName(st), leverDown() ? "DOWN" : "UP", powerOn, lampOn[0], lampOn[1], lampOn[2] && lampOn[3], lampOn[2], lampOn[3], lampOn[4], lampOn[5],
    sensLeftOk(), sensRightOk(), faultActive(), u2Alive());
  server.send(200, "application/json", j);
}

// ------------------------------ power-up test --------------------------
// The "dance": lamp chase with a servo wiggle, a lamp "laugh", an accelerating finale, then a full gear sweep.
// Runs once at power-up (about 9 s). Servos only ever wiggle toward DOWN from the UP position, never past it.
void snapTo(int l) { lp = l; writeServos(); }
void chase(int i) { setLamps(i % 6 == 0, i % 6 == 1, i % 6 == 2, i % 6 == 3, i % 6 == 4, i % 6 == 5); }
void builtInTest() {
  // 0. LAMP CHECK (names also print on Serial 115200).  Order: BLUE, YELLOW, RED, then the three GREENS, then a finale.
  //    If the wrong LED lights for a name, swap the matching pin numbers (P_BLUE, P_RED ...) near the top.
  { Serial.println("lamp check: BLUE (gear UP)");       setLamps(true, false, false, false, false, false);  delay(500);
    Serial.println("lamp check: YELLOW (moving)");      setLamps(false, true, false, false, false, false);  delay(500);
    Serial.println("lamp check: RED (unsafe)");         setLamps(false, false, false, false, false, true);  delay(500);
    Serial.println("lamp check: GREENS left, nose, right");
    setLamps(false, false, true, false, false, false);  delay(300);          // left
    setLamps(false, false, true, false, true, false);   delay(300);          // + nose
    setLamps(false, false, true, true, true, false);    delay(500);          // + right = all three greens
    for (int i = 0; i < 3; i++) { setLamps(false, false, false, false, false, false); delay(110); setLamps(false, false, true, true, true, false); delay(110); }
    // finale: colours stack up one by one, then everything flashes together
    setLamps(true, false, true, true, true, false);   delay(180);
    setLamps(true, true, true, true, true, false);    delay(180);
    setLamps(true, true, true, true, true, true);     delay(350);
    for (int i = 0; i < 2; i++) { setLamps(false, false, false, false, false, false); delay(120); setLamps(true, true, true, true, true, true); delay(120); }
    setLamps(false, false, false, false, false, false); delay(300); }
  for (int rep = 0; rep < 24; rep++) {                      // 1. chirping chase + wiggle
    chase(rep); delay(60);
    snapTo((rep % 2 == 0) ? 20 : 0); delay(65);
  }
  const int laughOn[4] = { 70, 70, 70, 220 }, laughOff[4] = { 90, 90, 200, 0 };
  for (int i = 0; i < 4; i++) {                             // 2. "laugh": all lamps pulse
    setLamps(true, true, true, true, true, true);  delay(laughOn[i]);
    setLamps(false, false, false, false, false, false); delay(laughOff[i]);
  }
  snapTo(0); delay(400);
  uint32_t t0 = millis(); int gap = 200, k = 0; bool hi = true;
  while (millis() - t0 < 2500) {                            // 3. accelerating finale
    chase(k++); hi = !hi; snapTo(hi ? 25 : 0); delay(gap); gap = (gap > 32) ? gap - 12 : 20;
  }
  setLamps(true, true, true, true, true, true);             // 4. full sweep: down, then up
  for (lp = LOGICAL_UP; lp <= LOGICAL_DOWN; lp++) { writeServos(); delay(STEP_MS); }
  delay(300);
  setLamps(false, false, false, false, false, false);
  for (lp = LOGICAL_DOWN; lp >= LOGICAL_UP; lp--) { writeServos(); delay(STEP_MS); }
  snapTo(LOGICAL_UP);
  for (int i = 0; i < 3; i++) { setLamps(true, true, true, true, true, true); delay(120); setLamps(false, false, false, false, false, false); delay(120); }
  delay(600);
}

// ------------------------------- arduino -------------------------------
void setup() {
  Serial.begin(115200); delay(250);
  Serial.println("\n=== M.A.J.I.N CB  U1 hub  v7 FINAL ===");
  for (int i = 0; i < 6; i++) { pinMode(LAMP_PINS[i], OUTPUT); digitalWrite(LAMP_PINS[i], LOW); }
  debInit(dLever, P_LEVER); debInit(dSensL, P_SENS_L); debInit(dSensR, P_SENS_R); debInit(dFault, P_FAULT); debInit(dPower, P_POWER);
  powerOn = USE_POWER_SWITCH ? dPower.st : true;
  Serial.printf("S3 power switch: %s   lever: %s\n", powerOn ? "ON" : "OFF (standby)", leverDown() ? "DOWN" : "UP");

  ESP32PWM::allocateTimer(0); ESP32PWM::allocateTimer(1); ESP32PWM::allocateTimer(2); ESP32PWM::allocateTimer(3);
  for (int i = 0; i < 3; i++) { servo[i].setPeriodHertz(50); servo[i].attach(P_SERVO[i], 500, 2400); }
  lp = LOGICAL_UP; writeServos();

  radioInit();
  server.on("/", []() { server.send_P(200, "text/html", PAGE); });
  server.on("/status", handleStatus);
  server.onNotFound([]() { server.send(404, "text/plain", "not found"); });
  server.begin();

#if RUN_BIT
  if (powerOn) builtInTest();
#endif
  cmdDown = leverDown(); leverEdge = false;          // start in the position the lever says
  if (powerOn && cmdDown) { /* lever is DOWN at power-up: travel down now */ }
  prevState = gearState();
  Serial.println("U1 ready");
}

void loop() {
  uint32_t now = millis();
  server.handleClient();

  if (debUpdate(dLever, now)) { leverEdge = true; Serial.printf("lever -> %s\n", leverDown() ? "DOWN" : "UP"); }
  debUpdate(dSensL, now); debUpdate(dSensR, now);
  if (debUpdate(dFault, now)) Serial.printf("fault switch -> %s\n", dFault.st ? "ON" : "off");
  if (debUpdate(dPower, now) && USE_POWER_SWITCH) {
    powerOn = dPower.st;
    Serial.printf("S3 power -> %s\n", powerOn ? "ON" : "OFF (standby)");
    if (powerOn) { cmdDown = leverDown(); leverEdge = false; settling = false; }
  }

  processCmd();
  if (powerOn) updateGear(now);
  updateLamps(now);

  uint8_t st = gearState();
  if (st != prevState) {
    if (st == GS_DOWN && prevState != GS_DOWN) cycles++;
    Serial.printf("gear: %s -> %s\n", stName(prevState), stName(st));
    prevState = st;
  }
  sendState(now);

  static uint32_t lastLog = 0;
  if (now - lastLog >= 1000) {
    lastLog = now;
    Serial.printf("[%lus] %-11s cmd=%s lever=%s S3=%s L=%d R=%d fault=%d lp=%d U2=%s clients=%d  lamps B%d Y%d gL%d gR%d gN%d R%d\n", (unsigned long)(now / 1000), stName(st),
                  cmdDown ? "DOWN" : "UP", leverDown() ? "DOWN" : "UP", powerOn ? "ON" : "OFF", sensLeftOk(), sensRightOk(), faultActive(), lp,
                  u2Alive() ? "linked" : "no", WiFi.softAPgetStationNum(), lampOn[0], lampOn[1], lampOn[2], lampOn[3], lampOn[4], lampOn[5]);
  }
  delay(1);
}
