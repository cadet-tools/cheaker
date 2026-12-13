/* CHEAKER: Word / PowerPoint paneļa pievienošana soli pa solim */
(function () {
  const box = document.getElementById('office-wiz'); if (!box) return;
  const KEY = 'cheaker-wiz', E = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let W; try { W = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { W = {}; }
  W = Object.assign({ app: '', plat: '', ver: '', lang: 'en', step: 0, path: '', net: '' }, W);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch (e) { } };
  const t = (en, lv) => W.lang === 'lv' ? `<b>${lv}</b> <span class="muted">(${en})</span>` : `<b>${en}</b> <span class="muted">(${lv})</span>`;
  const appName = () => W.app === 'ppt' ? 'PowerPoint' : 'Word';
  const DL = '<a class="btn-dl" href="office/cheaker-office.xml" download="cheaker-office.xml">⬇ Lejupielādēt cheaker-office.xml</a>';
  const copy = v => `<div class="ow-copy"><code>${E(v)}</code><button type="button" data-ow="copy" data-v="${E(v)}">Kopēt</button></div>`;
  const cat = () => (/^\\\\/.test(W.path) ? W.path : W.net || '').replace(/[\\/]+$/, '');
  const both = () => W.app === 'both' ? '<p class="muted small">Abām programmām: šie soļi vispirms Word, pēc tam tieši tāpat PowerPoint (katrai savs iestatījums, mape un fails tie paši).</p>' : '';
  function steps() {
    const newUI = W.ver === '365';
    const addins = newUI ? `${t('Home', 'Sākums')} → lentes labajā malā ${t('Add-ins', 'Pievienojumprogrammas')} → ${t('Advanced', 'Papildu')}` : `${t('Insert', 'Ievietot')} → ${t('My Add-ins', 'Manas pievienojumprogrammas')} <span class="muted">(ja nav — ${t('Get Add-ins', 'Iegūt pievienojumprogrammas')})</span>`;
    if (W.plat === 'win') return [
      ['pc', 'Lejupielādē failu', `<p>${DL}</p><p class="muted small">Fails saglabāsies mapē <b>Downloads</b>.</p>`],
      ['pc', 'Izveido mapi un ieliec tajā failu', `<ol><li>Atver <b>File Explorer</b> (<b>Win + E</b>).</li><li>Kreisajā pusē <b>Documents</b>.</li><li>Tukšā vietā labais klikšķis → <b>New → Folder</b>, nosaukums <b>CHEAKER</b>.</li><li>No mapes <b>Downloads</b> ievelc <b>cheaker-office.xml</b> mapē <b>CHEAKER</b>.</li></ol><p class="small" style="margin-top:10px"><b>Jau ir WriteVibe panelis?</b> Tad jauna mape nav vajadzīga — ieliec <b>cheaker-office.xml</b> tajā pašā mapē, kur ir <b>writevibe-word.xml</b>, un <button type="button" data-ow="skip">pārej uz restartēšanu →</button></p>`],
      ['pc', 'Nokopē mapes ceļu', `<ol><li>Atver mapi <b>CHEAKER</b>.</li><li>Uzklikšķini <b>adreses joslas tukšajā daļā</b> (augšā, pa labi no “Documents › CHEAKER”) — parādās pilns ceļš.</li><li>Nokopē (<b>Ctrl + C</b>) un ielīmē šeit:</li></ol><input id="ow-path" placeholder="piem., C:\\Users\\vārds\\Documents\\CHEAKER" value="${E(W.path)}">`, 'path'],
      ...(/^\\\\/.test(W.path) ? [] : [['pc', 'Atļauj mapi (koplietošana)', `<p class="small">Mape ir datora diskā, tāpēc tai jāieslēdz koplietošana.</p><ol><li>Labais klikšķis uz mapes <b>CHEAKER</b> → <b>Properties</b>.</li><li>Cilne <b>Sharing</b> → <b>Share…</b> → <b>Share</b> → <b>Done</b>.</li><li>Cilnē <b>Sharing</b> nokopē <b>Network Path</b> un ielīmē šeit:</li></ol><input id="ow-net" placeholder="\\\\DATORS\\CHEAKER" value="${E(W.net)}"><p class="muted small">Nav cilnes Sharing? Darba datoros to mēdz aizliegt — <button type="button" data-ow="plat" data-v="web">izmanto pārlūka versiju</button></p>`, 'net']]),
      ['app', `Atver ${appName()} iestatījumus`, `<ol><li>Atver ${appName()} (jebkuru failu).</li><li>Augšā kreisajā stūrī ${t('File', 'Fails')}.</li><li>Kreisajā joslā pašā apakšā ${t('Options', 'Opcijas')} <span class="muted">(ja nav redzams — ${t('More…', 'Vairāk…')} → ${t('Options', 'Opcijas')})</span>.</li></ol><p class="muted small">Atveras logs <b>${W.app === 'ppt' ? 'PowerPoint' : 'Word'} Options</b>.</p>`],
      ['app', `Logs “${W.app === 'ppt' ? 'PowerPoint' : 'Word'} Options”`, `<ol><li>Kreisajā sarakstā pašā apakšā ${t('Trust Center', 'Drošības kontroles centrs')}.</li><li>Labajā pusē ir divas sadaļas. Otrajā, ar virsrakstu <b>Microsoft ${W.app === 'ppt' ? 'PowerPoint' : 'Word'} Trust Center</b>, pa labi no teksta “The Trust Center contains security and privacy settings…” ir pelēka poga ${t('Trust Center Settings…', 'Drošības kontroles centra iestatījumi…')} — spied to.</li></ol><p class="muted small">Atveras otrs logs <b>Trust Center</b>.</p>`],
      ['app', 'Logs “Trust Center”', `<p class="small">Tavs ceļš:</p>${copy(cat())}<ol><li>Kreisajā sarakstā ${t('Trusted Add-in Catalogs', 'Uzticamie pievienojumprogrammu katalogi')}.</li><li>Laukā ${t('Catalog Url', 'Kataloga URL')} ielīmē ceļu (<b>Ctrl + V</b>).</li><li>Blakus spied ${t('Add catalog', 'Pievienot katalogu')} — ceļš parādās sarakstā.</li><li>Sarakstā pie ceļa atzīmē ${t('Show in Menu', 'Rādīt izvēlnē')}.</li><li>${t('OK', 'Labi')} → ${t('OK', 'Labi')}.</li></ol><p class="muted small">Paziņojums <b>“Sorry, we don't allow duplicate entries”</b> nozīmē, ka šis ceļš jau ir sarakstā — viss kārtībā, spied OK un turpini.</p><p class="muted small">Lauks pelēks vai nevar atzīmēt? Datoru pārvalda IT — <button type="button" data-ow="plat" data-v="web">izmanto pārlūka versiju</button></p>${both()}`],
      ['app', `Restartē ${appName()}`, `<p>Aizver <b>visus</b> ${appName()} logus un atver no jauna.</p>`],
      ['app', 'Pievieno CHEAKER', `<ol><li>${addins}.</li><li>Augšā cilne ${t('SHARED FOLDER', 'KOPLIETOTĀ MAPE')} → <b>CHEAKER</b> → ${t('Add', 'Pievienot')}.</li></ol><p class="muted small">Tukšs? Pārbaudi, vai fails ir mapē un ceļš katalogā ir tieši tāds pats, un restartē vēlreiz.</p>${both()}`],
      ['app', 'Gatavs', `<p>Cilnē ${t('Home', 'Sākums')} labajā malā ir poga <b>CHEAKER</b>. Atver studenta darbu vai prezentāciju un spied to — pārbaude sākas uzreiz.</p><p class="hint">Rāda veco versiju vai 404? <b>File → Options → Trust Center → Trust Center Settings → Trusted Add-in Catalogs</b> → atzīmē <b>Next time Office starts, clear all previously-started web add-ins cache</b> un restartē Word / PowerPoint.</p>`],
    ];
    if (W.plat === 'web') return [
      ['pc', 'Lejupielādē failu', `<p>${DL}</p>`],
      ['web', `Atver ${appName()} pārlūkā`, `<ol><li>Atver <a href="https://www.office.com" target="_blank" rel="noopener"><b>office.com</b></a> un pieslēdzies ar Microsoft kontu.</li><li>Atver ${W.app === 'ppt' ? 'PowerPoint' : 'Word'} failu (vai jaunu tukšu).</li></ol>`],
      ['web', 'Atver pievienojumprogrammas', `<ol><li>${t('Home', 'Sākums')} → lentes labajā malā ${t('Add-ins', 'Pievienojumprogrammas')}.</li><li>Logā apakšā ${t('More Add-ins', 'Vairāk pievienojumprogrammu')} vai ${t('Advanced', 'Papildu')}.</li></ol><p class="muted small">Nav pogas? ${t('Insert', 'Ievietot')} → ${t('Add-ins', 'Pievienojumprogrammas')}.</p>`],
      ['web', 'Augšupielādē failu', `<ol><li>Cilne ${t('MY ADD-INS', 'MANAS PIEVIENOJUMPROGRAMMAS')}.</li><li>${t('Upload My Add-in', 'Augšupielādēt manu pievienojumprogrammu')} <span class="muted">(dažreiz zem “Manage my add-ins ▾”)</span>.</li><li>${t('Browse…', 'Pārlūkot…')} → <b>Downloads</b> → <b>cheaker-office.xml</b> → ${t('Upload', 'Augšupielādēt')}.</li></ol>${both()}`],
      ['web', 'Gatavs', `<p>Cilnē ${t('Home', 'Sākums')} parādās <b>CHEAKER</b>. Ja pēc pārlūka tīrīšanas pazūd — augšupielādē vēlreiz.</p>`],
    ];
    if (W.plat === 'mac') {
      const p = a => `~/Library/Containers/com.microsoft.${a}/Data/Documents/`;
      return [
        ['pc', 'Lejupielādē failu', `<p>${DL}</p>`],
        ['pc', 'Atver programmas mapi', `<ol><li><b>Finder</b> → augšējā izvēlnē <b>Go → Go to Folder…</b> (<b>Cmd + Shift + G</b>).</li><li>Ielīmē un spied Enter:</li></ol>${W.app !== 'ppt' ? copy(p('Word')) : ''}${W.app !== 'word' ? copy(p('Powerpoint')) : ''}`],
        ['pc', 'Ieliec failu mapē wef', `<ol><li>Ja mapes <b>wef</b> nav: labais klikšķis → <b>New Folder</b> → <b>wef</b>.</li><li>Atver <b>wef</b> un ievelc <b>cheaker-office.xml</b> no Downloads.</li></ol>${both()}`],
        ['app', `Restartē ${appName()}`, '<p><b>Cmd + Q</b> un atver no jauna.</p>'],
        ['app', 'Pievieno CHEAKER', `<p>${addins} → <b>CHEAKER</b>.</p>`],
      ];
    }
    return [];
  }
  const WHERE = { pc: '🖥 Datorā', app: '📝 ' + 'Programmā', web: '🌐 Pārlūkā' };
  function draw() {
    const head = `<div class="ow-head">${W.app ? '<button type="button" data-ow="reset" class="ow-sm">Sākt no jauna</button>' : ''}</div>`;
    const opts = (k, list) => `<div class="ow-opts">${list.map(([v, l]) => `<button type="button" data-ow="${k}" data-v="${v}" class="${W[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (!W.app) return box.innerHTML = `<div class="ow">${head}<h3>1. Kurā programmā pārbaudīsi?</h3>${opts('app', [['word', 'Word'], ['ppt', 'PowerPoint'], ['both', 'Abās']])}</div>`;
    if (!W.plat) return box.innerHTML = `<div class="ow">${head}<h3>2. Kur tu to lieto?</h3>${opts('plat', [['win', '🖥 Windows datorā'], ['mac', '🍎 Mac datorā'], ['web', '🌐 Pārlūkā (office.com)']])}<p class="muted small">Ja programma atveras pārlūka cilnē (office.com) — tā ir pārlūka versija. Darba datorā, kur nedrīkst neko iestatīt, vienkāršāk ir pārlūka versija.</p><button type="button" data-ow="back" class="ow-sm">← Atpakaļ</button></div>`;
    if (W.plat === 'win' && !W.ver) return box.innerHTML = `<div class="ow">${head}<h3>3. Paskaties programmā</h3><p class="small">Atver ${appName()}, cilni <b>Home</b> un apskati lentes <b>pašu labo malu</b>. Vai tur ir poga <b>Add-ins</b> (Pievienojumprogrammas)?</p>${opts('ver', [['365', 'Jā, ir'], ['2019', 'Nē, nav']])}<h3>Izvēlņu valoda</h3>${opts('lang', [['en', 'English'], ['lv', 'Latviešu']])}<button type="button" data-ow="back" class="ow-sm">← Atpakaļ</button></div>`;
    const S = steps(), k = Math.min(W.step, S.length - 1), s = S[k];
    box.innerHTML = `<div class="ow">${head}<div class="ow-top"><span class="ow-where">${WHERE[s[0]]}</span><span class="muted small">Solis ${k + 1} no ${S.length}</span>${W.plat !== 'web' ? `<span class="ow-lang">${opts('lang', [['en', 'EN'], ['lv', 'LV']])}</span>` : ''}</div><div class="ow-bar"><i style="width:${Math.round((k + 1) / S.length * 100)}%"></i></div><h3>${E(s[1])}</h3><div class="ow-body">${s[2]}</div><div class="ow-nav"><button type="button" data-ow="back">${k ? 'Atpakaļ' : 'Mainīt izvēli'}</button>${k < S.length - 1 ? '<button type="button" data-ow="next" class="primary">Nākamais solis →</button>' : '<span class="ow-done">✓ Gatavs</span>'}</div><p class="ow-err small" hidden></p></div>`;
  }
  const err = m => { const e = box.querySelector('.ow-err'); if (e) { e.textContent = m; e.hidden = false; } };
  box.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ow]'); if (!b) return; ev.preventDefault();
    const a = b.dataset.ow, v = b.dataset.v;
    if (a === 'copy') { navigator.clipboard?.writeText(v).then(() => { b.textContent = 'Nokopēts ✓'; setTimeout(() => b.textContent = 'Kopēt', 1500); }); return; }
    if (a === 'app') { W.app = v; W.step = 0; }
    else if (a === 'plat') { W.plat = v; W.ver = v === 'win' ? '' : 'x'; W.step = 0; }
    else if (a === 'ver') { W.ver = v; W.step = 0; }
    else if (a === 'lang') W.lang = v;
    else if (a === 'reset') W = { app: '', plat: '', ver: '', lang: W.lang, step: 0, path: '', net: '' };
    else if (a === 'back') { if (W.step > 0) W.step--; else if (W.plat === 'win' && W.ver) W.ver = ''; else if (W.plat) W.plat = ''; else W.app = ''; }
    else if (a === 'skip') { W.skipped = true; W.step = steps().findIndex(s => /^Restartē/.test(s[1])); }
    else if (a === 'next') {
      const s = steps()[W.step];
      if (s && s[3] === 'path') { const x = (box.querySelector('#ow-path')?.value || '').trim().replace(/^"|"$/g, ''); if (!/^(\\\\[^\\]+\\|[A-Za-z]:\\)/.test(x)) return err('Ielīmē pilnu ceļu, kas sākas ar C:\\ vai \\\\ (uzklikšķini adreses joslas tukšajā daļā).'); W.path = x; }
      if (s && s[3] === 'net') { const x = (box.querySelector('#ow-net')?.value || '').trim().replace(/^"|"$/g, ''); if (!/^\\\\[^\\]+\\/.test(x)) return err('Tīkla ceļam jāsākas ar \\\\ — to redz cilnē Sharing pie “Network Path”.'); W.net = x; }
      W.step++;
    }
    save(); draw(); box.scrollIntoView({ block: 'nearest' });
  });
  document.addEventListener('click', e => { if (e.target.closest('[data-wiz]')) setTimeout(() => box.scrollIntoView({ block: 'start', behavior: 'smooth' }), 200); });
  draw();
})();
