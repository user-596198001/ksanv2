# executed from build.py: writes os.html (the shell; os.js builds everything inside it)
os_tray = '''
      <button class="icon-btn tray-search" type="button" data-search aria-label="Open command palette (Ctrl K)" title="Search · Ctrl K">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><span class="kbd">Ctrl K</span>
      </button>
      <button class="icon-btn" type="button" data-bell aria-label="Notifications" aria-expanded="false" aria-controls="notif-panel" title="Notifications">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg><b class="bell-n" data-bell-n hidden></b>
      </button>'''

os_body = '''
  <main id="main" class="os" data-os tabindex="-1" aria-label="KSAN OS desktop">
    <h1 class="sr-only">KSAN OS</h1>
    <div class="os-clock" aria-hidden="true"><b data-os-time>--:--</b><span data-os-date></span></div>
    <nav class="os-icons" data-icons aria-label="Desktop shortcuts"></nav>
    <aside class="widgets" data-widgets aria-label="Widgets"></aside>
    <div class="os-layer" data-layer></div>
    <nav class="dock" data-dock aria-label="Dock"></nav>
    <svg class="plane" data-plane viewBox="0 0 24 24" aria-hidden="true"><path d="M2 11.5 21 4l-5.5 16-3.2-6.3z"/><path d="m12.3 13.7 8.7-9.7"/></svg>
  </main>

  <ul class="ctx" data-ctx role="menu" aria-label="Desktop menu" hidden></ul>

  <div class="palette" data-palette hidden>
    <div class="pal-scrim" data-pal-scrim></div>
    <div class="pal-box" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="pal-in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input data-pal-in type="text" maxlength="60" placeholder="Search apps, pages, actions and notes…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="pal-list" autocomplete="off" spellcheck="false"></div>
      <ul class="pal-list" id="pal-list" data-pal-list role="listbox" aria-label="Results"></ul>
      <div class="pal-foot"><span><b>↑↓</b> move</span><span><b>↵</b> open</span><span><b>esc</b> close</span></div>
    </div>
  </div>

  <aside class="notif-panel" id="notif-panel" data-notif hidden aria-label="Notifications">
    <header><b>Notifications</b><button type="button" class="btn small" data-notif-clear>Clear all</button></header>
    <ul data-notif-list></ul>
  </aside>
  <div class="toasts" data-toasts aria-live="polite"></div>
'''
open('os.html', 'w').write(page('os — ksan', 'OS', 'ws/05', os_body, css=('os.css', 'term.css', 'os3.css'), scripts=('ksan-config.js', 'garage-data.js', 'car-sketch.js', 'radar.js', 'os-data.js', 'os.js', 'terminal.js'), tray_extra=os_tray, main_class=''))
