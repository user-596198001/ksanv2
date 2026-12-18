# executed from build.py: guest.html (lite dashboard), admin.html (local console),
# then a pass over every page that adds guest-aware guards and the skin loader.
import re, glob

# ------------------------------------------------------------------ guest.html
guest_body = '''
<section class="gx" data-guest-home>
  <header class="gx-hero">
    <p class="gx-k">guest session · lite</p>
    <h1>Welcome aboard.</h1>
    <p>You're in the lite version: the games, the projects and the MAJIN CB showcase. The journal, garage, academics and the two operating systems stay behind the sign-in.</p>
  </header>
  <nav class="gx-blades" role="tablist" aria-label="Guest sections">
    <button type="button" role="tab" data-gb="0" aria-selected="true" style="--b:0"><span>Play</span></button>
    <button type="button" role="tab" data-gb="1" aria-selected="false" style="--b:1"><span>Projects</span></button>
    <button type="button" role="tab" data-gb="2" aria-selected="false" style="--b:2"><span>About</span></button>
    <i aria-hidden="true">◀ Q · E ▶</i>
  </nav>
  <div class="gx-view"><div class="gx-track" data-gtrack style="--k:0">
    <section class="gx-panel" role="tabpanel" aria-label="Play">
      <div class="gx-tiles">
        <a class="gx-tile big t-chess" href="chess.html"><span class="gx-art" aria-hidden="true"></span><b>Chess</b><small>Engine bar, coach, review, themes</small></a>
        <button type="button" class="gx-tile big t-arcade" data-arcade><span class="gx-art" aria-hidden="true"></span><b>Arcade</b><small>Stack · 2048 · Mines · Snake · Final Approach</small></button>
        <a class="gx-tile big t-lounge" href="apps/casino/index.html"><span class="gx-art" aria-hidden="true"></span><b><span class="wm"><b>1337</b><sup><b>©</b></sup>&thinsp;Lounge</span></b><small>Tables, Tongits, Mahjong, Dominoes, Byte · play chips</small></a>
      </div>
    </section>
    <section class="gx-panel" role="tabpanel" aria-label="Projects" aria-hidden="true">
      <div class="gx-tiles">
        <a class="gx-tile big t-majin gold" href="majin.html"><span class="gx-art" aria-hidden="true"></span><b>MAJIN CB <em>1st place</em></b><small>Run the virtual copy: gear lever, faults, BIT, the handheld UI</small></a>
        <a class="gx-tile t-doc" href="project-majin-cb.html"><b>MAJIN CB write-up</b><small>Design, upgrade build, equations</small></a>
        <a class="gx-tile t-radar" href="project-esp32-radar.html"><b>ESP32 sweeping radar</b><small>With a Wi-Fi dashboard</small></a>
        <a class="gx-tile t-all" href="projects.html"><b>All projects</b><small>Every build, phase by phase</small></a>
      </div>
    </section>
    <section class="gx-panel" role="tabpanel" aria-label="About" aria-hidden="true">
      <div class="gx-about">
        <p><b>What is this?</b> KSAN is a personal archive dressed as an operating system: notes, builds, machines and a few games, all running in your browser.</p>
        <p><b>Is anything sent anywhere?</b> No. Game scores, chips and settings stay in this browser. There's no server behind this site.</p>
        <p><b>About the sign-in.</b> It's a front door, not a vault: everything here is a static page and the check happens in your browser. Nothing private is published.</p>
        <p class="gx-row"><a class="btn" href="demo.html">Watch the demo ↗</a> <button type="button" class="btn primary" data-signout>Sign in for the full archive</button></p>
      </div>
    </section>
  </div></div>
</section>
<section class="win gx-arcade" data-arcade-win hidden aria-label="Arcade">
  <div class="win-bar"><span class="win-title">arcade.app</span><span class="win-ctrl"><button data-close aria-label="Close arcade" data-arcade-close></button></span></div>
  <div class="win-body flush" data-arcade-host></div>
</section>
'''
gpage = page('ksan · guest', '', 'ws/guest', guest_body, css=('guest.css',), scripts=('guest.js',), main_class='pg gx-main',
             status='<span class="tray-status"><span class="dot" style="background:#8fd14a"></span>guest · lite</span>')
open('guest.html', 'w').write(gpage)

