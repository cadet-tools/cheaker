/* CHEAKER — galvenā plūsma, līdzības, kartīšu attēlošana, ziņa izglītojamajam. */
'use strict';
/* ---------------- Galvenā plūsma ---------------- */
function verdict(r){
  { const seen=new Map(); r.signals = r.signals.filter(x=>{ const k=x.lvl+'|'+x.t; const prev=seen.get(k); if(prev){ if(x.ev && !String(prev.ev||'').includes(x.ev)) prev.ev = (prev.ev?prev.ev+'<br>':'')+x.ev; return false; } seen.set(k,x); return true; }); }
  const score = Math.max(0, r.signals.reduce((s,x)=>s+W[x.lvl],0));
  const highs = r.signals.filter(s=>s.lvl==='high').length;
  r.score = score;
  r.level = r.isLink ? 'NAV' : (highs>=2 || score>=6) ? 'AUGSTA' : (highs>=1 || score>=3) ? 'VIDĒJA' : 'ZEMA';
  r.signals.sort((a,b)=>W[b.lvl]-W[a.lvl]);
}

const FILES = new Map();
async function analyzeFile(file){
  const r = newResult(file.name, file.size); FILES.set(r.id, file); const t0 = performance.now();
  const buf = await file.arrayBuffer(); const u8 = new Uint8Array(buf);
  r.sniff = sniff(u8, file.name);
  r.lastModifiedFS = file.lastModified ? fmtDate(file.lastModified) : '';
  try{
    if(r.sniff.fam==='zip') await analyzeOOXML(r,u8);
    else if(r.sniff.fam==='ole') await analyzeOLE(r,u8);
    else if(r.sniff.fam==='pdf') await analyzePDF(r,u8);
    else if(r.sniff.fam==='img') await analyzeImage(r,u8,file);
    else if(r.sniff.fam==='text') await analyzeTextFile(r,u8);
    else if(r.sniff.fam==='media'){ r.kind=r.sniff.label; r.notes.push('Video/audio fails — spied “Pilna ExifTool analīze”, lai redzētu ierakstīšanas ierīci, programmu, datumus un rediģēšanas pazīmes.'); r.etOpen=true; }
    else if(r.sniff.fam==='arch'){ r.kind=r.sniff.label; r.notes.push('Arhīvus atarhivē un ievelc atsevišķos failus.'); }
    else { r.kind=r.sniff.label; r.notes.push('Šo formātu pamata analīze neatpazīst — izmanto “Pilna ExifTool analīze”.'); r.etOpen=true; }
    const ext=(file.name.split('.').pop()||'').toLowerCase();
    const expect={pptx:'zip',docx:'zip',xlsx:'zip',ppt:'ole',doc:'ole',xls:'ole',pdf:'pdf',jpg:'img',jpeg:'img',png:'img',webp:'img',heic:'img'}[ext];
    if(expect && expect!==r.sniff.fam) addSig(r,'low','Faila paplašinājums neatbilst saturam',`Nosaukumā .${ext}, bet saturs ir: ${r.sniff.label}. Fails pārdēvēts.`, '');
  }catch(e){ console.error(e); r.notes.push('Kļūda analīzē: '+e.message); LOG.add('error',{stage:'analyze', file:file.name, kind:r.kind, message:String(e.message||e), stack:String(e.stack||'').slice(0,900)}); }
  scanText(r);
  try{
    r.style = styleAnalysis(r);
    if(r.style.index!=null){
      const top = r.style.indicators.filter(i=>i.n>=0.5).map(i=>i.label).join(', ');
      if(r.style.index>=65 && r.style.words>=200) addSig(r,'med',`Teksta stils ļoti raksturīgs AI (indekss ${r.style.index}/100)`,'Vairāki satura rādītāji sakrīt ar AI rakstīta teksta paraugiem. Stils pats par sevi nav pierādījums — pārbaudi ar jautājumiem.', esc(top));
      else if(r.style.index>=40) addSig(r,'low',`Teksta stilā daļēji AI pazīmes (indekss ${r.style.index}/100)`,'Daži satura rādītāji atgādina AI tekstu. Skaties sadaļu “Satura un stila analīze”.', esc(top));
    }
    for(const [t,d] of humanEvidence(r, r.style)) addSig(r,'ok',t,d,'');
  }catch(e){ console.warn('stils', e); }
  if(r.units.some(u=>(u.text||'').trim())){
    try{ r.lab = await languageAnalysis(r); applyLanguage(r); }catch(e){ console.warn('valoda', e); LOG.add('error',{stage:'language', file:file.name, message:String(e.message||e)}); }
  }
  // Akadēmiska darba pārbaude (academic.js — kopīgs ar WriteVibe paneli)
  try{
    if(window.ACAD && !r.isLink && (/Word|PDF/.test(r.kind||'') || (r.sniff&&r.sniff.fam==='text'))){
      const a = ACAD.analyze(r.units);
      if(ACAD.isAcademic(a)){
        delete a.mainText; r.acad = a;
        if(a.orphan.length>=3) addSig(r,'low',`${a.orphan.length} atsauces tekstā bez avota sarakstā`,'Atsauces, kurām literatūras sarakstā nav atbilstoša ieraksta, var būt neuzmanība — vai arī izdomāti avoti (raksturīgi AI tekstiem). Palūdz parādīt šos avotus.', esc(a.orphan.slice(0,4).map(c=>c.fam+', '+c.year).join('; ')));
        if(a.refsCount && a.cites && a.uncited.length>=Math.max(5,a.refsCount*0.4)) addSig(r,'low',`${a.uncited.length} no ${a.refsCount} saraksta avotiem tekstā nav citēti`,'Liela daļa avotu sarakstā nav izmantota tekstā — saraksts, iespējams, papildināts “apjomam”. Pajautā, kā konkrētie avoti izmantoti.','');
      }
    }
  }catch(e){ console.warn('akadēmiskā pārbaude', e); }
  // Avotu pārbaude ([1] atsauces, saites, attēlu paraksti)
  try{ if(window.analyzeSources && !r.isLink && !r.acad){ r.srcs = analyzeSources(r); sourceSignals(r); } }catch(e){ console.warn('avoti', e); }
  try{ fontAnalysis(r); }catch(e){ console.warn('fonti', e); }
  try{ originAnalysis(r); }catch(e){ console.warn('izcelsme', e); }
  r.hashes.md5 = md5(buf); r.hashes.sha1 = await sha('SHA-1',buf); r.hashes.sha256 = await sha('SHA-256',buf);
  verdict(r);
  try{ const qg = qGroupsFor(r); const f=r.facts||{}; const L=r.lab;
    const sigWhere = ev => { const d=document.createElement('div'); d.innerHTML=ev||''; return [...new Set([...d.querySelectorAll('.evl')].map(x=>x.dataset.where))]; };
    LOG.add('analyze', {file:r.name, ext:(r.name.split('.').pop()||'').toLowerCase(), size:r.size, kind:r.kind, sniff:r.sniff&&r.sniff.label, ms:Math.round(performance.now()-t0),
      level:r.level, score:r.score, style:r.style?r.style.index:null, words:r.style?r.style.words:null, units:r.units.length, unitLabels:r.units.slice(0,40).map(u=>u.label), contentUnits: contentUnits(r).length,
      signals:r.signals.map(x=>({lvl:x.lvl, t:unhtml(x.t), where:sigWhere(x.ev), ev:unhtml(x.ev||'').slice(0,240)})),
      questions:Object.fromEntries(qg.map(g=>[g.id,g.items.length])), questionTexts: qg.map(g=>({g:g.id, items:g.items.map(it=>({q:it.q, a:it.a||null}))})),
      styleIndicators: r.style&&r.style.indicators ? r.style.indicators.map(i=>({k:i.label, n:+i.n.toFixed(2), val:i.val})) : null,
      language: L ? { spell: L.spell ? {checked:L.spell.checked, errors:L.spell.errors, occurrences:L.spell.occurrences, rate:L.spell.rate, proper:L.spell.proper, top:L.spell.list.slice(0,8).map(e=>e.w+(e.sug&&e.sug[0]?'→'+e.sug[0]:''))} : null,
        langs:L.langs, foreign:L.foreign.length, issues:L.issues.map(i=>i.type+': '+i.title), lex:{mtld:L.lex.mtld, hapax:L.lex.hapaxRatio, avgSent:L.lex.avgSentLen, conn1000:L.lex.connPer1000, topStart:L.lex.topStart}, ms:L.ms, errs:L.errs } : null,
      html: r.htmlCode||null, academic: r.academic ? {keys:Object.keys(r.academic).slice(0,12)} : undefined,
      notes:r.notes, facts:{app:f.app, creator:f.creator||null, lastBy:f.lastBy||null, created:f.created||null, modified:f.modified||null, totalTime:f.totalTime??null, canvaId:f.canvaId||null},
      zip:r.zip||null, links:r.links.length, media:r.media.length, metaCount:r.meta.length }); }catch(e){ console.warn(e); }
  try{ if(window.ckArchive) await ckArchive(r); }catch(e){ console.warn('arhīvs', e); }
  return r;
}

