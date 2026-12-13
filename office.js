/* CHEAKER Word / PowerPoint sānu panelis (Office Add-in).
   Atverot (?office=1) ielādē Office.js, nolasa atvērto dokumentu/prezentāciju kā .docx/.pptx un pārbauda to. */
(function () {
  if (!/[?&]office=1\b/i.test(location.search)) return;
  document.documentElement.classList.add('office-mode');
  let name = '', ext = 'docx', ready = false;
  const bar = document.createElement('div'); bar.className = 'office-bar';
  bar.innerHTML = '<span class="ob-dot"></span><span class="ob-t">Savienojas ar Office…</span><button type="button" class="ob-ver" title="Pārbaudīt atjauninājumus">v' + (typeof VERSION !== 'undefined' ? VERSION.split(' ')[0] : '') + '</button><button type="button" class="ob-btn" disabled>Pārbaudīt vēlreiz</button>';
  const mk = document.createElement('button'); mk.type = 'button'; mk.className = 'ob-mark'; mk.textContent = 'Iezīmēt PowerPoint'; mk.hidden = true; mk.title = 'Atvērt prezentācijas kopiju, kurā atrastie elementi apvilkti ar sarkanu rāmi';
  mk.addEventListener('click', () => { const r = results[results.length - 1]; if (r && window.ckMarkedCopy) window.ckMarkedCopy(r, mk); });
  bar.querySelector('.ob-ver').addEventListener('click', () => window.ckCheckUpdate && window.ckCheckUpdate(true));
  document.body.insertBefore(bar, document.body.firstChild);
  const warn = document.createElement('div'); warn.className = 'office-warn';
  warn.innerHTML = '⚠ Arī ja atvērts oriģinālais fails, PowerPoint/Word panelim iedod <b>no jauna saglabātu versiju</b>: “Saglabāja” kļūst par tevi, “Mainīts” — par pašreizējo laiku, var mainīties lietotne un rediģēšanas laiks. Tāpēc AI pēdu līmenis var būt <b>zemāks</b> nekā, pārbaudot failu no diska. <button type="button" class="ow-orig">Pārbaudīt oriģinālo failu</button>';
  bar.after(warn);
  warn.querySelector('.ow-orig').addEventListener('click', () => { const f = document.getElementById('file'); if (f) f.click(); });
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
    ready = true; bar.classList.add('on'); btn.disabled = false; if (ext === 'pptx') { mk.hidden = false; btn.after(mk); } run();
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
      // Office kopijā PowerPoint/Word katru reizi pieskaita savu rediģēšanas laiku, revīziju u.c. Lai līmenis nemainītos,
      // šīs pazīmes ņem no PIRMĀS pārbaudes (tā ir vistuvāk oriģinālam) un glabā šajā datorā.
      try { const r = results[results.length - 1]; const VOL = /Rediģēšanas laiks|Ilgs rediģēšanas|saglabāšanas reiž|Izveidoja un saglabāja dažādi|Unix sistēmā|Nav saglabāts PowerPoint|vienā sekundē/i;
        if (r && r.signals) {
          const created = (r.meta.find(m => m[1] === 'Izveidots') || [])[2] || '', key = 'ck-first:' + name + '|' + created;
          const plain = s => String(s.t).replace(/<[^>]+>/g, '');
          let first = null; try { first = JSON.parse(localStorage.getItem(key)); } catch (e) { }
          if (!first) { first = { at: Date.now(), sig: r.signals.filter(s => VOL.test(plain(s))) }; try { localStorage.setItem(key, JSON.stringify(first)); } catch (e) { } }
          else {
            r.signals = r.signals.filter(s => !VOL.test(plain(s))).concat(first.sig);
            (r.notes = r.notes || []).push('Rediģēšanas laika un saglabāšanas pazīmes ņemtas no pirmās pārbaudes šajā datorā (' + new Date(first.at).toLocaleString('lv-LV') + '), jo PowerPoint/Word tās katru reizi pārraksta. Pilnam vērtējumam — “Pārbaudīt oriģinālo failu”.');
            if (typeof verdict === 'function') verdict(r); if (typeof renderAll === 'function') renderAll();
          }
        } } catch (e) { console.warn(e); }
      setTimeout(buildNav, 400);
      // atzīmē laukus, kurus pārrakstīja pati Office programma
      try { const r = results[results.length - 1], now = Date.now(); if (r && r.meta) r.meta.forEach(row => { if (/^(Mainīts|Pēdējais saglabāja)$/.test(row[1])) { const d = Date.parse(String(row[2]).match(/\((\d{4}-[^)]+)\)/)?.[1] || ''); if (row[1] === 'Pēdējais saglabāja' || (d && Math.abs(now - d) < 15 * 60000)) row[2] = row[2] + ' — iespējams, pārrakstīja Office panelis'; } }); } catch (e) { }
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
  // Ātrā navigācija pa rezultāta sadaļām — nav jāritina viss panelis
  const NAV = [[/AI pēdas/, 'Pazīmes'], [/Slēptie elementi/, 'Slēptie'], [/Avoti un atsauces/, 'Avoti'], [/^\s*Fonti/, 'Fonti'], [/Kā saturs ievietots/, 'Izcelsme'], [/Rakstīšanas vēsture/, 'Vēsture'], [/Jautājumi aizstāvēšanai/, 'Aizstāvēšana'], [/Jautājumi sarunai/, 'Jautājumi'], [/AI vērtējums/, 'AI vērtējums'], [/Valoda un loģika/, 'Valoda'], [/Satura un stila/, 'Stils'], [/Akadēmiskā darba/, 'Atsauces'], [/Kopsavilkums izglītojamajam/, 'Kopsavilkums'], [/Metadati/, 'Metadati'], [/Saturs — teksts/, 'Teksts'], [/Attēli un mediji/, 'Attēli'], [/Tehniskā/, 'Tehniskā']];
  function buildNav() {
    const card = [...document.querySelectorAll('article.card')].pop(); if (!card) return;
    let nav = document.querySelector('.office-nav'); if (!nav) { nav = document.createElement('div'); nav.className = 'office-nav'; (document.querySelector('.office-warn') || bar).after(nav); }
    const sums = [...card.querySelectorAll('.card-body details > summary')].filter(s => !s.closest('details details'));
    const items = [];
    NAV.forEach(([re, label]) => { const s = sums.find(x => re.test(x.textContent)); if (!s || items.some(i => i.s === s)) return; const n = (s.textContent.match(/\((\d+)/) || s.textContent.match(/— (\d+)/) || [])[1]; items.push({ s, label, n }); });
    items.sort((a, b2) => (a.s.compareDocumentPosition(b2.s) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1); // tādā secībā kā lapā
    const level = (card.querySelector('.badge') || {}).textContent || '';
    nav.innerHTML = `<button type="button" data-top="1" class="${/AUGSTA/.test(level) ? 'hi' : ''}">${level.replace('AI pēdas: ', '') || 'Sākums'}</button>` + items.map((it, k) => `<button type="button" data-k="${k}">${it.label}${it.n ? `<b>${it.n}</b>` : ''}</button>`).join('');
    nav.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      const go = el => window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - stickBottom() - 6), behavior: 'smooth' });
      if (b.dataset.top) { go(card); return; }
      const it = items[+b.dataset.k], d = it.s.parentElement; window.__navT = d; if (!d.open) d.open = true;
      go(d); };
    fitSticky();
  }
  // Lipīgās joslas: navigācija sākas tieši zem joslas (josla šaurā panelī var būt 2 rindās), un ritināšana ņem vērā abu īsto augstumu
  function stickBottom() { let m = 0; document.querySelectorAll('.office-bar, .office-warn, .office-nav').forEach(el => { if (!el.offsetHeight) return; const s = getComputedStyle(el); if (s.position !== 'sticky' && s.position !== 'fixed') return; m = Math.max(m, el.getBoundingClientRect().bottom); }); return m || (bar.offsetHeight || 0); }
  function fitSticky() { const nav = document.querySelector('.office-nav'); const h = bar.offsetHeight || 0; if (nav) nav.style.top = h + 'px'; document.documentElement.style.setProperty('--ck-stick', (h + (nav ? nav.offsetHeight : 0) + 8) + 'px'); }
  try { new ResizeObserver(fitSticky).observe(bar); } catch (e) { } addEventListener('resize', fitSticky);
  window.ckStickBottom = stickBottom;
  window.ckBuildNav = buildNav;
})();

