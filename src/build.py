"""KSAN page generator. Writes the static HTML pages into /home/claude/ksan.
Shared chrome (head, top bar, taskbar) lives here so every page stays identical."""
import os, html
OUT = '/home/claude/ksan-gh'
os.chdir(OUT)

THEME_BTN = '''<button class="icon-btn" type="button" data-theme-toggle aria-label="Toggle light or dark theme" title="Theme">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>
      </button>'''
SIGNOUT = '''<button class="icon-btn" type="button" data-signout aria-label="Sign out" title="Sign out">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/></svg>
      </button>'''
SEARCH_BTN = '''<button class="search-btn" type="button" data-goto aria-label="Go to… (Ctrl K)" title="Go to (Ctrl K)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><span>Go to…</span><kbd>Ctrl K</kbd>
      </button>
      '''
CTRL = '<span class="win-ctrl"><button data-min aria-label="Minimize"></button><button data-max aria-label="Maximize"></button><button data-close aria-label="Close"></button></span>'

WM = '<span class="wm"><b>1337</b><sup><b>©</b></sup>&thinsp;Lounge</span>'
NAV = [('desktop.html', 'Home'),
       ('Work', [('projects.html', 'Projects', 'Builds, phase by phase'), ('majin.html', 'MAJIN CB', '1st place · run the virtual copy'), ('academics.html', 'Academics', 'Grades, program map, resume')]),
       ('Life', [('journal.html', 'Journal', 'Notes and logs'), ('garage.html', 'Garage', 'Cars, builds, savings'), ('shop.html', 'Shopping list', 'Things to buy, by priority')]),
       ('Play', [('gaming.html', 'Gaming', 'The hub (work in progress)'), ('apps/casino/index.html', WM, 'Tables, Tongits, Mahjong, Byte'), ('chess.html', 'Chess', 'Engine, coach, review'), ('tv.html', 'KSAN TV', 'Featured channel')]),
       ('Systems', [('os.html', 'KSAN OS', 'The desktop OS'), ('klinux.html', 'KLinux', 'Hacker distro · two dojos'), ('admin.html', 'Admin', 'Local data console')])]
LINKS = [('desktop.html', 'Desktop')] + [(h, n) for g in NAV[1:] for h, n, _ in g[1]]
CUR_ALIAS = {'Desktop': 'Home'}

def nav_html(current):
    cur = CUR_ALIAS.get(current, current)
    out = []
    for item in NAV:
        if isinstance(item[1], str):
            out.append(f'\n      <a class="nav-a" href="{item[0]}"' + (' aria-current="page"' if item[1] == cur else '') + f'>{item[1]}</a>')
        else:
            g, kids = item
            on = any(n == cur or (cur == 'Lounge' and h.startswith('apps/')) for h, n, _ in kids)
            links = ''.join(f'<a href="{h}"' + (' aria-current="page"' if n == cur else '') + f'><b>{n}</b><small>{d}</small></a>' for h, n, d in kids)
            out.append(f'\n      <div class="nav-g{" on" if on else ""}"><button type="button" class="nav-a" aria-expanded="false" aria-haspopup="true">{g}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg></button><div class="nav-m" role="menu">{links}</div></div>')
    return ''.join(out)

DESC = 'KSAN: a personal operating system for notes, builds and machines.'