const SUPPORTED_EXT = new Set('pptx ppt pptm potx docx doc docm dotx xlsx xls xlsm csv pdf jpg jpeg png heic heif webp gif bmp tif tiff avif txt md rtf html htm odt odp ods key pages json xml svg mp4 mov m4a mp3 wav'.split(' '));
const isJunk = f => { const n=f.name||''; const path=(f._path||f.webkitRelativePath||n); return /^(\.|~\$)/.test(n) || /^(thumbs\.db|desktop\.ini|\.ds_store)$/i.test(n) || /(^|\/)(__MACOSX|\.git|node_modules)\//.test(path); };
const extOf = n => (String(n).match(/\.([^.\/]+)$/)||['',''])[1].toLowerCase();
let loadCancel = false, loading = false;
async function entriesToFiles(items){
  const out=[];
  const walk = async (entry, path) => {
    if(!entry) return;
    if(entry.isFile){ const f = await new Promise((res)=>entry.file(res, ()=>res(null))); if(f){ try{ f._path = path + f.name; }catch(e){} out.push(f); } }
    else if(entry.isDirectory){ const rd=entry.createReader(); let batch;
      do{ batch = await new Promise((res)=>rd.readEntries(res, ()=>res([]))); for(const e of batch) await walk(e, path + entry.name + '/'); } while(batch.length); }
  };
  const entries = [...items].map(it=>it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  for(const e of entries) await walk(e, '');
  return { files: out, hadDir: entries.some(e=>e.isDirectory) };
}
function progress(i, n, name, t0){
  const box=$('#progress'); box.hidden=false;
  const pct = n ? Math.round(i*100/n) : 0;
  $('#pg-fill').style.width = pct+'%'; box.querySelector('.pg-bar').setAttribute('aria-valuenow', pct);
  $('#pg-title').textContent = loadCancel ? 'Aptur…' : `Pārbauda ${pct}%`;
  $('#pg-count').textContent = `${i} no ${n}`;
  const el=(performance.now()-t0)/1000; const eta = i>0 ? el/i*(n-i) : null;
  $('#pg-eta').textContent = eta!=null && n-i>0 ? `· atlicis ~${eta<60?Math.max(1,Math.round(eta))+' s':Math.round(eta/60)+' min'}` : '';
  $('#pg-file').textContent = name ? 'Tagad: '+name : '';
}
async function handleFiles(list, opts={}){
  let files=[...list]; if(!files.length) return;
  if(loading){ $('#status').textContent='Vēl notiek iepriekšējā ielāde — pagaidi vai apturi to.'; return; }
  let skipped=0;
  if(opts.folder){ const before=files.length; files = files.filter(f=>!isJunk(f) && SUPPORTED_EXT.has(extOf(f.name))); skipped = before-files.length;
    files.sort((a,b)=>String(a._path||a.webkitRelativePath||a.name).localeCompare(String(b._path||b.webkitRelativePath||b.name),'lv')); }
  if(!files.length){ $('#status').textContent = skipped ? `Mapē nav atbalstītu failu (izlaisti ${skipped}).` : 'Nav failu.'; return; }
  loading=true; loadCancel=false; const t0=performance.now(); const start=results.length; let done=0, failed=0;
  document.body.classList.add('loading-files');
  progress(0, files.length, files[0].name, t0);
  for(let i=0;i<files.length;i++){
    if(loadCancel) break;
    const f=files[i], rel=f._path||f.webkitRelativePath||'';
    progress(i, files.length, rel||f.name, t0);
    $('#status').innerHTML = `<svg class="logo" viewBox="0 0 64 64"><use href="#ico-cheaker"/></svg> Pārbauda ${i+1}/${files.length}…`;
    try{
      const r = await analyzeFile(f); if(rel && rel!==f.name) r.path = rel; r.idx = results.length; results.push(r); save(r); done++;
    }catch(e){ console.warn(e); failed++; }
    if(i%8===7 || i===files.length-1) await new Promise(r=>setTimeout(r,0));
  }
  progress(done+failed, files.length, '', t0);
  const cancelled = loadCancel; loading=false; loadCancel=false; document.body.classList.remove('loading-files');
  setTimeout(()=>{ $('#progress').hidden=true; }, 1200);
  if(opts.folder) LOG.add('folder-load',{files:files.length, done, failed, skipped, cancelled, ms:Math.round(performance.now()-t0)});
  $('#status').textContent = `${cancelled?'Apturēts':'Gatavs'} — pievienoti ${done}${failed?`, kļūdas ${failed}`:''}${skipped?`, izlaisti ${skipped} neatbalstīti/sistēmas`:''}. Sarakstā ${results.length} ${pl(results.length,'fails','faili')}.`;
  renderAll();
  const firstCard = document.getElementById('card'+start); if(firstCard) document.querySelector('#workspace').scrollIntoView({behavior:'smooth', block:'start'});
}

/* ---------------- Līdzības ---------------- */
function shingles(t){ const w=(t.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]); const s=new Set(); for(let i=0;i+5<=w.length;i++) s.add(w.slice(i,i+5).join(' ')); return s; }
function similarity(){
  const items = results.filter(r=>!r.isLink); if(items.length<2) return '';
  const sh = items.map(r=>shingles(r.text||''));
  const rows=[];
  for(let a=0;a<items.length;a++) for(let b=a+1;b<items.length;b++){
    const A=sh[a],B=sh[b]; let inter=0; for(const x of A) if(B.has(x)) inter++;
    const j = (A.size&&B.size) ? inter/Math.min(A.size,B.size) : 0;
    const same=[]; const fa=items[a].facts||{}, fb=items[b].facts||{};
    if(fa.creator && fa.creator===fb.creator && !/^(user|lietotājs|admin|microsoft office user|professional|)$/i.test(fa.creator.trim())) same.push('autors “'+esc(fa.creator)+'”');
    if(fa.created && fa.created===fb.created && !/^2006-08-16/.test(fa.created)) same.push('izveides laiks '+esc(fa.created));
    if(fa.theme && fa.theme===fb.theme && !/^office theme$|^office$|^motīvs “office”$/i.test(fa.theme)) same.push('dizaina tēma “'+esc(fa.theme)+'”');
    if(fa.canvaId && fa.canvaId===fb.canvaId) same.push('<b class="flag">VIENS UN TAS PATS CANVA DIZAINS '+esc(fa.canvaId)+'</b>');
    if(items[a].hashes.sha256===items[b].hashes.sha256) same.push('<b class="flag">IDENTISKS FAILS</b>');
    if(j>=0.08 || same.length) rows.push({a:items[a],b:items[b],j,same});
  }
  if(!rows.length) return '<p class="hint">Būtisku līdzību nav atrasts.</p>';
  rows.sort((x,y)=>y.j-x.j);
  return '<div class="tablewrap"><table><tr><th>Fails A</th><th>Fails B</th><th>Kopīgs teksts</th><th>Kopīgi metadati</th></tr>'+
    rows.map(x=>`<tr><td>${esc(x.a.name)}</td><td>${esc(x.b.name)}</td><td>${x.j>=0.3?'<b class="flag">':''}${Math.round(x.j*100)}%${x.j>=0.3?'</b>':''}</td><td>${x.same.join('; ')||'—'}</td></tr>`).join('')+'</table></div>'+
    '<p class="hint">“Kopīgs teksts” — cik daļa no īsākā teksta 5 vārdu virknēm sakrīt. Virs ~30% — liela kopīga daļa (kopīgs avots vai norakstīts).</p>';
}

/* ---------------- Attēlošana ---------------- */
let openIdx = null, navQuery = '';
function renderAll(){
  const has = results.length>0;
  ['#btn-json','#btn-print','#btn-clear'].forEach(s=>$(s).disabled=!has);
  document.body.classList.toggle('has-results', has);
  $('#workspace').hidden=!has; $('#empty').hidden=has;
  if(openIdx!=null && !results[openIdx]) openIdx=null;
  const c = l => results.filter(r=>r.level===l).length, seen = results.filter(r=>r.visited).length;
  $('#navstats').innerHTML = `${results.length} ${pl(results.length,'fails','faili')} · <span class="t-h">${c('AUGSTA')}</span> · <span class="t-m">${c('VIDĒJA')}</span> · <span class="t-z">${c('ZEMA')}</span> · skatīti ${seen}`;
  $('#navlist').innerHTML = results.map(r=>`<li class="navi ${r.level}${r.visited?' visited':''}${openIdx===r.idx?' active':''}" data-i="${r.idx}"${!navVisible(r)?' hidden':''} title="${esc(r.path||r.name)}">
      <input type="checkbox" class="nsel" data-i="${r.idx}"${r.sel?' checked':''} aria-label="Atzīmēt ${esc(r.name)}"><span class="dot"></span><span class="nm">${esc(r.name)}</span>${r.style&&r.style.index!=null?`<span class="si" title="Stila indekss">${r.style.index}</span>`:''}<span class="chk">${r.visited?I('check'):''}</span></li>`).join('');
  clsPairs();
  $('#sumtable').innerHTML = '<tr><th class="selc"><input type="checkbox" class="tsel-all" title="Atzīmēt visus redzamos" aria-label="Atzīmēt visus redzamos"></th><th>Fails</th><th>AI pēdas</th><th>Vārdi</th><th>Līdzīgākais šeit</th><th>Arhīvā</th><th>Rakstīšana</th><th>Stils</th><th>Galvenā pazīme</th><th>Autors</th><th>Lietotne</th><th>Rediģ. laiks</th><th></th></tr>' +
    results.map(r=>{ const f=r.facts||{}; const top=r.signals.find(s=>s.lvl!=='info'&&s.lvl!=='ok')||r.signals.find(s=>s.lvl==='ok')||r.signals[0];
      return `<tr data-i="${r.idx}" class="${r.visited?'visited':''}${r.sel?' sel':''}"${!navVisible(r)?' hidden':''}><td class="selc"><input type="checkbox" class="nsel" data-i="${r.idx}"${r.sel?' checked':''} aria-label="Atzīmēt"></td><td>${r.visited?'<span class="chk">'+I('check','xs')+'</span> ':''}${esc(r.name.length>55?r.name.slice(0,52)+'…':r.name)}</td><td><span class="badge ${r.level}">${lbl(r.level)}</span></td>${clsCells(r)}<td>${r.style&&r.style.index!=null?r.style.index:'—'}</td><td>${top?esc(unhtml(top.t)):'—'}</td><td>${esc(f.creator||'')}${f.lastBy&&f.lastBy!==f.creator?' → '+esc(f.lastBy):''}</td><td>${esc(f.app||'')}</td><td>${f.totalTime!=null&&f.totalTime!==undefined?esc(f.totalTime)+' min':''}</td><td><button class="del icon-del" data-i="${r.idx}" title="Dzēst šo failu no saraksta" aria-label="Dzēst">${I('trash')}</button></td></tr>`; }).join('');
  $('#sumcount').textContent = `(${results.length})`;
  const sim = similarity(); $('#similar').hidden = !sim; $('#simbody').innerHTML = sim;
  $('#results').innerHTML = results.map(renderCard).join('');
  syncSel();
}
function navVisible(r){ return (filter==='all'||r.level===filter) && (!navQuery || (r.path||r.name).toLowerCase().includes(navQuery)); }
function applyVisibility(){ results.forEach(r=>{ const v=navVisible(r);
  document.querySelectorAll(`.navi[data-i="${r.idx}"],#sumtable tr[data-i="${r.idx}"],#card${r.idx}`).forEach(el=>el.hidden=!v); }); syncSel(); }
function syncState(){
  document.querySelectorAll('.card').forEach(el=>{ const r=results[+el.dataset.i]; el.classList.toggle('open', r.idx===openIdx); el.classList.toggle('visited', !!r.visited && r.idx!==openIdx); });
  document.querySelectorAll('.navi').forEach(el=>{ const r=results[+el.dataset.i]; el.classList.toggle('active', r.idx===openIdx); el.classList.toggle('visited', !!r.visited); el.querySelector('.chk').innerHTML = r.visited?I('check'):''; });
  document.querySelectorAll('#sumtable tr[data-i]').forEach(el=>el.classList.toggle('visited', !!results[+el.dataset.i].visited));
  const seen = results.filter(r=>r.visited).length; const st=$('#navstats'); if(st) st.innerHTML = st.innerHTML.replace(/skatīti \d+/, 'skatīti '+seen);
}
function openCard(i, opts={}){
  const r = results[i]; if(!r) return;
  if(openIdx!=null && results[openIdx] && openIdx!==i){ results[openIdx].visited=true; saveSoon(results[openIdx]); }
  if(openIdx===i && !opts.keep) openIdx=null; else { openIdx=i; if(!r.visited){ r.visited=true; saveSoon(r); } LOG.add('open-card',{file:r.name, level:r.level}); }
  syncState();
  if(openIdx!=null){ const el=document.getElementById('card'+i); if(el) requestAnimationFrame(()=>el.scrollIntoView({behavior:'smooth', block:'start'})); const nv=document.querySelector(`.navi[data-i="${i}"]`); if(nv) nv.scrollIntoView({block:'nearest'}); }
}
function step(dir){ const vis = results.filter(navVisible).map(r=>r.idx); if(!vis.length) return; const cur = vis.indexOf(openIdx); const nx = vis[cur<0 ? 0 : Math.min(vis.length-1, Math.max(0, cur+dir))]; openCard(nx,{keep:true}); }
let filter='all';


/* ---------------- Ziņa izglītojamajam ---------------- */
const FRIENDLY = [
  [/Teksta stils ļoti raksturīgs AI/i, 'teksta stils ļoti atgādina AI rakstītu tekstu (vienveidīgi teikumi, AI tipiskas frāzes un formatējums)'],
  [/AI izsekošanas|utm_source/i, 'saitē ir “utm_source=chatgpt.com” vai līdzīgs parametrs — tas rodas, kopējot saiti no ChatGPT (vai cita AI) atbildes'],
  [/Markdown/i, 'tekstā ir zvaigznītes vai restītes (**, *, ###) — tas ir AI tērzēšanas formatējums, kas iekopēts tekstā'],
  [/veidnes vieta/i, 'tekstā palikušas neaizpildītas veidnes vietas, piemēram, “[gads]”'],
  [/Lorem ipsum/i, 'tekstā palicis sagataves aizpildteksts (Lorem ipsum)'],
  [/AI paskaidrojums|AI frāze/i, 'tekstā ir teikumi, kas izskatās pēc AI paskaidrojumiem vai norādījumiem, nevis pēc paša autora rakstīta teksta'],
  [/OpenAI|ChatGPT|python-pptx|python-docx|bibliotēk|AI prezentāciju|AI rīks|ģenerēts ar programmu/i, 'faila tehniskie dati (metadati) rāda, ka fails izveidots ar AI rīku vai programmu, nevis PowerPoint/Word'],
  [/Unix|Nav saglabāts|Rediģēšanas laiks 0/i, 'fails nav ticis rediģēts PowerPoint/Word programmā (rediģēšanas laiks 0 minūtes)'],
  [/rediģēšanas sesij|rsid|settings\.xml/i, 'teksts, šķiet, ielīmēts dokumentā vienā reizē'],
  [/attēla metadati|uzvedni|C2PA/i, 'attēlā ir dati, kas norāda uz AI ģenerētu attēlu'],
  [/Krievu UI/i, 'tekstā iekopēts tehnisks programmas teksts (piem., “Маркер списка”), kas liecina par kopēšanu no cita avota'],
  [/share\.google/i, 'avoti norādīti kā saīsinātas Google saites, no kurām nav redzams īstais avots'],
  [/Kirilicas/i, 'dažos vārdos sajaukti latīņu un krievu burti — tas liecina par teksta kopēšanu'],
  [/Atsauces \[/i, 'tekstā ir numurētas atsauces [1], [2], kas raksturīgas AI meklēšanas atbildēm'],
  [/gadskaitlis|1\. gadā/i, 'tekstā ir vieta “1. gadā”, kur, iespējams, kopējot pazudis gadskaitlis'],
  [/paplašinājums neatbilst/i, 'faila nosaukuma paplašinājums neatbilst faila saturam'],
];
const SKIP_MSG = /daļēji AI|domuzīm|GPS|kameru|dažādi lietotāji|Eksportēts|Izdrukāts|PDF no pārlūka|Canva saturu|Google fails|Ārēja saite/i;
const unhtml = h => { const d=document.createElement('div'); d.innerHTML=h; return d.textContent; };
function getSign(){ try{ return localStorage.getItem('cheaker-sign')||''; }catch(e){ return ''; } }
function buildMessage(r){
  const items = new Map();
  for(const s of r.signals){
    if(s.lvl==='info' || s.lvl==='ok' || SKIP_MSG.test(s.t)) continue;
    const fr = (FRIENDLY.find(([re])=>re.test(s.t))||[null, unhtml(s.t).replace(/\s*\(\d+×\)$/,'').toLowerCase()])[1];
    const ev = s.ev||'';
    const where = [...new Set([...ev.matchAll(/\[([^\]]+)\]/g)].map(m=>m[1]).filter(w=>/slaids|lappuse|lpp|saite|dokument|teksts|saturs|lapa/i.test(w)).map(w=>w.replace(/^Saite \((.*)\)$/,'$1')).map(w=>w.charAt(0).toUpperCase()+w.slice(1)))].slice(0,4);
    const mk = (ev.match(/<mark>([\s\S]*?)<\/mark>/)||[])[1];
    const quote = mk ? unhtml(mk).trim().slice(0,110) : '';
    if(!items.has(fr)) items.set(fr,{where:new Set(), quote});
    where.forEach(w=>items.get(fr).where.add(w));
  }
  const oks = r.signals.filter(x=>x.lvl==='ok').map(x=>({t:unhtml(x.t), d:unhtml(x.d)}));
  const qs = qStats(r), discussed = qs.ok+qs.bad>0;
  const f = r.facts||{};
  const L = [];
  L.push('Labdien!','');
  L.push(`Kopsavilkums par Jūsu iesniegto darbu „${r.name}”${r.addedAt?` (pārbaudīts ${fmtDate(r.addedAt).slice(0,10)})`:''}.`);
  L.push('', 'REZULTĀTS: ' + (r.level==='AUGSTA' ? 'darbā atrastas vairākas pazīmes, ka saturs vai fails, iespējams, veidots ar mākslīgā intelekta (AI) rīku vai kopēts.'
                         : r.level==='VIDĒJA' ? 'darbā atrastas dažas pazīmes, kuras nepieciešams precizēt.'
                         : 'būtiskas AI vai kopēšanas pazīmes netika atrastas.'));
  const fd = [f.app?`programma: ${f.app}`:'', f.creator?`autors failā: ${f.creator}`:'', f.lastBy&&f.lastBy!==f.creator?`pēdējais saglabāja: ${f.lastBy}`:'', f.totalTime!=null&&f.totalTime!==undefined?`rediģēšanas laiks: ${f.totalTime} min`:'', r.units.filter(u=>/^Slaids/.test(u.label)).length?`slaidi: ${r.units.filter(u=>/^Slaids/.test(u.label)).length}`:''].filter(Boolean);
  if(fd.length) L.push('', 'FAILA DATI: ' + fd.join(' · ') + '.');
  if(items.size){
    L.push('', `ATRASTĀS PAZĪMES (${items.size}):`);
    let n=0;
    for(const [fr,v] of items){ n++;
      L.push(`${n}. ${fr.charAt(0).toUpperCase()+fr.slice(1)}.`);
      if(v.where.size) L.push(`   Vieta darbā: ${[...v.where].join(', ')}.`);
      if(v.quote) L.push(`   Fragments: „${v.quote}”.`);
    }
    L.push('', 'Šīs pazīmes pašas par sevi nav pierādījums — tās norāda vietas, kuras nepieciešams precizēt sarunā.');
  }
  if(oks.length){ L.push('','PATSTĀVĪGA DARBA PAZĪMES:'); oks.forEach(o=>L.push(`• ${o.t}: ${o.d.replace(/\s*—.*$/,'').replace(/\.$/,'')}.`)); }
  if(discussed){
    L.push('','SARUNAS REZULTĀTS:', `• Jūs atbildējāt uz ${qs.ok} no ${qs.ok+qs.bad} jautājumiem.`);
    const miss=[]; for(const g of qGroupsFor(r)) for(const it of g.items) if(it.st==='bad') miss.push(toJus(it.q.replace(/\s*\((Slaids|Lappuse) \d+\)/,'')));
    if(miss.length){ L.push('Jautājumi, uz kuriem neatbildējāt:'); miss.slice(0,8).forEach(q=>L.push(`• ${q}`)); }
    L.push(qs.bad===0 ? 'Paldies — Jūs labi pārzināt sava darba saturu.' : qs.bad<=qs.ok ? 'Lielākā daļa satura Jums ir skaidra; lūdzu, pārskatiet augstāk minētās vietas.' : 'Sarunā redzams, ka darba saturs Jums nav pietiekami skaidrs. Lūdzu, pilnveidojiet darbu un iesniedziet to atkārtoti.');
  }
  const sel = sumQuestions(r);
  if(sel.length){
    L.push('', `PRECIZĒJOŠIE JAUTĀJUMI — lūdzu, sagatavojiet atbildes${discussed?'':' sarunai'}:`);
    sel.forEach((q,i)=>L.push(`${i+1}. ${toJus(q.replace(/\s*\((Slaids|Lappuse) \d+\)/,''))}`));
  }
  if(items.size && !discussed) L.push('', 'Ja izmantojāt AI rīkus, lūdzu, norādiet to atklāti un paskaidrojiet, kā tieši tos izmantojāt.');
  if(!items.size && !sel.length && !discussed) L.push('', 'Prezentācijas laikā būs daži jautājumi par saturu — lūdzu, sagatavojieties pastāstīt par savu darbu ar saviem vārdiem. Paldies par darbu!');
  L.push('','Ar cieņu,', getSign() || 'Instruktors');
  return L.join('\n');
}
function sumQuestions(r){ const out=[]; for(const g of qGroupsFor(r)) for(const it of g.items) if(it.inSum) out.push(it.q); return out; }
const JUS = [['Paskaidro','Paskaidrojiet'],['Pastāsti','Pastāstiet'],['pastāsti','pastāstiet'],['Izstāsti','Izstāstiet'],['Nosauc','Nosauciet'],['Parādi','Parādiet'],['parādi','parādiet'],['Atver','Atveriet'],['Izvēlies','Izvēlieties'],
  ['veidoji','veidojāt'],['strādāji','strādājāt'],['taisīji','taisījāt'],['izmantoji','izmantojāt'],['pārbaudīji','pārbaudījāt'],['nokopēji','nokopējāt'],['uzrakstīji','uzrakstījāt'],['kopēji','kopējāt'],['saglabāji','saglabājāt'],['sāki','sākāt'],
  ['Tavā','Jūsu'],['tavā','Jūsu'],['tavs','Jūsu'],['tava','Jūsu'],['tavu','Jūsu'],['tev','Jums'],['tu','Jūs']];
function toJus(q){ return q.split(/(„[^”]*”)/).map((part,i)=>{ if(i%2) return part; let t=part; for(const [a,b] of JUS) t=t.replace(new RegExp('(^|[^\\p{L}])'+a+'(?=[^\\p{L}]|$)','gu'),'$1'+b); t=t.replace(/(^|[^\p{L}])(\p{L}{2,}(?:oj|īj|āj|ēj|uj|ij))i(?=[^\p{L}]|$)/gu,'$1$2āt'); return t; }).join(''); }
function msgFor(r){ if(!r.msgEdited) r.msg = buildMessage(r); return r.msg; }

function renderQBox(r){
  const g = qGroupsFor(r), st = qStats(r);
  const groups = g.map((grp,gi)=>`<section class="qgroup q-${grp.id}" data-g="${gi}">
      <header><span class="qtag">${grp.id}</span><b>${esc(grp.title)}</b><span class="cnt">${grp.items.length}</span><button class="q-copy-g" data-g="${gi}" title="Kopēt šī bloka jautājumus">${I('copy')} Kopēt</button></header>
      <p class="qhint">${esc(grp.hint)}</p>
      <ol>${grp.items.map((it,k)=>{ const loc = it.w || (it.q.match(/\(([^()]{3,90})\)/)||[])[1]; const hasLoc = loc && r.units.some(u=>u.label===loc);
        return `<li class="qitem${it.st?' st-'+it.st:''}" data-g="${gi}" data-k="${k}">
          <span class="qtext" contenteditable="true" spellcheck="true">${esc(it.q)}</span>
          ${it.a?`<span class="qans" title="Pareizā atbilde — redzama tikai tev">atbilde: <b>${esc(it.a)}</b></span>`:''}
          <span class="qbtns">${hasLoc?`<button class="q-goto" data-where="${esc(loc)}" title="Atvērt vietu darbā: ${esc(loc)}" aria-label="Atvērt vietu">${I('eye')}</button>`:''}<button class="q-unclear" title="Atzīmēt kā neskaidru jautājumu (žurnālam, rīka uzlabošanai)" aria-label="Neskaidrs">${I('flag')}</button><button class="q-sum${it.inSum?' on':''}" title="${it.inSum?'Izņemt no kopsavilkuma':'Iekļaut kopsavilkumā izglītojamajam'}" aria-label="Kopsavilkumā">${I('send')}</button><button class="q-st ok" data-st="ok" title="Atbildēja pareizi" aria-label="Atbildēja">${I('check')}</button><button class="q-st bad" data-st="bad" title="Neatbildēja / lasīja no ekrāna" aria-label="Neatbildēja">${I('x')}</button><button class="q-del" title="Dzēst jautājumu" aria-label="Dzēst">${I('trash')}</button></span>
        </li>`; }).join('')}</ol>
      <form class="q-add" data-g="${gi}"><input type="text" placeholder="+ Pievienot savu jautājumu un Enter" aria-label="Pievienot jautājumu"></form>
    </section>`).join('');
  return `<details class="qbox"${r.qOpen?' open':''} data-i="${r.idx}" data-okey="qOpen"><summary>${I('chat','sm')} Jautājumi sarunai <span class="cnt">— ${st.n} jautājumi${st.ok+st.bad?` · <span class="okc">${I('check','xs')} ${st.ok}</span> · <span class="badc">${I('x','xs')} ${st.bad}</span>`:''}</span></summary>
    <p class="hint"><b>${I('send','il')}</b> — iekļaut jautājumu kopsavilkumā izglītojamajam (precizējošie jautājumi). <b>${I('check','il')}</b> — atbildēja ar saviem vārdiem, <b>${I('x','il')}</b> — neatbildēja vai lasīja no ekrāna; atzīmes parādās kopsavilkumā kā sarunas rezultāts. Jautājumus var labot (uzspied uz teksta), dzēst un pievienot.</p>
    <div class="qgrid" data-i="${r.idx}">${groups}</div>
    <div class="msg-actions"><button class="primary q-copy-all" data-i="${r.idx}">${I('copy')} Kopēt visus jautājumus</button><button class="q-reset" data-i="${r.idx}">${I('reset')} Atjaunot sākotnējos</button><span class="msg-state">${r.qEdited?'rediģēts':''}</span></div>
    <p class="hint"><b>Kā vērtēt:</b> atbild uzreiz ar saviem vārdiem un zina vairāk par slaidu = patstāvīgs darbs; lasa no ekrāna vai nevar paskaidrot savus teikumus/vārdus = saturs nav paša. Viena nezināšana ≠ krāpšanās (uztraukums) — skaties kopainu.</p>
  </details>`;
}
function renderMsgBox(r){
  const g = qGroupsFor(r), sel=[], rest=[];
  g.forEach((grp,gi)=>grp.items.forEach((it,k)=>(it.inSum?sel:rest).push({gi,k,grp,it})));
  const chips = sel.length ? sel.map(x=>`<li><span class="qtag sm q-${x.grp.id}">${x.grp.id}</span><span class="sq">${esc(x.it.q)}</span><button class="sum-rm" data-g="${x.gi}" data-k="${x.k}" title="Noņemt no kopsavilkuma">${I('x')} Noņemt</button></li>`).join('') : `<li class="muted">Nav izvēlētu jautājumu — pievieno no saraksta vai ar ${I('send','il')} pie jautājuma.</li>`;
  const opts = g.map((grp,gi)=>{ const o=rest.filter(x=>x.gi===gi); return o.length?`<optgroup label="${grp.id}. ${esc(grp.title)}">${o.map(x=>`<option value="${x.gi}:${x.k}">${esc(x.it.q.length>110?x.it.q.slice(0,107)+'…':x.it.q)}</option>`).join('')}</optgroup>`:''; }).join('');
  return `<details class="editbox msgbox"${r.msgOpen?' open':''} data-i="${r.idx}" data-okey="msgOpen"><summary>${I('send','sm')} Kopsavilkums izglītojamajam <span class="cnt">— ${sel.length} precizējoši jautājumi · gatavs nosūtīšanai</span></summary>
    <div class="sumq"><b>Precizējošie jautājumi kopsavilkumā (${sel.length})</b>
      <ol class="sumlist">${chips}</ol>
      ${rest.length?`<div class="sumadd"><select class="sum-sel" aria-label="Izvēlies jautājumu"><option value="">+ Pievienot jautājumu no saraksta…</option>${opts}</select><button class="sum-add">${I('plus')} Pievienot</button><button class="sum-all-b" title="Pievienot visus B bloka jautājumus">${I('plus')} visi par pazīmēm</button><button class="sum-none">${I('x')} Noņemt visus</button></div>`:`<div class="sumadd"><button class="sum-none">${I('x')} Noņemt visus</button></div>`}
    </div>
    ${r.msgEdited?'<p class="hint warn">'+I('alert','il')+' Kopsavilkuma teksts ir rediģēts ar roku — jautājumu izmaiņas tajā neparādās. Spied “Atjaunot sākotnējo”, lai tekstu ģenerētu no jauna.</p>':''}
    <textarea class="edit" data-i="${r.idx}" data-field="msg" rows="20" spellcheck="true">${esc(msgFor(r))}</textarea>
    <div class="msg-actions"><button class="primary copy-edit">${I('copy')} Kopēt kopsavilkumu</button><button class="reset-edit" data-i="${r.idx}" data-field="msg">${I('reset')} Atjaunot sākotnējo</button><span class="msg-state">${r.msgEdited?'rediģēts':''}</span></div></details>`;
}
function refreshMsg(r){ const old=document.querySelector(`#card${r.idx} details.msgbox`); if(old){ const tmp=document.createElement('div'); tmp.innerHTML=renderMsgBox(r); old.replaceWith(tmp.firstElementChild); } }
function refreshQ(r){ const old=document.querySelector(`#card${r.idx} details.qbox`); if(old){ const tmp=document.createElement('div'); tmp.innerHTML=renderQBox(r); old.replaceWith(tmp.firstElementChild); }
  refreshMsg(r); saveSoon(r); }
function editBox(r, field, okey, title, sub, rows, text, copyLabel){
  return `<details class="editbox ${field}box"${r[okey]?' open':''} data-i="${r.idx}" data-okey="${okey}"><summary>${title} <span class="cnt">— ${sub}</span></summary>
    <textarea class="edit" data-i="${r.idx}" data-field="${field}" rows="${rows}" spellcheck="true">${esc(text)}</textarea>
    <div class="msg-actions"><button class="primary copy-edit">${copyLabel}</button><button class="reset-edit" data-i="${r.idx}" data-field="${field}">Atjaunot sākotnējo</button><span class="msg-state">${r[field+'Edited']?'rediģēts':''}</span></div></details>`;
}
function styleHtml(st){
  if(!st) return '';
  if(st.index==null) return `<p class="hint">${esc(st.note||'Stila analīze nav pieejama.')}</p>`;
  const col = st.index>=65?'var(--high)':st.index>=40?'var(--med)':'var(--ok)';
  return `<div class="gauge"><div class="gtrack"><div class="gfill" style="width:${st.index}%;background:${col}"></div></div><b>${st.index}/100</b><span>${st.level==='izteikts'?'izteikts AI raksturīgs stils':st.level==='daļējs'?'daļēji AI raksturīgs stils':'AI stils nav izteikts'} · ${st.words} vārdi</span></div>
    <div class="tablewrap"><table class="ind"><tr><th>Rādītājs</th><th>Vērtība</th><th>Ietekme</th><th>Ko tas nozīmē</th></tr>${st.indicators.map(i=>`<tr><td>${esc(i.label)}</td><td>${esc(i.val)}</td><td><span class="ibar ${i.n<0?'neg':''}"><span style="width:${Math.round(Math.abs(i.n)*100)}%"></span></span></td><td class="muted">${esc(i.note)}</td></tr>`).join('')}</table></div>
    <p class="hint">Stila indekss balstās uz teksta īpašībām, nevis pēdām. Tas palīdz izvēlēties, ko pajautāt, bet <b>nav pierādījums</b> — rūpīgi rakstīts paša teksts var iegūt augstu indeksu, pārrakstīts AI teksts — zemu.</p>`;
}