# ------------------------------------------------------------------ admin.html
admin_body = '''
<section class="ad" data-admin>
  <header class="ad-head">
    <div><p class="ad-k">local admin console</p><h1>Control room</h1></div>
    <p class="ad-warn"><b>Runs in this browser only.</b> There's no server: this page reads and writes this device's storage. The sign-in that gets you here is client-side, so treat it as a door, not a lock. Never paste passwords or API keys into anything here.</p>
  </header>
  <div class="ad-grid" data-ad-stats></div>
  <nav class="ad-tabs" role="tablist">
    <button type="button" role="tab" data-at="data" aria-selected="true">Data</button>
    <button type="button" role="tab" data-at="backup" aria-selected="false">Backup</button>
    <button type="button" role="tab" data-at="publish" aria-selected="false">Publish</button>
    <button type="button" role="tab" data-at="system" aria-selected="false">System</button>
  </nav>
  <div data-ad-pane></div>
</section>
'''
open('admin.html', 'w').write(page('ksan · admin', '', 'ws/admin', admin_body, css=('admin.css',), scripts=('admin.js',), main_class='pg ad-main',
     status='<span class="tray-status"><span class="dot"></span>local</span>'))

# ------------------------------------------------------------------ shop.html
shop_body = """
    <header class="pg-head sh-head">
      <span class="pg-k">life · shopping list</span>
      <h1>Shopping list</h1>
      <p>Everything you mean to buy, sorted by how much you need it. Press <kbd>N</kbd> to add.</p>
      <div class="sh-actions"><button type="button" class="btn primary" data-add>+ Add item</button><button type="button" class="btn" data-export>Export</button><label class="btn">Import<input type="file" accept=".json,application/json" data-import hidden></label></div>
    </header>
    <section class="sh" data-shop>
      <div class="sh-sum" data-sum></div>
      <div class="sh-cats" data-cats role="toolbar" aria-label="Category"></div>
      <div class="sh-form" data-form hidden></div>
      <div class="sh-list" data-list></div>
    </section>
"""
open('shop.html', 'w').write(page('shopping list — ksan', 'Shopping list', 'ws/08', shop_body, css=('shop.css',), scripts=('shop.js',), main_class='pg sh-main'))

