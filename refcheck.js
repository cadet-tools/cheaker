/* Avotu esamības pārbaude (kopīga CHEAKER un WriteVibe).
   Katru literatūras saraksta ierakstu meklē atvērtajās bibliogrāfiskajās datubāzēs Crossref un OpenAlex
   (bez atslēgām, ar CORS). Uz tām nosūta tikai avota ieraksta tekstu, nevis darba saturu.
   Rezultāts: atrasts / daļēji (atrasts, bet autors vai gads cits) / nav atrasts / DOI neeksistē.
   “Nav atrasts” nav pierādījums — grāmatas, likumi, latviešu izdevumi un tīmekļa lapas datubāzēs bieži nav. */
(function (global) {
  const VERSION = '1.0.0';
  const CACHE_KEY = 'refcheck-cache-v1';
  const nrm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const STOP = new Set('the and for with from that this into of in on a an to by as at is are der die das und des von im la le les de et en del y los las un una il di da ar un par no uz ir kas ka un vai pie'.split(' '));
  const toks = s => nrm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w));
  function sim(a, b) { const A = new Set(toks(a)), B = new Set(toks(b)); if (!A.size || !B.size) return 0; let n = 0; A.forEach(w => { if (B.has(w)) n++; }); return n / Math.min(A.size, B.size); }

  // Ieraksta parsēšana: DOI, gads, pirmā autora uzvārds, nosaukuma minējums, saite
  function parse(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    // DOI: “skaidrs” (doi.org/… vai doi: …) vai “iegults” citas lapas saitē (piem. spoguļvietnes ceļā) — tikai skaidru DOI drīkst saukt par neeksistējošu
    const ex = t.match(/(?:doi\.org\/|\bdoi:?\s*)(10\.\d{4,9}\/[^\s"<>]+)/i);
    const em = ex ? null : t.match(/\b(10\.\d{4,9}\/[^\s"<>]+)/);
    const doi = ((ex || em || [])[1] || '').replace(/[.,;)\]]+$/, '');
    const doiExplicit = !!ex;
    const url = (t.match(/https?:\/\/[^\s)>\]]+/) || [''])[0].replace(/[.,;]+$/, '');
    const years = t.replace(/https?:\/\/\S+/g, '').match(/\b(1[89]\d{2}|20\d{2})\b/g) || [];
    const ap = t.match(/\(\s*((?:1[89]|20)\d{2})[a-z]?\s*[,)]/);
    const year = ap ? ap[1] : (years[0] || '');
    const first = (t.match(/^\s*(?:\[\d+\]|\d+\.)?\s*([\p{L}'’\-]{2,})/u) || [])[1] || '';
    let title = '';
    if (ap) title = t.slice(t.indexOf(ap[0]) + ap[0].length).replace(/^[\s.)]+/, '').split(/\.\s|\?\s|!\s/)[0];
    else { const parts = t.replace(/^\s*(?:\[\d+\]|\d+\.)\s*/, '').split(/\.\s+/); title = (parts.find((p, i) => i > 0 && toks(p).length >= 3 && !/^(in|no|iekļauts|pieejams|retrieved|skatīts)\b/i.test(p)) || parts[1] || '').trim(); }
    title = title.replace(/\[[^\]]*\]/g, '').replace(/https?:\/\/\S+/g, '').replace(/\S*[&=+%]\S*/g, ' ').replace(/^[\s,.;:]+/, '').replace(/\s+/g, ' ').trim();
    const journalish = /\b(vol\.?|volume|issue|nr\.|no\.|pp\.|journal|review|proceedings|\d+\s*\(\d+\)\s*,?\s*\d+[-–]\d+)\b/i.test(t);
    const web = !!url && !doi;
    const law = /likums|noteikumi|ministru kabinet|saeima|direktīva|regula|likumi\.lv|vestnesis|nolikums|standarts|LVS\b|ISO\s?\d/i.test(t);
    return { text: t, doi, doiExplicit, url, year, first, title, journalish, web, law };
  }

  function cache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (e) { return {}; } }
  function save(c) { try { const k = Object.keys(c); if (k.length > 800) k.slice(0, k.length - 800).forEach(x => delete c[x]); localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) { } }
  async function getJson(url, ms = 12000) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json' } }); if (r.status === 404) return { notFound: true }; if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
    finally { clearTimeout(to); }
  }
  const fromCrossref = m => m && ({ src: 'Crossref', title: (m.title || [])[0] || '', authors: (m.author || []).map(a => a.family || a.name || '').filter(Boolean),
    year: String(((m.issued || m.published || {})['date-parts'] || [[]])[0][0] || ''), venue: (m['container-title'] || [])[0] || m.publisher || '', doi: m.DOI || '', type: m.type || '' });
  const fromOpenAlex = w => w && ({ src: 'OpenAlex', title: w.display_name || w.title || '', authors: (w.authorships || []).map(a => ((a.author || {}).display_name || '').split(' ').pop()).filter(Boolean),
    year: String(w.publication_year || ''), venue: ((w.primary_location || {}).source || {}).display_name || '', doi: (w.doi || '').replace(/^https?:\/\/doi\.org\//, ''), type: w.type || '' });

  function score(p, c) {
    if (!c) return null;
    const ts = Math.max(sim(p.title, c.title), sim(p.text, c.title) * 0.9);
    const au = p.first && c.authors.some(a => nrm(a) && (nrm(a) === nrm(p.first) || nrm(a).startsWith(nrm(p.first)) || nrm(p.first).startsWith(nrm(a))));
    const yr = p.year && c.year ? Math.abs(+p.year - +c.year) : null;
    return { ts, au: !!au, yr, c };
  }
  function verdict(p, best, doiMissing) {
    if (doiMissing) return { st: 'bad', label: 'DOI neeksistē', why: `DOI ${p.doi} netika atrasts ne Crossref, ne OpenAlex — šāda raksta, visticamāk, nav.` };
    if (!best || best.ts < 0.5) {
      if (p.law) return { st: 'na', label: 'Normatīvais akts', why: 'Likumi un noteikumi bibliogrāfiskajās datubāzēs nav — pārbaudi likumi.lv.' };
      if (p.web) return { st: 'na', label: 'Tīmekļa avots', why: 'Tīmekļa lapas datubāzēs nav — atver saiti.' };
      return p.journalish
        ? { st: 'warn', label: 'Nav atrasts', why: 'Izskatās pēc žurnāla raksta, bet datubāzēs tāda nav. Pārbaudi — AI izdomātiem avotiem tieši tā ir.' }
        : { st: 'na', label: 'Nav atrasts', why: 'Grāmatas un latviešu izdevumi datubāzēs bieži nav — tas nenozīmē, ka avota nav.' };
    }
    const c = best.c, d = [];
    if (p.first && !best.au) d.push(`autors datubāzē: ${c.authors.slice(0, 3).join(', ') || '—'}`);
    if (best.yr !== null && best.yr > 1) d.push(`gads datubāzē: ${c.year}`);
    if (best.ts >= 0.8 && !d.length) return { st: 'ok', label: 'Atrasts', why: '' };
    if (best.ts >= 0.8) return { st: 'warn', label: 'Atrasts, bet dati atšķiras', why: d.join('; ') + '. Nosaukums sakrīt, bet autors vai gads nē — tā bieži izskatās AI sajaukti avoti.' };
    return { st: d.length ? 'warn' : 'ok', label: d.length ? 'Līdzīgs, bet atšķiras' : 'Atrasts (līdzīgs nosaukums)', why: d.join('; ') };
  }

  async function check(text) {
    const p = parse(text), key = nrm(p.text).slice(0, 160), C = cache();
    if (C[key] && Date.now() - C[key].at < 30 * 864e5) return { ...C[key].res, cached: true };
    let best = null, doiMissing = false, net = 0;
    const get = u => getJson(u).catch(() => { net++; return null; });
    if (p.doi) {
      // iegultam DOI saitē bieži pielipis lapas ceļš — mēģina arī tikai pirmo segmentu
      const seg = p.doi.split('/'), tries = [...new Set([p.doi, seg.slice(0, 2).join('/')])];
      let allMissing = true;
      for (const d of tries) {
        const j = await get('https://api.crossref.org/works/' + encodeURIComponent(d));
        if (j && j.message) { best = score(p, fromCrossref(j.message)); break; }
        const o = await get('https://api.openalex.org/works/https://doi.org/' + encodeURIComponent(d));
        if (o && !o.notFound && o.id) { best = score(p, fromOpenAlex(o)); break; }
        if (!((j && j.notFound) && (o && o.notFound))) allMissing = false;
      }
      if (best) best.ts = Math.max(best.ts, 0.8); // DOI atrisinājās — nosaukums var būt citā valodā
      else if (allMissing && p.doiExplicit) doiMissing = true;
    }
    if (!best && !doiMissing && !(p.web && !p.title) && !p.law) {
      const q = encodeURIComponent((p.title && toks(p.title).length >= 3 ? p.title + ' ' + p.first : p.text).slice(0, 300));
      const j = await get(`https://api.crossref.org/works?query.bibliographic=${q}&rows=3&select=DOI,title,author,issued,container-title,type,publisher`);
      const cands = ((j && j.message && j.message.items) || []).map(fromCrossref);
      if (!cands.length || Math.max(...cands.map(c => score(p, c).ts)) < 0.8) {
        const o = await get(`https://api.openalex.org/works?search=${encodeURIComponent((p.title || p.text).slice(0, 200))}&per_page=3`);
        ((o && o.results) || []).forEach(w => cands.push(fromOpenAlex(w)));
      }
      best = cands.map(c => score(p, c)).sort((a, b) => (b.ts + (b.au ? .1 : 0)) - (a.ts + (a.au ? .1 : 0)))[0] || null;
    }
    if (net && (!best || best.ts < 0.5) && !doiMissing) throw new Error('tīkls'); // nesaglabā kā “nav atrasts”, ja datubāze neatbildēja
    const v = verdict(p, best, doiMissing);
    const res = { ...v, match: best && best.ts >= 0.5 ? best.c : null, parsed: { year: p.year, first: p.first, doi: p.doi } };
    C[key] = { at: Date.now(), res }; save(C);
    return res;
  }

  // Vairāku ierakstu pārbaude ar ierobežotu vienlaicīgumu; onEach(i, res) katram
  async function checkAll(list, onEach, conc = 3) {
    let i = 0; const out = new Array(list.length);
    async function worker() { while (i < list.length) { const k = i++; try { out[k] = await check(list[k]); } catch (e) { out[k] = { st: 'err', label: 'Neizdevās', why: 'Datubāze neatbild — mēģini vēlāk.' }; } onEach && onEach(k, out[k]); } }
    await Promise.all(Array.from({ length: Math.min(conc, list.length) }, worker));
    return out;
  }

  const ST = { ok: ['#22a06b', 'Atrasts'], warn: ['#f59e0b', 'Pārbaudi'], bad: ['#e5484d', 'Neeksistē'], na: ['#8b8f98', 'Nav datubāzē'], err: ['#8b8f98', 'Kļūda'] };
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function rowHtml(res) {
    if (!res) return '<span class="rc-pend">gaida…</span>';
    const m = res.match;
    return `<span class="rc-tag" style="background:${ST[res.st][0]}">${e(res.label)}</span>${res.why ? ` <span class="rc-why">${e(res.why)}</span>` : ''}${m ? `<div class="rc-m">${e(m.src)}: ${e(m.authors.slice(0, 3).join(', '))}${m.authors.length > 3 ? ' u.c.' : ''} (${e(m.year)}). <i>${e(m.title)}</i>${m.venue ? '. ' + e(m.venue) : ''}${m.doi ? ` · <a href="https://doi.org/${e(m.doi)}" target="_blank" rel="noopener noreferrer">doi:${e(m.doi)}</a>` : ''}</div>` : ''}`;
  }
  function summary(results) {
    const n = k => results.filter(r => r && r.st === k).length;
    return { ok: n('ok'), warn: n('warn'), bad: n('bad'), na: n('na'), err: n('err') };
  }
  const CSS = `.rc-tag{display:inline-block;color:#fff;font-size:11px;font-weight:700;padding:1px 7px;border-radius:99px;vertical-align:1px}.rc-why{font-size:12.5px;opacity:.85}.rc-m{font-size:12px;opacity:.8;margin-top:2px;overflow-wrap:anywhere}.rc-pend{font-size:12px;opacity:.6}
.rc-box{margin-top:8px}.rc-row{padding:6px 0;border-top:1px solid rgba(127,127,127,.2);font-size:13px;overflow-wrap:anywhere}.rc-row>.rc-t{margin-bottom:3px}.rc-sum{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}`;
  let cssDone = false; function ensureCss() { if (cssDone || typeof document === 'undefined') return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; }

  /* Gatavs UI bloks: poga + saraksts. refs — [{t, loc?}], host — elements, kurā ielikt. */
  function mount(host, refs, opt = {}) {
    ensureCss(); if (!host || !refs || !refs.length) return;
    const list = refs.slice(0, opt.max || 80);
    host.innerHTML = `<button type="button" class="rc-run ${opt.btnClass || ''}">${opt.btnLabel || 'Pārbaudīt, vai avoti eksistē'}</button>
      <span class="rc-why"> ${list.length} ieraksti · Crossref un OpenAlex${refs.length > list.length ? ` (pirmie ${list.length})` : ''}</span><div class="rc-res"></div>`;
    host.querySelector('.rc-run').onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = 'Pārbauda…';
      const box = host.querySelector('.rc-res');
      box.innerHTML = `<div class="rc-sum"></div>` + list.map((r, i) => `<div class="rc-row" data-i="${i}"><div class="rc-t">${e(r.t.slice(0, 300))}</div><div class="rc-o">${rowHtml(null)}</div></div>`).join('');
      const res = await checkAll(list.map(r => r.t), (i, x) => { const el = box.querySelector(`.rc-row[data-i="${i}"] .rc-o`); if (el) el.innerHTML = rowHtml(x); });
      const s = summary(res);
      // problemātiskie augšā
      const rows = [...box.querySelectorAll('.rc-row')]; const rank = { bad: 0, warn: 1, err: 2, na: 3, ok: 4 };
      rows.sort((a, b2) => rank[(res[+a.dataset.i] || {}).st] - rank[(res[+b2.dataset.i] || {}).st]).forEach(r => box.appendChild(r));
      box.querySelector('.rc-sum').innerHTML = [['ok', s.ok], ['warn', s.warn], ['bad', s.bad], ['na', s.na]].filter(x => x[1]).map(([k, v]) => `<span class="rc-tag" style="background:${ST[k][0]}">${ST[k][1]}: ${v}</span>`).join('');
      b.textContent = 'Pārbaudīt vēlreiz'; b.disabled = false;
      opt.onDone && opt.onDone(res, s);
    };
  }

  global.REFCHECK = { VERSION, parse, check, checkAll, mount, summary, rowHtml };
})(typeof window !== 'undefined' ? window : globalThis);
