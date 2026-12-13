/* CHEAKER — ExifTool, notikumi, saglabāšana, žurnāls, vietas atvēršana, saskarne, atjauninājumi. */
'use strict';
/* ---------------- Pilna ExifTool analīze (WebAssembly, pēc pieprasījuma) ---------------- */
let exiftoolMod = null;
async function loadExifTool(){ if(!exiftoolMod) exiftoolMod = await import('./lib/exiftool.min.mjs'); return exiftoolMod; }
const ET_HL = /software|creatortool|history|digitalsourcetype|creator|author|producer|artist|make$|model$|lensmodel|gps(latitude|longitude|position)|credit|copyright|comment|description|prompt|parameters|actions|claim|generator|agent|c2pa|jumbf|encoder|handler|compressor|createdate|modifydate|datetimeoriginal|lastmodifiedby|application|title|identifier|documentid|instanceid/i;
async function runExifTool(r, btn){
  const file = FILES.get(r.id); if(!file) return;
  btn.disabled = true; btn.innerHTML = I('loader','spin')+' Ielādē ExifTool…';
  try{
    const et = await loadExifTool();
    btn.innerHTML = I('loader','spin')+' Skenē failu…';
    const res = await et.parseMetadata(file, { args:['-json','-G1','-a','-u','-ee','-api','LargeFileSupport=1'], transform: d=>JSON.parse(d), fetch: () => fetch(new URL('lib/zeroperl.wasm', location.href)) });
    if(!res.success) throw new Error(res.error||'nezināma kļūda');
    const tags = Object.assign({}, (res.data||[])[0]||{}); delete tags.SourceFile;
    for(const k of Object.keys(tags)) if(/^System:/.test(k)) delete tags[k];
    r.exiftool = { at:new Date().toISOString(), count:Object.keys(tags).length, tags };
    const before = r.signals.length; etSignals(r); verdict(r); r.etOpen = true; renderAll(); syncState();
    LOG.add('exiftool', {file:r.name, tags:r.exiftool.count, newSignals:r.signals.length-before, level:r.level});
    $('#status').textContent = `ExifTool: ${r.exiftool.count} tagi failam „${r.name}”.`;
  }catch(e){ console.error(e); LOG.add('error',{stage:'exiftool', file:r.name, message:String(e.message||e)}); btn.disabled=false; btn.innerHTML = I('alert')+' Neizdevās: '+esc(e.message||e)+' — mēģināt vēlreiz'; }
}
function etSignals(r){
  const t = r.exiftool.tags; const AIRE = /\b(midjourney|dall[·\-\s]?e|stable ?diffusion|comfyui|automatic1111|firefly|openai|chatgpt|gpt-4o|gpt-image|sora|imagen|gemini|leonardo\.ai|ideogram|flux(\.1)?|runwayml|trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|ai[- ]generated|made with ai)\b/i;
  for(const [k,v] of Object.entries(t)){
    const val = typeof v==='object' ? JSON.stringify(v) : String(v); if(val.length>2000) continue;
    if(/software|creatortool|producer|creator$|author|application|generator|encoder|handler|lastmodifiedby|description|comment|history/i.test(k)) checkGenerators(r, val, 'ExifTool '+k);
    const m = val.match(AIRE); if(m) addSig(r,'high','ExifTool: AI ģenerēšanas pazīme metadatos', 'ExifTool atrada metadatos AI ģeneratora vai “trainedAlgorithmicMedia” ierakstu.', esc(k+': '+val.slice(0,200)));
    if(/c2pa|jumbf/i.test(k)) addSig(r,'med','ExifTool: C2PA satura izcelsmes dati','Failā ir C2PA (Content Credentials) manifests — to pievieno AI ģeneratori un daži rediģētāji/kameras. Pārbaudi contentcredentials.org/verify.', esc(k));
  }
  const hist = Object.entries(t).filter(([k])=>/History(Action|SoftwareAgent|When|Changed)/i.test(k));
  if(hist.length) addSig(r,'info','Rediģēšanas vēsture (XMP History)','Failā saglabāta rediģēšanas vēsture — redzams, ar kādām programmām un kad fails mainīts.', esc(hist.slice(0,6).map(([k,v])=>k.split(':').pop()+': '+(Array.isArray(v)?v.join(' | '):v)).join('\n')));
  const lat = t['Composite:GPSLatitude']||t['EXIF:GPSLatitude'], lon = t['Composite:GPSLongitude']||t['EXIF:GPSLongitude'];
  if(lat!=null && lon!=null && typeof lat==='number' && typeof lon==='number') addMeta(r,'Atrašanās vieta','Karte (OpenStreetMap)', `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`);
}
function metaGroupsHtml(r){
  if(!r.meta.length) return '';
  const g = {}; r.meta.forEach(([sec,k,v,flag])=>{ (g[sec] ||= []).push([k,v,flag]); });
  const KEY = /autor|saglabāj|lietotne|programma|izveid|mainīt|rediģ|revīzij|aprakst|ūdenszīm|nosaukum|uzņēmum|sagatav|veidne/i;
  const hl = r.meta.filter(([,k])=>KEY.test(k));
  const cell = v => /^https?:\/\//.test(String(v)) ? `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>` : esc(String(v));
  return `${hl.length?`<div class="ethl"><b>Galvenais</b><div class="kv">${hl.slice(0,16).map(([s,k,v,f])=>`<div>${esc(k)} <span class="etg">${esc(s)}</span></div><div class="${f==='flag'?'flag':''}">${cell(v)}</div>`).join('')}</div></div>`:''}
    ${Object.entries(g).map(([s,rows])=>`<details class="etgroup" open><summary>${esc(s)} <span class="cnt">(${rows.length})</span></summary><div class="tablewrap"><table class="ettab">${rows.map(([k,v,f])=>`<tr class="${f==='flag'?'hl':''}"><td>${esc(k)}</td><td>${cell(v)}</td></tr>`).join('')}</table></div></details>`).join('')}`;
}
function etHtml(r){
  const meta = metaGroupsHtml(r);
  const et = etHtmlRaw(r);
  return (meta ? `<div class="etbar"><input class="et-filter" type="search" placeholder="Meklēt metadatos…" aria-label="Meklēt metadatos"></div>${meta}<h4 class="et-h">ExifTool</h4>` : '') + et.replace(/^<div class="etbar"><input class="et-filter"[^>]*>/, meta ? '<div class="etbar">' : '$&');
}
/* ExifTool tagu skaidrojumi latviski */
const ET_X = [
  [/^ZipModifyDate$/, v => /^1980:01:01/.test(v) ? 'Datums ZIP iepakojumā. 1980-01-01 ir “tukšs” datums, ko liek Microsoft Office un daudzas programmas — tas ir normāli un neko neliecina.' : 'Datums, kad fails ievietots ZIP iepakojumā (pēdējā saglabāšana).'],
  [/^ZipRequiredVersion$/, 'Minimālā ZIP versija faila atvēršanai — tehniska informācija.'],
  [/^ZipBitFlag$/, 'ZIP ieraksta tehniskie karodziņi (šifrēšana, kodējums).'],
  [/^ZipCompression$/, 'ZIP saspiešanas metode (parasti Deflated).'],
  [/^ZipCRC$/, 'Pirmā ZIP ieraksta kontrolsumma — tehniska.'],
  [/^ZipCompressedSize$/, 'Pirmā ZIP ieraksta izmērs saspiestā veidā.'],
  [/^ZipUncompressedSize$/, 'Pirmā ZIP ieraksta izmērs nesaspiestā veidā.'],
  [/^ZipFileName$/, 'Pirmā faila nosaukums ZIP iekšpusē. Office failos parasti “[Content_Types].xml”.'],
  [/^ExifToolVersion$/, 'ExifTool programmas versija, ar kuru skenēts.'],
  [/^Warning$/, v => /Archive::Zip/.test(v) ? 'ExifTool pārlūka versija nevar atvērt Office (.pptx/.docx) iepakojuma iekšpusi, tāpēc autoru, laikus un lietotni šeit nerāda. CHEAKER tos nolasa pats — skaties “Metadati” augstāk. Tā nav kļūda failā.' : 'ExifTool brīdinājums par faila nolasīšanu.'],
  [/^FileType$/, 'Faila tips pēc satura (nevis pēc nosaukuma).'],
  [/^FileTypeExtension$/, 'Paplašinājums, kas atbilst faila saturam. Ja atšķiras no nosaukuma — fails pārdēvēts.'],
  [/^MIMEType$/, 'Faila tips interneta formātā.'],
  [/^(Software|CreatorTool|Producer|Application)$/, 'Programma, ar kuru fails izveidots vai saglabāts. Šeit redz AI rīkus, ģeneratorus, Canva u.c.'],
  [/^(Creator|Author|Artist|LastModifiedBy)$/, 'Autors vai lietotājs, kas fails izveidoja/saglabāja.'],
  [/^(CreateDate|DateTimeOriginal|DateCreated)$/, 'Izveides laiks (pēc faila iekšējiem datiem).'],
  [/^(ModifyDate|MetadataDate|FileModifyDate)$/, 'Pēdējās maiņas laiks.'],
  [/^(Make|Model)$/, 'Kameras vai telefona ražotājs/modelis — ja ir, attēls uzņemts ar ierīci.'],
  [/^LensModel$/, 'Kameras objektīvs.'],
  [/^GPS/, 'Atrašanās vieta, kur uzņemts attēls.'],
  [/^DigitalSourceType$/, v => /trainedAlgorithmicMedia/i.test(v) ? 'Attēls ģenerēts ar AI (oficiāls IPTC marķējums).' : 'Attēla izcelsmes veids (kamera, skenēts, AI u.c.).'],
  [/^History(Action|SoftwareAgent|When|Changed)/, 'Rediģēšanas vēsture: kādas darbības un ar kādu programmu veiktas.'],
  [/^(Description|ImageDescription|Comment|UserComment|Subject|Title)$/, 'Apraksts vai komentārs, ko ierakstījusi programma vai autors. AI rīki šeit mēdz atstāt uzvedni (prompt).'],
  [/^(Parameters|Prompt)$/, 'AI ģenerēšanas parametri / uzvedne — skaidra AI pazīme.'],
  [/^(Copyright|Rights|Credit)$/, 'Autortiesību vai avota norāde.'],
  [/^(DocumentID|InstanceID|OriginalDocumentID)$/, 'Adobe/XMP dokumenta identifikators — vienāds ID dažādos failos nozīmē kopīgu izcelsmi.'],
  [/^(ImageWidth|ImageHeight|ImageSize|Megapixels)$/, 'Attēla izmēri pikseļos.'],
  [/^(Encoder|HandlerType|CompressorName|MajorBrand)$/, 'Video/audio kodētājs vai ierakstītāja programma.'],
  [/^Duration$/, 'Ieraksta garums.'],
  [/^(PageCount|PDFVersion|Linearized)$/, 'PDF tehniskā informācija.'],
  [/^(XMPToolkit)$/, 'Programma, kas ierakstīja XMP metadatus.'],
];
function etExplain(name, val){ for(const [re, x] of ET_X) if(re.test(name)) return typeof x==='function' ? x(String(val)) : x; return ''; }
const ET_GROUP_X = { ExifTool:'Informācija par pašu skenēšanu.', File:'Faila pamatinformācija (tips, izmērs).', ZIP:'ZIP iepakojums — .pptx/.docx/.xlsx faili ir ZIP arhīvi. Tie apraksta iepakojumu, nevis saturu.', XMP:'Adobe XMP metadati — autors, programmas, rediģēšanas vēsture.', EXIF:'Kameras/attēla metadati.', IFD0:'Attēla pamata EXIF dati.', ExifIFD:'Detalizēti uzņemšanas dati.', GPS:'Atrašanās vieta.', IPTC:'Ziņu/fotogrāfiju apraksta dati.', ICC_Profile:'Krāsu profils.', PDF:'PDF dokumenta dati.', QuickTime:'Video/audio dati.', Composite:'ExifTool aprēķinātas vērtības.' };
function etHtmlRaw(r){
  if(r.exiftool){
    const groups = {}; for(const [k,v] of Object.entries(r.exiftool.tags)){ const [g,...rest]=k.split(':'); const name=rest.length?rest.join(':'):g; (groups[rest.length?g:'Cits'] ||= []).push([name, typeof v==='object'?JSON.stringify(v):String(v)]); }
    const hl = Object.entries(groups).flatMap(([g,rows])=>rows.filter(([n])=>ET_HL.test(n)).map(([n,v])=>[g,n,v]));
    return `<div class="etbar"><input class="et-filter" type="search" placeholder="Meklēt tagu vai vērtību…" aria-label="Meklēt ExifTool tagos"><span class="muted small">${r.exiftool.count} tagi · ${Object.keys(groups).length} grupas · skenēts ${esc(fmtDate(r.exiftool.at))}</span></div>
      ${hl.length?`<div class="ethl"><b>Svarīgākie tagi</b><div class="kv">${hl.slice(0,40).map(([g,n,v])=>{ const x=etExplain(n,v); return `<div>${esc(n)} <span class="etg">${esc(g)}</span></div><div>${esc(v.length>400?v.slice(0,400)+'…':v)}${x?`<small class="etx">${esc(x)}</small>`:''}</div>`; }).join('')}</div></div>`:''}
      ${Object.entries(groups).map(([g,rows])=>`<details class="etgroup"><summary>${esc(g)} <span class="cnt">(${rows.length})</span>${ET_GROUP_X[g]?`<span class="etgx">${esc(ET_GROUP_X[g])}</span>`:''}</summary><div class="tablewrap"><table class="ettab">${rows.map(([n,v])=>`<tr class="${ET_HL.test(n)?'hl':''}"><td>${esc(n)}</td><td><span class="mono">${esc(v.length>1500?v.slice(0,1500)+'…':v)}</span>${(x=>x?`<small class="etx">${esc(x)}</small>`:'')(etExplain(n,v))}</td></tr>`).join('')}</table></div></details>`).join('')}`;
  }
  if(FILES.has(r.id)) return `<div class="etrun"><button class="primary et-run" data-i="${r.idx}">${I('scan')} Palaist pilno skenēšanu</button><span class="hint">ExifTool 13.42 tavā pārlūkā. Pirmajā reizē ielādē ~7,5 MB (pēc tam pārlūks to atceras). Fails netiek augšupielādēts.</span></div>`;
  return `<p class="hint">${I('alert','il')} Fails šajā sesijā nav pieejams (rezultāts atjaunots no saglabātajiem). Ievelc failu vēlreiz, lai palaistu ExifTool.</p>`;
}

