/* =========================================================
   ACAD — akadēmiska darba pārbaude (kopīgs modulis)
   Izmanto CHEAKER (cadet-tools/cheaker) un WriteVibe (cadet-tools/TEACHING-PANEL).
   Ieeja: units = [{label, text, section?}] — Word nodaļas vai PDF lappuses.
   Pārbauda: apjomu pa nodaļām, struktūru, atsauces tekstā ↔ avotu sarakstu,
   avotu saraksta kvalitāti, tabulu/attēlu numerāciju, noformējuma sīkumus.
   Viss notiek pārlūkā. Rezultāts ir norāde, kur skatīties, — nevis spriedums.
   CADET.LV
   ========================================================= */
(function (global) {
  'use strict';
  const VERSION = '1.9.1';
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nrm = s => String(s || '').toLowerCase().replace(/ı/g, 'i').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const wc = t => { t = String(t || '').trim(); return t ? (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length : 0; };
  const nf = n => Number(n || 0).toLocaleString('lv-LV');

  const REF_HEAD = /^(\d+\.?\s*)?(izmantot(ā|ās|ie|o)\s+(literatūra|literatūras|avoti|avotu|informācijas avoti|informācijas avotu)|literatūras (saraksts|un (informācijas )?avotu saraksts)|(informācijas )?avotu (un literatūras )?saraksts|informācijas avoti|bibliogrāfija|avoti|references|bibliography|works cited|literatūra)(\s+(un|and)\s+\p{L}+)*\s*(saraksts)?\s*$/iu;
  const APP_HEAD = /^(\d+\.?\s*)?(pielikum|annex|appendix)/i;
  const TOC_HEAD = /^(saturs|satura rādītājs|contents|table of contents)$/i;
  const FRONT_HEAD = /^(anotācija|abstract|kopsavilkums|summary|annotation|ievadvārdi|apliecinājums|pateicības)\b/i;
  const INTRO_HEAD = /^(\d+\.?\s*)?(ievads|introduction)\b/i;
  const CONCL_HEAD = /^(\d+\.?\s*)?(secinājumi|secinājumi un priekšlikumi|conclusions?)\b/i;
  const PROP_HEAD = /(priekšlikumi|ieteikumi|recommendations)\b/i;
  const TOC_LINE = /(\.{4,}|…{2,}|\s{4,}|\t)\s*\d{1,3}\s*$|(\.{6,}|…{3,}|(\.\s?){6,})/;
  // PDF mēdz sadalīt virsrakstus: “I EVADS”, “I Z M A N T O T Ā S” → “IEVADS”
  const fixCaps = t => /^(\p{Lu}\s){3,}\p{Lu}(\s|$)/u.test(t) ? t.replace(/(?<=\p{Lu}) (?=\p{Lu}(\s|$))/gu, '') : t.replace(/^(\d+\.?\s*)?(\p{Lu}) (\p{Lu}{2,})/u, '$1$2$3');
  const KNOWN_HEAD = t => t.length <= 70 && !/\d\s*$/.test(t) && !TOC_LINE.test(t) && (REF_HEAD.test(t) || APP_HEAD.test(t) || TOC_HEAD.test(t) || FRONT_HEAD.test(t) || INTRO_HEAD.test(t) || CONCL_HEAD.test(t) || /^(\d+\.?\s*)?priekšlikumi$/i.test(t)) && !/[.,;:]$/.test(t) && t.split(/\s+/).length <= 8;
  const CAP = 'A-ZĀČĒĢĪĶĻŅŠŪŽÄÖÜÉ';

  function looksHead(t) {
    if (t.length > 90 || t.length < 4 || /[.,;:]$/.test(t) || TOC_LINE.test(t)) return false;
    if (REF_HEAD.test(t) || APP_HEAD.test(t) || TOC_HEAD.test(t) || FRONT_HEAD.test(t) || INTRO_HEAD.test(t) || CONCL_HEAD.test(t)) return true;
    const letters = t.replace(/[^\p{L}]/gu, '');
    if (!/\p{L}{4,}/u.test(t)) return false;
    if (letters.length >= 5 && letters === letters.toUpperCase() && wc(t) <= 12) return true;
    if (/^\d+\.\s+\p{Lu}\p{Ll}+t\b/u.test(t) || /,/.test(t)) return false; // “1. Analizēt …” — uzdevumu saraksts, nevis virsraksts
    return /^\d+(\.\d+){0,2}\.?\s+\p{Lu}/u.test(t) && wc(t) <= (/^\d+\.\d/.test(t) ? 14 : 10) && !/\d{4}/.test(t);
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
      if (u.section) { const ht = fixCaps(lab.replace(/\s\(\d+\)$/, '')); if (!TOC_LINE.test(ht)) out.push({ t: ht, head: true, loc: lab }); }
      String(u.text || '').split('\n').forEach(l => {
        const t = fixCaps(l.replace(/\s+/g, ' ').trim()); if (!t) return;
        out.push({ t, raw: l, head: isWord ? KNOWN_HEAD(t) : looksHead(t), loc: page ? `${page}. lpp.` : (u.section ? lab : '') });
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
        // PDF: garš virsraksts sadalīts vairākās rindās — apvieno
        if (cur.kind === 'main' && !cur.lines.length && cur.title !== 'Sākums' && k === 'main' && !/^\d/.test(l.t) && cur.title === cur.title.toUpperCase() && l.t === l.t.toUpperCase() && !INTRO_HEAD.test(cur.title) && !CONCL_HEAD.test(cur.title) && cur.title.length < 120) { cur.title = (cur.title + ' ' + l.t).replace(/\s+/g, ' '); return; }
        // avotu sarakstā lielo burtu ieraksti (ISO: “JANSONE, R.”) nav virsraksti
        if (cur.kind === 'refs' && k === 'main') { cur.lines.push({ ...l, head: false }); return; }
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
    const NAME = `[${CAP}][\\p{L}'’\\-]+`;
    const STOPW = /^(Un|And|In|No|Kā|Pēc|Arī|Sk|Skat|Piem|Lpp|Pp|Vol|Nr|Tab|Att|Red|Ed|Eds|Citēts|Cit)$/i;
    const namesOf = s => (s.replace(/\b(u\.\s?c\.|et\s?al\.?|un citi)/gi, ' ').match(new RegExp(NAME, 'gu')) || []).filter(n => n.length > 1 && !STOPW.test(n));
    const out = []; let numeric = 0;
    const narr = new RegExp(`((?:${NAME})(?:(?:\\s?,\\s|\\s(?:un|&|and)\\s)(?:${NAME})){0,3})(?:\\s(?:u\\.\\s?c\\.|et\\sal\\.))?\\s\\((\\d{4}[a-z]?)(?:[,;:][^)]*)?\\)`, 'gu');
    lines.forEach((l, li) => {
      let t0 = l.t; const open = (t0.match(/\(/g) || []).length - (t0.match(/\)/g) || []).length;
      if (open > 0 && lines[li + 1]) { const nx = lines[li + 1].t, k = nx.indexOf(')'); if (k >= 0 && k < 200 && !nx.slice(0, k).includes('(')) t0 = t0 + ' ' + nx.slice(0, k + 1); }
      const t = t0.replace(/(\d{4})\s+([a-z])(?=\s*[);,])/g, '$1$2');
      for (const m of t.matchAll(/\(([^()]{3,300})\)/g)) m[1].split(';').forEach(p => {
        const ym = p.match(/(\d{4}[a-z]?|b\.\s?g\.|n\.d\.)/i); if (!ym) return;
        const yy = +ym[1].slice(0, 4); if (/^\d/.test(ym[1]) && (yy < 1800 || yy > 2100)) return;
        const before = p.slice(0, ym.index); if (!before.trim() || before.split(/\s+/).length > 40) return;
        const names = namesOf(before); if (!names.length) return;
        out.push({ fam: names[0], names, year: ym[1].replace(/\s/g, ''), loc: l.loc, li, ctx: ctxOf(t, m.index, m[0].length) });
      });
      // stāstījuma atsauce var pārlūzt rindā: “… Lloyd u.c.” ↵ “(2015) norāda”
      const nx = lines[li + 1] ? ' ' + lines[li + 1].t.slice(0, 40) : '', tn = t + nx;
      for (const m of tn.matchAll(narr)) { if (m.index >= t.length) continue; const names = namesOf(m[1]); if (names.length) out.push({ fam: names[0], names, year: m[2], loc: l.loc, li, ctx: ctxOf(tn, m.index, m[0].length) }); }
      numeric += (t.match(/\[\d+(?:[,–-]\s?\d+)*\]/g) || []).length;
    });
    const seen = new Set();
    return { list: out.filter(c => { const k = c.li + '|' + c.ctx + '|' + nrm(c.fam) + c.year; if (seen.has(k)) return false; seen.add(k); return true; }), numeric };
  }
  const ctxOf = (t, i, len) => (i > 50 ? '…' : '') + t.slice(Math.max(0, i - 50), i + len + 25) + (i + len + 25 < t.length ? '…' : '');

  /* ---------- 4. Avotu saraksts ---------- */
  function refEntries(sec, isWord) {
    const out = [];
    const START = /^(\[\d+\]|\d+\.)?\s*(\p{Lu}[\p{L}'’\-]+(\s(von|van|de|der|da|di|le))?(\s\p{Lu}[\p{L}'’\-]+)?\s?,\s*(\p{Lu}\.|\p{Lu}\p{Ll}+[,.]?\s)|\p{Lu}[\p{L}'’\-]+\s(\p{Lu}\.\s?-?){1,3}(,|\s\p{Lu})|\p{Lu}{2,}[\p{Lu}'’\-]*\s?,|\p{Lu}[^.()]{2,120}\.?\s*\(\s?(1[89]|20)\d{2}|\p{Lu}[^.]{2,120}\.\s+\p{Lu}[^.]{2,200}\.\s+(1[89]|20)\d{2})/u;
    const strict = !isWord && sec.lines.filter(l => START.test(l.t)).length >= 3;
    sec.lines.forEach(l => {
      const t = l.t;
      if (t.length < 4) return;
      const prev = out[out.length - 1];
      let isNew;
      if (isWord) isNew = t.length >= 12 || !prev;
      else if (strict) isNew = !prev || (START.test(t) && !/[,:;–\-&]$|\b(and|un)$/.test(prev.t.trim()));
      else isNew = !prev || (/^(\[\d+\]|\d+\.)?\s*[\p{Lu}„"«]/u.test(t) && /([.)]|\d|\/\S*)$/.test(prev.t));
      if (isNew) out.push({ t, loc: l.loc }); else prev.t += (/[-‐]$/.test(prev.t) ? '' : ' ') + t;
    });
    // PDF numurētos sarakstos nākamā ieraksta numurs mēdz “pielipt” iepriekšējā rindas beigās (“… 176 lpp. 42. Valsts …”)
    const numbered = out.filter(x => /^\d{1,3}\.\s/.test(x.t) || /\s\d{1,3}\.\s*$/.test(x.t) || /\s\d{1,3}\.\s+[\p{Lu}„"«]/u.test(x.t)).length >= Math.max(3, out.length * 0.2);
    const split = []; let last = 0;
    if (numbered) out.forEach(x => {
      const lead = x.t.match(/^(\d{1,3})\.\s/); if (lead) last = +lead[1];
      let s = x.t, cut;
      const re = /\s(\d{1,3})\.\s+(?=(?:van |de |von |der )?[\p{Lu}„"«])/gu; let m, from = 0; const parts = [];
      while ((m = re.exec(s))) { const n = +m[1], exp = (last || split.length + parts.length + 1) + 1; if (n >= 2 && Math.abs(n - exp) <= 2 && n > last) { parts.push(s.slice(from, m.index)); from = m.index + 1; last = n; } }
      parts.push(s.slice(from));
      parts.forEach((p, i) => { p = p.replace(/\s\d{1,3}\.\s*$/, '').trim(); if (p.length >= 4) split.push({ t: p, loc: x.loc }); });
      cut = s.match(/\s(\d{1,3})\.\s*$/); if (cut && +cut[1] > last && +cut[1] - last <= 3) last = +cut[1] - 1;
    });
    if (numbered) { out.length = 0; out.push(...split); }
    return out.map(x => {
      const body = x.t.replace(/^(\[\d+\]|\d+\.)\s*/, '');
      const yb = body.replace(/\[(skatīts|cited|viewed|accessed|aplūkots)[^\]]*\]?/gi, ' ');
      const year = /\[?b\.\s?g\.[a-z]?\]?/i.test(yb) && !/\(\s*(1[89]|20)\d{2}/.test(yb) ? 'b. g.' : ((yb.replace(/(\d{4})\s([a-z])\b(?=[).,])/g, '$1$2')).match(/\b(1[89]\d{2}|20\d{2})[a-z]?\b/) || [])[0] || (/(b\.\s?g\.|n\.d\.)/i.test(body) ? 'b. g.' : '');
      return { ...x, body, first: body.split(/[,(.]/)[0].trim(), year, numbered: /^(\[\d+\]|\d+\.)\s/.test(x.t) };
    });
  }
  const y4 = y => /^\d/.test(String(y || '')) ? String(y).slice(0, 4) : 'bg';
  function citeMatches(c, r) {
    if (!r.year || y4(c.year) !== y4(r.year)) return false;
    const sfxC = /^\d/.test(c.year) ? String(c.year).slice(4) : '', sfxR = /^\d/.test(r.year) ? String(r.year).slice(4) : ''; if (sfxC && sfxR && sfxC !== sfxR) return false;
    const body = nrm(r.body);
    return (c.names || [c.fam]).some(n => n.length >= 2 && new RegExp('(^|[^a-z])' + nrm(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(body));
  }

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
    const web = refs.filter(r => /https?:\/\/|www\./i.test(r.body) && !/(skatīt|skatīts|aplūkot|citēt|retrieved|pieejams|accessed|viewed|cited|zugegriffen|abgerufen|просмотр|дата обращения|\d{1,2}\.\s?\d{1,2}\.\s?\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\.?\s+(jan|feb|mar|apr|mai|may|jūn|jun|jūl|jul|aug|sep|okt|oct|nov|dec)[\p{L}.]*\s+\d{4}|(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4})/iu.test(r.body) && !/doi\.org/i.test(r.body));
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
      ['Atstarpe pirms pieturzīmes', / +[,;:!?](?!\d)| +\.(?![\d.])/g, isWord],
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

  /* ---------- 7. Terminoloģija un valoda ---------- */
  // Jēdzienu grupas, kuras akadēmiskos darbos bieži jauc vai lieto nekonsekventi (nozīmes var atšķirties!)
  const CONFUSABLE = [
    ['prasme', 'iemaņa'], ['metode', 'metodika', 'metodoloģija'], ['respondents', 'aptaujātais', 'dalībnieks'],
    ['izglītojamais', 'skolēns', 'audzēknis'], ['sporta stunda', 'sporta un veselības stunda', 'fiziskās audzināšanas stunda'],
    ['vingrinājums', 'vingrojums'], ['kompetence', 'prasme'], ['efektivitāte', 'efektīvums', 'lietderība'],
    ['aptauja', 'anketēšana'], ['rekreācija', 'atpūta', 'brīvais laiks'], ['motivācija', 'motīvs'],
    ['spējas', 'īpašības'], ['slodze', 'piepūle'], ['pētījums', 'izpēte'], ['uzņēmums', 'organizācija', 'kompānija'],
  ];
  // Valodas ieteikumi (LZA Terminoloģijas komisija, valodas konsultācijas) — nevēlami vārdi akadēmiskā tekstā
  const AVOID = [
    [/\bsekojoš(s|ais|ā|ie|ās|o|ajā|ajiem|ām|u|i)\b/giu, '“sekojošs” nozīmē “šāds, turpmāk minētais”', 'šāds, turpmāk minētais, tālāk aprakstītais'],
    [/\bpielieto(t|ts|ta|ti|jot|šana|šanu|šanas|ja|ju|jam)\b/giu, '“pielietot”', 'lietot, izmantot'],
    [/\bdot(ais|ajā|ajam|ā|o|ie|ajos)\s+(pētījum|darb|gadījum|nodaļ)/giu, '“dotais pētījums/darbs”', 'šis pētījums, šis darbs'],
    [/\bpie tam\b/giu, '“pie tam”', 'turklāt'],
    [/\bkā likums\b/giu, '“kā likums”', 'parasti'],
    [/\bimplementē/giu, '“implementēt” (anglicisms)', 'ieviest, īstenot'],
    [/\bfokusē(ties|jas|jies|ts)\b/giu, '“fokusēties” (anglicisms)', 'koncentrēties, pievērsties'],
    [/\bfīdbek|feedback/giu, '“fīdbeks/feedback”', 'atgriezeniskā saite'],
    [/\bonline\b/giu, '“online”', 'tiešsaistē'],
    [/\be-?mail/giu, '“e-mail”', 'e-pasts'],
    [/\btiek pieņemts, ka\b/giu, '“tiek pieņemts” (pasīvs bez autora)', 'norādi, kurš to pieņem, un atsauci'],
    [/\b(ļoti|diezgan|baigi|super)\s+(svarīg|liel|daudz|labs)/giu, 'sarunvalodas pastiprinājums', 'precīzs skaitlis vai neitrāls vārds'],
    [/\bpateicoties\b[^.]{0,60}\b(slim|trauma|kritum|problēm|neveiksm)/giu, '“pateicoties” negatīvā nozīmē', 'dēļ, tāpēc ka'],
    [/\bun\/vai\b/giu, '“un/vai”', 'vai arī; un'],
    [/\bvairāk vai mazāk\b/giu, '“vairāk vai mazāk”', 'daļēji, aptuveni'],
  ];
  function language(text, glossary) {
    const lines = text.split('\n'), low = text.toLowerCase();
    const stem = w => w.split(/\s+/).map((x, i, arr) => i === arr.length - 1 && x.length > 5 ? x.replace(/(šana|šanas|ums|ais|is|ie|as|es|a|e|i|s|u)$/u, '') : x).join('\\s+');
    const cnt = (w) => { const re = new RegExp(`(^|[^\\p{L}])${stem(w.toLowerCase())}\\p{L}{0,6}(?=[^\\p{L}]|$)`, 'giu'); return (low.match(re) || []).length; };
    const LB = '(?:(?<![\\p{L}])(?=[\\p{L}])|(?<=[\\p{L}])(?![\\p{L}]))', fixB = re => new RegExp(re.source.replace(/\\b/g, LB), re.flags.includes('u') ? re.flags : re.flags + 'u');
    const where = (re, max = 3) => { const ex = []; for (let i = 0; i < lines.length && ex.length < max; i++) { const m = lines[i].match(re); if (m) { const k = lines[i].toLowerCase().search(re); ex.push({ t: ctxOf(lines[i], Math.max(0, k), 30) }); } } return ex; };
    const confusable = CONFUSABLE.map(g => g.map(w => [w, cnt(w)])).filter(g => g.filter(([, n]) => n >= 2).length >= 2).map(g => ({ words: g.filter(([, n]) => n > 0) }));
    const avoid = AVOID.map(([re0, label, tip]) => { const re = fixB(re0); const n = (text.match(re) || []).length; return n ? { label, tip, n, ex: where(new RegExp(re.source, 'iu')) } : null; }).filter(Boolean);
    // Saīsinājumi bez atšifrējuma: “PVO” bez “(PVO)” vai “PVO –” pirmajā lietojumā
    const abbr = {}; for (const m of text.matchAll(/(?<![\p{L}\d])(\p{Lu}{2,6})(?![\p{L}\d])/gu)) { const a = m[1]; if (/^(ES|ASV|PDF|URL|DOI|ISBN|ISSN|LR|MK|IT|VI|II|III|IV|XX|XIX|XXI|APA|ISO|SIA|AS|EUR|USD|PVN|API|CSV|AI|MI|GPT|OECD|PVO|WHO|UNESCO|NATO|ANO|EK|ESF|ERAF|VID|CSP|IKT|DNS|HTML|PNG|JPG|ID|NB|SD|SMS|TV)$/.test(a)) continue; (abbr[a] = abbr[a] || []).push(m.index); }
    const undefinedAbbr = Object.entries(abbr).filter(([a, pos]) => pos.length >= 2).filter(([a]) => !new RegExp(`\\(\\s*${a}\\s*\\)|${a}\\s*[–—-]\\s*\\p{L}|turpmāk\\s*[–—-]?\\s*${a}|\\(turpmāk[^)]*${a}`, 'u').test(text)).map(([a, pos]) => ({ a, n: pos.length, ex: [{ t: ctxOf(text, pos[0], a.length) }] })).sort((x, y) => y.n - x.n).slice(0, 12);
    // Lietotāja glosārijs: termins + nevēlamie varianti
    const gloss = (glossary || []).filter(g => g.term).map(g => {
      const n = cnt(nrmLv(g.term)), vars = (g.variants || []).map(v => [v, cnt(nrmLv(v))]).filter(([, k]) => k > 0);
      const first = low.search(new RegExp(nrmLv(g.term).replace(/\s+/g, '\\s+'), 'iu'));
      const defined = first >= 0 && /\b(ir|tiek definēt|tiek saprast|nozīmē|saprot)\b|[–—]\s|\(\p{Lu}[\p{L}\-]+,?\s.{0,20}\d{4}/iu.test(text.slice(first, first + 260));
      return { term: g.term, n, variants: vars, defined: first < 0 ? null : defined };
    });
    return { confusable, avoid, undefinedAbbr, gloss };
  }
  const nrmLv = s => String(s || '').toLowerCase().trim();

  /* ---------- Galvenā funkcija ---------- */
  function analyze(units, opts = {}) {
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
    const refsText = nrm(refs.map(r => r.body).join(' \u0001 '));
    const nearMatch = c => (c.names || [c.fam]).some(n => { if (n.length < 3) return false; const nn = nrm(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const yy = /^\d/.test(c.year) ? String(c.year).slice(0, 4) : 'b\\.\\s?g'; return new RegExp(`(^|[^a-z])${nn}[^\\u0001]{0,400}?${yy}|${yy}[^\\u0001]{0,60}?${nn}`).test(refsText); });
    if (refs.length) ct.list.filter(c => !refs.some(r => citeMatches(c, r)) && !nearMatch(c)).forEach(c => { const k = nrm(c.fam) + '#' + c.year; if (og[k]) og[k].n++; else og[k] = { ...c, n: 1 }; });
    const authorYear = ct.list.length >= Math.max(5, refs.length * 0.15);
    const uncited = authorYear ? refs.filter(r => r.year && !ct.list.some(c => citeMatches(c, r))) : [];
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
    const lang = language(mainLines.map(l => l.t).join('\n'), opts.glossary);
    const ri = refIssues(refs);
    const sections = secs.filter(s => s.kind !== 'toc').map(s => ({ title: s.title, kind: mainSecs.includes(s) ? 'main' : (s.kind === 'main' ? 'other' : s.kind), words: s.lines.reduce((a, l) => a + wc(l.t), 0), loc: s.loc }));
    // Nodaļas: apakšnodaļas (1.1., 2.3.1.) pieskaita to nodaļai
    const chapters = []; sections.filter(s => s.kind === 'main').forEach(s => { const sub = /^\d+\.\d/.test(s.title), top = chapters[chapters.length - 1]; if (sub && top) { top.words += s.words; top.subs++; } else chapters.push({ title: s.title, words: s.words, subs: 0, loc: s.loc }); });
    const res = {
      version: VERSION, isWord, words, mainWords, pagesEst: Math.round(mainWords / 300 * 10) / 10,
      sections, chapters, cites: ct.list.length, numericCites: ct.numeric, refsCount: refs.length,
      authorYear, orphan: Object.values(og).sort((a, b) => b.n - a.n), uncited: uncited.map(r => ({ t: r.t, loc: r.loc })), refList: refs.map(r => ({ t: r.body, year: r.year, loc: r.loc })),
      refIssues: ri, structure, captions: cap, typo, lang,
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
  .ac-note{font-size:12.5px;color:var(--mute,var(--muted,#667));margin-top:12px}
  .ac-grp{display:flex;gap:10px;align-items:flex-start;margin-bottom:8px}.ac-grp-l{flex:none;width:120px;font-size:12.5px;color:var(--mute,var(--muted,#667));padding-top:5px}
  .ac-pills{display:flex;flex-wrap:wrap;gap:6px}.ac-pill{display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:550;padding:4px 10px;border-radius:20px;border:1px solid transparent;white-space:nowrap}
  .ac-pill.ok{color:var(--ok,var(--green,#15803d));background:rgba(22,163,74,.1);border-color:rgba(22,163,74,.22)}.ac-pill.miss{color:var(--med,var(--amber,#b45309));background:rgba(217,119,6,.1);border-color:rgba(217,119,6,.3)}.ac-pill.opt{color:var(--mute,var(--muted,#667));background:rgba(127,127,127,.08);border-color:rgba(127,127,127,.2)}
  .ac-rows{display:flex;flex-direction:column;gap:3px;margin-top:6px}.ac-row{display:grid;grid-template-columns:auto auto auto minmax(0,1fr);gap:8px;align-items:center;font-size:12.5px;min-width:0}
  .ac-row b{white-space:nowrap}.ac-row>span{min-width:0;overflow-wrap:anywhere}.ac-row>span b{white-space:normal}.ac-row>span i{display:block;max-width:100%}.ac-n{color:var(--mute,var(--muted,#667));min-width:22px}.ac-row i{font-style:normal;color:var(--mute,var(--muted,#667));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .ac,.ac *{min-width:0}.ac-ex{overflow-wrap:anywhere}
  @media (max-width:640px){.ac-grp{flex-direction:column;gap:4px}.ac-grp-l{width:auto;padding:0}.ac-row{grid-template-columns:auto minmax(0,1fr)}.ac-row .ac-n{display:none}.ac-row i{grid-column:1/-1}}`;
  let cssDone = false;
  function ensureCss() { if (cssDone || typeof document === 'undefined') return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
  const LV = { err: ['Kļūda', 'ac-err'], warn: ['Pārbaudi', 'ac-warn'], info: ['Ieteikums', 'ac-info'] };
  function langHtml(L) {
    if (!L) return '';
    const g = (L.gloss || []), parts = [];
    if (g.length) parts.push(`<div class="ac-it"><b>Mani termini</b><div class="ac-rows">${g.map(x => `<div class="ac-row" style="grid-template-columns:auto auto minmax(0,1fr)"><b>${e(x.term)}</b><span class="ac-n">${x.n}×</span><span class="ac-ex" style="margin:0">${x.n === 0 ? '<span class="ac-tag ac-warn">nav atrasts tekstā</span>' : x.defined === false ? '<span class="ac-tag ac-warn">definīcija pie pirmā lietojuma nav atrasta</span>' : '<span class="ac-tag ac-ok">definēts</span>'}${x.variants.length ? ` <span class="ac-tag ac-err">varianti: ${x.variants.map(([v, k]) => e(v) + ' ' + k + '×').join(', ')}</span>` : ''}</span></div>`).join('')}</div></div>`);
    if (L.confusable.length) parts.push(`<div class="ac-it"><span class="ac-tag ac-warn">Pārbaudi</span> <b>Līdzīgi jēdzieni lietoti paralēli</b> — izvērtē, vai tie apzīmē dažādus jēdzienus (tad katru definē) vai vienu (tad lieto vienu terminu):<div class="ac-pills" style="margin-top:6px">${L.confusable.map(c => `<span class="ac-pill opt">${c.words.map(([w, n]) => `${e(w)} <b>${n}</b>`).join(' · ')}</span>`).join('')}</div></div>`);
    if (L.avoid.length) parts.push(`<div class="ac-it"><b>Valodas ieteikumi</b><div class="ac-rows">${L.avoid.map(x => `<div class="ac-row" style="grid-template-columns:auto minmax(0,1fr)"><span class="ac-tag">${x.n}×</span><span>${e(x.label)} → <b>${e(x.tip)}</b>${x.ex[0] ? ` <i title="${e(x.ex[0].t)}">— ${e(x.ex[0].t)}</i>` : ''}</span></div>`).join('')}</div></div>`);
    if (L.undefinedAbbr.length) parts.push(`<div class="ac-it"><span class="ac-tag ac-info">Ieteikums</span> <b>Saīsinājumi bez atšifrējuma</b> (pirmo reizi raksti pilnu nosaukumu un saīsinājumu iekavās vai pievieno saīsinājumu sarakstu):<div class="ac-pills" style="margin-top:6px">${L.undefinedAbbr.map(x => `<span class="ac-pill opt" title="${e(x.ex[0].t)}">${e(x.a)} <b>${x.n}</b></span>`).join('')}</div></div>`);
    return parts.length ? `<h4>Terminoloģija un valoda</h4><div class="ac-list">${parts.join('')}</div><p class="ac-note" style="margin-top:6px">Terminus pārbaudi termini.gov.lv vai AkadTerm. Automātiskā meklēšana neizprot kontekstu — tā rāda, kur vērts paskatīties.</p>` : '';
  }
  const pill = s => `<span class="ac-pill ${s.ok ? 'ok' : s.opt ? 'opt' : 'miss'}" title="${s.ok ? 'Atrasts' : s.opt ? 'Nav atrasts — vajadzīgs, ja prasa vadlīnijas' : 'Nav atrasts — pārbaudi'}">${s.ok ? '✓' : s.opt ? '–' : '?'} ${e(s.label)}</span>`;
  const exHtml = ex => (ex || []).map(x => `<div class="ac-ex">${x.loc ? `<span class="ac-tag">${e(x.loc)}</span>` : ''}<i>${e(String(x.t).slice(0, 220))}</i></div>`).join('');
  function html(a, opt = {}) {
    ensureCss(); if (!a) return '';
    const main = (a.chapters || a.sections.filter(s => s.kind === 'main')).filter(s => s.words > 0), mx = Math.max(1, ...main.map(s => s.words));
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
      <div class="ac-grp"><span class="ac-grp-l">Darba daļas</span><div class="ac-pills">${okS.filter(x => !x.sub).map(pill).join('')}</div></div>
      ${okS.some(x => x.sub) ? `<div class="ac-grp"><span class="ac-grp-l">Ievadā atrasts</span><div class="ac-pills">${okS.filter(x => x.sub).map(x => pill({ ...x, label: x.label.replace('Ievadā — ', '') })).join('')}</div></div>` : ''}
      <h4>Atsauces tekstā ↔ avotu saraksts</h4>
      ${!a.refsCount ? `<p class="ac-note">Avotu saraksts netika atrasts (meklēts virsraksts “Izmantotie avoti”, “Literatūras saraksts”, “Bibliogrāfija”, “References”).</p>` : !a.cites || a.authorYear === false ? `<p class="ac-note">Tekstā atrastas tikai ${a.cites} atsauces formā (Autors, gads) — darbā, visticamāk, izmantotas <b>zemsvītras piezīmes vai numurētas atsauces [n]</b>. Šādam stilam automātiska salīdzināšana ar avotu sarakstu netiek veikta — pārbaudi pats, vai katram avotam ir atsauce.</p>` : `
      <div class="ac-list">
        <div class="ac-it"><span class="ac-tag ${a.orphan.length ? 'ac-err' : 'ac-ok'}">${a.orphan.length}</span> <b>atsauces tekstā, kurām nav atrasts avots sarakstā</b><div class="ac-rows">${a.orphan.slice(0, 15).map(c => `<div class="ac-row"><span class="ac-tag">${e(c.loc || '—')}</span><b>${e((c.names || [c.fam]).slice(0, 2).join(', '))}${(c.names || []).length > 2 ? ' u. c.' : ''}, ${e(c.year)}</b><span class="ac-n">${c.n > 1 ? c.n + '×' : ''}</span><i title="${e(c.ctx)}">${e(c.ctx)}</i></div>`).join('')}</div>${a.orphan.length > 15 ? `<div class="ac-ex">… un vēl ${a.orphan.length - 15}</div>` : ''}</div>
        <div class="ac-it"><span class="ac-tag ${a.uncited.length ? 'ac-warn' : 'ac-ok'}">${a.uncited.length}</span> <b>avoti sarakstā, uz kuriem tekstā nav atrasta atsauce</b>${exHtml(a.uncited.slice(0, 12))}${a.uncited.length > 12 ? `<div class="ac-ex">… un vēl ${a.uncited.length - 12}</div>` : ''}</div>
      </div>`}
      ${a.refIssues.length ? `<h4>Avotu saraksta kvalitāte</h4><div class="ac-list">${a.refIssues.map(x => `<div class="ac-it"><span class="ac-tag ${LV[x.lvl][1]}">${LV[x.lvl][0]}</span> ${e(x.msg)}${exHtml(x.ex)}</div>`).join('')}</div>` : ''}
      ${main.length > 1 ? `<h4>Apjoms pa nodaļām</h4><table><tr><th>Nodaļa</th><th style="width:90px">Vārdi</th><th style="width:70px">≈ lpp.</th><th style="width:30%"></th></tr>${main.map(s => `<tr><td>${e(s.title)}${s.subs ? ` <span class="ac-n">(${s.subs} apakšnod.)</span>` : ''}</td><td>${nf(s.words)}</td><td>${(s.words / 300).toFixed(1).replace('.', ',')}</td><td><div class="ac-bar"><i style="width:${Math.round(s.words / mx * 100)}%"></i></div></td></tr>`).join('')}</table>` : ''}
      ${a.captions.issues.length ? `<h4>Tabulas un attēli</h4><div class="ac-list">${a.captions.issues.map(x => `<div class="ac-it"><span class="ac-tag ${LV[x.lvl][1]}">${LV[x.lvl][0]}</span> ${e(x.msg)}${exHtml(x.ex)}</div>`).join('')}</div>` : ''}
      ${langHtml(a.lang)}
      ${a.typo.length ? `<h4>Noformējuma sīkumi</h4><div class="ac-list">${a.typo.map(x => `<div class="ac-it"><span class="ac-tag">${x.n}×</span> ${e(x.label)}${exHtml(x.ex)}</div>`).join('')}</div>` : ''}
      <p class="ac-note">Automātiska pārbaude meklē tipiskas problēmas un var kļūdīties — atsauces neparastā formā, PDF pārnesumi un tabulu teksts var dot kļūdainus rezultātus. Lappušu skaits ir aptuvens; precīzo skaties Word. ${opt.note || ''}</p>
    </div>`;
  }

  global.ACAD = { VERSION, analyze, html, isAcademic, citations, css: CSS };
})(typeof window !== 'undefined' ? window : globalThis);