# ------------------------------------------------------------------ gaming.html
CAT_SVG = """<svg class="cat" data-cat viewBox="0 0 240 240" role="img" aria-label="A grey, medium-haired cat">
  <defs><radialGradient id="cf" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#b3b8be"/><stop offset="1" stop-color="#868c94"/></radialGradient>
  <radialGradient id="cb" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#a5aab1"/><stop offset="1" stop-color="#7b8189"/></radialGradient></defs>
  <ellipse class="c-shadow" cx="120" cy="226" rx="64" ry="7"/>
  <g class="c-tail"><path d="M168 200c34-2 52-30 44-62-3-12-14-16-15-6-1 6 4 10 5 18 3 22-12 38-38 40z" fill="#7b8189"/><path d="M200 132c3-2 8 0 9 5M206 146c3-1 6 1 6 4M203 160c3 0 5 2 5 5" stroke="#9ca2a9" stroke-width="2" fill="none" stroke-linecap="round"/></g>
  <g class="c-body">
    <path d="M62 214c-6-38 14-74 58-76 44 2 64 38 58 76z" fill="url(#cb)"/>
    <path d="M90 150c-2 8 4 12 0 18 6 4 2 10 6 14 8-2 8 6 14 4 4 6 10 6 14 0 6 2 6-6 14-4 4-4 0-10 6-14-4-6 2-10 0-18-14 10-40 10-54 0z" fill="#e6e8eb"/>
    <ellipse cx="96" cy="214" rx="17" ry="10" fill="#c9cdd2"/><ellipse cx="144" cy="214" rx="17" ry="10" fill="#c9cdd2"/>
    <path d="M90 212v6M96 211v7M102 212v6M138 212v6M144 211v7M150 212v6" stroke="#9ba0a7" stroke-width="1.5" stroke-linecap="round"/>
  </g>
  <g class="c-head">
    <g class="c-ear l"><path d="M70 92 64 34l44 30z" fill="#868c94"/><path d="M76 82 73 48l24 18z" fill="#f2b8c3"/><path d="M72 58l6 8M70 66l7 6" stroke="#d8dbdf" stroke-width="2" stroke-linecap="round"/></g>
    <g class="c-ear r"><path d="M170 92l6-58-44 30z" fill="#868c94"/><path d="M164 82l3-34-24 18z" fill="#f2b8c3"/><path d="M168 58l-6 8M170 66l-7 6" stroke="#d8dbdf" stroke-width="2" stroke-linecap="round"/></g>
    <path d="M120 54c34 0 58 22 60 52 8 4 12 12 8 18 6 6 2 14-4 16 2 10-8 14-14 12-10 14-30 20-50 20s-40-6-50-20c-6 2-16-2-14-12-6-2-10-10-4-16-4-6 0-14 8-18 2-30 26-52 60-52z" fill="url(#cf)"/>
    <path d="M96 62c6 10 4 20 4 20M112 56c4 12 2 24 2 24M128 56c-2 12 0 24 0 24M144 62c-6 10-4 20-4 20" stroke="#787e86" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/>
    <path d="M70 124c-8 4-12 10-12 10M72 132c-6 4-8 10-8 10M170 124c8 4 12 10 12 10M168 132c6 4 8 10 8 10" stroke="#c4c8cd" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <g class="c-eyes">
      <g class="c-eye"><ellipse cx="98" cy="110" rx="13" ry="15" fill="#1f2328"/><g class="c-pupil"><ellipse cx="98" cy="111" rx="9" ry="11" fill="#3c8f6a"/><ellipse cx="98" cy="112" rx="4.5" ry="7.5" fill="#121417"/><circle cx="102" cy="105" r="3.6" fill="#fff"/><circle cx="94" cy="116" r="1.6" fill="#fff" opacity=".8"/></g></g>
      <g class="c-eye"><ellipse cx="142" cy="110" rx="13" ry="15" fill="#1f2328"/><g class="c-pupil"><ellipse cx="142" cy="111" rx="9" ry="11" fill="#3c8f6a"/><ellipse cx="142" cy="112" rx="4.5" ry="7.5" fill="#121417"/><circle cx="146" cy="105" r="3.6" fill="#fff"/><circle cx="138" cy="116" r="1.6" fill="#fff" opacity=".8"/></g></g>
      <path class="c-shut" d="M86 112q12 8 24 0M130 112q12 8 24 0" stroke="#2a2e33" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
    <ellipse cx="84" cy="130" rx="10" ry="6" fill="#f2a5b4" opacity=".45"/><ellipse cx="156" cy="130" rx="10" ry="6" fill="#f2a5b4" opacity=".45"/>
    <path d="M114 124h12l-6 7z" fill="#e88a9c"/>
    <path class="c-mouth" d="M120 131v4q-5 6-10 1M120 135q5 6 10 1" stroke="#5b4f55" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M104 128l-30-4M104 132l-30 4M136 128l30-4M136 132l30 4" stroke="#eef0f2" stroke-width="1.4" stroke-linecap="round" opacity=".9"/>
  </g>
</svg>"""
gaming_body = """
    <section class="gm" data-gaming>
      <p class="gm-wip"><span></span>Gaming hub · work in progress</p>
      <div class="gm-stage">
        <div class="gm-say" data-say aria-live="polite"></div>
        <div class="gm-hearts" data-hearts aria-hidden="true"></div>
        %s
        <h1 class="gm-name" data-name>Mochi</h1>
      </div>
      <div class="gm-bars">
        <div><small>Happy</small><i data-bar="joy" role="meter" aria-label="Happy" aria-valuemin="0" aria-valuemax="100"></i></div>
        <div><small>Fed</small><i data-bar="food" role="meter" aria-label="Fed" aria-valuemin="0" aria-valuemax="100"></i></div>
        <div><small>Energy</small><i data-bar="nrg" role="meter" aria-label="Energy" aria-valuemin="0" aria-valuemax="100"></i></div>
      </div>
      <form class="gm-cmd" data-cmd><span aria-hidden="true">›</span><input name="c" maxlength="40" autocomplete="off" spellcheck="false" placeholder="pet, feed, play, nap, dance…" aria-label="Command for the cat"><button class="btn primary">Send</button></form>
      <div class="gm-chips"><button type="button" data-do="pet">pet</button><button type="button" data-do="feed">feed</button><button type="button" data-do="treat">treat</button><button type="button" data-do="play">play</button><button type="button" data-do="nap">nap</button><button type="button" data-do="dance">dance</button><button type="button" data-do="help">help</button></div>
      <nav class="gm-soon" aria-label="Games on this site"><a href="chess.html">Chess</a><a href="apps/casino/index.html">%s</a><a href="os.html#app=arcade">Arcade</a><span>OSRS log · R36S library · backlog: soon</span></nav>
    </section>
""" % (CAT_SVG, WM)
open('gaming.html', 'w').write(page('gaming — ksan', 'Gaming', 'ws/09', gaming_body, css=('gaming.css',), scripts=('gaming.js',), main_class='pg gm-main'))

# ------------------------------------------------------------------ guest-aware guards on every page
GUEST_OK = {'guest.html', 'projects.html', 'project-majin-cb.html', 'project-esp32-radar.html', 'majin.html', 'gaming.html'}
OLD = "if(sessionStorage.getItem('archive-auth')!=='1')location.replace('index.html');"
for f in sorted(glob.glob('*.html')):
    s = open(f).read()
    if OLD in s:
        g = 'true' if f in GUEST_OK else 'false'
        s = s.replace(OLD, ("var A=sessionStorage.getItem('archive-auth');if(A!=='1'&&!(A==='guest'&&%s))location.replace(A==='guest'?'guest.html':'index.html');"
                            "if(A==='guest')document.documentElement.dataset.guest='1';") % g, 1)
        open(f, 'w').write(s)