function labHtml(r){
  const L=r.lab, S=L.spell, X=L.lex||{}; const LN = typeof LANG_NAMES!=='undefined'?LANG_NAMES:{};
  const evl = (where, text) => `<span class="evl" data-where="${esc(where)}"><a class="goto" title="Atvērt vietu">[${esc(where)}]</a> <mark>${esc(text)}</mark></span>`;
  let h='';
  if(S){ h+=`<h4 class="lh">Pareizrakstība (Hunspell, latviešu vārdnīca)</h4><p class="hint">Pārbaudīti ${S.checked} vārdi (bez īpašvārdiem teikuma vidū: ${S.proper}, svešvārdi: ${S.foreignTok}). Kļūdas: <b>${S.occurrences}</b> (${S.rate} uz 100 vārdiem), dažādi vārdi: ${S.errors}. ${S.rate>=1.2?'Daudz kļūdu — tipiski paša rakstītam tekstam.':S.occurrences===0&&S.checked>=400?'Nav nevienas kļūdas — raksturīgi AI vai rūpīgi rediģētam tekstam.':''}</p>`;
    if(S.list.length) h+=`<div class="tablewrap"><table class="ind"><tr><th>Vārds</th><th>Reizes</th><th>Ieteikums</th><th>Vieta</th></tr>${S.list.slice(0,40).map(e=>`<tr><td><b>${esc(e.w)}</b></td><td>${e.n}</td><td>${esc((e.sug||[]).join(', '))}</td><td>${evl(e.where, e.w)}</td></tr>`).join('')}</table></div>`; }
  else h+=`<p class="hint">${I('alert','il')} Pareizrakstības pārbaude nav pieejama${L.errs&&L.errs.length?': '+esc(L.errs.join('; ')):''}.</p>`;
  const langs = Object.entries(L.langs||{}); if(langs.length) h+=`<h4 class="lh">Valodas pa rindkopām</h4><p>${langs.map(([l,n])=>`<span class="lchip">${esc(LN[l]||l)}: ${n}</span>`).join(' ')}</p>${L.foreign.length?L.foreign.map(f=>`<div class="evrow">${evl(f.where, f.text.slice(0,120))} <span class="muted">(${esc(LN[f.lang]||f.lang)})</span></div>`).join(''):''}`;
  if(L.issues.length) h+=`<h4 class="lh">Loģika un konsekvence</h4>`+L.issues.map(is=>`<div class="sig"><span class="lvl ${is.lvl}">${LVL[is.lvl]}</span><span class="t">${esc(is.title)}</span><span class="d">${esc(is.detail)}</span><span class="ev">${(is.ev||[]).map(x=>evl(x.where, x.s.slice(0,110))).join('\n')}</span></div>`).join('');
  h+=`<h4 class="lh">Leksiskie rādītāji</h4><div class="kv"><div>Vārdi / dažādi vārdi</div><div>${X.tokens} / ${X.types}</div><div>Leksiskā daudzveidība (MTLD)</div><div>${X.mtld??'—'} <span class="muted small">— augstāka = bagātāka vārdu krājums; ļoti vienmērīga vidēja vērtība raksturīga AI</span></div><div>Vienreiz lietoto vārdu daļa</div><div>${X.hapaxRatio??'—'}</div><div>Vidējais vārda / teikuma garums</div><div>${X.avgWordLen??'—'} burti / ${X.avgSentLen??'—'} vārdi (${X.sentences} teikumi)</div>
    <div>Biežākais teikuma sākums</div><div>${X.topStart?`„${esc(X.topStart.w)}” — ${X.topStart.n}× (${Math.round(X.topStart.share*100)}%)`:'—'}</div><div>Saikļi / diskursa vārdi</div><div>${X.connPer1000} uz 1000 vārdiem${X.connectors&&X.connectors.length?': '+X.connectors.map(([c,n])=>`${esc(c)} (${n})`).join(', '):''}</div>
    <div>Pieturzīmes</div><div>; ${X.punct.semicolon} · : ${X.punct.colon} · — ${X.punct.emdash} · – ${X.punct.endash} · ( ${X.punct.paren} · ! ${X.punct.excl} · ? ${X.punct.quest}</div></div>`;
  if(r.htmlCode){ const c=r.htmlCode; h+=`<h4 class="lh">HTML kods</h4><div class="kv"><div>Rindas / JS rindas / SVG</div><div>${c.lines} / ${c.jsLines} / ${c.svgN}</div><div>Komentāri / sadaļu dalītāji</div><div>${c.comments} / ${c.dividers}</div><div>Mūsdienīgi CSS paņēmieni</div><div>${c.modern} no ${HTML_MODERN.length}</div>${c.brief.length?`<div>Dizaina brīfa atslēgas</div><div class="flag">${esc(c.brief.join(', '))}</div>`:''}</div>`; }
  h+=`<p class="hint">Analīze: ${L.ms} ms. Valodas pārbaude palīdz atrast jautājumus; tā nav pierādījums.</p>`;
  return h;
}

