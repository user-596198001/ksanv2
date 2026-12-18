# executed from build.py: writes garage.html (v4 layout)
garage_body = '''
    <section class="gv" aria-labelledby="gv-h" data-gv>
      <header class="gv-head">
        <div><span class="gv-k">ksan · garage</span><h1 id="gv-h">Garage</h1></div>
        <div class="gv-sum" data-gv-sum></div>
        <div class="gv-filter" role="tablist" aria-label="Show" data-gv-filter>
          <button type="button" role="tab" data-f="all">All</button>
          <button type="button" role="tab" data-f="owned">Owned</button>
          <button type="button" role="tab" data-f="target">Next up</button>
          <button type="button" role="tab" data-f="dream">Dream</button>
        </div>
      </header>
      <div class="gv-body">
        <nav class="gv-list" aria-label="Vehicles" data-gv-list></nav>
        <article class="gv-detail" data-gv-detail aria-live="polite"></article>
      </div>
    </section>
  <!-- Vehicles are listed in garage-data.js -->
'''
open('garage.html', 'w').write(page('garage — ksan', 'Garage', 'ws/04', garage_body, css=('garage.css',), scripts=('garage-data.js', 'car-sketch.js', 'garage.js'), main_class='pg gv-page'))
