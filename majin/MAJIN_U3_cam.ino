// M.A.J.I.N CB  -  U3 camera  v7 FINAL  (ESP32-CAM, AI-Thinker pinout, OV2640)
// Makes its own WiFi network and serves a 320x240 MJPEG stream.
//   WiFi : MAJIN-CAM   password: ********   channel 6 (same as U1, so ESP-NOW on U2 keeps working)
//   View : join that WiFi on a phone/PC, open  http://192.168.4.1/        (page)
//                                              http://192.168.4.1/stream  (raw MJPEG, what U2 will read)
//                                              http://192.168.4.1/snap    (single JPEG)
// Arduino IDE: Tools > Board > "AI Thinker ESP32-CAM", PSRAM = Enabled. Upload through the MB base board.
#include <WiFi.h>
#include "esp_camera.h"

#define AP_SSID  "MAJIN-CAM"
#define AP_PASS  "********"
#define AP_CH    6

// Flip these if the picture is upside-down / mirrored once it is mounted on the controller
#define FLIP_V    0
#define MIRROR_H  0
// SMOOTHNESS TUNING (smaller frames = higher fps). Change one thing at a time and watch the fps line in Serial.
#define JPEG_Q    24        // 10 = best quality ... 63 = smallest. 24 = visibly softer but about half the bytes of 12
#define FRAME     FRAMESIZE_HQVGA  // 240x176 = exactly the U2 video window (fastest). QVGA is sharper but slower

#define PWDN_GPIO_NUM 32
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM 0
#define SIOD_GPIO_NUM 26
#define SIOC_GPIO_NUM 27
#define Y9_GPIO_NUM 35
#define Y8_GPIO_NUM 34
#define Y7_GPIO_NUM 39
#define Y6_GPIO_NUM 36
#define Y5_GPIO_NUM 21
#define Y4_GPIO_NUM 19
#define Y3_GPIO_NUM 18
#define Y2_GPIO_NUM 5
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM 23
#define PCLK_GPIO_NUM 22
#define FLASH_LED 4

WiFiServer server(80);

bool camStart() {
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0; c.ledc_timer = LEDC_TIMER_0;
  c.pin_d0 = Y2_GPIO_NUM; c.pin_d1 = Y3_GPIO_NUM; c.pin_d2 = Y4_GPIO_NUM; c.pin_d3 = Y5_GPIO_NUM;
  c.pin_d4 = Y6_GPIO_NUM; c.pin_d5 = Y7_GPIO_NUM; c.pin_d6 = Y8_GPIO_NUM; c.pin_d7 = Y9_GPIO_NUM;
  c.pin_xclk = XCLK_GPIO_NUM; c.pin_pclk = PCLK_GPIO_NUM; c.pin_vsync = VSYNC_GPIO_NUM; c.pin_href = HREF_GPIO_NUM;
  c.pin_sccb_sda = SIOD_GPIO_NUM; c.pin_sccb_scl = SIOC_GPIO_NUM;
  c.pin_pwdn = PWDN_GPIO_NUM; c.pin_reset = RESET_GPIO_NUM;
  c.xclk_freq_hz = 20000000; c.pixel_format = PIXFORMAT_JPEG;
  c.frame_size = FRAME; c.jpeg_quality = JPEG_Q;
  if (psramFound()) { c.fb_count = 2; c.fb_location = CAMERA_FB_IN_PSRAM; c.grab_mode = CAMERA_GRAB_LATEST; }
  else              { c.fb_count = 1; c.fb_location = CAMERA_FB_IN_DRAM;  c.grab_mode = CAMERA_GRAB_WHEN_EMPTY; }
  Serial.printf("PSRAM: %s\n", psramFound() ? "found" : "NOT found");
  esp_err_t e = esp_camera_init(&c);
  if (e != ESP_OK) { Serial.printf("CAMERA INIT FAILED 0x%x (wrong board pinout, or loose camera ribbon)\n", e); return false; }
  sensor_t* s = esp_camera_sensor_get();
  s->set_vflip(s, FLIP_V); s->set_hmirror(s, MIRROR_H);
  s->set_gainceiling(s, GAINCEILING_8X);   // dim room: let the sensor raise gain instead of lengthening exposure (long exposure = low fps)
  return true;
}

void sendPage(WiFiClient& cl) {
  cl.print("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n\r\n"
           "<!doctype html><body style='margin:0;background:#000;color:#fff;font-family:sans-serif;text-align:center'>"
           "<h3>M.A.J.I.N CB &middot; U3 camera</h3><img src='/stream' style='width:100%;max-width:640px'></body>");
}

void sendSnap(WiFiClient& cl) {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) { cl.print("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n"); return; }
  cl.printf("HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\nConnection: close\r\n\r\n", (unsigned)fb->len);
  cl.write(fb->buf, fb->len);
  esp_camera_fb_return(fb);
}

void sendStream(WiFiClient& cl) {
  cl.print("HTTP/1.1 200 OK\r\nContent-Type: multipart/x-mixed-replace; boundary=frame\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n");
  cl.setNoDelay(true);                              // send each frame immediately (Nagle's delay was a big source of stutter)
  uint32_t t0 = millis(), bytes = 0; int n = 0;
  while (cl.connected()) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) { delay(10); continue; }
    cl.printf("--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n", (unsigned)fb->len);
    size_t len = fb->len;
    size_t w = cl.write(fb->buf, len);
    cl.print("\r\n");
    esp_camera_fb_return(fb);
    if (w != len) break;                    // client gone
    bytes += len;
    if (++n == 60) { Serial.printf("stream %.1f fps, avg frame %u bytes\n", 60000.0 / (millis() - t0), (unsigned)(bytes / 60)); n = 0; bytes = 0; t0 = millis(); }
  }
}

void setup() {
  Serial.begin(115200); delay(300);
  pinMode(FLASH_LED, OUTPUT); digitalWrite(FLASH_LED, LOW);      // white flash LED stays off
  bool ok = camStart();
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID, AP_PASS, AP_CH, 0, 2);
  WiFi.setSleep(false);                             // no WiFi power-save pauses
  WiFi.setTxPower(WIFI_POWER_19_5dBm);              // full transmit power
  server.begin();
  Serial.printf("\nU3 ready: WiFi '%s' ch %d  ->  http://%s/   camera %s\n", AP_SSID, AP_CH, WiFi.softAPIP().toString().c_str(), ok ? "OK" : "FAILED");
}

void loop() {
  WiFiClient cl = server.available();
  if (!cl) { delay(5); return; }
  cl.setTimeout(500);
  String req = cl.readStringUntil('\n');
  while (cl.connected() && cl.available()) { String h = cl.readStringUntil('\n'); if (h.length() <= 1) break; }   // skip headers
  if      (req.startsWith("GET /stream")) sendStream(cl);
  else if (req.startsWith("GET /snap"))   sendSnap(cl);
  else                                    sendPage(cl);
  cl.stop();
}
