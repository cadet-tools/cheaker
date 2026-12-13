/* Avotu pārbaude prezentācijām (un dokumentiem ar numurētām atsaucēm [1]):
   - atsauces [1], [2–4] tekstā ↔ avotu saraksts (numurēts vai saites)
   - kas citēts bez avota, kas sarakstā bez atsauces
   - avota tips pēc domēna, saišu problēmas
   - satura atbilstība: kopīgi vārdi starp slaida teikumu un avotu (nosaukums, saite, Wikipedia kopsavilkums)
   - Wikipedia / Wikimedia Commons: nolasa īsto kopsavilkumu, autoru un licenci (atvērts API) */
(function () {
  const STOP = new Set('kas kā arī ir bija būt tas tā tie tās šis šī šie no uz par ar pie pēc līdz bez starp caur tad kad jo bet vai lai gan un the and for with from that this into über foto attēls avots avoti saite https http www html wiki file page index'.split(' '));
  const stem = w => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '').slice(0, 5);
  const words = s => [...new Set(String(s || '').split(/[^A-Za-zĀČĒĢĪĶĻŅŠŪŽāčēģīķļņšūž0-9]+/).filter(w => w.length >= 4 && !STOP.has(w.toLowerCase())).map(stem))];
  const urlWords = u => { try { const x = new URL(u); return decodeURIComponent(x.pathname + ' ' + x.search).replace(/[_\-/.=&?+:%]/g, ' '); } catch (e) { return ''; } };
  const TYPES = [
    [/(^|\.)wikipedia\.org$/, 'Wikipedia', 'enciklopēdija — rediģē jebkurš; labāk norādīt sākotnējo avotu', 'mid'],
    [/(^|\.)wikimedia\.org$/, 'Wikimedia Commons', 'attēlu krātuve — jānorāda autors un licence', 'ok'],
    [/(^|\.)gov\.lv$|\.gov$|europa\.eu$|(^|\.)saeima\.lv$|(^|\.)likumi\.lv$|(^|\.)mod\.gov\.lv$|(^|\.)mil\.lv$/, 'Valsts iestāde', 'oficiāls avots', 'good'],
    [/(^|\.)(lu|rsu|rtu|lspa|du|liepu|va)\.lv$|\.edu$|(^|\.)ac\.[a-z]+$|doi\.org$|scholar\.google|jstor\.org|researchgate\.net|sciencedirect|springer|wiley|tandfonline|ncbi\.nlm|pubmed|ebsco/, 'Zinātnisks / akadēmisks', 'zinātnisks avots', 'good'],
    [/(^|\.)(lsm|delfi|tvnet|apollo|nra|diena|la|jauns|lvportals|ir|rus\.lsm|bbc|reuters|apnews|nytimes|theguardian|err)\.(lv|com|co\.uk|ee)$/, 'Ziņu portāls', 'ziņas — pārbaudi datumu', 'mid'],
    [/(^|\.)(lkok|lnb|dom\.lndb|periodika|gramatas\.lndb|museum|muzejs|kara-muzejs|historia|vestnesis|lnvm)\.lv$|museum|muzej/, 'Muzejs / bibliotēka / arhīvs', 'atmiņas institūcija', 'good'],
    [/youtube\.com|youtu\.be|vimeo\.com/, 'Video', 'video — norādi autoru un laiku', 'mid'],
    [/chatgpt\.com|chat\.openai|gemini\.google|copilot\.microsoft|perplexity\.ai|claude\.ai/, 'AI rīks', 'AI tērzēšana nav avots', 'bad'],
    [/google\.[a-z.]+\/search|bing\.com\/search|share\.google/, 'Meklētāja saite', 'meklēšanas rezultāts nav avots', 'bad'],
    [/bit\.ly|tinyurl|t\.co\/|goo\.gl|ow\.ly/, 'Saīsināta saite', 'nav redzams īstais avots', 'bad'],
    [/facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com/, 'Sociālie tīkli', 'zema uzticamība', 'bad'],
    [/medium\.com|blogspot|wordpress|wix|tumblr|substack/, 'Blogs', 'personisks viedoklis', 'mid'],
    [/literatura\.lv|letonika\.lv|enciklopedija\.lv|nekropole\.info/, 'Uzziņu portāls', 'uzziņu avots', 'ok'],
  ];
  const typeOf = u => { let h = '', hp = ''; try { const x = new URL(u); h = x.hostname.replace(/^www\./, ''); hp = h + x.pathname; } catch (e) { } for (const [re, t, d, q] of TYPES) if (re.test(h) || re.test(hp)) return { t, d, q, h }; return { t: 'Cita tīmekļa vietne', d: '', q: 'mid', h }; };
  const expand = s => s.split(/\s*,\s*/).flatMap(p => { const m = p.match(/^(\d+)\s*[-–]\s*(\d+)$/); if (m) { const a = +m[1], b = +m[2]; return b >= a && b - a < 30 ? Array.from({ length: b - a + 1 }, (_, k) => a + k) : [a]; } return /^\d+$/.test(p) ? [+p] : []; });
  window.analyzeSources = function (r) {
    if (!r || !(r.units || []).length) return null;
    const units = r.units.map(u => ({ label: u.label.replace(/\s*\(SLĒPTS\)$/, ''), text: (u.text || '') + (u.notes ? '\n' + u.notes : '') }));
    const isList = u => /^\s*(izmantot\S*\s+)?(avot|literatūr|references|sources|bibliogr|resursi|informācijas avoti)/im.test(u.text.split('\n').slice(0, 2).join(' '));
    const listUnits = units.filter(isList);
    // avotu ieraksti
    const entries = []; const seen = new Set();
    const addE = (n, text, where) => { const url = (text.match(/https?:\/\/[^\s)\]>"”]+/) || [])[0] || ''; const key = n + '|' + (url || text.slice(0, 40)); if (seen.has(key)) return; seen.add(key); entries.push({ n, text: text.trim(), url: url.replace(/[.,;]+$/, ''), where }); };
    (listUnits.length ? listUnits : units).forEach(u => u.text.split('\n').forEach(line => {
      const m = line.match(/^\s*\[?(\d{1,3})[\].)]\s+(.{4,})$/); if (m) return addE(+m[1], m[2], u.label);
      if (listUnits.length && /https?:\/\//.test(line)) addE(0, line, u.label);
    }));
    // saites citur (attēlu paraksti u.c.)
    const credits = [];
    const lineUrl = line => { const m = line.match(/https?:\/\/[^\s)\]>"”]+/); if (m) return m[0]; const b = line.match(/(?:commons\.wikimedia\.org|[a-z]{2}\.wikipedia\.org|www\.[^\s)]+)[^\s)]*/); return b ? 'https://' + b[0] : ''; };
    units.forEach(u => u.text.split('\n').forEach(line => {
      if (!/https?:\/\/|commons\.wikimedia|wikipedia\.org|www\./.test(line) || listUnits.includes(u)) return;
      credits.push({ text: line.trim(), url: lineUrl(line).replace(/[.,;)]+$/, ''), where: u.label, credit: /^(foto|attēls|avots|image|photo|©)/i.test(line.trim()) || /CC[ -]BY|public domain|publiskais/i.test(line) });
    }));
    (r.links || []).forEach(l => { if (!credits.some(c => c.url === l.url) && !entries.some(e => e.url === l.url)) credits.push({ text: l.url, url: l.url, where: l.where, credit: false, hyperlink: true }); });
    // atsauces tekstā
    const cites = [];
    units.filter(u => !listUnits.includes(u)).forEach(u => { const re = /\[(\d{1,3}(?:\s*[-–,]\s*\d{1,3})*)\]/g; let m; while ((m = re.exec(u.text))) { const ctx = u.text.slice(Math.max(0, m.index - 220), m.index).split(/(?<=[.!?])\s+|\n/).slice(-2).join(' ') + ' ' + u.text.slice(m.index + m[0].length, m.index + m[0].length + 40); expand(m[1]).forEach(n => cites.push({ n, where: u.label, ctx: ctx.trim(), raw: m[0] })); } });
    const numbered = entries.filter(e => e.n);
    const byN = n => numbered.find(e => e.n === n);
    const orphan = [...new Set(cites.filter(c => !byN(c.n)).map(c => c.n))].map(n => ({ n, where: [...new Set(cites.filter(c => c.n === n).map(c => c.where))] }));
    const uncited = numbered.filter(e => !cites.some(c => c.n === e.n));
    // atbilstība
    const all = [...entries.map(e => ({ ...e, kind: 'list' })), ...credits.map(c => ({ ...c, n: 0, kind: c.credit ? 'credit' : 'link' }))];
    all.forEach(e => {
      e.type = e.url ? typeOf(e.url) : { t: 'Bez saites', d: e.text.length > 25 ? '' : 'nepilns apraksts', q: e.text.length > 25 ? 'ok' : 'bad', h: '' };
      e.issues = [];
      if (e.url && /^http:\/\//.test(e.url)) e.issues.push('nedroša http saite');
      if (e.url && /utm_source=chatgpt|utm_source=openai|utm_source=copilot|utm_source=perplexity/i.test(e.url)) e.issues.push('saite nokopēta no AI tērzēšanas (utm_source)');
      if (e.url && /[?&]utm_/.test(e.url) && !e.issues.length) e.issues.push('izsekošanas parametri saitē');
      if (e.kind === 'list' && !e.url && !/\b(19|20)\d{2}\b/.test(e.text)) e.issues.push('nav ne saites, ne gada');
      if (e.kind === 'list' && e.url && !/skatīt|skatīts|accessed|retrieved|\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2}/i.test(e.text)) e.issues.push('nav skatīšanas datuma');
      if (e.kind === 'credit' && /commons\.wikimedia|wikipedia/.test(e.url) && !/CC|public domain|publiskais|licen/i.test(e.text)) e.issues.push('nav norādīta licence');
      const cs = e.n ? cites.filter(c => c.n === e.n) : [];
      e.citedIn = [...new Set(cs.map(c => c.where))];
      const sw = new Set(words(e.text + ' ' + urlWords(e.url)));
      e.match = cs.map(c => { const cw = words(c.ctx); const common = cw.filter(w => sw.has(w)); return { where: c.where, ctx: c.ctx, common, level: common.length >= 2 ? 'atbilst' : common.length === 1 ? 'daļēji' : 'nav kopīgu vārdu' }; });
      if (!e.n && e.kind === 'credit') { const u = units.find(x => x.label === e.where); const cw = words((u && u.text || '').replace(e.text, '')); const common = cw.filter(w => sw.has(w)); e.match = [{ where: e.where, ctx: '', common, level: common.length >= 2 ? 'atbilst' : common.length === 1 ? 'daļēji' : 'nav kopīgu vārdu' }]; }
    });
    const res = { entries: all, cites, orphan, uncited, hasList: listUnits.length > 0, listWhere: listUnits.map(u => u.label) };
    return (all.length || cites.length) ? res : null;
  };
  window.sourceSignals = function (r) {
    const S = r.srcs; if (!S) return;
    const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    if (S.orphan.length) addSig(r, S.orphan.length >= 3 ? 'med' : 'low', `Atsauces [n] bez avota sarakstā (${S.orphan.length})`, 'Tekstā ir atsauce ar numuru, bet avotu sarakstā šāda numura nav — avots izdomāts, izdzēsts vai saraksts nepilns. AI bieži liek [1], [2] bez īstiem avotiem.', esc2(S.orphan.map(o => `[${o.n}] — ${o.where.join(', ')}`).join('\n')));
    if (S.cites.length && !S.hasList) addSig(r, 'med', 'Atsauces [n] bez avotu saraksta', 'Tekstā ir numurētas atsauces, bet prezentācijā nav avotu slaida.', esc2([...new Set(S.cites.map(c => c.raw + ' — ' + c.where))].slice(0, 8).join('\n')));
    const bad = S.entries.filter(e => e.type.q === 'bad');
    if (bad.length) addSig(r, bad.some(e => e.type.t === 'AI rīks') ? 'high' : 'low', `Nederīgi avoti (${bad.length})`, 'Avots ir AI rīks, meklētāja saite, saīsināta saite vai sociālais tīkls — tie nav pārbaudāmi avoti.', esc2(bad.map(e => `${e.type.t}: ${e.url || e.text}`).slice(0, 8).join('\n')));
    const mism = S.entries.filter(e => e.n && e.match.length && e.match.every(m => m.level === 'nav kopīgu vārdu'));
    if (mism.length >= 2) addSig(r, 'low', `Avots, iespējams, neatbilst apgalvojumam (${mism.length})`, 'Teikumā pie atsauces un avota nosaukumā/saitē nav neviena kopīga vārda. Pārbaudi, vai avots tiešām to saka.', esc2(mism.map(e => `[${e.n}] ${e.match[0].where}: “${e.match[0].ctx.slice(0, 80)}” ↔ ${e.url || e.text.slice(0, 60)}`).slice(0, 6).join('\n')));
  };
  // Wikipedia / Commons — īstā satura nolasīšana (atvērts API ar CORS)
  window.wikiCheck = async function (e) {
    const u = new URL(e.url); let api, out = {};
    if (/wikimedia\.org$/.test(u.hostname) && /\/wiki\/File:/.test(u.pathname)) {
      const title = decodeURIComponent(u.pathname.split('/wiki/')[1]);
      api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=extmetadata|url&format=json&origin=*`;
      const j = await (await fetch(api)).json(); const p = Object.values(j.query.pages)[0]; const m = p.imageinfo && p.imageinfo[0].extmetadata || {};
      const strip = s => String(s || '').replace(/<[^>]+>/g, '').trim();
      out = { title: strip(m.ObjectName && m.ObjectName.value) || title, author: strip(m.Artist && m.Artist.value), license: strip(m.LicenseShortName && m.LicenseShortName.value), desc: strip(m.ImageDescription && m.ImageDescription.value).slice(0, 300), thumb: p.imageinfo && p.imageinfo[0].url };
      out.checks = [];
      if (out.author) out.checks.push(e.text.toLowerCase().includes(out.author.toLowerCase().split(/[\s(]/)[0]) ? `✓ autors “${out.author}” norādīts` : `✗ autors “${out.author}” nav norādīts`);
      if (out.license) out.checks.push(e.text.replace(/[\s-]/g, '').toLowerCase().includes(out.license.replace(/[\s-]/g, '').toLowerCase().slice(0, 5)) ? `✓ licence ${out.license} norādīta` : `✗ licence ${out.license} nav norādīta pareizi`);
    } else if (/wikipedia\.org$/.test(u.hostname) && /\/wiki\//.test(u.pathname)) {
      const title = u.pathname.split('/wiki/')[1];
      api = `https://${u.hostname}/api/rest_v1/page/summary/${title}`;
      const j = await (await fetch(api)).json(); out = { title: j.title, desc: (j.extract || '').slice(0, 500), thumb: j.thumbnail && j.thumbnail.source };
      try { // viss raksta teksts → cik darba teksta pārrakstīts vārds vārdā
        const full = await (await fetch(`https://${u.hostname}/w/api.php?action=query&prop=extracts&explaintext=1&format=json&origin=*&titles=${title}`)).json();
        const txt = (Object.values(full.query.pages)[0] || {}).extract || '';
        const tk = t => String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], sh = t => { const w = tk(t), o = new Set(); for (let i = 0; i + 5 <= w.length; i++) o.add(w.slice(i, i + 5).join(' ')); return o; };
        const A = sh(txt), doc = (typeof results !== 'undefined' ? results : []).find(x => x.srcs && x.srcs.entries.includes(e));
        if (doc) { const D = sh(doc.text); let n = 0; for (const x of D) if (A.has(x)) n++; out.copy = { n, pct: D.size ? Math.round(n / D.size * 100) : 0 }; }
      } catch (err) { }
      const sw = new Set(words(j.extract)); out.checks = (e.match || []).map(m => { const c = words(m.ctx).filter(w => sw.has(w)); return `${m.where}: ${c.length >= 3 ? '✓ raksts satur šīs tēmas vārdus' : c.length ? '~ daļēji sakrīt' : '✗ raksta sākumā nav šo vārdu'} (${c.length})`; });
    } else throw new Error('šim avotam tiešā pārbaude nav pieejama');
    return out;
  };
})();
