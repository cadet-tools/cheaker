/* CHEAKER Word / PowerPoint sānu panelis (Office Add-in).
   Atverot (?office=1) ielādē Office.js, nolasa atvērto dokumentu/prezentāciju kā .docx/.pptx un pārbauda to. */
(function () {
  if (!/[?&]office=1\b/i.test(location.search)) return;
  document.documentElement.classList.add('office-mode');
  let name = '', ext = 'docx', ready = false;
  const bar = document.createElement('div'); bar.className = 'office-bar';
  bar.innerHTML = '<span class="ob-dot"></span><span class="ob-t">Savienojas ar Office…</span><button type="button" class="ob-btn" disabled>Pārbaudīt vēlreiz</button>';
  document.body.insertBefore(bar, document.body.firstChild);
  const say = t => { bar.querySelector('.ob-t').textContent = t; };
  const btn = bar.querySelector('.ob-btn');
  const s = document.createElement('script'); s.src = 'https://appsforoffice.microsoft.com/lib/1/hosted/office.js';
  s.onerror = () => say('Neizdevās ielādēt Office.js — pārbaudi interneta savienojumu.');
  s.onload = () => Office.onReady(info => {
    const H = Office.HostType;
    if (info.host !== H.Word && info.host !== H.PowerPoint) return say('Šis panelis strādā Word un PowerPoint.');
    ext = info.host === H.PowerPoint ? 'pptx' : 'docx';
    const url = Office.context.document.url || '';
    name = decodeURIComponent(url.split(/[\\/]/).pop() || '').replace(/\?.*$/, '') || (ext === 'pptx' ? 'Prezentācija' : 'Dokuments');
    if (!new RegExp('\\.' + ext + '$', 'i').test(name)) name = name.replace(/\.[a-z0-9]+$/i, '') + '.' + ext;
    ready = true; bar.classList.add('on'); btn.disabled = false; run();
  });
  document.head.appendChild(s);
  function getFile() {
    return new Promise((res, rej) => Office.context.document.getFileAsync(Office.FileType.Compressed, { sliceSize: 4194304 }, r => {
      if (r.status !== Office.AsyncResultStatus.Succeeded) return rej(new Error(r.error && r.error.message || 'neizdevās nolasīt'));
      const f = r.value, n = f.sliceCount, parts = []; let i = 0;
      const next = () => f.getSliceAsync(i, sl => {
        if (sl.status !== Office.AsyncResultStatus.Succeeded) { f.closeAsync(); return rej(new Error(sl.error && sl.error.message || 'kļūda')); }
        parts.push(new Uint8Array(sl.value.data)); if (++i < n) next(); else { f.closeAsync(); res(new File(parts, name, { type: ext === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); }
      });
      next();
    }));
  }
  async function run() {
    if (!ready) return; btn.disabled = true; say('Nolasa ' + name + '…');
    try {
      const file = await getFile();
      if (typeof results !== 'undefined') results.length = 0; // panelī — tikai šis fails
      await handleFiles([file]);
      try { if (typeof renderAll === 'function') renderAll(); } catch (e) { }
      // atver rezultāta kartīti uzreiz
      setTimeout(() => { const hd = document.querySelector('article.card:last-of-type .card-hd') || [...document.querySelectorAll('article.card .card-hd')].pop(); const card = hd && hd.closest('article.card'); if (hd && card && !card.classList.contains('open')) hd.click(); if (card) card.scrollIntoView({ block: 'start' }); }, 150);
      say(name + ' · pārbaudīts ' + new Date().toLocaleTimeString('lv-LV', { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      const m = String(e.message || '');
      say(/permission/i.test(m) ? 'Vecs CHEAKER pievienojuma fails — lejupielādē jauno cheaker-office.xml (Instrukcija), aizvieto to mapē un pārstartē programmu.' : 'Kļūda: ' + m);
    }
    btn.disabled = false;
  }
  btn.addEventListener('click', run);
})();