def page(title, current, ws, body, gated=True, status=None, css=(), scripts=(), tray_extra='', desc=DESC, main_class='desktop no-icons'):
    guard = "if(sessionStorage.getItem('archive-auth')!=='1')location.replace('index.html');" if gated else ""
    navblock = f'\n    <nav class="nav" aria-label="Main">{nav_html(current)}\n    </nav>' if gated else ''
    if status is None:
        status = '<span class="tray-status"><span class="dot"></span>nominal</span>'
    extra_css = ''.join(f'\n  <link rel="stylesheet" href="{c}">' for c in css)
    extra_js = ''.join(f'\n  <script src="{s}" defer></script>' for s in scripts)
    main_open = f'<main id="main" class="{main_class}">' if main_class else ''
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <meta name="description" content="{desc}">
  <meta name="theme-color" content="#e8e7e2" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0f1012" media="(prefers-color-scheme: dark)">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:type" content="website">
  <title>{title}</title>
  <link rel="icon" type="image/svg+xml" href="favicon.svg">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <meta name="apple-mobile-web-app-title" content="KSAN">
  <script>try{{{guard}var d=document.documentElement,t=localStorage.getItem('archive-theme'),s=JSON.parse(localStorage.getItem('ksan.settings')||'{{}}');if(t)d.dataset.theme=t;if(s.accent&&s.accent!=='orange')d.dataset.accent=s.accent;if(s.motion==='reduce')d.dataset.motion='reduce'}}catch(e){{}}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap">
  <link rel="stylesheet" href="style.css">{extra_css}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>

  <!-- ================= TOP BAR ================= -->
  <header class="topbar">
    <a class="brand" href="{'desktop.html' if gated else 'index.html'}" aria-label="KSAN home"><span class="brand-mark" aria-hidden="true"></span><span class="brand-text">ksan</span></a>{navblock}
    <div class="tray">
      {status}{tray_extra}
      <span data-clock></span>
      {SEARCH_BTN if gated else ''}{THEME_BTN}{(chr(10) + '      ' + SIGNOUT) if gated else ''}
    </div>
  </header>

  {main_open}{body}{'</main>' if main_class else ''}

  <!-- ================= TASKBAR ================= -->
  <footer class="taskbar">
    <span class="taskbar-label">{ws}</span>
    <div class="tasks" data-tasks></div>
    <span class="taskbar-right" data-uptime>session 00:00:00</span>
  </footer>

  <script src="script.js"></script>{extra_js}
</body>
</html>
'''

def win(title, body, cls='span-12', meta='', wid=''):
    m = f'\n          <span class="win-meta">{meta}</span>' if meta else ''
    i = f' id="{wid}"' if wid else ''
    return f'''
      <section class="win {cls}"{i}>
        <div class="win-bar">
          <span class="win-title">{title}</span>{m}
          {CTRL}
        </div>{body}
      </section>'''

# ============================================================ sign-in (entrance)
signin = '''
  <canvas class="ent-runway" data-runway aria-hidden="true"></canvas>
  <div class="ent-vignette" aria-hidden="true"></div>
  <div class="ent-splash" data-ent-splash role="dialog" aria-modal="true" aria-label="KSAN">
    <div class="ent-hud tl" aria-hidden="true"><b>KSAN</b><span>ws/00 · entrance</span></div>
    <div class="ent-hud tr" aria-hidden="true"><b data-ent-utc>--:--:--Z</b><span data-ent-date></span></div>
    <div class="ent-hud bl" aria-hidden="true"><span data-ent-status>systems · nominal</span></div>
    <div class="ent-hud br" aria-hidden="true"><span>v5 · 2026.12</span></div>
    <div class="ent-center">
      <h1 class="ent-word" aria-label="KSAN"><span>K</span><span>S</span><span>A</span><span>N</span></h1>
      <p class="ent-tag">personal operating system</p>
      <div class="ent-bar" aria-hidden="true"><i data-ent-bar></i></div>
      <button class="ent-go" type="button" data-ent-go>Press <kbd>Enter</kbd> to continue</button>
    </div>
  </div>

  <main id="main" class="ent">
    <section class="ent-card" aria-label="Sign in">
      <span class="ent-mark" aria-hidden="true"></span>
      <h2>Welcome back.</h2>
      <p class="ent-copy">A private archive of builds, notes and machines.</p>
      <form data-signin autocomplete="off" novalidate>
        <input class="input" name="username" type="text" placeholder="Username" aria-label="Username" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" required>
        <input class="input" name="password" type="password" placeholder="Password" aria-label="Password" autocomplete="off" maxlength="128" required>
        <button class="btn primary ent-in" type="submit">Sign in</button>
        <p class="signin-msg" data-msg aria-live="polite"></p>
      </form>
      <div class="ent-alt"><button class="ent-link" type="button" data-guest-in>Look around as a guest</button><span aria-hidden="true">·</span><a class="ent-link" href="demo.html">Demo ↗</a></div>
    </section>
    <section class="ent-term" aria-label="Terminal" data-ent-term>
      <div class="ent-tbar"><i></i><i></i><i></i><span>tty1</span></div>
      <div class="ent-tout" data-ent-out></div>
      <form class="ent-tin" data-ent-in><label data-ent-ps>ksan:~$</label><input name="c" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" aria-label="Terminal input"></form>
    </section>
  </main>