/* Navigācija Word / PowerPoint: klikšķis uz vietas, attēla, ūdenszīmes vai piezīmēm atver to pašā dokumentā */
(function () {
  if (!/[?&]office=1\b/i.test(location.search)) return;
  const toast = m => { const b = document.querySelector('.office-bar .ob-t'); if (b) { const old = b.textContent; b.textContent = m; setTimeout(() => { if (b.textContent === m) b.textContent = old; }, 5000); } };
  const qs = q => { q = String(q || '').replace(/[…„”“"]/g, ' ').replace(/[\^*?<>]/g, ' ').replace(/\s+/g, ' ').trim(); const w = q.split(' '); return [...new Set([q.slice(0, 200), w.slice(0, 10).join(' '), w.slice(0, 5).join(' ')])].filter(x => x.length > 3); };
  window.ckOfficeGoto = async function (r, where, quote, w, m) {
    if (!window.Office || !Office.context || !Office.context.document) return;
    const isPpt = Office.context.host === Office.HostType.PowerPoint || /PowerPoint/.test(r && r.kind || '');
    where = String(where || '');
    try {
      if (isPpt) {
        const n = (w && w.slide) || +((where.match(/Slaids\s+(\d+)/) || [])[1] || 0);
        if (!n) return;
        const go = (id, type) => new Promise(res => { try { Office.context.document.goToByIdAsync(id, type, x => res(x && x.status === Office.AsyncResultStatus.Succeeded ? '' : (x && x.error && x.error.message) || 'kļūda')); } catch (e) { res(e.message); } });
        // 1) pēc slaida ID (no prezentācijas), 2) pēc numura, 3) pirmais + “nākamais” n−1 reizes
        let err = 'nav ID'; const sid = r && r.slideIds && r.slideIds[n - 1];
        if (sid) err = await go(sid, Office.GoToType.Slide);
        if (err) err = await go(n, Office.GoToType.Index);
        if (err && Office.Index) { err = await go(Office.Index.First, Office.GoToType.Index); for (let k = 1; !err && k < n; k++) err = await go(Office.Index.Next, Office.GoToType.Index); }
        const tgt = window.slideTarget ? slideTarget(r, n, { quote, where, path: m && m.path }).t : null;
        // Microsoft 365 / tīmeklī: atlasa pašu elementu un tekstu PowerPoint
        if (Office.context.requirements && Office.context.requirements.isSetSupported('PowerPointApi', '1.5') && window.PowerPoint) {
          try { await PowerPoint.run(async ctx => {
            const sl = ctx.presentation.slides; sl.load('items/id'); await ctx.sync(); const s = sl.items[n - 1]; if (!s) return;
            ctx.presentation.setSelectedSlides([s.id]); await ctx.sync(); if (!tgt) return;
            const sh = s.shapes; sh.load('items/id,items/name'); await ctx.sync();
            const hit = sh.items.find(x => x.name === tgt.name); if (!hit) return;
            s.setSelectedShapes([hit.id]); await ctx.sync();
            if (tgt.kind === 'text' && quote) { const tr = hit.textFrame.textRange; tr.load('text'); await ctx.sync(); const q = String(quote).replace(/^…|…$/g, '').trim().slice(0, 60); const k = tr.text.toLowerCase().indexOf(q.toLowerCase().slice(0, 30)); if (k >= 0) { tr.getSubstring(k, Math.min(q.length, tr.text.length - k)).setSelected(); await ctx.sync(); } }
          }); err = ''; } catch (e) { console.warn(e); }
        }
        if (err && !tgt) return toast(`Neizdevās atvērt slaidu ${n}: ${err}`);
        if (/piezīmes/.test(where)) { toast(`Slaids ${n} — piezīmju teksts iezīmēts panelī (piezīmju logu programmā atver: View → Notes)`); }
        else toast(`Atvērts slaids ${n}`);
        return;
      }
      await Word.run(async ctx => {
        const body = ctx.document.body;
        if (w && (w.header || /^(Galvene|Kājene)/.test(where))) { const s = ctx.document.sections.getFirst(); const h = /^Kājene/.test(where) || w && w.header === 'f' ? s.getFooter('Primary') : s.getHeader('Primary'); h.select(); await ctx.sync(); toast(where + ' — ' + (/ūdenszīme/.test(where) ? 'ūdenszīme ir galvenē; Design → Watermark' : 'atvērta')); return; }
        if (w && w.k >= 0) { const pics = body.inlinePictures; pics.load('items'); await ctx.sync(); if (pics.items[w.k]) { pics.items[w.k].select(); await ctx.sync(); toast(`Atlasīts ${w.k + 1}. attēls`); return; } }
        for (const q of [...qs(quote), ...qs(where.replace(/\s*\((piezīmes|SLĒPTS|\d+)\)$/, ''))]) {
          const res = body.search(q, { matchCase: false, ignorePunct: true, ignoreSpace: true }); res.load('items'); await ctx.sync();
          if (res.items.length) { res.items[0].select(); await ctx.sync(); toast('Atlasīts dokumentā'); return; }
        }
        toast('Šo vietu dokumentā neatradu');
      });
    } catch (e) { toast('Office: ' + e.message); }
  };
})();
