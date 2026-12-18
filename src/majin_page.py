# executed from build.py: writes majin.html (the virtual M.A.J.I.N CB)
OV = lambda s: f'<span class="ov">{s}</span>'
majin_body = f'''
  <div class="mj" data-mj>
    <section class="mj-hero">
      <div class="mj-medal mj-rv" aria-label="1st place"><span>1</span><small>ST PLACE</small></div>
      <p class="mj-k mj-rv">DIGI 236 · SAIT Avionics · December 2026</p>
      <h1 class="mj-rv">M.A.J.I.N <b>CB</b></h1>
      <p class="mj-sub mj-rv">Monitoring &amp; Actuation Joint Interface Control Board</p>
      <p class="mj-lede mj-rv">A cockpit-style landing-gear system for a 3D-printed F-22. Pull the lever and three servos drive the gear; microswitches prove it's down; lamps, a touch screen and a phone all agree on what the gear is doing. This page runs a working copy of it.</p>
      <div class="mj-stats">
        <div class="mj-rv"><b data-to="3">3</b><span>ESP32 boards talking over ESP-NOW</span></div>
        <div class="mj-rv"><b data-to="3234">3,234</b><span>lines of firmware</span></div>
        <div class="mj-rv"><b data-to="104">104</b><span>simulated checks passing</span></div>
        <div class="mj-rv"><b data-to="4000">4,000</b><span>random events, zero lamp-rule violations</span></div>
      </div>
      <a class="mj-cta" href="#sim">Try the virtual copy <span aria-hidden="true">↓</span></a>
    </section>

    <section class="mj-beats">
      <div class="mj-rv"><i>01</i><b>Lever down.</b><span>The command goes to U1, the only board allowed to move the gear.</span></div>
      <div class="mj-rv"><i>02</i><b>0.45 s of travel.</b><span>Three SG90s sweep a degree every 5 ms while yellow flashes.</span></div>
      <div class="mj-rv"><i>03</i><b>Three greens, or red.</b><span>Both microswitches confirm, or the red lamp and alarm say otherwise.</span></div>
    </section>

    <section class="mj-sim" id="sim" aria-label="Virtual M.A.J.I.N CB">
      <header class="mj-h"><p class="mj-k">The virtual copy</p><h2>Fly the gear.</h2><p>U1's logic is ported line for line from the firmware: same travel speed, settle time, flash rates and refusal rules. Try: flip the lever · inject a fault · switch S3 off and press EXTEND on the screen · reboot U1 to watch the power-up dance.</p></header>
      <div class="mj-rig">
        <div class="mj-ctl" aria-label="Desk controller">
          <h3>Desk controller</h3>
          <div class="mj-lamps">
            <span class="mj-lamp g" data-lamp="gn"><i></i>NOSE</span><span class="mj-lamp g" data-lamp="gl"><i></i>LEFT</span><span class="mj-lamp g" data-lamp="gr"><i></i>RIGHT</span>
            <span class="mj-lamp r" data-lamp="red"><i></i>UNSAFE</span><span class="mj-lamp y" data-lamp="yellow"><i></i>TRANSIT</span><span class="mj-lamp b" data-lamp="blue"><i></i>UP</span>
          </div>
          <div class="mj-sws">
            <button type="button" class="mj-lever" data-sw="lever" aria-pressed="false" aria-label="Gear lever"><i></i><span>GEAR</span><em>UP</em><em>DOWN</em></button>
            <button type="button" class="mj-tog" data-sw="power" aria-pressed="true"><i></i><span>S3 POWER</span></button>
            <button type="button" class="mj-tog red" data-sw="fault" aria-pressed="false"><i></i><span>F FAULT</span></button>
          </div>
          <div class="mj-row"><button type="button" class="mj-btn" data-reboot>Reboot U1 (power-up test)</button><button type="button" class="mj-btn" data-mute aria-pressed="false">Sound off</button></div>
          <label class="mj-jam"><button type="button" class="mj-tog sm" data-sw="jam" aria-pressed="false"><i></i></button>Jam left microswitch A (sim)</label>
        </div>
        <div class="mj-air" aria-label="Aircraft">
          <div class="mj-state" data-state>GEAR UP</div>
          <svg viewBox="0 0 520 220" class="mj-jet" role="img" aria-label="Side view of the model with three gear legs">
            <defs><linearGradient id="mjb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a5260"/><stop offset="1" stop-color="#262b33"/></linearGradient></defs>
            <path d="M20 96 L120 78 L190 70 L250 52 L300 50 L330 66 L440 70 L470 40 L492 40 L486 74 L505 82 L500 100 L440 108 L300 114 L140 112 L60 106 Z" fill="url(#mjb)" stroke="#8892a0" stroke-width="1.2"/>
            <path d="M200 70 L240 56 L282 56 L270 70 Z" fill="#0e4678" stroke="#64d2ff" stroke-width=".8" opacity=".9"/>
            <path d="M300 108 L380 132 L420 128 L400 106 Z" fill="#323a46" stroke="#6b7582" stroke-width="1"/>
            <g class="mj-leg" data-leg style="transform-origin:150px 110px"><rect x="147" y="110" width="6" height="58" rx="2" fill="#aab4c0"/><circle cx="150" cy="176" r="11" fill="#15181d" stroke="#5a636e" stroke-width="3"/></g>
            <g class="mj-leg" data-leg style="transform-origin:330px 112px"><rect x="327" y="112" width="6" height="62" rx="2" fill="#aab4c0"/><circle cx="330" cy="182" r="13" fill="#15181d" stroke="#5a636e" stroke-width="3"/></g>
            <g class="mj-leg" data-leg style="transform-origin:360px 112px;opacity:.55"><rect x="357" y="112" width="6" height="62" rx="2" fill="#aab4c0"/><circle cx="360" cy="182" r="13" fill="#15181d" stroke="#5a636e" stroke-width="3"/></g>
            <circle cx="318" cy="118" r="5" class="mj-ms" data-swa/><circle cx="372" cy="118" r="5" class="mj-ms" data-swb/>
            <text x="304" y="140" class="mj-lbl">A</text><text x="380" y="140" class="mj-lbl">B</text>
            <line x1="10" y1="196" x2="510" y2="196" stroke="#2a2f37" stroke-width="2"/>
          </svg>
          <div class="mj-angs"><span>NOSE M3 <b data-ang="0"></b></span><span>LEFT M1 <b data-ang="1"></b></span><span>RIGHT M2 <b data-ang="2"></b></span></div>
        </div>
        <div class="mj-u2"><div class="mj-bezel"><canvas data-u2 width="640" height="480" tabindex="0" aria-label="U2 touch display emulation. Click to tap; arrow keys and Enter work when focused."></canvas></div><p class="mj-fine">U2 · tap the screen. Pick a category, tap an item twice to open it.</p></div>
      </div>
      <div class="mj-out">
        <div><h3>U1 serial monitor · 115200</h3><pre class="mj-serial" data-serial></pre></div>
        <div><h3>Phone dashboard · the real page from the firmware</h3><div class="mj-phone"><iframe data-dash title="Read-only phone dashboard" sandbox="allow-scripts allow-same-origin"></iframe></div></div>
      </div>
    </section>

    <section class="mj-sec">
      <header class="mj-h mj-rv"><p class="mj-k">How it works</p><h2>Three boards, one authority.</h2></header>
      <div class="mj-arch mj-rv">
        <div class="mj-node u1"><b>U1 · hub</b><span>ESP32-WROOM-32 DevKit</span><small>Reads every switch, drives 3 servos and 6 lamps. The only board that may move the gear.</small></div>
        <div class="mj-link">ESP-NOW · ch 6<br><small>state 10×/s, 25×/s moving · CRC</small></div>
        <div class="mj-node u2"><b>U2 · display</b><span>Freenove ESP32-32E 2.8" touch</span><small>Shows state, requests UP/DOWN, injects faults, plays sounds.</small></div>
        <div class="mj-link">Wi-Fi MJPEG<br><small>240×176 stream</small></div>
        <div class="mj-node u3"><b>U3 · camera</b><span>ESP32-CAM, OV2640</span><small>Watches the undercarriage.</small></div>
      </div>
      <div class="mj-two">
        <div class="mj-card mj-rv"><h3>Indication logic</h3>
          <p class="mj-eq">BLUE = {OV('C')}<br>LEFT GREEN = C · A<br>RIGHT GREEN = C · B · {OV('F')}<br>RED = C · {OV('A · B · ' + OV('F'))} = C · ({OV('A')} + {OV('B')} + F)</p>
          <p class="mj-fine">C commanded down · A, B position switches · F fault (switch or screen). De Morgan turns "not all confirmed" into "any one missing".</p></div>
        <div class="mj-card mj-rv"><h3>Stationary truth table</h3>
          <table class="mj-tt"><tr><th>C</th><th>A</th><th>B</th><th>F</th><th>State</th></tr>
            <tr><td>0</td><td>X</td><td>X</td><td>X</td><td class="b">UP</td></tr><tr><td>1</td><td>0</td><td>X</td><td>X</td><td class="r">UNSAFE</td></tr>
            <tr><td>1</td><td>1</td><td>0</td><td>X</td><td class="r">UNSAFE</td></tr><tr><td>1</td><td>1</td><td>1</td><td>1</td><td class="r">UNSAFE</td></tr><tr><td>1</td><td>1</td><td>1</td><td>0</td><td class="g">DOWN + LOCKED</td></tr></table></div>
      </div>
      <figure class="mj-fig mj-rv"><a href="majin/wiring-v8.jpg" target="_blank" rel="noopener"><img src="majin/wiring-v8.jpg" alt="Wiring diagram v8 of the upgrade build: U1 hub, desk controller, aircraft cable and radio links" loading="lazy" decoding="async"></a><figcaption>Wiring diagram v8 of the upgrade build. Open full size.</figcaption></figure>
      <div class="mj-two">
        <figure class="mj-fig mj-rv"><img src="majin/circuit-v1.jpg" alt="Circuit drawing of the submitted version: one ESP32, two servos, four LEDs and a buzzer" loading="lazy"><figcaption>The submitted version: one ESP32, two servos, four LEDs, a buzzer.</figcaption></figure>
        <figure class="mj-fig mj-rv light"><img src="majin/logic-v1.png" alt="Indication logic drawn as gates for the submitted version" loading="lazy"><figcaption>Its indication logic, drawn as gates (implemented in firmware).</figcaption></figure>
      </div>
    </section>

    <section class="mj-sec">
      <header class="mj-h mj-rv"><p class="mj-k">The model</p><h2>Built, printed, wired.</h2></header>
      <div class="mj-grid3">
        <div class="mj-card mj-rv"><h3>Airframe</h3><p>A 14-inch F-22 printed in three pieces (nose, left and right halves) joined by peg-and-hole joinery, with printed brackets that slide in mirrored SG90s for the main gear and a centred nose-gear servo.</p></div>
        <div class="mj-card mj-rv"><h3>Desk controller</h3><p>Gear lever, power switch and fault switch on the panel, six lamps behind 330 Ω resistors, and the touch screen and camera on a hinged lid. Two plug-in cables to the hub: a 3-pin for switches and a 7-pin for lamps.</p></div>
        <div class="mj-card mj-rv"><h3>Power</h3><p>U1 on the PC's USB; servos on a 5 V bench supply that only shares ground with U1; U2 and U3 on a power bank. The 5 V rail never reaches the controller.</p></div>
      </div>
      <table class="mj-tests mj-rv"><tr><th>Check</th><th>Result</th></tr>
        <tr><td>U1 logic: state machine, lamps, angles, fault, standby, requests, trim, CRC, dashboard JSON</td><td class="g">43 simulated checks pass · 4,000 random events, no lamp-rule violation</td></tr>
        <tr><td>U2 logic: interface, link timeout, requests, sounds, self-test</td><td class="g">61 simulated checks pass</td></tr>
        <tr><td>Compile (Arduino IDE 2.3.8, ESP32 core 3.3.11)</td><td class="g">1,168,340 bytes, 89% of flash</td></tr>
        <tr><td>Bench: gear drop, servo direction, lamp check</td><td class="g">Working after the red/blue pin correction</td></tr>
        <tr><td>Camera feed on U2 at the competition</td><td class="y">Didn't come through on the day; the rest of the system carried the demo</td></tr></table>
    </section>

    <section class="mj-sec">
      <header class="mj-h mj-rv"><p class="mj-k">The software</p><h2>Every line, readable.</h2><p>The complete firmware for all three boards. Wi-Fi passwords are blanked out here.</p></header>
      <div class="mj-code"><div class="mj-ftabs" role="tablist" data-ftabs></div><p class="mj-fmeta" data-fmeta></p><pre data-code></pre></div>
    </section>
    <p class="mj-back"><a href="project-majin-cb.html">← Project page</a></p>
  </div>
'''
open('majin.html', 'w').write(page('M.A.J.I.N CB — ksan', 'Projects', 'ws/03', majin_body, css=('majin.css',), scripts=('majin.js',), main_class='mj-page'))