'''
open('index.html', 'w').write(page('ksan', '', 'ws/00', signin, gated=False, status='', main_class='', css=('entrance.css',), scripts=('entrance.js',)))

# ============================================================ projects data (pages)
PROJECTS = [
  dict(slug='majin-cb', id='PRJ-003', name='M.A.J.I.N CB', pill='gold', pilltxt='1st place', feat=True,
       blurb='Landing-gear position, actuation and warning system on a 3D-printed F-22: three ESP32s, three gear servos, a touch-screen controller and a camera. Took 1st place.',
       tags=['ESP32 ×3', 'C++', 'ESP-NOW', 'touch UI', '3D print'],
       phases=[('Proposal & logic', 'done'), ('Breadboard', 'done'), ('Firmware v1', 'done'), ('Airframe print', 'done'), ('Upgrade build', 'done'), ('Competition', 'done')]),
  dict(slug='esp32-radar', id='PRJ-004', name='ESP32 sweeping radar + Wi-Fi dashboard', pill='active', pilltxt='Active',
       blurb='A servo sweeps a distance sensor across an arc while the ESP32 hosts its own Wi-Fi network and streams every reading to a live radar dashboard in the browser.',
       tags=['ESP32', 'servo', 'sensor', 'Wi-Fi', 'dashboard'],
       phases=[('Concept', 'done'), ('Hardware', 'now'), ('Firmware', ''), ('Wi-Fi dashboard', ''), ('Polish', '')]),
]
def pct(p):
    done = sum(1 for _, s in p['phases'] if s == 'done')
    return round(100 * done / len(p['phases']))

# ============================================================ desktop
ICON = {
 'journal': '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M12.5 8H16M12.5 12H16"/>',
 'projects': '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12 4 7.5"/>',
 'garage': '<path d="M3 16v-3.5L5.5 8h11l3.5 4.5V16z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
 'os': '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
 'readme': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m7 10 3 2-3 2M12 15h5"/>',
 'trash': '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
}
def dicon(href, key, label, accent=False):
    return f'''
      <a class="d-icon" href="{href}">
        <span class="d-tile{' accent' if accent else ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">{ICON[key]}</svg></span>{label}
      </a>'''

recent = ''.join(f'''
            <li><a href="{h}"><time>{d}</time><span class="tag {t}">{tl}</span><span class="t">{tt}</span><span class="arrow" aria-hidden="true">→</span></a></li>''' for h, d, t, tl, tt in [
    ('project-esp32-radar.html', '2026-12', 'project', 'Project', 'ESP32 radar: Wi-Fi dashboard in progress'),
    ('garage.html#down', '2026-12', 'project', 'Garage', 'Civic down (alternator) · Camry in service'),
    ('majin.html', '2026-12', 'project', 'Project', 'M.A.J.I.N CB: 1st place · virtual copy online'),
    ('journal.html', '2026-11', 'journal', 'Journal', 'Journal opened'),
])
mini = ''.join(f'''
            <li><a href="project-{p['slug']}.html"><div class="row"><b>{p['name']}</b><span class="pill {p['pill']}">{p['pilltxt']}</span></div><p>{p['blurb']}</p></a></li>''' for p in PROJECTS)

PRIORITY_WIN = '''
        <div class="win-body prio" data-priority>
          <div class="prio-main">
            <span class="prio-label"><span class="prio-lvl" data-p-level></span>Top priority right now</span>
            <h2 class="prio-title" data-p-title>Loading…</h2>
            <p class="prio-detail" data-p-detail></p>
            <div class="prio-meta"><span class="chip-s" data-p-cat></span><span class="chip-s" data-p-due hidden></span><span class="chip-s muted" data-p-updated></span></div>
          </div>
          <div class="prio-next"><span class="label">After that</span><ol data-p-next></ol><a class="btn small" data-p-link href="projects.html" hidden>Open →</a></div>
        </div>'''

LAUNCH = [('journal.html', 'journal', 'Journal'), ('projects.html', 'projects', 'Projects'), ('garage.html', 'garage', 'Garage'), ('academics.html', 'academics', 'Academics'), ('os.html', 'os', 'KSAN OS'), ('klinux.html', 'readme', 'KLinux'), ('chess.html', 'chess', 'Chess'), ('tv.html', 'tv', 'KSAN TV'), ('apps/casino/index.html', 'casino', '<span class="wm"><b>1337</b><sup><b>©</b></sup>&thinsp;Lounge</span>'), ('admin.html', 'admin', 'Admin')]
ICON.update({'academics': '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.6 1.6 3.4 2.4 5.5 2.4s3.9-.8 5.5-2.4V11"/>', 'chess': '<path d="M9 20h6M8 17h8l-1-5h-6zM10 12V9.5L8.5 7.5 10 5h4l1.5 2.5L14 9.5V12"/>', 'tv': '<rect x="3" y="6.5" width="18" height="12.5" rx="2.5"/><path d="m8.5 3 3.5 3.5L15.5 3"/>', 'casino': '<path d="M12 2.8 20.5 12 12 21.2 3.5 12z"/><path d="M12 7.6 16 12l-4 4.4L8 12z"/>', 'admin': '<rect x="3.5" y="4" width="17" height="6" rx="1.5"/><rect x="3.5" y="14" width="17" height="6" rx="1.5"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>'})
launch = ''.join(f'''<a class="dl-i" href="{h}"><span class="d-tile{' accent' if k == 'os' else ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">{ICON[k]}</svg></span><span>{t}</span></a>''' for h, k, t in LAUNCH)

def hcard(g, kids):
    li = ''.join(f'<a href="{h}"><span class="hc-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">{ICON.get(k, ICON["projects"])}</svg></span><span><b>{n}</b><small>{d}</small></span></a>' for h, n, d, k in kids)
    return f'<section class="hc hc-nav"><h2>{g}</h2><div class="hc-links">{li}</div></section>'
ICON.update({'majin': '<path d="M12 3 5 6v5c0 4.4 3 8 7 10 4-2 7-5.6 7-10V6z"/><path d="m9 12 2 2 4-4"/>', 'shop': '<path d="M5 7h14l-1.4 9.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8z"/><path d="M9 7a3 3 0 0 1 6 0"/>', 'gaming': '<rect x="2.5" y="8" width="19" height="10" rx="5"/><path d="M7.5 11v4M5.5 13h4"/><circle cx="15.5" cy="12" r=".9" fill="currentColor"/><circle cx="17.5" cy="14.5" r=".9" fill="currentColor"/>'})
KEYMAP = {'projects.html': 'projects', 'majin.html': 'majin', 'academics.html': 'academics', 'journal.html': 'journal', 'garage.html': 'garage', 'shop.html': 'shop', 'gaming.html': 'gaming', 'apps/casino/index.html': 'casino', 'chess.html': 'chess', 'tv.html': 'tv', 'os.html': 'os', 'klinux.html': 'readme', 'admin.html': 'admin'}
groups = ''.join(hcard(g, [(h, n, d, KEYMAP.get(h, 'projects')) for h, n, d in kids]) for g, kids in NAV[1:])
desktop = f"""
    <div class="home">
      <header class="home-hero">
        <div class="hh-l">
          <p class="hh-k" data-greet>Welcome back</p>
          <h1 class="hh-h"><span data-hclock>--:--</span><small data-hdate></small></h1>
          <p class="hh-p">Notes, builds and machines. Pick up where you left off, or press <kbd>Ctrl K</kbd> to jump anywhere.</p>
        </div>
        <section class="hc hc-prio" aria-label="Top priority">{PRIORITY_WIN}
        </section>
      </header>
      <div class="home-grid">{groups}
      </div>
      <div class="home-row">
        <section class="hc"><h2>Academics</h2><div class="snap" data-dschool><p class="muted">Loading…</p></div><a class="hc-more" href="academics.html">Open academics →</a></section>
        <section class="hc"><h2>Garage <small data-dgsum></small></h2><div class="snap" data-dgarage><p class="muted">Loading…</p></div><a class="hc-more" href="garage.html">Open garage →</a></section>
        <section class="hc"><h2>Recent</h2><ul class="log">{recent}
          </ul></section>
      </div>
    </div>
  """
open('desktop.html', 'w').write(page('home — ksan', 'Desktop', 'ws/01', desktop, main_class='pg home-main', css=('home.css',), scripts=('ksan-config.js', 'garage-data.js', 'car-sketch.js', 'academics.js', 'desktop.js')))

# ============================================================ journal
journal = win('journal', '''

        <div class="split" data-journal>
          <aside class="sidebar" aria-label="Journal index" data-jside></aside>
          <div>
            <h1 class="sr-only">Journal</h1>
            <div data-jlist><p class="jr-empty">Loading entries…</p></div>
            <noscript><p>The journal needs JavaScript. Entries are listed in journal-data.js.</p></noscript>
          </div>
        </div>''', 'span-12', '<span data-jcount></span> entries')
open('journal.html', 'w').write(page('journal — ksan', 'Journal', 'ws/02', '\n    <div class="windows">' + journal + '\n    </div>\n  ', scripts=('journal-data.js', 'journal.js')))

# ============================================================ projects index
def card(p):
    t = ''.join(f'<span class="tag plain">{x}</span>' for x in p['tags'])
    now = next((n for n, s in p['phases'] if s == 'now'), 'Complete')
    return f'''
            <a class="card{' gold' if p.get('feat') else ''}" href="project-{p['slug']}.html">
              <div class="thumb" aria-hidden="true"><span class="id">{p['id']}</span>{'<span class="trophy">1st place · December 2026</span>' if p.get('feat') else '<span>photo pending</span>'}</div>
              <div class="card-body">
                <div class="row"><h3>{p['name']}</h3><span class="pill {p['pill']}">{p['pilltxt']}</span></div>
                <p>{p['blurb']}</p>
                <div class="card-phase"><span>{now}</span><span>{pct(p)}%</span></div>
                <div class="progress" role="progressbar" aria-label="Phases complete" aria-valuenow="{pct(p)}" aria-valuemin="0" aria-valuemax="100"><i style="--p:{pct(p)}%"></i></div>
                <div class="stack">{t}</div>
              </div>
            </a>'''
projects = win('projects/', f'''
        <div class="win-body">
          <h1 class="sr-only">Projects</h1>
          <!-- Add a project: copy one <a class="card"> and make a matching project-*.html page.
               Progress = phases marked done on that project's page. -->
          <div class="cards">{''.join(card(p) for p in PROJECTS)}
          </div>
        </div>''', 'span-12', '<span data-count=".card"></span> items')
open('projects.html', 'w').write(page('projects — ksan', 'Projects', 'ws/03', '\n    <div class="windows">' + projects + '\n    </div>\n  '))

# ============================================================ project pages
def phases_html(p):
    return '<ol class="phases">' + ''.join(f'<li class="{s}">{n}</li>' for n, s in p['phases']) + '</ol>'

def project_page(p, body, nxt, scripts=()):
    content = f'''
    <article class="win reader">
      <div class="win-bar">
        <span class="win-title">~/projects/{p['slug']}.txt</span>
        <span class="win-meta">{pct(p)}% of phases complete</span>
        {CTRL}
      </div>
      <div class="prose">
        <header class="post-head">
          <div class="entry-head"><span class="date">{p['id']}</span><span class="pill {p['pill']}">{p['pilltxt']}</span></div>
          <h1>{p['name']}</h1>
          <p style="margin:14px 0 0;color:var(--muted)">{p['blurb']}</p>
        </header>
        {phases_html(p)}
{body}
      </div>
      <nav class="pager" aria-label="More projects">
        <a href="projects.html"><span>← back</span>All projects</a>
        <a href="project-{nxt['slug']}.html"><span>next →</span>{nxt['name']}</a>
      </nav>
    </article>
  '''
    open(f"project-{p['slug']}.html", 'w').write(page(f"{p['name']} — ksan", 'Projects', 'ws/03', content, scripts=scripts))

GEAR_DIAGRAM = '''<figure class="diagram">
          <svg viewBox="0 0 640 210" role="img" aria-label="Block diagram: selector and position switches feed the ESP32, which drives two servos, four status LEDs and a buzzer">
            <g font-family="Geist Mono, monospace" font-size="11" fill="currentColor">
              <g fill="none" stroke="currentColor" stroke-width="1.4">
                <rect x="10" y="20" width="150" height="44" rx="8"/><rect x="10" y="84" width="150" height="44" rx="8"/><rect x="10" y="148" width="150" height="44" rx="8"/>
                <rect x="250" y="62" width="140" height="88" rx="10" stroke-width="2"/>
                <rect x="480" y="20" width="150" height="44" rx="8"/><rect x="480" y="84" width="150" height="44" rx="8"/><rect x="480" y="148" width="150" height="44" rx="8"/>
                <path d="M160 42h60v50h30M160 106h90M160 170h60v-50h30M390 92h40v-50h50M390 106h90M390 120h40v50h50"/>
              </g>
              <text x="24" y="47">Gear selector · SPDT</text><text x="24" y="111">Position switch A</text><text x="24" y="175">Position switch B</text>
              <text x="272" y="100" font-size="13" font-weight="600">ESP32</text><text x="272" y="120" fill-opacity=".6">WROOM-32</text>
              <text x="494" y="47">SG90 servo ×2</text><text x="494" y="111">Status LEDs ×4</text><text x="494" y="175">Active buzzer</text>
            </g>
            <circle cx="390" cy="106" r="3" fill="#ff4f00"/>
          </svg>
          <figcaption>FIG. 01: system overview. Inputs on the left, outputs on the right.</figcaption>
        </figure>'''

project_page(PROJECTS[0], f'''
        <div class="gold-banner"><b>1st place</b><span>Upgraded build, competition demo, December 2026</span><a class="btn" href="majin.html">Launch the virtual M.A.J.I.N CB →</a></div>
        <h2>What it is</h2>
        <p><b>M.A.J.I.N CB</b> (Monitoring &amp; Actuation Joint Interface Control Board) models an aircraft landing-gear indication system on a 3D-printed F-22. A gear lever commands the gear, SG90 servos move the legs, microswitches confirm the main gear is down, and lamps report the result exactly the way a cockpit gear panel does.</p>
        {GEAR_DIAGRAM}
        <h2>The upgrade that won</h2>
        <table class="spec-table">
          <tr><th>Controllers</th><td>Three ESP32s: U1 hub (DevKit V1) owns the gear; U2 2.8 in touch display; U3 ESP32-CAM watching the undercarriage</td></tr>
          <tr><th>Gear</th><td>Three SG90 servos (nose, left main, right main), 5 ms per degree, 0.45 s travel</td></tr>
          <tr><th>Inputs</th><td>Gear lever, power switch, fault-inject switch, two position microswitches, touch screen</td></tr>
          <tr><th>Indication</th><td>Blue, yellow, three greens and red, plus sounds through a speaker on U2</td></tr>
          <tr><th>Links</th><td>ESP-NOW between U1 and U2 with a CRC on every packet; MJPEG video from U3; read-only phone dashboard</td></tr>
          <tr><th>Testing</th><td>43 simulated checks and a 4,000-event randomised run on U1, 61 checks on U2</td></tr>
        </table>
        <h2>Indication logic</h2>
        <p class="callout mono">BLUE = <span class="ov">C</span> · RED = C · <span class="ov">A · B · <span class="ov">F</span></span> = C · (<span class="ov">A</span> + <span class="ov">B</span> + F)</p>
        <p>C is the commanded position, A and B the position switches, F an injected fault. Red only ever lights when the gear is commanded down and not confirmed, which a randomised test of 4,000 events confirmed.</p>
        <p><a class="btn" href="majin.html">Open the virtual copy: run the lever, inject a fault, browse the firmware →</a></p>''', PROJECTS[1])

project_page(PROJECTS[1], '''
        <h2>What it is</h2>
        <p>A small servo sweeps a distance sensor back and forth across an arc. At every step the ESP32 reads the angle and the distance and sends the pair to a dashboard, which plots it the way a radar scope does: a rotating sweep line, with echoes that fade as it moves on.</p>
        <figure class="diagram radar-fig">
          <canvas class="radar-canvas" data-radar width="640" height="360" aria-label="Simulated radar sweep"></canvas>
          <figcaption>FIG. 01: simulated preview of the dashboard. Live data replaces the simulated echoes once the firmware streams real readings.</figcaption>
        </figure>
        <h2>Wi-Fi dashboard</h2>
        <p>The ESP32 runs its own access point, so any phone or laptop that joins it can open the dashboard in a browser. No app and no router needed. Each sweep step arrives as an angle and a distance and is drawn on the scope as it comes in.</p>
        <h2>Signal path</h2>
        <table class="spec-table">
          <tr><th>Controller</th><td>ESP32</td></tr>
          <tr><th>Sweep</th><td>Hobby servo stepping across the arc</td></tr>
          <tr><th>Ranging</th><td>Distance sensor on the servo horn (model and wiring to be logged here)</td></tr>
          <tr><th>Output</th><td>Angle + distance per step, streamed over the ESP32's own Wi-Fi to a web dashboard</td></tr>
        </table>
        <h2>Build log</h2>
        <p class="callout">Hardware phase in progress. Log the sensor, servo pins, sweep step and refresh rate here as they're settled.</p>''', PROJECTS[0], scripts=('radar.js',))

