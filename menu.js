/* CHEAKER izvēlne: iestatījumi, atjauninājumi, sadaļas (arī Word/PowerPoint panelī) */
(function () {
  const office = /[?&]office=1\b/i.test(location.search);
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ck-menu-btn'; btn.setAttribute('aria-label', 'Izvēlne'); btn.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-menu"/></svg>';
  const pop = document.createElement('div'); pop.className = 'ck-menu'; pop.hidden = true;
  const ic = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const ver = () => (typeof VERSION !== 'undefined' ? VERSION.split(' ')[0] : '');
  function draw() {
    const persist = !office && (() => { try { return localStorage.getItem('cheaker-persist') === '1'; } catch (e) { return false; } })();
    pop.innerHTML = `<div class="ckm-h"><svg class="logo logo-sm" viewBox="0 0 64 64" aria-hidden="true"><use href="#ico-cheaker"/></svg> CHEAKER <span>v${ver()}</span></div>
      <button data-m="check">${ic('reset')}Pārbaudīt atjauninājumus</button>
      <button data-m="force">${ic('force')}<span>Piespiedu atjaunināšana<small>ielādē visus failus no jauna</small></span></button>
      <hr>
      ${office ? '' : `<button data-m="arch">${ic('list')}<span>Darbu arhīvs<small>salīdzināšana ar iepriekš pārbaudītajiem</small></span></button>`}
      <button data-m="theme">${ic('theme')}Gaišā / tumšā tēma</button>
      ${office ? '' : `<button data-m="persist">${ic(persist ? 'check' : 'save')}Saglabāt rezultātus pārlūkā${persist ? ' — ieslēgts' : ''}</button>`}
      <hr>
      ${office ? `<button data-m="mark">${ic('edit')}<span>Iezīmēt PowerPoint<small>atver kopiju ar sarkaniem rāmjiem ap atrasto</small></span></button><button data-m="orig">${ic('folder')}Pārbaudīt oriģinālo failu</button><button data-m="rerun">${ic('scan')}Pārbaudīt atvērto vēlreiz</button><hr>` : ''}
      <button data-m="tab" data-v="instrukcija">${ic('book')}Instrukcija</button>
      <button data-m="tab" data-v="par">${ic('info')}Par rīku</button>
      <button data-m="tab" data-v="privatums">${ic('shield')}Privātums</button>
      <button data-m="tab" data-v="zurnals">${ic('list')}Žurnāls</button>`;
  }
  btn.addEventListener('click', e => { e.stopPropagation(); if (pop.hidden) { draw(); pop.hidden = false; } else pop.hidden = true; });
  document.addEventListener('click', e => { if (!pop.hidden && !e.target.closest('.ck-menu')) pop.hidden = true; });
  pop.addEventListener('click', e => {
    const b = e.target.closest('button[data-m]'); if (!b) return; const m = b.dataset.m; pop.hidden = true;
    if (m === 'check') window.ckCheckUpdate && window.ckCheckUpdate(true);
    else if (m === 'force') window.ckHardReload && window.ckHardReload();
    else if (m === 'arch') window.ckArchiveDialog && window.ckArchiveDialog();
    else if (m === 'theme') document.getElementById('theme')?.click();
    else if (m === 'persist') document.getElementById('persist')?.click();
    else if (m === 'mark') { const r = (typeof results !== 'undefined') && results[results.length - 1]; if (r && window.ckMarkedCopy) window.ckMarkedCopy(r); }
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
