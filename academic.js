/* =========================================================
   ACAD — akadēmiska darba pārbaude (kopīgs modulis)
   Izmanto CHEAKER (cadet-tools/cheaker) un Terminālis (cadet-tools/teaching-panel).
   Ieeja: units = [{label, text, section?}] — Word nodaļas vai PDF lappuses.
   Pārbauda: apjomu pa nodaļām, struktūru, atsauces tekstā ↔ avotu sarakstu,
   avotu saraksta kvalitāti, tabulu/attēlu numerāciju, noformējuma sīkumus.
   Viss notiek pārlūkā. Rezultāts ir norāde, kur skatīties, — nevis spriedums.
   CADET.LV
   ========================================================= */
(function (global) {
  'use strict';
  const VERSION = '1.0';
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nrm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const wc = t => { t = String(t || '').trim(); return t ? (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length : 0; };
  const nf = n => Number(n || 0).toLocaleString('lv-LV');

  const REF_HEAD = /^(\d+\.?\s*)?(izmantot(ā|ās|ie|o)\s+(literatūra|literatūras|avoti|avotu|informācijas avoti)|literatūras (saraksts|un avotu saraksts)|avotu saraksts|bibliogrāfija|avoti|references|bibliography|literatūra)\b/i;
  const APP_HEAD = /^(\d+\.?\s*)?(pielikum|annex|appendix)/i;
  const TOC_HEAD = /^(saturs|satura rādītājs|contents|table of contents)$/i;
  const FRONT_HEAD = /^(anotācija|abstract|kopsavilkums|summary|annotation|ievadvārdi|apliecinājums|pateicības)\b/i;
  const INTRO_HEAD = /^(\d+\.?\s*)?(ievads|introduction)\b/i;
  const CONCL_HEAD = /^(\d+\.?\s*)?(secinājumi|secinājumi un priekšlikumi|conclusions?)\b/i;
  const PROP_HEAD = /(priekšlikumi|ieteikumi|recommendations)\b/i;
  const TOC_LINE = /(\.{4,}|…{2,}|\s{4,}|\t)\s*\d{1,3}\s*$/;
  const CAP = 'A-ZĀČĒĢĪĶĻŅŠŪŽÄÖÜÉ';

  function looksHead(t) {
    if (t.length > 90 || t.length < 4 || /[.,;:]$/.test(t) || TOC_LINE.test(t)) return false;
    if (REF_HEAD.test(t) || APP_HEAD.test(t) || TOC_HEAD.test(t) || FRONT_HEAD.test(t) || INTRO_HEAD.test(t) || CONCL_HEAD.test(t)) return true;
    const letters = t.replace(/[^\p{L}]/gu, '');
    if (letters.length >= 5 && letters === letters.toUpperCase() && wc(t) <= 12) return true;
    return /^\d+(\.\d+){0,2}\.?\s+\p{Lu}/u.test(t) && wc(t) <= 14 && !/\d{4}/.test(t);
  }
  function kindOf(title) {
    const t = String(title || '').trim();
    if (REF_HEAD.test(t)) return 'refs';
    if (APP_HEAD.test(t)) return 'app';
    if (TOC_HEAD.test(t)) return 'toc';
    if (FRONT_HEAD.test(t) || /^(sākums|titullapa)$/i.test(t)) return 'front';
    return 'main';
  }

  /* ---------- 1. Rindas ar atrašanās vietu ---------- */
  function toLines(units) {
    const isWord = units.some(u => u.section);
    const out = [];
    units.forEach(u => {
      const lab = String(u.label || '');
      if (/^(Zemsvītras piezīmes|Beigu piezīmes|Komentāri)$/.test(lab)) return;
      const page = (lab.match(/^Lappuse (\d+)/) || [])[1];
      if (u.section) out.push({ t: lab.replace(/\s\(\d+\)$/, ''), head: true, loc: lab });
      String(u.text || '').split('\n').forEach(l => {
        const t = l.replace(/\s+/g, ' ').trim(); if (!t) return;
        out.push({ t, raw: l, head: !isWord && looksHead(t), loc: page ? `${page}. lpp.` : (u.section ? lab : '') });
      });
    });
    return { lines: out, isWord };
  }

  /* ---------- 2. Nodaļas ---------- */
  function sectionsOf(lines) {
    const secs = []; let cur = { title: 'Sākums', kind: 'front', lines: [], loc: '' };
    let inToc = false;
    lines.forEach(l => {
      if (TOC_LINE.test(l.raw || l.t) || (inToc && /\s\d{1,3}$/.test(l.t) && !l.head)) return;
      if (l.head) {
        if (TOC_LINE.test(l.t)) return;
        const k = kindOf(l.t);
        inToc = k === 'toc';
        if (cur.lines.length || cur.kind !== 'front' || cur.title !== 'Sākums') secs.push(cur);
        cur = { title: l.t, kind: k, lines: [], loc: l.loc };
        // apakšnodaļas saglabā vecāka veidu (piem., pielikumu iekšienē)
        if (k === 'main' && secs.length) { const prev = [...secs].reverse().find(s => s.kind !== 'main' || INTRO_HEAD.test(s.title)); if (prev && (prev.kind === 'refs' || prev.kind === 'app') && !INTRO_HEAD.test(l.t) && !/^\d/.test(l.t)) cur.kind = prev.kind; }
        return;
      }
      cur.lines.push(l);
    });
    secs.push(cur);
    return secs.filter(s => s.lines.length || s.kind !== 'front');
  }

  /* ---------- 3. Atsauces tekstā ---------- */
  function citations(lines) {
    const name = `[${CAP}][\\p{L}'’\\-]+`;
    const extra = `(?:\\s(?:un|&|and)\\s${name}|\\s(?:u\\.\\s?c\\.|et\\sal\\.))?`;
    const yr = `(\\d{4}[a-z]?|b\\.\\s?g\\.|n\\.d\\.)`;
    const part = new RegExp(`(${name})${extra},?\\s${yr}`, 'u');
    const narr = new RegExp(`(${name})${extra}\\s\\(${yr}[^)]*\\)`, 'gu');
    const out = []; let numeric = 0;
    lines.forEach(l => {
      for (const m of l.t.matchAll(/\(([^()]{3,300})\)/g)) m[1].split(';').forEach(p => { const mm = p.trim().match(part); if (mm) out.push({ fam: mm[1], year: mm[2], loc: l.loc, ctx: ctxOf(l.t, m.index, m[0].length) }); });
      for (const m of l.t.matchAll(narr)) out.push({ fam: m[1], year: m[2], loc: l.loc, ctx: ctxOf(l.t, m.index, m[0].length) });
      numeric += (l.t.match(/\[\d+(?:[,–-]\s?\d+)*\]/g) || []).length;
    });
    return { list: out, numeric };
  }
  const ctxOf = (t, i, len) => (i > 50 ? '…' : '') + t.slice(Math.max(0, i - 50), i + len + 25) + (i + len + 25 < t.length ? '…' : '');

  /* ---------- 4. Avotu saraksts ---------- */
  function refEntries(sec, isWord) {
    const out = [];
    sec.lines.forEach(l => {
      const t = l.t;
      if (t.length < 12) return;
      const starts = /^(\[\d+\]|\d+\.)?\s*[\p{Lu}„"«]/u.test(t);
      const prev = out[out.length - 1];
      if (!isWord && prev && (!starts || !/([.)]|\d|\/\S*)$/.test(prev.t))) prev.t += ' ' + t;
      else out.push({ t, loc: l.loc });
    });
    return out.map(x => {
      const body = x.t.replace(/^(\[\d+\]|\d+\.)\s*/, '');
      const year = (body.match(/\b(1[89]\d{2}|20\d{2})[a-z]?\b/) || [])[0] || (/(b\.\s?g\.|n\.d\.)/i.test(body) ? 'b. g.' : '');
      return { ...x, body, first: body.split(/[,(.]/)[0].trim(), year, numbered: /^(\[\d+\]|\d+\.)\s/.test(x.t) };
    });
  }
  const y4 = y => String(y || '').slice(0, 4);
  function citeMatches(c, r) { return r.year && y4(c.year) === y4(r.year) && nrm(r.body).includes(nrm(c.fam)); }

  function refIssues(refs) {
    const iss = [], add = (lvl, msg, ex) => iss.push({ lvl, msg, ex: ex || [] });
    const noYear = refs.filter(r => !r.year); if (noYear.length) add('warn', `${noYear.length} ierakstiem nav atrasts gads`, noYear.slice(0, 3).map(r => ({ t: r.t, loc: r.loc })));
    const seen = {}, dup = []; refs.forEach(r => { const k = nrm(r.body).replace(/[^a-z0-9]/g, '').slice(0, 70); if (seen[k]) dup.push(r); seen[k] = 1; });
    if (dup.length) add('err', `${dup.length} iespējami dublikāti`, dup.slice(0, 3).map(r => ({ t: r.t, loc: r.loc })));
    if (!refs.some(r => r.numbered)) {
      const inv = []; for (let i = 1; i < refs.length; i++) { const a = nrm(refs[i - 1].body).slice(0, 30), b = nrm(refs[i].body).slice(0, 30); if (a.localeCompare(b, 'lv') > 0 && !/^[^a-z]/.test(b) && !/^[^a-z]/.test(a)) inv.push({ t: `“${refs[i - 1].first}” ir pirms “${refs[i].first}”`, loc: refs[i].loc }); }
      if (inv.length) add('warn', `Saraksts nav alfabētiskā secībā (${inv.length} vietās)`, inv.slice(0, 4));
    }
    const badDoi = refs.filter(r => /doi/i.test(r.body) && !/10\.\d{4,9}\/\S+/.test(r.body)); if (badDoi.length) add('err', `${badDoi.length} ierakstiem DOI izskatās nepareizs`, badDoi.slice(0, 3).map(r => ({ t: r.t, loc: r.loc })));
    const web = refs.filter(r => /https?:\/\/|www\./i.test(r.body) && !/(skatīts|retrieved|pieejams|accessed|viewed|\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})/i.test(r.body) && !/doi\.org/i.test(r.body));
    if (web.length) add('info', `${web.length} tīmekļa avotiem nav skatīšanās datuma`, web.slice(0, 3).map(r => ({ t: r.t, loc: r.loc })));
    const apa = refs.filter(r => /\(\s*(1[89]|20)\d{2}[a-z]?\s*\)\./.test(r.body)).length, iso = refs.filter(r => /^\p{Lu}{2,}[\p{Lu}\-]*,/u.test(r.body)).length;
    if (apa >= 3 && iso >= 3) add('warn', `Jaukti citēšanas stili: ${apa} ieraksti APA formā “(gads).”, ${iso} — ISO formā “UZVĀRDS,”`);
    const cy = new Date().getFullYear(), old = refs.filter(r => r.year && /^\d/.test(r.year) && cy - +y4(r.year) > 10).length;
    if (refs.length) add('info', `${Math.round(old / refs.length * 100)}% avotu ir vecāki par 10 gadiem (${old} no ${refs.length})`);
    return iss;
  }

  /* ---------- 5. Tabulas, attēli ---------- */
  function captions(lines) {
    const T = [], F = [], mentT = {}, mentF = {};
    const capT = /^(\d+(?:\.\d+)?)\.?\s*(tabula|tab\.)\b|^(tabula|table)\s*(\d+(?:\.\d+)?)/i;
    const capF = /^(\d+(?:\.\d+)?)\.?\s*(attēls|att\.|zīmējums|diagramma)\b|^(attēls|figure|fig\.)\s*(\d+(?:\.\d+)?)/i;
    lines.forEach(l => {
      let m;
      if ((m = l.t.match(capT)) && l.t.length < 220) T.push({ n: m[1] || m[4], t: l.t, loc: l.loc });
      else if ((m = l.t.match(capF)) && l.t.length < 220) F.push({ n: m[1] || m[4], t: l.t, loc: l.loc });
      else {
        for (const x of l.t.matchAll(/(\d+(?:\.\d+)?)\.\s*(?:tabul|tab\.)/gi)) mentT[x[1]] = 1;
        for (const x of l.t.matchAll(/(\d+(?:\.\d+)?)\.\s*(?:attēl|att\.|zīmējum)/gi)) mentF[x[1]] = 1;
        for (const x of l.t.matchAll(/(?:tabul\S*|table)\s+(\d+(?:\.\d+)?)/gi)) mentT[x[1]] = 1;
        for (const x of l.t.matchAll(/(?:attēl\S*|figure)\s+(\d+(?:\.\d+)?)/gi)) mentF[x[1]] = 1;
      }
    });
    const iss = [];
    const seq = (arr, label) => {
      const flat = arr.every(x => !x.n.includes('.'));
      if (!flat) return;
      const nums = arr.map(x => +x.n), dupl = nums.filter((n, i) => nums.indexOf(n) !== i);
      if (dupl.length) iss.push({ lvl: 'err', msg: `${label}: atkārtoti numuri ${[...new Set(dupl)].join(', ')}` });
      const gaps = []; nums.forEach((n, i) => { if (i && n !== nums[i - 1] + 1 && !dupl.includes(n)) gaps.push(`${nums[i - 1]} → ${n}`); });
      if (gaps.length) iss.push({ lvl: 'warn', msg: `${label}: numerācija nav secīga (${gaps.slice(0, 4).join('; ')})` });
    };
    seq(T, 'Tabulas'); seq(F, 'Attēli');
    const nmT = T.filter(x => !mentT[x.n]), nmF = F.filter(x => !mentF[x.n]);
    if (nmT.length) iss.push({ lvl: 'info', msg: `Tekstā nav atrasta atsauce uz ${nmT.length} tabulām (piem., “sk. ${nmT[0].n}. tabulu”)`, ex: nmT.slice(0, 3).map(x => ({ t: x.t, loc: x.loc })) });
    if (nmF.length) iss.push({ lvl: 'info', msg: `Tekstā nav atrasta atsauce uz ${nmF.length} attēliem`, ex: nmF.slice(0, 3).map(x => ({ t: x.t, loc: x.loc })) });
    return { tables: T.length, figures: F.length, issues: iss };
  }

  /* ---------- 6. Noformējuma sīkumi ---------- */
  function typography(lines, isWord) {
    const rules = [
      ['Dubultas atstarpes', /\S {2,}\S/g, isWord],
      ['Atstarpe pirms pieturzīmes', / +[,;:!?](?!\d)| +\.(?![\d.])/g, true],
      ['Defise skaitļu diapazonā (jālieto domuzīme “–”)', /\b\d{1,4}-\d{1,4}\b(?!-)/g, true],
      ['Taisnās pēdiņas "…" (latviski lieto „…”)', /"[^"\n]{1,80}"/g, true],
      ['Atkārtots vārds', /\b(\p{L}{3,})\s+\1\b/giu, true],
      ['Divi punkti pēc kārtas', /[^.]\.\.(?!\.)/g, true],
    ];
    return rules.filter(r => r[2]).map(([label, re]) => {
      const ex = []; let n = 0;
      lines.forEach(l => { const src = isWord && l.raw ? l.raw : l.t; for (const m of src.matchAll(re)) { n++; if (ex.length < 3) ex.push({ t: ctxOf(src, m.index, m[0].length), loc: l.loc }); } });
      return { label, n, ex };
    }).filter(x => x.n);
  }

  /* ---------- Galvenā funkcija ---------- */
  function analyze(units) {
    const { lines, isWord } = toLines(units || []);
    const secs = sectionsOf(lines);
    const words = secs.reduce((a, s) => a + s.lines.reduce((b, l) => b + wc(l.t), 0), 0);
    const iIntro = secs.findIndex(s => INTRO_HEAD.test(s.title));
    const iRefs = secs.findIndex(s => s.kind === 'refs');
    const mainSecs = secs.filter((s, i) => s.kind === 'main' && (iIntro < 0 || i >= iIntro) && (iRefs < 0 || i < iRefs));
    if (iIntro >= 0 && !mainSecs.includes(secs[iIntro])) mainSecs.unshift(secs[iIntro]);
    const mainLines = mainSecs.flatMap(s => s.lines);
    const mainWords = mainLines.reduce((a, l) => a + wc(l.t), 0);
    const refsSecs = secs.filter(s => s.kind === 'refs');
    const refs = refsSecs.flatMap(s => refEntries(s, isWord));
    const ct = citations(mainLines);
    // Atsauces bez avota un necitēti avoti
    const og = {};
    if (refs.length) ct.list.filter(c => !refs.some(r => citeMatches(c, r))).forEach(c => { const k = nrm(c.fam) + '#' + c.year; if (og[k]) og[k].n++; else og[k] = { ...c, n: 1 }; });
    const uncited = ct.list.length ? refs.filter(r => r.year && !ct.list.some(c => citeMatches(c, r))) : [];
    // Struktūra
    const has = re => secs.some(s => re.test(s.title));
    const introText = iIntro >= 0 ? secs[iIntro].lines.map(l => l.t).join(' ') : '';
    const it = re => re.test(introText);
    const structure = [
      { label: 'Anotācija / kopsavilkums', ok: has(/anotācij|abstract|kopsavilkum|summary/i) },
      { label: 'Saturs', ok: has(TOC_HEAD) || lines.some(l => TOC_LINE.test(l.raw || l.t)) },
      { label: 'Ievads', ok: iIntro >= 0 },
      { label: 'Ievadā — aktualitāte', ok: it(/aktualit|aktuāl/i), sub: true },
      { label: 'Ievadā — mērķis', ok: it(/mērķ/i), sub: true },
      { label: 'Ievadā — uzdevumi', ok: it(/uzdevum/i), sub: true },
      { label: 'Ievadā — hipotēze vai pētījuma jautājums', ok: it(/hipotēz|pētījuma jautājum|pētnieciskais jautājum/i), sub: true },
      { label: 'Ievadā — objekts un priekšmets', ok: it(/objekt/i) && it(/priekšmet/i), sub: true },
      { label: 'Ievadā — metodes', ok: it(/metod/i), sub: true },
      { label: 'Secinājumi', ok: has(CONCL_HEAD) },
      { label: 'Priekšlikumi / ieteikumi', ok: has(PROP_HEAD), opt: true },
      { label: 'Avotu saraksts', ok: refsSecs.length > 0 },
      { label: 'Pielikumi', ok: has(APP_HEAD), opt: true },
    ];
    if (iIntro < 0) structure.forEach(s => { if (s.sub) s.na = true; });
    const cap = captions(lines.filter(l => !refsSecs.some(s => s.lines.includes(l))));
    const typo = typography(mainLines, isWord);
    const ri = refIssues(refs);
    const sections = secs.filter(s => s.kind !== 'toc').map(s => ({ title: s.title, kind: mainSecs.includes(s) ? 'main' : (s.kind === 'main' ? 'other' : s.kind), words: s.lines.reduce((a, l) => a + wc(l.t), 0), loc: s.loc }));
    const res = {
      version: VERSION, isWord, words, mainWords, pagesEst: Math.round(mainWords / 300 * 10) / 10,
      sections, cites: ct.list.length, numericCites: ct.numeric, refsCount: refs.length,
      orphan: Object.values(og).sort((a, b) => b.n - a.n), uncited: uncited.map(r => ({ t: r.t, loc: r.loc })),
      refIssues: ri, structure, captions: cap, typo,
      mainText: mainLines.map(l => l.t).join('\n'),
    };
    res.counts = {
      err: ri.filter(x => x.lvl === 'err').length + cap.issues.filter(x => x.lvl === 'err').length + (res.orphan.length ? 1 : 0),
      warn: ri.filter(x => x.lvl === 'warn').length + cap.issues.filter(x => x.lvl === 'warn').length + (res.uncited.length ? 1 : 0) + structure.filter(s => !s.ok && !s.opt && !s.na).length,
      typo: typo.reduce((a, t) => a + t.n, 0),
    };
    return res;
  }
  function isAcademic(a) { return a && (a.words >= 1500 && (a.refsCount >= 5 || a.cites >= 5 || a.structure.some(s => s.label === 'Ievads' && s.ok))); }

  /* ---------- Attēlošana (kopīga abiem rīkiem) ---------- */
  const CSS = `.ac{font-size:14px;line-height:1.5}.ac h4{font-size:13px;text-transform:uppercase;letter-spacing:.6px;margin:16px 0 8px;color:var(--mute,var(--muted,#667));display:flex;gap:8px;align-items:center}
  .ac-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.ac-stat{border:1px solid var(--line,var(--border,#ddd));border-radius:10px;padding:9px 11px;background:var(--card,var(--surface,#fff))}
  .ac-stat b{display:block;font-size:21px;line-height:1.2}.ac-stat span{font-size:12px;color:var(--mute,var(--muted,#667))}
  .ac-tag{display:inline-block;font-size:11.5px;font-weight:650;padding:1px 7px;border-radius:20px;background:rgba(127,127,127,.14);margin-right:4px;white-space:nowrap}
  .ac-err{color:var(--high,var(--red,#b91c1c));background:rgba(220,38,38,.12)}.ac-warn{color:var(--med,var(--amber,#b45309));background:rgba(217,119,6,.13)}.ac-ok{color:var(--ok,var(--green,#15803d));background:rgba(22,163,74,.12)}.ac-info{color:#2563eb;background:rgba(37,99,235,.1)}
  .ac-list{display:flex;flex-direction:column;gap:6px}.ac-it{border:1px solid var(--line,var(--border,#ddd));border-radius:9px;padding:8px 10px;background:var(--card,var(--surface,#fff))}
  .ac-ex{font-size:12.5px;color:var(--mute,var(--muted,#667));margin-top:4px;overflow-wrap:anywhere}.ac-ex i{font-style:normal;opacity:.8}
  .ac-chk{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 14px}.ac-chk div{display:flex;gap:7px;align-items:flex-start}.ac-chk .sub{padding-left:16px;font-size:13px}
  .ac-bar{height:7px;border-radius:6px;background:rgba(127,127,127,.15);overflow:hidden}.ac-bar i{display:block;height:100%;background:var(--accent,#0f766e);border-radius:6px}
  .ac table{width:100%;border-collapse:collapse;font-size:13.5px}.ac td,.ac th{padding:6px 8px;border-bottom:1px solid var(--line,var(--border,#ddd));text-align:left;vertical-align:middle}.ac th{font-size:11.5px;text-transform:uppercase;color:var(--mute,var(--muted,#667))}
  .ac-note{font-size:12.5px;color:var(--mute,var(--muted,#667));margin-top:12px}`;
  let cssDone = false;
  function ensureCss() { if (cssDone || typeof document === 'undefined') return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
  const LV = { err: ['Kļūda', 'ac-err'], warn: ['Pārbaudi', 'ac-warn'], info: ['Ieteikums', 'ac-info'] };
  const exHtml = ex => (ex || []).map(x => `<div class="ac-ex">${x.loc ? `<span class="ac-tag">${e(x.loc)}</span>` : ''}<i>${e(String(x.t).slice(0, 220))}</i></div>`).join('');
  function html(a, opt = {}) {
    ensureCss(); if (!a) return '';
    const main = a.sections.filter(s => s.kind === 'main'), mx = Math.max(1, ...main.map(s => s.words));
    const okS = a.structure.filter(s => !s.na);
    return `<div class="ac">
      <div class="ac-grid">
        <div class="ac-stat"><b>${nf(a.mainWords)}</b><span>vārdi pamattekstā${a.words !== a.mainWords ? ` (kopā ${nf(a.words)})` : ''}</span></div>
        <div class="ac-stat"><b>≈ ${String(a.pagesEst).replace('.', ',')}</b><span>lpp. pamatteksts (300 v./lpp.)</span></div>
        <div class="ac-stat"><b>${a.cites}${a.numericCites ? ' + ' + a.numericCites : ''}</b><span>atsauces tekstā${a.numericCites ? ' (autors-gads + [n])' : ''}</span></div>
        <div class="ac-stat"><b>${a.refsCount}</b><span>ieraksti avotu sarakstā</span></div>
        <div class="ac-stat"><b>${a.captions.tables} / ${a.captions.figures}</b><span>tabulas / attēli</span></div>
      </div>
      <h4>Struktūra</h4>
      <div class="ac-chk">${okS.map(s => `<div class="${s.sub ? 'sub' : ''}"><span class="ac-tag ${s.ok ? 'ac-ok' : s.opt ? 'ac-info' : 'ac-warn'}">${s.ok ? '✓' : s.opt ? '—' : '?'}</span><span>${e(s.label)}${!s.ok && s.opt ? ' <small>(ja prasa vadlīnijas)</small>' : ''}</span></div>`).join('')}</div>
      <h4>Atsauces tekstā ↔ avotu saraksts</h4>
      ${!a.refsCount ? `<p class="ac-note">Avotu saraksts netika atrasts (meklēts virsraksts “Izmantotie avoti”, “Literatūras saraksts”, “Bibliogrāfija”, “References”).</p>` : !a.cites ? `<p class="ac-note">Tekstā netika atrastas atsauces formā (Autors, gads). ${a.numericCites ? 'Darbā izmantotas numurētas atsauces [n] — tām salīdzināšana nenotiek.' : ''}</p>` : `
      <div class="ac-list">
        <div class="ac-it"><span class="ac-tag ${a.orphan.length ? 'ac-err' : 'ac-ok'}">${a.orphan.length}</span> <b>atsauces tekstā, kurām nav atrasts avots sarakstā</b>${a.orphan.slice(0, 12).map(c => `<div class="ac-ex">${c.loc ? `<span class="ac-tag">${e(c.loc)}</span>` : ''}<b>${e(c.fam)}, ${e(c.year)}</b>${c.n > 1 ? ` · ${c.n}×` : ''} — <i>${e(c.ctx)}</i></div>`).join('')}${a.orphan.length > 12 ? `<div class="ac-ex">… un vēl ${a.orphan.length - 12}</div>` : ''}</div>
        <div class="ac-it"><span class="ac-tag ${a.uncited.length ? 'ac-warn' : 'ac-ok'}">${a.uncited.length}</span> <b>avoti sarakstā, uz kuriem tekstā nav atrasta atsauce</b>${exHtml(a.uncited.slice(0, 12))}${a.uncited.length > 12 ? `<div class="ac-ex">… un vēl ${a.uncited.length - 12}</div>` : ''}</div>
      </div>`}
      ${a.refIssues.length ? `<h4>Avotu saraksta kvalitāte</h4><div class="ac-list">${a.refIssues.map(x => `<div class="ac-it"><span class="ac-tag ${LV[x.lvl][1]}">${LV[x.lvl][0]}</span> ${e(x.msg)}${exHtml(x.ex)}</div>`).join('')}</div>` : ''}
      ${main.length > 1 ? `<h4>Apjoms pa nodaļām</h4><table><tr><th>Nodaļa</th><th style="width:90px">Vārdi</th><th style="width:70px">≈ lpp.</th><th style="width:30%"></th></tr>${main.map(s => `<tr><td>${e(s.title)}</td><td>${nf(s.words)}</td><td>${(s.words / 300).toFixed(1).replace('.', ',')}</td><td><div class="ac-bar"><i style="width:${Math.round(s.words / mx * 100)}%"></i></div></td></tr>`).join('')}</table>` : ''}
      ${a.captions.issues.length ? `<h4>Tabulas un attēli</h4><div class="ac-list">${a.captions.issues.map(x => `<div class="ac-it"><span class="ac-tag ${LV[x.lvl][1]}">${LV[x.lvl][0]}</span> ${e(x.msg)}${exHtml(x.ex)}</div>`).join('')}</div>` : ''}
      ${a.typo.length ? `<h4>Noformējuma sīkumi</h4><div class="ac-list">${a.typo.map(x => `<div class="ac-it"><span class="ac-tag">${x.n}×</span> ${e(x.label)}${exHtml(x.ex)}</div>`).join('')}</div>` : ''}
      <p class="ac-note">Automātiska pārbaude meklē tipiskas problēmas un var kļūdīties — atsauces neparastā formā, PDF pārnesumi un tabulu teksts var dot kļūdainus rezultātus. Lappušu skaits ir aptuvens; precīzo skaties Word. ${opt.note || ''}</p>
    </div>`;
  }

  global.ACAD = { VERSION, analyze, html, isAcademic, css: CSS };
})(typeof window !== 'undefined' ? window : globalThis);