exec(open('/home/claude/ksan-src/majin_page.py').read())
# the virtual MAJIN CB page ships later: strip links to it until majin.html exists
import os, re
if not os.path.exists('majin.html'):
    for fn in ('project-majin-cb.html', 'desktop.html', 'os.html'):
        if os.path.exists(fn):
            t = open(fn).read()
            t = re.sub(r'<a class="btn" href="majin.html">[^<]*</a>', '', t)
            t = re.sub(r'<p><a class="btn" href="majin.html">[^<]*</a></p>', '', t)
            t = t.replace('href="majin.html"', 'href="project-majin-cb.html"')
            open(fn, 'w').write(t)

# keep post.html as an unlinked template
template = '''
    <!-- TEMPLATE: copy this file to project-yourname.html, then link it from projects.html -->
    <article class="win reader">
      <div class="win-bar">
        <span class="win-title">~/projects/template.txt</span>
        <span class="win-meta">template</span>
        ''' + CTRL + '''
      </div>
      <div class="prose">
        <header class="post-head">
          <div class="entry-head"><span class="date">PRJ-000</span><span class="pill active">Active</span></div>
          <h1>Project title</h1>
        </header>
        <ol class="phases"><li class="done">Phase one</li><li class="now">Phase two</li><li>Phase three</li></ol>
        <h2>A section heading</h2>
        <p>Paragraphs, <a href="projects.html">links</a>, <code>inline code</code>, lists, tables and figures are all styled.</p>
        <table class="spec-table"><tr><th>Label</th><td>Value</td></tr></table>
        <pre><code>// code block</code></pre>
      </div>
      <nav class="pager"><a href="projects.html"><span>← back</span>All projects</a><a href="desktop.html"><span>home →</span>Desktop</a></nav>
    </article>
  '''