function renderCard(r){
  const f=r.facts||{};
  const counts = l => r.signals.filter(s=>s.lvl===l).length;
  const sigs = r.signals.filter(s=>s.lvl!=='ok'), oks = r.signals.filter(s=>s.lvl==='ok');
  const sigRow = s => `<div class="sig" data-sk="${esc(unhtml(s.t).slice(0,80))}"><span class="lvl ${s.lvl}">${LVL[s.lvl]}</span><span class="t">${s.t}<button class="sig-fb${s.wrong?' on':''}" data-t="${esc(unhtml(s.t))}" title="Atzīmēt kā kļūdainu pazīmi (žurnālam, rīka uzlabošanai)" aria-label="Kļūdaina pazīme">${I('flag')}</button></span><span class="d">${s.d}</span>${s.ev?`<span class="ev">${s.ev}</span>`:''}</div>`;
  const sigHtml = (sigs.length ? sigs.map(sigRow).join('') : '<p class="hint">AI vai kopēšanas pēdas nav atrastas. Tas nenozīmē, ka darbs noteikti ir paša — izmanto jautājumus sarunai.</p>')
    + (oks.length ? `<div class="okbox"><b>Patstāvīga darba pazīmes</b>${oks.map(sigRow).join('')}</div>` : '');
  let metaHtml=''; let lastSec='';
  for(const [sec,k,v,flag] of r.meta){ if(sec!==lastSec){ metaHtml+=`<div class="sec">${esc(sec)}</div>`; lastSec=sec; } metaHtml+=`<div>${esc(k)}</div><div class="${flag==='flag'?'flag':''}">${/^https?:\/\//.test(String(v))?`<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>`:esc(v)}</div>`; }
  const units = r.units.filter(u=>(u.text||'').trim()||u.notes);
  const isPdf = /PDF/.test(r.kind||'');
  const unitHtml = units.map(u=>`<div class="unit" data-label="${esc(u.label)}"><h4>${esc(u.label)}${isPdf && FILES.has(r.id) && /^Lappuse \d+$/.test(u.label)?` <button class="pg-render" data-p="${u.label.split(' ')[1]}">${I('eye')} Rādīt lappusi</button>`:''}</h4><pre>${esc(u.text||'')}</pre>${u.alts&&u.alts.length?`<div class="hint">Attēlu apraksti: ${esc(u.alts.join(' | '))}</div>`:''}${u.notes?`<div class="notes"><b>Runātāja piezīmes:</b> ${esc(u.notes)}</div>`:''}</div>`).join('');
  const linkHtml = r.links.length ? '<div class="tablewrap"><table><tr><th>Kur</th><th>Saite</th></tr>'+r.links.map(l=>`<tr><td>${esc(l.where)}</td><td class="mono"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url)}</a></td></tr>`).join('')+'</table></div>' : '';
  const mediaHtml = r.media.length ? '<div class="media">'+r.media.map((m,mi)=>{ const w=(r.mediaWhere||{})[m.path]||[]; m.where=w; return `<figure class="mfig" data-mi="${mi}" title="Atvērt">${w.length?`<span class="mwhere">${esc([...new Set(w.map(x=>x.where))].slice(0,3).join(', '))}</span>`:''}${m.url?`<img src="${m.url}" alt="" loading="lazy">`:''}<figcaption>${esc(m.name)} · ${fmtSize(m.size)}${m.info&&m.info.ai.length?' · <b class="flag">AI pazīmes</b>':''}${m.info&&Object.keys(m.info.fields).length?`<br><span title="${esc(Object.entries(m.info.fields).map(([k,v])=>k+': '+v).join('\n'))}">metadati: ${Object.keys(m.info.fields).length} lauki (uzvirzi)</span>`:''}</figcaption></figure>`; }).join('')+'</div>' : '';
  const tech = `<div class="kv"><div>Faila izmērs</div><div>${fmtSize(r.size)} (${r.size} B)</div><div>Noteiktais formāts</div><div>${esc(r.sniff?r.sniff.label:'')}</div><div>Pirmie baiti</div><div class="mono">${esc(r.sniff?r.sniff.hex:'')}</div><div>Faila datums (diskā)</div><div>${esc(r.lastModifiedFS||'')}</div><div>MD5</div><div class="mono">${r.hashes.md5||''}</div><div>SHA-1</div><div class="mono">${r.hashes.sha1||''}</div><div>SHA-256</div><div class="mono">${r.hashes.sha256||''}</div></div>`;
  const extraLinks = (r.open?`<a href="${esc(r.open)}" target="_blank" rel="noopener noreferrer">Atvērt saiti ${I('external','xs')}</a> `:'') + (r.download?`<a href="${esc(r.download)}" target="_blank" rel="noopener noreferrer">Lejupielādēt oriģinālu ${I('external','xs')}</a> · <a href="${esc(r.pdf)}" target="_blank" rel="noopener noreferrer">Lejupielādēt PDF ${I('external','xs')}</a>`:'');
  const suspicious = r.level!=='ZEMA' || (r.style && r.style.index>=40);
  if(r.qOpen===undefined) r.qOpen = suspicious;
  const keyline = [f.creator?`Autors: ${esc(f.creator)}`:'', f.app?esc(f.app):'', f.totalTime!=null&&f.totalTime!==undefined?`rediģēts ${esc(f.totalTime)} min`:'', r.style&&r.style.index!=null?`stils ${r.style.index}/100`:''].filter(Boolean).join(' · ');
  return `<article class="card ${r.level}${openIdx===r.idx?' open':''}${r.visited&&openIdx!==r.idx?' visited':''}" id="card${r.idx}" data-i="${r.idx}"${!navVisible(r)?' hidden':''}>
    <header class="card-hd" data-toggle="${r.idx}">
      <span class="chev">${I('chev-r')}</span>
      <div class="hd-main"><h3>${esc(r.name)}</h3><div class="kind">${r.path&&r.path.includes('/')?`<span class="fpath">${I('folder','xs')} ${esc(r.path.slice(0,r.path.lastIndexOf('/')))}</span> · `:''}${esc(r.kind)}${r.size?' · '+fmtSize(r.size):''}${keyline?' · '+keyline:''}</div></div>
      <div class="verdict"><span class="seen">${r.visited?I('check','xs')+' skatīts':''}</span><span class="badge ${r.level}">${r.isLink?'SAITE':'AI pēdas: '+lbl(r.level)}</span><button class="del del-card icon-del" data-i="${r.idx}" title="Dzēst šo failu no saraksta" aria-label="Dzēst">${I('trash')}</button></div>
    </header>
    <div class="card-body">
      <div class="keyfacts">${f.creator?`<span><b>Autors:</b> ${esc(f.creator)}</span>`:''}${f.lastBy?`<span><b>Saglabāja:</b> ${esc(f.lastBy)}</span>`:''}${f.app?`<span><b>Lietotne:</b> ${esc(f.app)}</span>`:''}${f.created?`<span><b>Izveidots:</b> ${esc(fmtDate(f.created))}</span>`:''}${f.modified?`<span><b>Mainīts:</b> ${esc(fmtDate(f.modified))}</span>`:''}${f.totalTime!=null?`<span><b>Rediģēts:</b> ${esc(f.totalTime)} min</span>`:''}${r.addedAt?`<span><b>Pārbaudīts:</b> ${esc(fmtDate(r.addedAt))}</span>`:''}${extraLinks?`<span>${extraLinks}</span>`:''}</div>
      ${r.isLink?'':`<div class="quick"><button class="view-open accent" data-i="${r.idx}" title="Atvērt darbu ar iezīmētām analizētajām vietām">${I('eye')} Skatīt darbu ar iezīmēm</button><button class="primary quick-copy" data-i="${r.idx}">${I('send')} Kopēt kopsavilkumu izglītojamajam</button><button class="quick-open" data-i="${r.idx}">${I('edit')} Skatīt / labot kopsavilkumu</button></div>`}
      <div class="score">punkti ${r.score} · augstas ${counts('high')} · vidējas ${counts('med')} · zemas ${counts('low')} · patstāvīga darba ${counts('ok')}</div>
      ${r.notes.map(n=>`<p class="hint">${I('alert','il')} ${esc(n)}</p>`).join('')}
      ${r.ocrable?`<div class="ocr-box"><button type="button" class="rc-btn ocr-run">Atpazīt tekstu (OCR)</button> <span class="hint ocr-st">${r.ocrable} lpp. · latviešu un angļu valoda · notiek tikai šajā pārlūkā</span></div>`:''}
      ${todoHtml(r)}
      ${window.archHtml?archHtml(r):''}
      ${hiddenHtml(r)}
      ${srcHtml(r)}
      ${histHtml(r)}
      ${defHtml(r)}
      ${originHtml(r)}
      ${fontHtml(r)}
      <details open><summary>AI pēdas un pazīmes <span class="cnt">(${sigs.length}${oks.length?' + '+oks.length+' patstāvīga darba':''})</span></summary>${sigHtml}</details>
      ${r.isLink?'':renderQBox(r)}
      ${r.acad&&window.ACAD?`<details class="acadbox"><summary>${I('chart','sm')} Akadēmiskā darba pārbaude <span class="cnt">— ${r.acad.cites} atsauces · ${r.acad.refsCount} avoti${r.acad.orphan.length?' · <span class="badc">'+r.acad.orphan.length+' bez avota</span>':''}</span></summary>${ACAD.html(r.acad)}${r.acad.refList&&r.acad.refList.length&&window.REFCHECK?`<h4>Vai avoti eksistē</h4><div class="rc-host" data-rc="acad"></div>`:''}</details>`:''}
      ${r.lab?`<details class="labbox"><summary>${I('chat','sm')} Valoda un loģika <span class="cnt">— ${r.lab.spell?`${r.lab.spell.occurrences} pareizrakstības kļūdas ${r.lab.spell.checked} vārdos`:'pareizrakstība nav pieejama'}${r.lab.issues.length?` · ${r.lab.issues.length} konsekvences piezīmes`:''}${r.lab.foreign.length?` · ${r.lab.foreign.length} svešvalodas rindkopas`:''}</span></summary>${labHtml(r)}</details>`:''}
      ${r.style?`<details><summary>${I('chart','sm')} Satura un stila analīze <span class="cnt">${r.style.index!=null?'(indekss '+r.style.index+'/100)':''}</span></summary>${styleHtml(r.style)}</details>`:''}
      ${r.isLink?'':renderMsgBox(r)}
      ${r.isLink?'':`<details class="etbox"${r.etOpen?' open':''} data-i="${r.idx}" data-okey="etOpen"><summary>${I('scan','sm')} Metadati un ExifTool <span class="cnt">— ${r.meta.length} ieraksti${r.exiftool?' + '+r.exiftool.count+' ExifTool tagi':''}</span></summary>${etHtml(r)}</details>`}
      ${unitHtml?`<details class="contentbox"${r.contentOpen?' open':''} data-i="${r.idx}" data-okey="contentOpen"><summary>Saturs — teksts <span class="cnt">(${units.length})</span></summary>${unitHtml}</details>`:''}
      ${linkHtml?`<details><summary>Saites <span class="cnt">(${r.links.length})</span></summary>${linkHtml}</details>`:''}
      ${mediaHtml?`<details><summary>Attēli un mediji <span class="cnt">(${r.media.length})</span></summary>${mediaHtml}</details>`:''}
      ${r.thumb?`<details><summary>Priekšskatījums</summary><img class="thumb" src="${r.thumb}" alt=""></details>`:''}
      ${r.isLink?'':`<details><summary>Tehniskā informācija (kontrolsummas)</summary>${tech}</details>`}
      ${r.isLink?'':`<details class="fbbox" data-i="${r.idx}"><summary>${I('flag','sm')} Atsauksme rīka uzlabošanai <span class="cnt">— ieraksta žurnālā${r.fb?' · '+(r.fb==='ok'?'precīzs':'kļūdains'):''}</span></summary>
        <div class="fbrow"><button class="fb-btn${r.fb==='ok'?' on ok':''}" data-v="ok">${I('check')} Rezultāts precīzs</button><button class="fb-btn${r.fb==='bad'?' on bad':''}" data-v="bad">${I('x')} Rezultāts kļūdains</button></div>
        <textarea class="fb-text" rows="3" placeholder="Kas bija nepareizi vai trūka? Piem.: “jautājums C2 nesaprotams”, “nepamanīja, ka teksts kopēts no …”, “pazīme X ir kļūdaina”.">${esc(r.fbText||'')}</textarea>
        <div class="msg-actions"><button class="primary fb-save">${I('check')} Saglabāt žurnālā</button><span class="msg-state"></span></div></details>`}
      <div class="cardnav"><button data-go="-1">${I('chev-l')} Iepriekšējais</button><span class="muted small">taustiņi N / P</span><button data-go="1">Nākamais ${I('chev-r')}</button></div>
    </div>
  </article>`;
}

