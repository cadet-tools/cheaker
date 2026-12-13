/* CHEAKER izvēlne: iestatījumi, atjauninājumi, sadaļas (arī Word/PowerPoint panelī) */
(function () {
  const office = /[?&]office=1\b/i.test(location.search);
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ck-menu-btn'; btn.setAttribute('aria-label', 'Izvēlne'); btn.innerHTML = '☰';
  const pop = document.createElement('div'); pop.className = 'ck-menu'; pop.hidden = true;
  const ver = () => (typeof VERSION !== 'undefined' ? VERSION.split(' ')[0] : '');
  function draw() {
    const persist = !office && (() => { try { return localStorage.getItem('cheaker-persist') === '1'; } catch (e) { return false; } })();
    pop.innerHTML = `<div class="ckm-h">CHEAKER <span>v${ver()}</span></div>
      <button data-m="check">↻ Pārbaudīt atjauninājumus</button>
      <button data-m="force">⟳ Piespiedu atjaunināšana <small>ielādē visus failus no jauna</small></button>
      <hr>
      <button data-m="theme">◐ Gaišā / tumšā tēma</button>
      ${office ? '' : `<button data-m="persist">${persist ? '☑' : '☐'} Saglabāt rezultātus pārlūkā</button>`}
      <hr>
      ${office ? '<button data-m="orig">📂 Pārbaudīt oriģinālo failu</button><button data-m="rerun">🔍 Pārbaudīt atvērto vēlreiz</button><hr>' : ''}
      <button data-m="tab" data-v="instrukcija">📘 Instrukcija</button>
      <button data-m="tab" data-v="par">ℹ Par rīku</button>
      <button data-m="tab" data-v="privatums">🔒 Privātums</button>
      <button data-m="tab" data-v="zurnals">🧾 Žurnāls</button>`;
  }
  btn.addEventListener('click', e => { e.stopPropagation(); if (pop.hidden) { draw(); pop.hidden = false; } else pop.hidden = true; });
  document.addEventListener('click', e => { if (!pop.hidden && !e.target.closest('.ck-menu')) pop.hidden = true; });
  pop.addEventListener('click', e => {
    const b = e.target.closest('button[data-m]'); if (!b) return; const m = b.dataset.m; pop.hidden = true;
    if (m === 'check') window.ckCheckUpdate && window.ckCheckUpdate(true);
    else if (m === 'force') window.ckHardReload && window.ckHardReload();
    else if (m === 'theme') document.getElementById('theme')?.click();
    else if (m === 'persist') document.getElementById('persist')?.click();
    else if (m === 'orig') document.getElementById('file')?.click();
    else if (m === 'rerun') document.querySelector('.office-bar .ob-btn')?.click();
    else if (m === 'tab') {
      if (office) document.documentElement.classList.add('office-tab');
      if (typeof showTab === 'function') showTab(b.dataset.v, true); else location.hash = b.dataset.v;
      window.scrollTo(0, 0);
    }
  });
  function mount() {
    const host = office ? document.querySelector('.office-bar') : document.querySelector('.top-row');
    if (!host) return setTimeout(mount, 200);
    if (office) host.appendChild(btn); else host.insertBefore(btn, document.getElementById('theme'));
    document.body.appendChild(pop);
  }
  mount();
  // Office panelī: atgriešanās uz pārbaudi no sadaļas
  if (office) addEventListener('hashchange', () => { if (/^#?parbaude$|^$/.test(location.hash)) document.documentElement.classList.remove('office-tab'); });
})();
