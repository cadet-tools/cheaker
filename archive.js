/* Darbu arhīvs: katra pārbaudītā darba teksta “pirkstu nospiedums” (5 vārdu virkņu jaucējkodi) tiek glabāts
   TIKAI šajā pārlūkā (IndexedDB). Teksts no tā nav atjaunojams. Katru jaunu darbu salīdzina ar visu arhīvu. */
(function () {
  const DB = { db: null, async open() { if (this.db) return this.db; this.db = await new Promise((res, rej) => { const q = indexedDB.open('cheaker-arhivs', 1); q.onupgradeneeded = () => q.result.createObjectStore('works', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); return this.db; },
    async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('works', mode), s = t.objectStore('works'); let out; const q = fn(s); if (q) q.onsuccess = () => out = q.result; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }); },
    all() { return this.tx('readonly', s => s.getAll()); }, put(o) { return this.tx('readwrite', s => s.put(o)); }, del(id) { return this.tx('readwrite', s => s.delete(id)); }, clear() { return this.tx('readwrite', s => s.clear()); } };
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const on = () => LS('ck-arch-on') !== '0';
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  const toks = t => String(t || '').toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu) || [];
  const N = 5;
  const shHashes = t => { const w = toks(t), out = []; for (let i = 0; i + N <= w.length; i++) out.push(fnv(w.slice(i, i + N).join(' '))); return out; };
  const stripQuotes = t => String(t || '').replace(/[„“"«][^„“"«»”]{0,400}[”"»“]/g, ' ');
  function excluded() { return new Set(shHashes(LS('ck-arch-excl') || '')); }
  function units(r) { // bez avotu saraksta un citātiem
    const skip = new Set((r.srcs && r.srcs.listWhere) || []);
    const U = (r.units && r.units.length ? r.units : [{ label: 'Teksts', text: r.text || '' }]).filter(u => !skip.has(String(u.label).replace(/\s*\(SLĒPTS\)$/, '')));
    const cutLit = t => { const m = String(t).search(/\n\s*(IZMANTOT(Ā|AS)\s+LITERATŪR|LITERATŪRAS\s+(UN\s+AVOTU\s+)?SARAKST|IZMANTOTIE\s+AVOTI|BIBLIOGRĀFIJA|REFERENCES)[^\n]{0,40}\n/i); return m > 0 ? t.slice(0, m) : t; };
    return U.map(u => ({ label: String(u.label).replace(/\s*\(SLĒPTS\)$/, ''), text: stripQuotes(cutLit((u.text || '') + (u.notes ? '\n' + u.notes : ''))) }));
  }
  const keyOf = r => r.name + '|' + ((r.facts && r.facts.created) || r.size || '');
  window.ckArchive = async function (r) {
    if (!on() || r.isLink || !window.indexedDB) return;
    const ex = excluded(), U = units(r), mine = new Set();
    U.forEach(u => shHashes(u.text).forEach(h => { if (!ex.has(h)) mine.add(h); }));
    if (mine.size < 15) return;
    const id = keyOf(r), sha = r.hashes && r.hashes.sha256;
    let all = []; try { all = await DB.all(); } catch (e) { return; }
    // kopīgās veidnes (titullapa, apliecinājums, veidlapas): virknes, kas ir 3+ citos darbos, neskaita
    const df = new Map(); for (const w of all) { if (w.id === id) continue; for (const h of w.h) if (mine.has(h)) df.set(h, (df.get(h) || 0) + 1); }
    for (const [h, c] of df) if (c >= 3) mine.delete(h);
    const res = [];
    for (const w of all) {
      if (w.id === id || (sha && w.sha === sha && w.name === r.name)) continue;
      const S = new Set(w.h); let inter = 0; const hit = new Set(); for (const h of mine) if (S.has(h)) { inter++; hit.add(h); }
      if ((inter >= 25 && inter / mine.size >= 0.01) || inter / mine.size >= 0.05) res.push({ name: w.name, date: w.date, group: w.group || '', inter, pct: Math.round(inter / mine.size * 100), pctOther: Math.round(inter / Math.max(1, w.h.length) * 100), same: sha && w.sha === sha, hit });
    }
    res.sort((a, b) => b.inter - a.inter);
    // sakrītošās vietas šajā darbā
    const top = res.slice(0, 6), allHit = new Set(); top.forEach(m => m.hit.forEach(h => allHit.add(h)));
    const spans = [];
    U.forEach(u => {
      const raw = (u.text.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu) || []), wi = []; raw.forEach((p, i) => { if (/[\p{L}\p{N}]/u.test(p)) wi.push(i); });
      const w = wi.map(i => raw[i].toLowerCase()), mark = new Array(w.length).fill(false);
      for (let i = 0; i + N <= w.length; i++) if (allHit.has(fnv(w.slice(i, i + N).join(' ')))) for (let k = i; k < i + N; k++) mark[k] = true;
      let i = 0; while (i < w.length) { if (!mark[i]) { i++; continue; } let j = i; while (j < w.length && mark[j]) j++;
        if (j - i >= 7) { const a = wi[i], b = wi[j - 1]; spans.push({ where: u.label, words: j - i, before: raw.slice(Math.max(0, a - 8), a).join(''), text: raw.slice(a, b + 1).join(''), after: raw.slice(b + 1, b + 9).join('') }); } i = j; }
    });
    spans.sort((a, b) => b.words - a.words);
    r.arch = { checked: all.filter(w => w.id !== id).length, matches: res.slice(0, 8).map(m => { const o = { ...m }; delete o.hit; return o; }), spans: spans.slice(0, 12), words: mine.size };
    try { await DB.put({ id, sha, name: r.name, kind: r.kind || '', date: new Date().toISOString().slice(0, 10), group: LS('ck-arch-group') || '', h: [...mine] }); } catch (e) { console.warn('arhīvs', e); }
  };
  window.archHtml = function (r) {
    const A = r.arch; if (!A) return '';
    const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const top = A.matches[0], lvl = !top ? 0 : top.pct >= 30 ? 2 : top.pct >= 10 ? 1 : 0;
    return `<details class="archbox${lvl === 2 ? ' arch-hi' : ''}" ${lvl ? 'open' : ''}><summary>${typeof I === 'function' ? I('list', 'sm') : ''} Salīdzinājums ar arhīvu <span class="cnt">(${A.matches.length ? `lielākā sakritība ${top.pct}%` : 'sakritību nav'} · salīdzināts ar ${A.checked} darbiem)</span></summary>
      ${A.matches.length ? `<div class="tablewrap"><table><tr><th>Darbs arhīvā</th><th>Pārbaudīts</th><th>Grupa</th><th>No šī darba</th><th>No arhīva darba</th></tr>${A.matches.map(m => `<tr><td>${esc2(m.name)}${m.same ? ' <b class="flag">IDENTISKS FAILS</b>' : ''}</td><td>${esc2(m.date)}</td><td>${esc2(m.group || '—')}</td><td>${m.pct >= 30 ? '<b class="flag">' : ''}${m.pct}%${m.pct >= 30 ? '</b>' : ''}</td><td>${m.pctOther}%</td></tr>`).join('')}</table></div>
      ${A.spans.length ? `<h4 class="lh">Sakrītošās vietas šajā darbā</h4>${A.spans.map(s => `<div class="font-b"><span class="evl" data-where="${esc2(s.where)}"><a class="goto">[${esc2(s.where)}]</a> …${esc2(s.before)}<mark>${esc2(s.text.slice(0, 400))}</mark>${esc2(s.after)}…</span> <span class="cnt">${s.words} vārdi</span></div>`).join('')}` : ''}` : '<p class="hint">Šī darba teksts nesakrīt ne ar vienu iepriekš pārbaudītu darbu.</p>'}
      <p class="hint">Salīdzina 5 vārdu virknes ar visiem šajā pārlūkā pārbaudītajiem darbiem. Citāti pēdiņās, literatūras saraksts, izslēgtais uzdevuma teksts un kopīgās veidnes (teksts, kas ir 3+ citos darbos, piem., titullapa, apliecinājums) netiek skaitīti. Arhīvu pārvaldi izvēlnē ☰ → Darbu arhīvs.</p></details>`;
  };
  // Pārvaldības logs
  const ckNote = m => { const s = document.getElementById('status'); if (s) s.textContent = m; };
  window.ckArchiveDialog = async function () {
    let d = document.getElementById('arch-dlg'); if (!d) { d = document.createElement('dialog'); d.id = 'arch-dlg'; d.className = 'arch-dlg'; document.body.appendChild(d); }
    const all = (await DB.all().catch(() => [])).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    d.innerHTML = `<form method="dialog" class="arch-in"><h3>Darbu arhīvs</h3>
      <p class="hint">Glabājas tikai šajā pārlūkā: faila nosaukums, datums, grupa un teksta nospiedums (no tā tekstu atjaunot nevar). Katru jaunu darbu salīdzina ar visiem arhīvā esošajiem.</p>
      <label class="arch-row"><input type="checkbox" id="ar-on" ${on() ? 'checked' : ''}> Pievienot pārbaudītos darbus arhīvam</label>
      <label class="arch-row">Grupa / klase jaunajiem darbiem <input id="ar-group" value="${esc2(LS('ck-arch-group') || '')}" placeholder="piem., 2B 2026"></label>
      <label>Neskaitīt šo tekstu (uzdevums, sagatave, kopīgie jautājumi)<textarea id="ar-excl" rows="4">${esc2(LS('ck-arch-excl') || '')}</textarea></label>
      <p><b>${all.length}</b> darbi arhīvā</p>
      <div class="arch-list">${all.slice(0, 200).map(w => `<div><span>${esc2(w.name)}</span><span class="cnt">${esc2(w.date)} ${esc2(w.group || '')}</span><button type="button" data-del="${esc2(w.id)}" title="Dzēst">✕</button></div>`).join('')}</div>
      <div class="arch-btns"><button type="button" id="ar-exp">Eksportēt</button><label class="btn-like">Importēt<input type="file" id="ar-imp" accept=".json" hidden></label><button type="button" id="ar-clr" class="danger">Dzēst arhīvu</button><button value="ok" class="primary">Saglabāt</button></div></form>`;
    d.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await DB.del(b.dataset.del); b.parentNode.remove(); });
    d.querySelector('#ar-exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ cheakerArchive: 1, works: all })])); a.download = 'cheaker-arhivs-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); };
    d.querySelector('#ar-imp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); let n = 0; for (const w of j.works || []) if (w.id && Array.isArray(w.h)) { await DB.put(w); n++; } ckNote(`Importēti ${n} darbi.`); d.close(); ckArchiveDialog(); } catch (err) { ckNote('Nevar nolasīt failu.'); } };
    d.querySelector('#ar-clr').onclick = async () => { if (await confirmBox('Dzēst arhīvu?', 'Tiks dzēsts viss darbu arhīvs šajā pārlūkā.', 'Dzēst')) { await DB.clear(); d.close(); ckArchiveDialog(); } };
    d.onclose = () => { if (d.returnValue !== 'ok') return; LS('ck-arch-on', d.querySelector('#ar-on').checked ? '1' : '0'); LS('ck-arch-group', d.querySelector('#ar-group').value.trim()); LS('ck-arch-excl', d.querySelector('#ar-excl').value); };
    d.returnValue = ''; d.showModal();
  };
})();