/* ---------------- Notikumi ---------------- */
const drop=$('#drop'), input=$('#file');
drop.addEventListener('dragover',e=>{e.preventDefault(); drop.classList.add('over');});
drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
drop.addEventListener('drop',async e=>{ e.preventDefault(); drop.classList.remove('over');
  const items=e.dataTransfer.items; const plain=[...e.dataTransfer.files];
  if(items && items.length && items[0].webkitGetAsEntry){ const {files, hadDir} = await entriesToFiles(items); if(files.length) return handleFiles(files, {folder:hadDir}); }
  handleFiles(plain); });
$('#btn-folder').addEventListener('click', ()=>$('#folder').click());
$('#folder').addEventListener('change', e=>{ const fs=[...e.target.files]; e.target.value=''; handleFiles(fs, {folder:true}); });
$('#pg-cancel').addEventListener('click', ()=>{ if(loading){ loadCancel=true; $('#pg-title').textContent='Aptur…'; } });
drop.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); input.click(); } });
input.addEventListener('change',()=>{ handleFiles(input.files); input.value=''; });
document.addEventListener('paste',e=>{ if(e.target.tagName==='INPUT') return; const fs=e.clipboardData&&e.clipboardData.files; if(fs&&fs.length) handleFiles(fs); });
$('#linkform').addEventListener('submit',e=>{ e.preventDefault(); const v=$('#link').value.trim(); if(!v) return; const r=analyzeLink(v); verdict(r); r.idx=results.length; results.push(r); save(r); $('#link').value=''; renderAll(); const c=document.getElementById('card'+r.idx); if(c) c.scrollIntoView({behavior:'smooth'}); });
$('#btn-clear').addEventListener('click', async ()=>{ if(!results.length) return;
  const edited = results.filter(r=>r.msgEdited).length;
  if(!await confirmBox('Dzēst visus rezultātus?', `No saraksta tiks ${pl(results.length,'noņemts','noņemti')} ${results.length} ${pl(results.length,'fails','faili')}${edited?` un ${edited} ${pl(edited,'rediģēta ziņa','rediģētas ziņas')}`:''}${persistOn()?', arī no pārlūkā saglabātajiem datiem':''}. Faili tavā datorā netiek mainīti.`, 'Dzēst visus')) return;
  LOG.add('clear-all',{count:results.length}); results.forEach(freeUrls); results.length=0; renderAll(); if(persistOn()) Store.clear().catch(()=>{}); $('#status').textContent='Saraksts ir tukšs.'; });
$('#btn-print').addEventListener('click',()=>{ document.querySelectorAll('#results details').forEach(d=>d.open=true); document.body.classList.add('printing'); window.print(); setTimeout(()=>document.body.classList.remove('printing'),500); });
$('#btn-json').addEventListener('click',()=>{
  const data = results.map(r=>({name:r.name,size:r.size,kind:r.kind,level:r.level,score:r.score,facts:r.facts,signals:r.signals.map(s=>({level:s.lvl,title:s.t,detail:s.d.replace(/<[^>]+>/g,''),evidence:s.ev.replace(/<[^>]+>/g,'')})),metadata:r.meta.map(([s,k,v])=>({section:s,key:k,value:v})),links:r.links,zip:r.zip,hashes:r.hashes,content:r.units.map(u=>({label:u.label,text:u.text,notes:u.notes||''})),notes:r.notes,style:r.style||null,questions:r.isLink?'':qFor(r),message:r.isLink?'':msgFor(r)}));
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify({tool:'Failu pārbaude',generated:new Date().toISOString(),files:data},null,2)],{type:'application/json'})); a.download='failu-parbaude-'+new Date().toISOString().slice(0,10)+'.json'; a.click();
});

/* ---------------- WriteVibe sesija ----------------
   Ja CHEAKER atvērts no WriteVibe (?from=writevibe vai iegultā logā), tas strādā atsevišķā sesijā:
   instruktora saglabātie darbi netiek rādīti, un WriteVibe darbs netiek saglabāts pārlūka sarakstā. */
const OFFICE_MODE = /[?&]office=1\b/i.test(location.search);
const PANEL_MODE = OFFICE_MODE || /[?&]from=writevibe\b/i.test(location.search) || (window.parent && window.parent !== window);
if(PANEL_MODE) document.documentElement.classList.add('panel-mode');
/* ---------------- Saglabāšana pārlūkā (IndexedDB, pēc izvēles) ---------------- */
const Store = {
  db:null,
  async open(){ if(this.db) return this.db; this.db = await new Promise((res,rej)=>{ const q=indexedDB.open('cheaker',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('results',{keyPath:'id'}); q.onsuccess=()=>res(q.result); q.onerror=()=>rej(q.error); }); return this.db; },
  async tx(mode, fn){ const db=await this.open(); return new Promise((res,rej)=>{ const t=db.transaction('results',mode); const st=t.objectStore('results'); const out=fn(st); t.oncomplete=()=>res(out&&out.result); t.onerror=()=>rej(t.error); }); },
  all(){ return this.tx('readonly', st=>st.getAll()); },
  put(r){ return this.tx('readwrite', st=>st.put(serial(r))); },
  del(id){ return this.tx('readwrite', st=>st.delete(id)); },
  clear(){ return this.tx('readwrite', st=>st.clear()); },
};
function serial(r){ const o = JSON.parse(JSON.stringify(r)); delete o.idx; delete o.sel; return o; }
function persistOn(){ if(PANEL_MODE) return false; try{ return localStorage.getItem('cheaker-persist')==='1'; }catch(e){ return false; } }
async function save(r){ if(!persistOn()) return; try{ await Store.put(r); }catch(e){ console.warn(e); $('#status').textContent='Neizdevās saglabāt pārlūkā: '+e.message; } }
const saveSoon = (()=>{ const t={}; return r=>{ clearTimeout(t[r.id]); t[r.id]=setTimeout(()=>save(r),500); }; })();
async function restore(){
  if(!persistOn()) return;
  try{ const items = (await Store.all()) || []; if(!items.length) return;
    items.sort((a,b)=>(a.addedAt||'').localeCompare(b.addedAt||'')); items.forEach(r=>results.push(r)); reindex(); renderAll();
    const last = items[items.length-1].addedAt; $('#status').textContent = `Atjaunoti ${items.length} ${pl(items.length,'saglabāts rezultāts','saglabāti rezultāti')} no pārlūka (pēdējais ${fmtDate(last)}).`;
  }catch(e){ $('#status').textContent='Saglabātos datus neizdevās nolasīt: '+e.message; }
}

/* ---------------- Darbību un analīzes žurnāls ---------------- */
const LOG = {
  key:'cheaker-log',
  on(){ try{ return localStorage.getItem('cheaker-log-off')!=='1'; }catch(e){ return false; } },
  items(){ try{ return JSON.parse(localStorage.getItem(this.key)||'[]'); }catch(e){ return []; } },
  add(type, data={}){ if(!this.on()) return; const it=this.items(); it.push({t:new Date().toISOString(), s:SESSION, v:(()=>{ try{ return VERSION.split(' ')[0]; }catch(e){ return '?'; } })(), type, ...data}); while(it.length>2000) it.shift();
    try{ localStorage.setItem(this.key, JSON.stringify(it)); }catch(e){ it.splice(0, Math.ceil(it.length/2)); try{ localStorage.setItem(this.key, JSON.stringify(it)); }catch(_){} }
    const tab=document.getElementById('tab-zurnals'); if(tab && !tab.hidden) renderLog(); },
  clear(){ try{ localStorage.removeItem(this.key); }catch(e){} },
};
window.addEventListener('error', e => LOG.add('error', {stage:'window', message:String(e.message||''), source:(e.filename||'').split('/').pop(), line:e.lineno}));
window.addEventListener('unhandledrejection', e => LOG.add('error', {stage:'promise', message:String((e.reason&&e.reason.message)||e.reason||'')}));
function anonEntry(e, map){
  const o = {...e}; const nm = n => { if(!n) return n; if(!map.has(n)) map.set(n, 'F'+md5(new TextEncoder().encode(n).buffer).slice(0,6)); return map.get(n); };
  if(o.file) o.file = nm(o.file);
  if(o.facts){ o.facts={...o.facts}; if(o.facts.creator) o.facts.creator=nm(o.facts.creator); if(o.facts.lastBy) o.facts.lastBy=nm(o.facts.lastBy); }
  if(Array.isArray(o.signals)) o.signals = o.signals.map(x=> typeof x==='string' ? x.replace(/„[^”]*”/g,'„…”') : {...x, ev: x.ev ? `[${x.ev.length} rakstzīmes]` : ''});
  if(Array.isArray(o.questionTexts)) o.questionTexts = o.questionTexts.map(g=>({g:g.g, items:g.items.map(it=>({q:it.q.replace(/„[^”]*”/g,'„…”'), a: it.a ? '[atbilde]' : null}))}));
  if(o.language && o.language.spell) o.language = {...o.language, spell:{...o.language.spell, top:`[${(o.language.spell.top||[]).length} vārdi]`}};
  if(Array.isArray(o.unitLabels)) o.unitLabels = o.unitLabels.map(l=>/^(Slaids|Lappuse|Lapa)\b/.test(l)?l:'[nodaļa]');
  for(const k of ['q','from','to','ev']) if(typeof o[k]==='string') o[k] = o[k].replace(/„[^”]*”/g,'„…”');
  if(o.text) o.text = `[${o.text.length} rakstzīmes]`;
  return o;
}
function exportLog(){
  const anon = $('#log-anon') ? $('#log-anon').checked : true; const map = new Map();
  const entries = LOG.items().map(e=>anon?anonEntry(e,map):e);
  const an = entries.filter(e=>e.type==='analyze'); const cnt = k => an.reduce((m,e)=>{ m[e[k]]=(m[e[k]]||0)+1; return m; },{});
  const summary = { analyses:an.length, byLevel:cnt('level'), byExt:cnt('ext'), errors:entries.filter(e=>e.type==='error').length, feedback:entries.filter(e=>e.type==='feedback').length,
    wrongSignals:entries.filter(e=>e.type==='signal-wrong'&&e.on).map(e=>e.signal), unclearQuestions:entries.filter(e=>e.type==='q-unclear'&&e.on).length, sessions:[...new Set(entries.map(e=>e.s).filter(Boolean))].length };
  const data = { tool:'CHEAKER', version:VERSION, exported:new Date().toISOString(), anonymized:anon, summary,
    env:{ ua:navigator.userAgent, lang:navigator.language, screen:`${screen.width}x${screen.height}`, theme:document.documentElement.getAttribute('data-theme') }, entries };
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})); a.download=`cheaker-zurnals-${new Date().toISOString().slice(0,10)}.json`; a.click();
  LOG.add('log-export', {anonymized:anon, entries:entries.length});
}
const SESSION = Math.random().toString(36).slice(2,8);
const LOGT = {session:'Sesija', 'open-card':'Atvērts darbs', tab:'Cilne', filter:'Filtrs', 'viewer-open':'Skatītājs atvērts', 'viewer-jump':'Skatītājā vieta', analyze:'Analīze', error:'Kļūda', exiftool:'ExifTool', goto:'Atvērta vieta', 'q-mark':'Atzīme', 'q-del':'Jautājums dzēsts', 'q-add':'Jautājums pievienots', 'q-edit':'Jautājums labots', 'q-unclear':'Neskaidrs jautājums', 'q-reset':'Jautājumi atjaunoti', 'sum-q':'Kopsavilkuma jautājums', 'msg-edit':'Kopsavilkums labots', copy:'Kopēšana', 'file-del':'Fails dzēsts', 'clear-all':'Viss notīrīts', feedback:'Atsauksme', 'signal-wrong':'Kļūdaina pazīme', 'log-export':'Žurnāls eksportēts'};
function renderLog(){
  const it = LOG.items(); const box=$('#logbody'); if(!box) return;
  const cnt = {}; it.forEach(e=>cnt[e.type]=(cnt[e.type]||0)+1);
  $('#logstats').innerHTML = `${it.length} ieraksti · ` + Object.entries(cnt).map(([k,v])=>`${esc(LOGT[k]||k)}: ${v}`).join(' · ');
  const det = e => { const skip=new Set(['t','v','type','file']); return Object.entries(e).filter(([k])=>!skip.has(k)).map(([k,v])=>`${k}: ${esc(Array.isArray(v)?v.join('; '):typeof v==='object'?JSON.stringify(v):String(v)).slice(0,220)}`).join(' · '); };
  box.innerHTML = it.length ? '<div class="tablewrap"><table class="logtab"><tr><th>Laiks</th><th>Notikums</th><th>Fails</th><th>Detaļas</th></tr>' + it.slice(-300).reverse().map(e=>`<tr class="lt-${esc(e.type)}"><td class="nowrap">${esc(fmtDate(e.t))}</td><td><span class="lchip">${esc(LOGT[e.type]||e.type)}</span></td><td>${esc(e.file||'')}</td><td class="small">${det(e)}</td></tr>`).join('') + '</table></div>' : '<p class="hint">Žurnāls ir tukšs.</p>';
}