open('post.html', 'w').write(page('template — ksan', 'Projects', 'ws/03', template))

# ============================================================ 404
nf = '''
  <main id="main" class="dialog-wrap">
    <section class="win dialog" role="alertdialog" aria-labelledby="err-title" aria-describedby="err-desc">
      <div class="win-bar">
        <span class="win-title">system — error</span>
        <span class="win-ctrl"><button data-close aria-label="Close" onclick="location.href='desktop.html'"></button></span>
      </div>
      <div class="win-body">
        <svg class="warn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4.5M12 17v.5"/></svg>
        <div>
          <h1 id="err-title">File not found in archive</h1>
          <p id="err-desc">The page you asked for was moved, deleted, or never existed.</p>
          <p class="code">ERR_404 · FILE_NOT_FOUND</p>
        </div>
      </div>
      <div class="actions">
        <a class="btn" href="journal.html">Open journal</a>
        <a class="btn primary" href="desktop.html">Return to desktop</a>
      </div>
    </section>
  </main>
'''
open('not_found.html', 'w').write(page('404 — ksan', '', 'ws/00', nf, gated=False, main_class='',
     status='<span class="tray-status"><span class="dot" style="background:var(--accent)"></span>fault</span>'))

# ============================================================ garage shell
exec(open('/home/claude/ksan-src/garage_page.py').read())
# ============================================================ OS shell
exec(open('/home/claude/ksan-src/os_page.py').read())
exec(open('/home/claude/ksan-src/school_pages.py').read())
exec(open('/home/claude/ksan-src/extra_pages.py').read())
print('built')
