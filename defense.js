/* Jautājumi aizstāvēšanai (kopīgs CHEAKER un WriteVibe).
   Bez AI: no darba paša teksta — mērķis, metodes, skaitļi, biežāk citētais avots, jēdzieni, secinājumi.
   Katram jautājumam: vieta darbā, citāts un ko ar to pārbauda. */
(function (global) {
  const VERSION = '1.0.0';
  const sents = t => String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-ZĀČĒĢĪĶĻŅŠŪŽ„“"(])/).map(s => s.trim()).filter(s => s.length >= 40 && s.length <= 320);
  const clip = (s, n = 180) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;
  const isIntro = l => /^ievad|introduction/i.test(l), isConc = l => /secinājum|nobeigum|conclusion/i.test(l), isProp = l => /priekšlikum|ieteikum|rekomendāc/i.test(l);
  const isSkip = l => /^(sākums|saturs|anotācija|annotation|abstract|kopsavilkums|summary|izmantot|literatūr|avot|bibliogr|pielikum|references)/i.test(l);

  function questions(units, acad, opt = {}) {
    const U = (units || []).map(u => ({ label: String(u.label || '').replace(/\s*\(SLĒPTS\)$/, ''), text: (u.text || '') })).filter(u => u.text.trim());
    const main = U.filter(u => !isSkip(u.label) && !isIntro(u.label) && !isConc(u.label) && !isProp(u.label));
    const intro = U.find(u => isIntro(u.label)), conc = U.find(u => isConc(u.label)), prop = U.find(u => isProp(u.label));
    const all = U.map(u => u.text).join('\n'), out = [], used = new Set();
    const add = (q, where, quote, aim) => { const k = (quote || q).slice(0, 60); if (used.has(k)) return; used.add(k); out.push({ q, where: where || '', quote: quote || '', aim }); };
    const pres = opt.kind === 'pptx';

    // 1. Mērķis ↔ rezultāti
    let goal = (intro ? sents(intro.text) : sents(all).slice(0, 80)).find(s => /\bmērķ(is|i)\b|\baim\b/i.test(s));
    if (goal) { const i = goal.search(/(darba |pētījuma )?mērķ/i); if (i > 0) goal = goal.slice(i); const g2 = goal.replace(/^(darba |pētījuma )?mērķis( ir)?\s*[:–—-]?\s*/i, ''); goal = (g2.length > 20 ? g2 : goal); goal = goal.charAt(0).toUpperCase() + goal.slice(1); }
    if (goal) add(`Darba mērķis ir: “${clip(goal, 160)}”. Vai tas ir sasniegts — kurš tavs rezultāts to pierāda?`, intro ? intro.label : '', goal, 'Vai autors redz saikni starp mērķi, rezultātiem un secinājumiem.');
    else add(pres ? 'Kāds ir tavas prezentācijas galvenais vēstījums vienā teikumā?' : 'Formulē savu darba mērķi vienā teikumā. Kurš rezultāts rāda, ka tas ir sasniegts?', '', '', 'Vai autors pārzina sava darba jēgu bez lapām priekšā.');

    // 2. Metodes
    const M = [
      [/aptauj|anket|respondent/i, 'Kā veidoji aptaujas jautājumus, kā atlasīji respondentus un cik no viņiem atbildēja?', 'Vai aptauju autors tiešām veica.'],
      [/interv(ij|ēt)/i, 'Ar ko un kā tu runāji intervijās? Kurš atbildes fragments tev šķita svarīgākais?', 'Vai intervijas notika un autors atceras saturu.'],
      [/pedagoģisk\S*\s+eksperiment|eksperimentāl\S*\s+grup|kontrolgrup|eksperimenta\s+(grup|dalībniek|gait|norise)/i, 'Kā noritēja eksperiments: kas bija dalībnieki, cik ilgi tas ilga un kas nesanāca, kā plānots?', 'Praktiskas detaļas, kas zināmas tikai pašam veicējam.'],
      [/novēroj/i, 'Kā tu fiksēji novērojumus un pēc kādiem kritērijiem tos vērtēji?', 'Vai novērošana bija sistemātiska un paša veikta.'],
      [/korelāc|statistisk|t-test|spss|excel|ticamīb|p\s*[<=]\s*0[.,]0/i, 'Kāpēc izvēlējies tieši šo statistisko metodi un ko nozīmē tavs galvenais rezultāts?', 'Vai autors saprot paša aprēķinus.'],
    ];
    for (const [re, q, aim] of M) { if (re.test(all)) { const u = main.find(x => re.test(x.text)) || intro; const s = u ? sents(u.text).find(x => re.test(x)) : ''; add(q, u ? u.label : '', s || '', aim); } if (out.length >= 3) break; }

    // 3. Skaitļi un dati
    const nums = [];
    main.forEach(u => sents(u.text).forEach(s => { if ((s.match(/:/g) || []).length < 2 && s.split(' ').length >= 8 && !nums.some(x => x.u === u) && /\d+[.,]?\d*\s?%|\bn\s?=\s?\d+|(?<![-–\d])\d{2,}\s+(respondent|skolēn|dalībniek|audzēkņ|student|jaunsarg|pedagog)/i.test(s) && !/\(\s*\p{L}+.*\d{4}\s*\)/u.test(s)) nums.push({ u, s }); }));
    nums.slice(0, 2).forEach(({ u, s }) => add(`Darbā rakstīts: “${clip(s)}”. Kā ieguvi šos datus un ko tie nozīmē?`, u.label, s, 'Vai dati ir paša iegūti un saprasti.'));

    // 4. Biežāk citētais avots
    const refs = (acad && acad.refList) || [];
    const INST = /^(valsts|latvijas|ministru|izglītības|rīgas|eiropas|lr|world|national|pasaules|centrālā|nacionālā)$/i;
    const cnt = refs.map(r => { const m0 = String(r.t).match(/^\s*(?:\[\d+\]|\d+\.)?\s*([\p{Lu}][\p{L}'’\-]{2,}),?\s+\p{Lu}\.?[\s,.]/u); const fam = m0 && m0[1]; if (!fam || INST.test(fam)) return null; const n = (all.match(new RegExp('\\b' + fam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g')) || []).length; return { fam, n, r }; }).filter(x => x && x.n >= 2).sort((a, b) => b.n - a.n);
    if (cnt[0]) add(`Visbiežāk atsaucies uz ${cnt[0].fam}${cnt[0].r.year ? ' (' + cnt[0].r.year + ')' : ''}. Kāda ir šī avota galvenā ideja un kā tā ietekmēja tavu darbu?`, '', clip(cnt[0].r.t, 160), 'Vai autors avotu tiešām lasījis.');
    const c2 = cnt.filter(x => cnt[0] && x.fam !== cnt[0].fam)[1];
    if (c2) add(`Kāpēc izvēlējies avotu ${c2.fam}${c2.r.year ? ' (' + c2.r.year + ')' : ''}? Vai tas ir aktuāls un uzticams?`, '', clip(c2.r.t, 160), 'Avotu izvēles apzinātība.');

    // 5. Jēdzieni
    const conf = acad && acad.lang && acad.lang.confusable && acad.lang.confusable[0];
    if (conf && conf.words && conf.words.length >= 2) add(`Darbā lieto gan “${conf.words[0][0]}”, gan “${conf.words[1][0]}”. Kāda ir atšķirība tavā izpratnē?`, '', '', 'Vai autors pārzina sava darba jēdzienus.');
    const term = (all.match(/\b(\p{Ll}{6,}(?:\s\p{Ll}{4,})?)\s(?:ir|tiek definēt\p{L}*|nozīmē)\s/u) || [])[1];
    if (term && out.length < 8) add(`Paskaidro savos vārdos, ko nozīmē “${term}”, un dod piemēru no savas pieredzes.`, '', '', 'Izpratne, ne iegaumēts teksts.');

    // 6. Apgalvojums no pamatdaļas bez atsauces
    const claim = main.flatMap(u => sents(u.text).map(s => ({ u, s }))).find(({ s }) => /(būtisk|nozīmīg|svarīg|efektīv|pierādīt|galvenais|vislabāk)/i.test(s) && !/\(\s*\p{Lu}[\p{L}\s,&.]+\d{4}/u.test(s) && !/\[\d+\]/.test(s));
    if (claim) add(`Pamato šo apgalvojumu: “${clip(claim.s)}”. Uz ko tas balstās?`, claim.u.label, claim.s, 'Vai autors spēj argumentēt bez teksta.');

    // 7. Secinājumi un priekšlikumi
    const cs = conc ? sents(conc.text) : [];
    if (cs[0]) add(`Kurš no taviem rezultātiem pamato secinājumu: “${clip(cs[0])}”?`, conc.label, cs[0], 'Saikne starp datiem un secinājumiem.');
    if (cs[2]) add(`Ja darbu darītu vēlreiz, kas ietekmētu secinājumu “${clip(cs[2], 140)}”?`, conc.label, cs[2], 'Kritiska domāšana par paša darbu.');
    const ps = prop ? sents(prop.text) : [];
    if (ps[0]) add(`Kam adresēts priekšlikums “${clip(ps[0], 140)}” un kā to praktiski ieviest?`, prop.label, ps[0], 'Vai priekšlikumi ir paša pārdomāti.');

    // 8. Prezentācijas specifika
    if (pres) { const s = U.find(u => /\d+\s?%|\d{3,}/.test(u.text) && !isSkip(u.label)); if (s) add(`Paskaidro skaitļus ${/^Slaids\s+\d+/i.test(s.label) ? s.label.replace(/^Slaids\s+(\d+).*/i, '$1. slaidā') : 'sadaļā “' + s.label + '”'} — no kurienes tie ir un ko tie parāda?`, s.label, clip(sents(s.text)[0] || s.text.slice(0, 160)), 'Vai autors saprot slaidu saturu.'); }

    (opt.extra || []).forEach(x => add(x.q, x.where, x.quote, x.aim));
    add('Kas tev darba izstrādē bija visgrūtākais un kā to atrisināji?', '', '', 'Personiskā pieredze — grūti atbildēt, ja darbu nav darījis pats.');
    return out.slice(0, opt.max || 10);
  }

  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function html(list, opt = {}) {
    return `<ol class="df-list">${list.map(x => `<li><div class="df-q">${e(x.q)}</div>${x.where ? `<div class="df-w"><span class="evl" data-where="${e(x.where)}"><a class="goto">[${e(x.where)}]</a></span></div>` : ''}${opt.aim !== false && x.aim ? `<div class="df-a">${e(opt.aimLabel || 'Pārbauda')}: ${e(x.aim)}</div>` : ''}</li>`).join('')}</ol>`;
  }
  const asText = list => list.map((x, i) => `${i + 1}. ${x.q}${x.where ? ` [${x.where}]` : ''}`).join('\n');
  const CSS = `.df-list{margin:6px 0 6px 18px;padding:0}.df-list li{margin:0 0 9px}.df-q{font-weight:600}.df-w,.df-a{font-size:12.5px;opacity:.8;margin-top:2px}`;
  let cssDone = false; function ensureCss() { if (cssDone || typeof document === 'undefined') return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
  global.DEFENSE = { VERSION, questions, html: (l, o) => { ensureCss(); return html(l, o); }, asText };
})(typeof window !== 'undefined' ? window : globalThis);