/* ---------------- Vietas atvēršana darbā ---------------- */
const escRe = t => t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function clearHits(card){ card.querySelectorAll('mark.hit').forEach(m=>{ m.replaceWith(document.createTextNode(m.textContent)); }); card.querySelectorAll('.unit.flash').forEach(u=>u.classList.remove('flash')); card.querySelectorAll('pre,.notes').forEach(el=>el.normalize()); }
function highlightIn(el, quote){
  if(!el || !quote) return null;
  const q = quote.replace(/[„”“"]/g,'').replace(/\s*…\s*$/,'').trim(); const words = q.split(/\s+/).filter(Boolean); if(!words.length) return null;
  for(const n of [Math.min(8,words.length), 5, 3]){
    const re = new RegExp(words.slice(0,n).map(escRe).join('[\\s\\u00a0]+'), 'i');
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let node;
    while((node = walker.nextNode())){ const m = node.data.match(re); if(m){ const range=document.createRange(); range.setStart(node, m.index); range.setEnd(node, m.index+m[0].length); const mk=document.createElement('mark'); mk.className='hit'; range.surroundContents(mk); return mk; } }
  }
  return null;
}
async function openLocation(r, where, quote, noOffice){
  const card = document.getElementById('card'+r.idx); if(!card) return;
  if(openIdx!==r.idx) openCard(r.idx,{keep:true});
  const box = card.querySelector('details.contentbox'); if(!box) return; box.open = true; r.contentOpen = true;
  clearHits(card);
  if(window.ckOfficeGoto && !noOffice) window.ckOfficeGoto(r, where, quote);
  const base = String(where||'').replace(/\s*\((piezīmes|SLĒPTS)\)$/,'');
  const unit = [...box.querySelectorAll('.unit')].find(u=>u.dataset.label===where) || [...box.querySelectorAll('.unit')].find(u=>u.dataset.label===base || u.dataset.label.replace(/\s*\(SLĒPTS\)$/,'')===base); if(!unit) return;
  unit.classList.add('flash');
  let mk = highlightIn(unit.querySelector('pre'), quote) || highlightIn(unit.querySelector('.notes'), quote);
  (mk||unit).scrollIntoView({behavior:'smooth', block:'center'});
  if(/^Lappuse \d+$/.test(where) && FILES.has(r.id) && !unit.querySelector('canvas')) renderPdfPage(r, unit, +where.split(' ')[1], quote);
  LOG.add('goto', {file:r.name, where, found: !!mk});
}
const pdfDocs = new Map();
async function renderPdfPage(r, unit, pno, quote){
  try{
    const lib = await loadPdfJs();
    let doc = pdfDocs.get(r.id); if(!doc){ const buf = new Uint8Array(await FILES.get(r.id).arrayBuffer()); doc = await lib.getDocument({data:buf}).promise; pdfDocs.set(r.id, doc); }
    const page = await doc.getPage(pno); const vp = page.getViewport({scale:1.4});
    const c = document.createElement('canvas'); c.width=vp.width; c.height=vp.height; c.className='pgcanvas';
    const ctx = c.getContext('2d'); await page.render({canvasContext:ctx, viewport:vp}).promise;
    if(quote){ const q = quote.replace(/[„”“"]/g,'').replace(/\s*…\s*$/,'').toLowerCase().replace(/\s+/g,' ').slice(0,60); const tc = await page.getTextContent();
      ctx.fillStyle='rgba(255,210,0,.38)';
      for(const it of tc.items){ const st=(it.str||'').toLowerCase().trim(); if(st.length<4) continue; if(q.includes(st) || (st.length>14 && st.includes(q.slice(0,20)))){ const t = lib.Util.transform(vp.transform, it.transform); const h = Math.hypot(t[2],t[3]); ctx.fillRect(t[4], t[5]-h, it.width*vp.scale, h*1.15); } } }
    unit.appendChild(c);
  }catch(e){ LOG.add('error',{stage:'pdf-page', file:r.name, message:String(e.message||e)}); }
}
document.addEventListener('click', e => {
  const card = e.target.closest('.card'); if(!card) return; const r = results[+card.dataset.i];
  const g = e.target.closest('.goto'); if(g){ e.preventDefault(); const l=g.closest('.evl'); const mk=l&&l.querySelector('mark'); openLocation(r, l.dataset.where, mk?mk.textContent:''); return; }
  const qg = e.target.closest('.q-goto'); if(qg){ const li=qg.closest('.qitem'); const it=qGroupsFor(r)[+li.dataset.g].items[+li.dataset.k]; const quote = it.qt || (it.q.match(/„([^”]+)”/)||[])[1] || ''; openLocation(r, qg.dataset.where, quote); return; }
  const mf = e.target.closest('.mfig'); if(mf){ openMedia(r, +mf.dataset.mi); return; }
  const mg = e.target.closest('.mgoto'); if(mg){ const m=r.media[+mg.dataset.mi], w=(m.where||[])[+mg.dataset.w]; closeMedia(); if(w){ if(window.ckOfficeGoto) window.ckOfficeGoto(r, w.where, '', w, m); openLocation(r, w.where, w.near||'', true); } return; }
  const pr = e.target.closest('.pg-render'); if(pr){ const unit=pr.closest('.unit'); if(!unit.querySelector('canvas')) renderPdfPage(r, unit, +pr.dataset.p, ''); pr.remove(); return; }
});

/* ---------------- Atsauksmes ---------------- */
document.addEventListener('click', e => {
  const card = e.target.closest('.card'); if(!card) return; const r = results[+card.dataset.i];
  const sf = e.target.closest('.sig-fb'); if(sf){ const s0 = r.signals.find(x=>unhtml(x.t)===sf.dataset.t); if(s0){ s0.wrong=!s0.wrong; sf.classList.toggle('on', s0.wrong); LOG.add('signal-wrong',{file:r.name, kind:r.kind, signal:sf.dataset.t, lvl:s0.lvl, on:s0.wrong, ev:unhtml(s0.ev||'').slice(0,300)}); saveSoon(r); } return; }
  const fb = e.target.closest('.fb-btn'); if(fb){ r.fb = r.fb===fb.dataset.v ? '' : fb.dataset.v; card.querySelectorAll('.fb-btn').forEach(b=>{ b.classList.toggle('on', b.dataset.v===r.fb); b.classList.toggle('ok', b.dataset.v==='ok'&&r.fb==='ok'); b.classList.toggle('bad', b.dataset.v==='bad'&&r.fb==='bad'); }); saveSoon(r); return; }
  const fs = e.target.closest('.fb-save'); if(fs){ const t = card.querySelector('.fb-text').value.trim(); r.fbText=t;
    LOG.add('feedback',{file:r.name, kind:r.kind, verdict:r.fb||'nav norādīts', comment:t, level:r.level, score:r.score, style:r.style?r.style.index:null, signals:r.signals.map(x=>x.lvl+': '+unhtml(x.t)+(x.wrong?' [KĻŪDAINA]':'')),
      unclearQuestions: qGroupsFor(r).flatMap(g=>g.items.filter(it=>it.unclear).map(it=>g.id+': '+it.q)) });
    saveSoon(r); fs.parentNode.querySelector('.msg-state').textContent='Saglabāts žurnālā ✓'; return; }
});

/* ---------------- ExifTool: notikumi ---------------- */
document.addEventListener('click', e => { const b=e.target.closest('.et-run'); if(b) runExifTool(results[+b.dataset.i], b); });
document.addEventListener('input', e => { const f=e.target.closest('.et-filter'); if(!f) return; const q=f.value.trim().toLowerCase(); const box=f.closest('.etbox');
  box.querySelectorAll('.etgroup').forEach(g=>{ let any=false; g.querySelectorAll('tr').forEach(tr=>{ const v=!q||tr.textContent.toLowerCase().includes(q); tr.hidden=!v; any=any||v; }); g.hidden=!any; if(q) g.open=any; });
  const hl=box.querySelector('.ethl'); if(hl) hl.hidden=!!q; });

/* ---------------- Jautājumu bloki: notikumi ---------------- */
async function copyText(btn, text){ let ok=false; try{ await navigator.clipboard.writeText(text); ok=true; }catch(e){ const t=document.createElement('textarea'); t.value=text; document.body.appendChild(t); t.select(); ok=document.execCommand('copy'); t.remove(); }
  const old=btn.innerHTML; btn.innerHTML = ok?I('check')+' Nokopēts':I('alert')+' Neizdevās nokopēt'; btn.classList.add('done'); setTimeout(()=>{ btn.innerHTML=old; btn.classList.remove('done'); },1600); }
document.addEventListener('click', async e => {
  const li = e.target.closest('.qitem'); const card = e.target.closest('.card'); const r = card ? results[+card.dataset.i] : null;
  if(!r) return;
  const stb = e.target.closest('.q-st'); if(stb && li){ const grp=qGroupsFor(r)[+li.dataset.g], it=grp.items[+li.dataset.k]; it.st = it.st===stb.dataset.st ? '' : stb.dataset.st; LOG.add('q-mark',{file:r.name, group:grp.id, st:it.st||'none', q:it.q}); refreshQ(r); return; }
  const qu = e.target.closest('.q-unclear'); if(qu && li){ const grp=qGroupsFor(r)[+li.dataset.g], it=grp.items[+li.dataset.k]; it.unclear=!it.unclear; qu.classList.toggle('on', it.unclear); LOG.add('q-unclear',{file:r.name, group:grp.id, q:it.q, on:it.unclear, kind:r.kind}); saveSoon(r); return; }
  const qs_ = e.target.closest('.q-sum'); if(qs_ && li){ const grp=qGroupsFor(r)[+li.dataset.g], it=grp.items[+li.dataset.k]; it.inSum=!it.inSum; LOG.add('sum-q',{file:r.name, group:grp.id, on:it.inSum, q:it.q}); refreshQ(r); return; }
  const srm = e.target.closest('.sum-rm'); if(srm){ qGroupsFor(r)[+srm.dataset.g].items[+srm.dataset.k].inSum=false; refreshQ(r); return; }
  const sad = e.target.closest('.sum-add'); if(sad){ const v=sad.parentNode.querySelector('.sum-sel').value; if(!v) return; const [gi,k]=v.split(':').map(Number); qGroupsFor(r)[gi].items[k].inSum=true; refreshQ(r); return; }
  const sab = e.target.closest('.sum-all-b'); if(sab){ const b=qGroupsFor(r).find(g=>g.id==='B'); if(b) b.items.forEach(it=>it.inSum=true); refreshQ(r); return; }
  const sno = e.target.closest('.sum-none'); if(sno){ qGroupsFor(r).forEach(g=>g.items.forEach(it=>it.inSum=false)); refreshQ(r); return; }
  const del = e.target.closest('.q-del'); if(del && li){ const grp=qGroupsFor(r)[+li.dataset.g]; LOG.add('q-del',{file:r.name, group:grp.id, q:grp.items[+li.dataset.k].q}); grp.items.splice(+li.dataset.k,1); r.qEdited=true; refreshQ(r); return; }
  const cg = e.target.closest('.q-copy-g'); if(cg){ const grp=qGroupsFor(r)[+cg.dataset.g]; copyText(cg, `${grp.id}. ${grp.title}\n`+grp.items.map((it,i)=>`${i+1}. ${it.q}`).join('\n')); return; }
  const ca = e.target.closest('.q-copy-all'); if(ca){ copyText(ca, questionsText(r,false)); LOG.add('copy',{file:r.name, what:'questions'}); return; }
  const rs = e.target.closest('.q-reset'); if(rs){ if(r.qEdited || qStats(r).ok+qStats(r).bad){ if(!await confirmBox('Atjaunot sākotnējos jautājumus?','Tavi labojumi, pievienotie jautājumi un ✓/✗ atzīmes tiks dzēsti.','Atjaunot')) return; } r.qGroups=null; r.qEdited=false; LOG.add('q-reset',{file:r.name}); refreshQ(r); return; }
  const qc = e.target.closest('.quick-copy'); if(qc){ copyText(qc, msgFor(r)); LOG.add('copy',{file:r.name, what:'summary', edited:!!r.msgEdited, level:r.level}); return; }
  const qo = e.target.closest('.quick-open'); if(qo){ const d=card.querySelector('details.msgbox'); d.open=true; r.msgOpen=true; d.scrollIntoView({behavior:'smooth',block:'center'}); return; }
});
document.addEventListener('input', e => { const li=e.target.closest('.qtext') && e.target.closest('.qitem'); if(!li) return; const r=results[+e.target.closest('.card').dataset.i];
  qGroupsFor(r)[+li.dataset.g].items[+li.dataset.k].q = e.target.textContent; r.qEdited=true; saveSoon(r); });
document.addEventListener('keydown', e => { if(e.target.classList && e.target.classList.contains('qtext') && e.key==='Enter'){ e.preventDefault(); e.target.blur(); } }, true);
document.addEventListener('focusin', e => { if(e.target.classList && (e.target.classList.contains('qtext') || e.target.matches('textarea.edit'))) e.target.dataset.orig = e.target.textContent || e.target.value; });
document.addEventListener('focusout', e => { const el=e.target; if(!el.dataset || el.dataset.orig===undefined) return; const now = el.classList.contains('qtext') ? el.textContent : el.value; const card=el.closest('.card'); if(!card) return; const r=results[+card.dataset.i];
  if(now!==el.dataset.orig){ if(el.classList.contains('qtext')){ const li=el.closest('.qitem'); LOG.add('q-edit',{file:r.name, group:qGroupsFor(r)[+li.dataset.g].id, from:el.dataset.orig, to:now}); } else LOG.add('msg-edit',{file:r.name, chars:now.length, text:now}); }
  delete el.dataset.orig; });
document.addEventListener('change', e => { const sel=e.target.closest('.sum-sel'); if(sel && sel.value){ const r=results[+sel.closest('.card').dataset.i]; const [gi,k]=sel.value.split(':').map(Number); qGroupsFor(r)[gi].items[k].inSum=true; refreshQ(r); } });
document.addEventListener('submit', e => { const f=e.target.closest('.q-add'); if(!f) return; e.preventDefault(); const v=f.querySelector('input').value.trim(); if(!v) return;
  const r=results[+f.closest('.card').dataset.i]; qGroupsFor(r)[+f.dataset.g].items.push({q:v, custom:true}); LOG.add('q-add',{file:r.name, group:qGroupsFor(r)[+f.dataset.g].id, q:v}); r.qEdited=true; refreshQ(r);
  const nf=document.querySelector(`#card${r.idx} .q-add[data-g="${f.dataset.g}"] input`); if(nf) nf.focus(); });

/* ---------------- Dzēšana ar apstiprinājumu ---------------- */
function confirmBox(title, text, okLabel){
  const d=$('#confirm'); $('#cf-title').textContent=title; $('#cf-text').textContent=text; d.querySelector('.danger').textContent=okLabel||'Dzēst';
  return new Promise(res=>{ d.returnValue=''; d.addEventListener('close',()=>res(d.returnValue==='ok'),{once:true}); d.showModal(); });
}
function freeUrls(r){ (r.media||[]).forEach(m=>m.url&&URL.revokeObjectURL(m.url)); if(r.thumb&&String(r.thumb).startsWith('blob:')) URL.revokeObjectURL(r.thumb); }
const pl=(n,a,b)=>(n%10===1&&n%100!==11)?a:b;
function reindex(){ results.forEach((r,i)=>r.idx=i); }
async function deleteOne(i){
  const r=results[i]; if(!r) return;
  const ok = await confirmBox('Dzēst failu no saraksta?', `“${r.name}” tiks noņemts no pārbaudes rezultātiem${r.msgEdited?', arī tava rediģētā ziņa izglītojamajam':''}${persistOn()?' un no pārlūkā saglabātajiem datiem':''}. Fails tavā datorā netiek mainīts.`);
  if(!ok) return;
  LOG.add('file-del',{file:r.name, level:r.level}); freeUrls(r); results.splice(i,1); reindex(); renderAll(); if(persistOn()) Store.del(r.id).catch(()=>{});
  $('#status').textContent = results.length ? `Dzēsts. Sarakstā ${results.length} ${pl(results.length,'fails','faili')}.` : 'Saraksts ir tukšs.';
}
document.addEventListener('click', e => { const b=e.target.closest('button.del'); if(b){ e.preventDefault(); e.stopPropagation(); deleteOne(+b.dataset.i); } }, true);

/* ---------------- Saskarne: ielāde, tēma, cilnes ---------------- */
// VERSION — skatīt app.js sākumu
const splashStart = performance.now();
window.addEventListener('load', () => { const wait = Math.max(0, 3000 - (performance.now() - splashStart)); setTimeout(()=>$('#splash').classList.add('hide'), wait); });
$('#theme').addEventListener('click', () => {
  const t = document.documentElement.getAttribute('data-theme')==='dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t); try{ localStorage.setItem('cheaker-theme', t); }catch(e){}
});
const TABS = ['parbaude','instrukcija','par','privatums','zurnals'];
function showTab(id, push){
  if(!TABS.includes(id)) id='parbaude';
  TABS.forEach(t=>{ $('#tab-'+t).hidden = t!==id; });
  document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected', b.dataset.tab===id));
  if(push) history.replaceState(null,'','#'+id);
  if(id==='zurnals') renderLog();
  if(push) LOG.add('tab',{tab:id});
  window.scrollTo({top:0});
}
/* ---------------- Vairāku darbu atzīmēšana un dzēšana ---------------- */
let selAnchor = null;
const selected = () => results.filter(r=>r.sel);
function syncSel(){
  const vis = results.filter(navVisible), n = selected().length, nv = vis.filter(r=>r.sel).length;
  document.querySelectorAll('.nsel').forEach(cb=>{ const r=results[+cb.dataset.i]; if(!r) return; cb.checked=!!r.sel; const row=cb.closest('.navi,tr'); if(row) row.classList.toggle('sel', !!r.sel); });
  const all=$('#sel-all'), tall=document.querySelector('.tsel-all');
  [all,tall].forEach(cb=>{ if(!cb) return; cb.checked = vis.length>0 && nv===vis.length; cb.indeterminate = nv>0 && nv<vis.length; });
  const c=$('#sel-count'); if(c) c.textContent = n ? `Atzīmēti ${n}` : 'Atzīmēt visus';
  const d=$('#sel-del'); if(d){ d.disabled=!n; d.lastChild.textContent = n ? ` Dzēst (${n})` : ' Dzēst'; }
  const no=$('#sel-none'); if(no) no.disabled=!n;
  const sb=$('#selbar'); if(sb) sb.classList.toggle('active', n>0);
}
function setSelVisible(on){ results.filter(navVisible).forEach(r=>r.sel=on); syncSel(); }
async function deleteSelected(){
  const list = selected(); if(!list.length) return;
  const names = list.slice(0,6).map(r=>'• '+r.name).join('\n') + (list.length>6?`\n… un vēl ${list.length-6}`:'');
  const ok = await confirmBox(`Dzēst ${list.length} ${pl(list.length,'failu','failus')} no saraksta?`, `${names}\n\nTie tiks noņemti no pārbaudes rezultātiem${persistOn()?' un no pārlūkā saglabātajiem datiem':''}, arī rediģētās ziņas un jautājumi. Faili tavā datorā netiek mainīti.`, `Dzēst (${list.length})`);
  if(!ok) return;
  LOG.add('file-del-bulk',{count:list.length, files:list.map(r=>r.name), levels:list.map(r=>r.level)});
  const ids = new Set(list);
  if(openIdx!=null && results[openIdx] && ids.has(results[openIdx])) openIdx=null;
  list.forEach(r=>{ freeUrls(r); if(persistOn()) Store.del(r.id).catch(()=>{}); });
  for(let i=results.length-1;i>=0;i--) if(ids.has(results[i])) results.splice(i,1);
  if(openIdx!=null){ const keep=results.findIndex(r=>r.idx===openIdx); openIdx = keep>=0?keep:null; }
  reindex(); selAnchor=null; renderAll();
  $('#status').textContent = results.length ? `Dzēsti ${list.length}. Sarakstā ${results.length} ${pl(results.length,'fails','faili')}.` : 'Saraksts ir tukšs.';
}
document.addEventListener('click', e => {
  const cb = e.target.closest('input.nsel');
  if(cb){ e.stopPropagation(); const i=+cb.dataset.i, on=cb.checked;
    if(e.shiftKey && selAnchor!=null && results[selAnchor]){ const [a,b]=[Math.min(selAnchor,i),Math.max(selAnchor,i)]; for(let k=a;k<=b;k++) if(navVisible(results[k])) results[k].sel=on; }
    else if(results[i]) results[i].sel=on;
    selAnchor=i; syncSel(); return; }
  if(e.target.closest('#sumtable td.selc,#sumtable th.selc')){ e.stopPropagation(); if(e.target.matches('.tsel-all')) setSelVisible(e.target.checked); return; }
  if(e.target.closest('#sel-all')){ setSelVisible(e.target.checked); return; }
  if(e.target.closest('#sel-seen')){ results.forEach(r=>{ if(r.visited && navVisible(r)) r.sel=true; }); syncSel(); return; }
  if(e.target.closest('#sel-none')){ results.forEach(r=>r.sel=false); selAnchor=null; syncSel(); return; }
  if(e.target.closest('#sel-del')){ deleteSelected(); return; }
}, true);

document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'); if(t){ e.preventDefault(); showTab(t.dataset.tab, true); return; }
  const row = e.target.closest('#sumtable tr[data-i]'); if(row){ openCard(+row.dataset.i,{keep:true}); return; }
  const nv = e.target.closest('.navi'); if(nv){ openCard(+nv.dataset.i,{keep:true}); return; }
  const hd = e.target.closest('[data-toggle]'); if(hd && !e.target.closest('button,a')){ openCard(+hd.dataset.toggle); return; }
  const go = e.target.closest('[data-go]'); if(go){ step(+go.dataset.go); return; }
  const fb = e.target.closest('.filters button'); if(fb){ filter=fb.dataset.f; LOG.add('filter',{filter}); document.querySelectorAll('.filters button').forEach(b=>b.classList.toggle('on',b.dataset.f===filter)); applyVisibility(); }
});
document.addEventListener('input', e => {
  if(e.target.matches('textarea.edit')){ const r=results[+e.target.dataset.i], fl=e.target.dataset.field; r[fl]=e.target.value; r[fl+'Edited']=true; saveSoon(r); const st=e.target.parentNode.querySelector('.msg-state'); if(st) st.textContent='rediģēts'; }
  if(e.target.id==='sign'){ try{ localStorage.setItem('cheaker-sign', e.target.value.trim()); }catch(err){}
    document.querySelectorAll('textarea.edit[data-field="msg"]').forEach(t=>{ const r=results[+t.dataset.i]; if(!r.msgEdited) t.value=msgFor(r); }); }
});
document.addEventListener('toggle', e => { if(e.target.dataset && e.target.dataset.okey && results[+e.target.dataset.i]) results[+e.target.dataset.i][e.target.dataset.okey] = e.target.open; }, true);
document.addEventListener('click', async e => {
  const c = e.target.closest('.copy-edit'), rs = e.target.closest('.reset-edit');
  if(c){ const t=c.closest('.editbox').querySelector('textarea'); let ok=false;
    try{ await navigator.clipboard.writeText(t.value); ok=true; }catch(err){ t.select(); ok=document.execCommand('copy'); }
    const old=c.innerHTML; c.innerHTML = ok?I('check')+' Nokopēts':'Iezīmē un kopē ar Ctrl+C'; setTimeout(()=>c.innerHTML=old,1800); }
  if(rs){ const r=results[+rs.dataset.i], fl=rs.dataset.field; r[fl+'Edited']=false; const t=rs.closest('.editbox').querySelector('textarea'); t.value = fl==='q'?qFor(r):msgFor(r); saveSoon(r); rs.parentNode.querySelector('.msg-state').textContent=''; if(fl==='msg') refreshMsg(r); }
});
(function(){ const inp=$('#sign'); if(inp) inp.value=getSign(); })();
(function(){ if(!PANEL_MODE) return; const st=$('#status'); const bar=document.createElement('div'); bar.className='panel-note'; bar.innerHTML= OFFICE_MODE ? '<b>Office panelis</b> — pārbauda šobrīd atvērto dokumentu vai prezentāciju. Tavi saglabātie darbi šeit netiek rādīti, un šis netiek saglabāts.' : '<b>WriteVibe sesija</b> — šeit redzams tikai darbs, ko atsūtīja WriteVibe. Tavi CHEAKER saglabātie darbi šajā logā netiek rādīti, un šis darbs netiek saglabāts.'; const a=$('.actions'); if(a) a.parentNode.insertBefore(bar, a); })();
(function(){ const sw=$('#persist'); if(!sw) return; sw.checked=persistOn();
  if(!window.indexedDB){ sw.disabled=true; sw.parentNode.title='Šis pārlūks neatbalsta saglabāšanu'; return; }
  sw.addEventListener('change', async ()=>{
    if(sw.checked){ try{ localStorage.setItem('cheaker-persist','1'); }catch(e){}
      for(const r of results) await save(r);
      $('#status').textContent = `Saglabāšana ieslēgta${results.length?` — saglabāti ${results.length} ${pl(results.length,'rezultāts','rezultāti')}`:''}. Dati paliek tikai šajā pārlūkā.`;
    } else {
      const ok = await confirmBox('Izslēgt saglabāšanu?', 'No šī pārlūka tiks izdzēsti visi saglabātie rezultāti un ziņas. Pašreiz atvērtie rezultāti paliks redzami līdz lapas aizvēršanai.', 'Izslēgt un dzēst');
      if(!ok){ sw.checked=true; return; }
      try{ localStorage.removeItem('cheaker-persist'); }catch(e){}
      await Store.clear().catch(()=>{}); $('#status').textContent='Saglabāšana izslēgta, saglabātie dati izdzēsti.';
    }
  });
  restore();
})();
document.addEventListener('keydown', e => { if(e.target.closest('input,textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey || !results.length) return;
  if(e.key==='n'||e.key==='N'){ step(1); e.preventDefault(); } else if(e.key==='p'||e.key==='P'){ step(-1); e.preventDefault(); } else if(e.key==='Escape' && openIdx!=null){ openCard(openIdx); } });
(function(){ const q=$('#navsearch'); if(q) q.addEventListener('input', ()=>{ navQuery=q.value.trim().toLowerCase(); applyVisibility(); }); })();
window.addEventListener('hashchange', ()=>{ const h=location.hash.slice(1); if(TABS.includes(h)) showTab(h,false); });
showTab(location.hash.slice(1), false);
$('#ver').textContent = VERSION; LOG.add('session',{ua:navigator.userAgent.replace(/^.*?(Chrome|Firefox|Safari|Edg)\/(\d+).*$/,'$1 $2'), lang:navigator.language, screen:`${screen.width}x${screen.height}`}); { const vf=$('#ver-foot'); if(vf) vf.textContent = 'v'+VERSION.split(' ')[0]; }
(function(){ const sw=$('#log-on'); if(sw){ sw.checked = LOG.on(); sw.addEventListener('change', ()=>{ try{ if(sw.checked) localStorage.removeItem('cheaker-log-off'); else localStorage.setItem('cheaker-log-off','1'); }catch(e){} renderLog(); }); }
  const ex=$('#log-export'); if(ex) ex.addEventListener('click', exportLog);
  const cl=$('#log-clear'); if(cl) cl.addEventListener('click', async ()=>{ if(await confirmBox('Notīrīt žurnālu?','Visi žurnāla ieraksti šajā pārlūkā tiks dzēsti.','Notīrīt')){ LOG.clear(); renderLog(); } }); })();

// Pazīmju skaidrojumu tabula instrukcijā
(function(){
  const meta = [
    ['high','Autors/lietotne “OpenAI”, “ChatGPT”, AI rīka nosaukums','Fails izveidots AI rīkā.'],
    ['high','python-pptx / python-docx sagatave (autors “Steve Canny”, datums 2013-01-27 09:14:16 vai 2013-12-23)','Fails ģenerēts ar Python kodu — tā .pptx/.docx taisa ChatGPT. Paliek arī pēc saglabāšanas PowerPoint.'],
    ['high','Programmēšanas bibliotēka metadatos (PptxGenJS, openpyxl, Aspose…)','Dokumentu uzrakstīja programma, nevis cilvēks Office programmā.'],
    ['high','AI ģenerēta attēla metadati / PNG uzvedne','Attēls radīts ar AI (Midjourney, DALL·E, Stable Diffusion, Firefly…).'],
    ['med','Unix ZIP + “Microsoft Office”; nav saglabāts Office (0 min, 0 vārdi, viens laiks)','Fails ģenerēts serverī vai eksportēts, nevis taisīts PowerPoint/Word.'],
    ['med','PDF ģenerēts ar programmu (ReportLab, WeasyPrint, headless Chrome…)','Bieži tā PDF taisa AI rīki.'],
    ['med','C2PA satura izcelsmes manifests attēlā','Pievieno AI ģeneratori un dažas kameras — pārbaudi contentcredentials.org/verify.'],
    ['med','Nav Word rsid / settings.xml','Dokuments nav saglabāts Word programmā.'],
    ['low','Garš teksts, 1–2 Word sesijas · Rediģēšanas laiks 0','Teksts ielīmēts vienā reizē.'],
    ['info','Eksportēts no Canva / Chrome PDF / Microsoft Print to PDF','Neitrāls fakts par izcelsmi — metadati ierobežoti, pārbaudi saturu.'],
    ['info','Izveidoja un saglabāja dažādi lietotāji','Fails saņemts no cita cilvēka vai datora — pajautā.'],
    ['info','Viens un tas pats Canva dizains (ID) vairākiem darbiem','Skolēni strādājuši vienā Canva dizainā vai viens nokopējis otra darbu.'],
    ['med','Teksta stils ļoti raksturīgs AI (stila indekss ≥ 65)','Vairāki satura rādītāji sakrīt ar AI tekstu. Nav pierādījums — pārbaudi ar jautājumiem.'],
    ['low','Teksta stilā daļēji AI pazīmes (stila indekss 40–64)','Daži rādītāji atgādina AI tekstu.'],
    ['ok','Patstāvīga darba pazīmes: ilgs rediģēšanas laiks, daudz revīziju/Word sesiju, piezīmes 1. personā, rakstības kļūdas','Liecina par paša darbu; samazina punktus.'],
  ];
  const rows = meta.concat(TEXT_SIGNALS.map(s=>[s.lvl,s.t,s.d]));
  const L=LVL;
  $('#sigtable').innerHTML = '<tr><th>Līmenis</th><th>Pazīme</th><th>Ko tā nozīmē</th></tr>' + rows.map(r=>`<tr><td><span class="lvl ${r[0]}">${L[r[0]]}</span></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('');
})();

/* ---------------- Savienojums ar WriteVibe paneli (cadet-tools/WriteVibe) ----------------
   Panelis atver CHEAKER jaunā cilnē (telefonā — iegultā logā) un nosūta darba failu ar postMessage. Fails paliek pārlūkā.
   Rezultātu kopsavilkums tiek nosūtīts atpakaļ tikai tai lapai (un izcelsmei), kas failu atsūtīja. */
(function(){
  const okOrigin = o => o===location.origin || o==='https://cadet-tools.github.io' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  window.addEventListener('message', async ev=>{
    const d = ev.data; if(!d || typeof d!=='object' || d.type!=='cheaker:file' || !okOrigin(ev.origin)) return;
    if(!(d.buffer instanceof ArrayBuffer) || !d.name) return;
    const src = ev.source, origin = ev.origin;
    const file = new File([d.buffer], String(d.name).slice(0,200), {type:d.mime||'', lastModified:d.lastModified||Date.now()});
    document.body.classList.add('from-panel');
    try{ LOG.add('panel',{file:file.name, size:file.size}); }catch(e){}
    await handleFiles([file]);
    const r = results[results.length-1]; if(!r || !src) return;
    const a = r.acad;
    try{ src.postMessage({ type:'cheaker:result', id:d.id, name:r.name, at:new Date().toISOString(), level:r.level, score:r.score,
      style: r.style ? r.style.index : null,
      signals: r.signals.filter(x=>x.lvl!=='ok').slice(0,12).map(x=>({lvl:x.lvl, t:unhtml(x.t)})),
      okSignals: r.signals.filter(x=>x.lvl==='ok').length,
      acad: a ? { mainWords:a.mainWords, words:a.words, pagesEst:a.pagesEst, cites:a.cites, refs:a.refsCount, orphan:a.orphan.length, uncited:a.uncited.length, counts:a.counts } : null
    }, origin); }catch(e){ console.warn('panelis', e); }
  });
  if(window.opener){ try{ window.opener.postMessage({type:'cheaker:ready', version:'2.5'}, '*'); }catch(e){} }
  if(window.parent && window.parent!==window){ try{ window.parent.postMessage({type:'cheaker:ready', version:'2.5', embedded:true}, '*'); }catch(e){} document.documentElement.classList.add('embedded'); }
})();

// testiem
window.__fp = { analyzeFile, analyzeLink, results };

/* ---------------- Atjauninājumu paziņojums ----------------
   Pārbauda, vai serverī ir jaunāka CHEAKER versija (no app.js VERSION), un piedāvā atjaunināt. */
(function(){
  if(!/^https?:/.test(location.protocol)) return;
  const cur = VERSION.split(' ')[0]; let shown = '';
  // Office panelī alert() nedarbojas — ziņa joslā
  const note = m => { const b=document.querySelector('.office-bar .ob-t'); if(b){ b.textContent=m; return; } try{ alert(m); }catch(e){} };
  async function check(manual){
    try{
      const t = await (await fetch('app.js?v=' + Date.now(), {cache:'no-store'})).text();
      const m = t.match(/const VERSION = '([^' ]+)/); const v = m && m[1];
      if(v && v !== cur){ show(v); return true; }
      if(manual) note('Tev ir jaunākā CHEAKER versija (v' + cur + ').');
    }catch(e){ if(manual) note('Neizdevās pārbaudīt atjauninājumus.'); }
    return false;
  }
  function show(v){
    if(shown===v) return; shown=v; document.getElementById('ck-update')?.remove();
    const el=document.createElement('div'); el.id='ck-update'; el.setAttribute('role','status');
    el.innerHTML=`<span class="u-ico">↻</span><div class="u-b"><b>Jauna versija v${v}</b><small>Tev ir v${cur}. Pārbaudītie darbi saglabāsies, ja ieslēgts “Saglabāt pārlūkā”.</small><div class="u-a"><button class="go">Atjaunināt</button><button class="later">Vēlāk</button></div></div><button class="u-x" aria-label="Aizvērt">×</button>`;
    el.querySelector('.go').onclick=async()=>{
      const b=el.querySelector('.go'); b.disabled=true; b.textContent='Atjaunina…';
      try{ sessionStorage.setItem('ck_updated', v); }catch(e){}
      // pārlūka kešatmiņa: ielādē visus failus no jauna, citādi pēc pārlādes paliek vecā versija
      await hardReload();
    };
    el.querySelector('.later').onclick=el.querySelector('.u-x').onclick=()=>el.remove();
    document.body.appendChild(el);
  }
  setTimeout(check, OFFICE_MODE ? 2500 : 10000);
  setInterval(()=>{ if(document.visibilityState==='visible') check(); }, 30*60*1000);
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') check(); });
  async function hardReload(){
    // pārlūka kešatmiņa: ielādē visus failus no jauna, citādi pēc pārlādes paliek vecā versija
    const urls=new Set([location.pathname, location.pathname+'index.html', location.pathname+'?office=1', ...[...document.scripts].map(s=>s.getAttribute('src')).filter(s=>s&&!/^https?:/.test(s)), ...[...document.scripts].map(s=>(s.getAttribute('src')||'').split('?')[0]).filter(s=>s&&!/^https?:/.test(s)), ...[...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.getAttribute('href')).filter(s=>s&&!/^https?:/.test(s))]);
    await Promise.all([...urls].map(u=>fetch(u,{cache:'reload'}).catch(()=>{})));
    location.reload();
  }
  window.ckHardReload = async () => { try{ sessionStorage.setItem('ck_updated','1'); }catch(e){} note('Ielādē CHEAKER no jauna…'); await hardReload(); };
  window.ckCheckUpdate = check;
  const vf=document.getElementById('ver-foot'); if(vf){ vf.style.cursor='pointer'; vf.title='Pārbaudīt atjauninājumus'; vf.onclick=()=>check(true); }
  try{ const want=sessionStorage.getItem('ck_updated'); if(want){ sessionStorage.removeItem('ck_updated');
    if(want!=='1' && want!==cur){ shown=want; setTimeout(()=>{ const s=document.getElementById('status'); if(s) s.textContent='Pārlūks vēl rāda veco versiju v'+cur+'. Nospied Ctrl+F5 (vai aizver un atver lapu vēlreiz pēc pāris minūtēm).'; }, 1500); }
    else setTimeout(()=>{ const s=document.getElementById('status'); if(s) s.textContent='CHEAKER atjaunināts uz v'+cur+' ✓'; }, 1500); } }catch(e){}
})();

