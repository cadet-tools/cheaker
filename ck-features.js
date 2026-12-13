/* CHEAKER — papildu sadaļas: attēlu skatītājs, slēptie elementi, avoti, fonti, izcelsme, vēsture, jautājumi, klases skats, OCR, “Ko pārbaudīt”. */
'use strict';
/* Attēla skatītājs: liels attēls + kur tas lietots darbā */
function openMedia(r, mi){
  const m = r.media[mi]; if(!m) return;
  const card = document.getElementById('card'+r.idx), fig = card && card.querySelector(`.mfig[data-mi="${mi}"]`);
  const was = document.getElementById('mview'); closeMedia(); if(was && was.dataset.mi==String(mi)) return; // otrs klikšķis aizver
  const w = m.where || [];
  const o = document.createElement('div'); o.id='mview'; o.dataset.mi = mi; o.innerHTML = `<div class="mv-box"><div class="mv-hd"><b>${esc(m.name)}</b><button type="button" class="mv-x" aria-label="Aizvērt">✕</button></div>${m.url?`<img src="${m.url}" alt="">`:'<p class="hint">Priekšskatījums nav pieejams.</p>'}
    ${picDetailsHtml(r, m)}
    <div class="mv-where">${w.length ? w.map((x,k)=>`<button type="button" class="mgoto" data-mi="${mi}" data-w="${k}">${x.wm?'💧 ':''}Rādīt darbā: ${esc(x.where)}${x.k>=0?` (${x.k+1}. attēls)`:''}</button>`).join('') : '<span class="hint">Vieta darbā nav nosakāma (attēls var būt sagatavē vai neizmantots).</span>'}</div>
    ${m.info&&Object.keys(m.info.fields||{}).length?`<details><summary>Attēla metadati</summary><div class="kv">${Object.entries(m.info.fields).map(([k,v])=>`<div>${esc(k)}</div><div>${esc(v)}</div>`).join('')}</div></details>`:''}</div>`;
  o.addEventListener('click', e=>{
    if(e.target.closest('.mv-x')) return closeMedia();
    const mg = e.target.closest('.mgoto'); if(mg){ const ww=(m.where||[])[+mg.dataset.w]; if(ww){ if(window.ckOfficeGoto) window.ckOfficeGoto(r, ww.where, '', ww, m); else { closeMedia(); openLocation(r, ww.where, ww.near||'', true); } } }
  });
  // turpat zem noklikšķinātā attēla (pilnā rindas platumā)
  if(fig){ fig.after(o); fig.classList.add('on'); o.scrollIntoView({block:'nearest', behavior:'smooth'}); } else document.body.appendChild(o);
  // Word/PowerPoint panelī uzreiz atver vietu dokumentā
  if(window.ckOfficeGoto && w[0]) window.ckOfficeGoto(r, w[0].where, '', w[0], m);
}
function closeMedia(){ document.getElementById('mview')?.remove(); document.querySelectorAll('.mfig.on').forEach(f=>f.classList.remove('on')); }
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeMedia(); });

/* Dizaina salīdzinājums ar standarta PowerPoint (2016–2021/LTSC) un Microsoft 365 */
const PPT_THEMES = /^(Office Theme|Office Theme 2013 - 2022|Office tēma|Facet|Ion|Ion Boardroom|Retrospect|Integral|Wisp|Slice|Organic|Gallery|Berlin|Badge|Celestial|Circuit|Dividend|Droplet|Frame|Headlines|Mesh|Parallax|Quotable|Savon|Basis|Banded|Damask|Depth|Main Event|Vapor Trail|View|Wood Type|Madison|Atlas|Feathered|Crop|Gallery|Mylar|Metropolitan|Tech Computer|Vapor|Dividend|Savon|Wisp)$/i;
const STD_LAYOUTS = /^(Title Slide|Title and Content|Section Header|Two Content|Comparison|Title Only|Blank|Content with Caption|Picture with Caption|Title and Vertical Text|Vertical Title and Text|Panoramic Picture with Caption|Title and Caption|Quote with Caption|Name Card|Titulslaids|Virsraksts un saturs|Sadaļas galvene|Divi satura bloki|Salīdzinājums|Tikai virsraksts|Tukšs|Saturs ar parakstu|Attēls ar parakstu|Virsraksts un vertikāls teksts|Vertikāls virsraksts un teksts|Custom Layout|Pielāgots izkārtojums)$/i;
function designVerdict(d){
  if(!d) return null; const out=[]; let flag=false;
  const fonts = [d.major, d.minor].filter(Boolean).join(' / ');
  if(/aptos/i.test(fonts)) out.push('fonts Aptos — Microsoft 365 (2023+) noklusējums; parastajā PowerPoint 2016–2021 tā nav');
  else if(/calibri/i.test(fonts)) out.push('fonts Calibri — klasiskā PowerPoint (2013–2021) un vecāka 365 noklusējums');
  else if(fonts) { out.push(`fonti ${fonts} — nav PowerPoint noklusējums (izvēlēti pašam vai no citas programmas/sagataves)`); }
  if(d.theme){ if(PPT_THEMES.test(d.theme)) out.push(`tēma “${d.theme}” ir standarta PowerPoint tēma`); else { out.push(`tēma “${d.theme}” nav standarta PowerPoint tēma — sagatave no interneta, Canva, AI rīka vai pielāgota`); flag=true; } }
  const L = d.layouts||[], custom = L.filter(n=>!STD_LAYOUTS.test(n));
  if(L.length){ if(!custom.length) out.push('visi izkārtojumi ir standarta PowerPoint'); else { out.push(`${custom.length} no ${L.length} izkārtojumiem nav standarta (piem., ${custom.slice(0,3).map(n=>'“'+n+'”').join(', ')})`); if(custom.length/L.length>0.5) flag=true; } }
  return out.length ? { t: out.join('; ')+'.', flag } : null;
}
function picDetailsHtml(r, m){
  const P = (r.picInfo||{})[m.path] || [], f = m.info && m.info.fields || {};
  const rows = [];
  const dim = Object.entries(f).find(([k])=>/ImageWidth|PixelXDimension|Image Width|IHDR/i.test(k));
  rows.push(['Fails', `${m.name} · ${fmtSize(m.size)}`]);
  if(dim) rows.push(['Izmērs (px)', String(dim[1])]);
  P.forEach((p,k)=>{
    const pre = P.length>1 ? `#${k+1} ` : '';
    rows.push([pre+'Kur', `Slaids ${p.slide}${p.layout?` · izkārtojums “${p.layout}”`:''}`]);
    if(p.w!=null) rows.push([pre+'Novietojums', `${p.w}×${p.h} cm, no kreisās ${p.x} cm, no augšas ${p.y} cm${p.cropped?' · apgriezts':''}`]);
    if(p.name) rows.push([pre+'Elementa nosaukums', p.name + (/^(Picture|Attēls|Graphic|Grafika|Content Placeholder|Satura vietturis|Picture Placeholder|Attēla vietturis)\s*\d+/i.test(p.name)?' — PowerPoint noklusējuma nosaukums':'')]);
    if(p.alt) rows.push([pre+'Alt teksts', p.alt + (/apraksts ģenerēts automātiski|description automatically generated|automatically generated/i.test(p.alt)?' — PowerPoint (365/2019+) automātiskais apraksts':'')]);
    if(p.svg) rows.push([pre+'Tips', 'SVG ikona/grafika — parasti no PowerPoint “Insert → Icons” (Microsoft 365 / 2019+)']);
    if(p.video) rows.push([pre+'Tips', 'Video']);
  });
  const si = P[0] && (r.slideInfo||{})[P[0].slide];
  if(si) rows.push(['Slaida elementi', [si.text&&`${si.text} teksta lauki`, si.pics&&`${si.pics} attēli`, si.svg&&`${si.svg} ikonas`, si.charts&&`${si.charts} diagrammas`, si.smartart&&`${si.smartart} SmartArt`, si.tables&&`${si.tables} tabulas`, si.video&&`${si.video} video`].filter(Boolean).join(', ') || '—']);
  if(r.design && r.design.verdict) rows.push(['Dizains pret PowerPoint', r.design.verdict.t]);
  return `<div class="kv mv-kv">${rows.map(([k,v])=>`<div>${esc(k)}</div><div>${esc(v)}</div>`).join('')}</div>`;
}

/* Slaida karte: parāda slaidu ar visiem elementiem un SPILGTI iezīmē atrasto (attēlu vai tekstu) */
function slideTarget(r, slide, opts){
  const S = (r.slideShapes||{})[slide] || []; if(!S.length) return { S, t:null };
  if(opts.path){ const t = S.find(s=>s.kind==='pic' && s.path===opts.path); if(t) return { S, t }; }
  const n = s => String(s||'').toLowerCase().replace(/[„”“"«»….,;:!?()\[\]]/g,' ').replace(/\s+/g,' ').trim();
  const q = n(opts.quote); if(!q) return { S, t:null };
  const words = q.split(' ').filter(w=>w.length>2);
  for(const k of [8,5,3,2]){ const part = words.slice(0,k).join(' '); if(!part) continue; const t = S.find(s=>s.kind==='text' && n(s.text).includes(part)); if(t) return { S, t, part }; }
  let best=null, bs=0; S.filter(s=>s.kind==='text').forEach(s=>{ const tx=n(s.text); const sc=words.filter(w=>tx.includes(w)).length; if(sc>bs){ bs=sc; best=s; } });
  return { S, t: bs>=2 ? best : null };
}
function slideMapHtml(r, slide, opts){
  const { S, t } = slideTarget(r, slide, opts), Z = r.slideSize || { w:33.87, h:19.05 };
  const pct = (v, of) => (v/of*100).toFixed(2)+'%';
  const thumb = p => { const m = r.media.find(x=>x.path===p); return m && m.url ? m.url : ''; };
  const box = (s, hit) => `<div class="sm-el ${s.kind}${hit?' hit':''}" style="left:${pct(s.x,Z.w)};top:${pct(s.y,Z.h)};width:${pct(s.w,Z.w)};height:${pct(s.h,Z.h)}" title="${esc(s.name)}">${s.kind==='pic'&&thumb(s.path)?`<img src="${thumb(s.path)}" alt="">`:''}${s.kind==='text'?`<span>${esc(s.text.slice(0,140))}</span>`:''}${hit?'<b class="sm-tag">ŠIS</b>':''}</div>`;
  const notes = /piezīmes/.test(opts.where||'') ? ((r.units.find(u=>u.label.replace(/\s*\(SLĒPTS\)$/,'')==='Slaids '+slide)||{}).notes||'') : '';
  return `<div class="sm-head"><b>Slaids ${slide}</b>${t?` · <span class="sm-name">${esc(t.name||'elements')}</span>`:notes?' · runātāja piezīmes':' · vieta slaidā nav nosakāma'}<button type="button" class="sm-x" aria-label="Aizvērt">✕</button></div>
    <div class="sm-slide" style="aspect-ratio:${Z.w}/${Z.h}">${S.map(s=>box(s, s===t)).join('')}</div>
    ${t&&t.kind==='text'?`<div class="sm-text">${(()=>{ const tx=esc(t.text); const q=String(opts.quote||'').replace(/^…|…$/g,'').trim(); return q && tx.toLowerCase().includes(esc(q).toLowerCase().slice(0,40)) ? tx.replace(new RegExp(esc(q).slice(0,40).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'), m=>`<mark>${m}</mark>`) : tx; })()}</div>`:''}
    ${notes?`<div class="sm-text sm-notes"><b>Piezīmes:</b> ${(()=>{ const tx=esc(notes); const q=String(opts.quote||'').replace(/^…|…$/g,'').trim().slice(0,40); return q? tx.replace(new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'), m=>`<mark>${m}</mark>`) : tx; })()}</div>`:''}`;
}
function showSlideMap(r, slide, opts){
  if(!r || !(r.slideShapes||{})[slide]) return null;
  let el = document.getElementById('slidemap'); if(!el){ el = document.createElement('div'); el.id='slidemap'; el.addEventListener('click', e=>{ if(e.target.closest('.sm-x')) el.remove(); }); }
  el.innerHTML = slideMapHtml(r, slide, opts||{});
  if(OFFICE_MODE){ (document.querySelector('.office-nav')||document.querySelector('.office-bar')).after(el); }
  else { const card=document.getElementById('card'+r.idx), box=card&&card.querySelector('details.contentbox'), unit=box&&[...box.querySelectorAll('.unit')].find(u=>u.dataset.label.replace(/\s*\(SLĒPTS\)$/,'')==='Slaids '+slide); (unit||card||document.body).prepend(el); }
  el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  return slideTarget(r, slide, opts||{}).t;
}
window.ckShowSlideMap = showSlideMap;

/* Slēptie elementi: atsevišķa sadaļa ar “Rādīt” */
const HID_T = { comment:['Komentārs','#3b82f6'], alttext:['Alt teksts','#f59e0b'], tag:['Tags','#f59e0b'], hidden:['Paslēpts','#e5484d'], outside:['Ārpus slaida','#e5484d'], covered:['Nosegts','#e5484d'], tiny:['Ļoti mazs','#f59e0b'], transparent:['Caurspīdīgs','#f59e0b'], samecolor:['Fona krāsā','#e5484d'], hiddenslide:['Slēpts slaids','#f59e0b'], unused:['Neizmantots','#8b95a5'], unusedlayout:['Sagataves atlikums','#8b95a5'], hiddentext:['Slēpts teksts','#e5484d'] };
function hiddenHtml(r){
  const H = r.hidden || []; if(!H.length) return '';
  const th = h => { if(h.kind!=='pic' || !h.path) return ''; const m=(r.media||[]).find(x=>x.path===h.path); return m&&m.url ? `<img src="${m.url}" alt="">` : ''; };
  return `<details class="hidbox" open><summary>${I('eye','sm')} Slēptie elementi <span class="cnt">(${H.length})</span></summary>
    <p class="hint">Saturs, ko prezentācijā vai dokumentā parasti neredz: paslēpts, ārpus slaida, nosegts ar citu formu, fona krāsā, mikroskopisks, sagatavē vai neizmantots. <b>Rādīt</b> atver to uzreiz.</p>
    <div class="hid-list">${H.map((h,k)=>{ const T=HID_T[h.type]||['Slēpts','#e5484d']; return `<div class="hid" data-hi="${k}">
      <div class="hid-th">${th(h) || `<span class="hid-ic">${h.kind==='text'||h.kind==='slide'?'T':'◻'}</span>`}</div>
      <div class="hid-b"><div class="hid-h"><span class="hid-chip" style="background:${T[1]}">${T[0]}</span><b>${esc(h.name)}</b></div>
        <div class="hid-w">${esc(h.why)} · ${esc(h.where)}</div>
        ${h.text?`<div class="hid-tx">“${esc(h.text.slice(0,160))}${h.text.length>160?'…':''}”</div>`:''}${h.link?`<div class="hid-tx">→ ${esc(h.link)}</div>`:''}</div>
      <button type="button" class="hid-go">${I('eye','sm')} Rādīt</button></div>`; }).join('')}</div>
  </details>`;
}
function showHidden(r, k, row){
  const h = (r.hidden||[])[k]; if(!h) return;
  document.querySelectorAll('.hid-open').forEach(x=>x.remove()); document.querySelectorAll('.hid.on').forEach(x=>x.classList.remove('on'));
  const m = h.path ? (r.media||[]).find(x=>x.path===h.path) : null;
  const box = document.createElement('div'); box.className='hid-open';
  box.innerHTML = `${m&&m.url?`<img src="${m.url}" alt="">`:''}${h.text?`<div class="hid-full">${esc(h.text)}</div>`:''}<div class="hid-w">${esc(h.why)} · ${esc(h.where)}${h.cover?` · sedz: “${esc(h.cover)}”`:''}</div>
    <div class="hid-acts">${h.slide?`<button type="button" class="hid-slide">${I('eye','sm')} Atvērt slaidu ${h.slide}</button>`:''}${/pptx/i.test(r.kind||'')&&window.ckMarkedCopy?`<button type="button" class="hid-mark">Iezīmēt PowerPoint</button>`:''}</div>`;
  row.after(box); row.classList.add('on'); box.scrollIntoView({block:'nearest', behavior:'smooth'});
  const go = () => { if(window.ckOfficeGoto) window.ckOfficeGoto(r, 'Slaids '+h.slide, (h.text||'').slice(0,60), { slide:h.slide }, m||undefined); else openLocation(r, h.slide ? 'Slaids '+h.slide : h.where, (h.text||'').slice(0,60), true); };
  box.querySelector('.hid-slide')?.addEventListener('click', go);
  box.querySelector('.hid-mark')?.addEventListener('click', e=>window.ckMarkedCopy(r, e.currentTarget));
  if(h.slide && window.ckOfficeGoto) go(); // panelī uzreiz atver slaidu
}
document.addEventListener('click', e=>{ const b = e.target.closest('.hid-go, .hid-th'); if(!b) return; const row=b.closest('.hid'), card=b.closest('article.card'); if(!row||!card) return; const r = results.find(x=>'card'+x.idx===card.id); if(!r) return; const open = row.nextElementSibling && row.nextElementSibling.classList.contains('hid-open'); if(open){ row.nextElementSibling.remove(); row.classList.remove('on'); return; } showHidden(r, +row.dataset.hi, row); });

/* Avotu sadaļa */
function srcHtml(r){
  const S = r.srcs; if(!S) return '';
  const Q = { good:['#22a06b','uzticams'], ok:['#3b82f6','pieņemams'], mid:['#f59e0b','pārbaudi'], bad:['#e5484d','nederīgs'] };
  const lv = l => l==='atbilst' ? '<span class="src-m ok">atbilst</span>' : l==='daļēji' ? '<span class="src-m mid">daļēji</span>' : '<span class="src-m bad">nav kopīgu vārdu</span>';
  const row = (e,k) => `<div class="src" data-si="${k}"><div class="src-h">${e.n?`<b class="src-n">[${e.n}]</b>`:e.kind==='credit'?'<b class="src-n">foto</b>':'<b class="src-n">saite</b>'}
      <span class="src-t" style="background:${Q[e.type.q][0]}">${esc(e.type.t)}</span>${e.url?`<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(e.type.h||e.url)}</a>`:''}</div>
    <div class="src-x">${esc(e.text.slice(0,220))}</div>
    <div class="src-w">${e.where?`atrodas: ${esc(e.where)}`:''}${e.citedIn&&e.citedIn.length?` · citēts: ${esc(e.citedIn.join(', '))}`:e.n?' · <b class="bad-t">tekstā nav citēts</b>':''}${e.type.d?' · '+esc(e.type.d):''}</div>
    ${(e.match||[]).length?`<div class="src-w">${e.match.slice(0,3).map(m=>`${lv(m.level)}${m.ctx?` <span class="evl" data-where="${esc(m.where)}"><a class="goto">[${esc(m.where)}]</a> ${esc(m.ctx.slice(0,110))}</span>`:''}`).join('<br>')}</div>`:''}
    ${e.issues.length?`<div class="src-i">⚠ ${esc(e.issues.join(' · '))}</div>`:''}
    ${e.url && /wiki(pedia|media)\.org/.test(e.url) ? `<button type="button" class="src-an">Analizēt avotu</button><div class="src-res"></div>`:''}</div>`;
  return `<details class="srcbox" ${S.orphan.length||S.entries.some(e=>e.type.q==='bad')?'open':''}><summary>${I('link','sm')} Avoti un atsauces <span class="cnt">(${S.entries.filter(e=>e.kind==='list').length} sarakstā · ${S.cites.length} atsauces [n] · ${S.entries.filter(e=>e.kind!=='list').length} citas saites)</span></summary>
    ${S.orphan.length?`<p class="src-i">⚠ Atsauces bez avota: ${S.orphan.map(o=>`[${o.n}] (${esc(o.where.join(', '))})`).join(', ')}</p>`:''}
    ${S.uncited.length?`<p class="hint">Sarakstā, bet tekstā nav citēti: ${S.uncited.map(e=>'['+e.n+']').join(', ')}</p>`:''}
    ${S.cites.length && !S.hasList?'<p class="src-i">⚠ Ir atsauces [n], bet nav avotu slaida.</p>':''}
    <div class="src-list">${S.entries.map(row).join('')}</div>
    ${window.REFCHECK && S.entries.some(e=>e.kind==='list') ? '<div class="rc-host" data-rc="srcs"></div>' : ''}
    <p class="hint">Atbilstība ir aptuvena: salīdzina vārdus teikumā pie atsauces ar avota nosaukumu un saiti. Wikipedia un Wikimedia Commons avotiem “Analizēt avotu” nolasa īsto kopsavilkumu, autoru un licenci.</p></details>`;
}
document.addEventListener('click', async e=>{
  const b = e.target.closest('.src-an'); if(!b) return;
  const card=b.closest('article.card'), r=results.find(x=>'card'+x.idx===card.id), k=+b.closest('.src').dataset.si, en=r&&r.srcs.entries[k], out=b.nextElementSibling; if(!en) return;
  b.disabled=true; out.textContent='Nolasa…';
  try{ const w = await wikiCheck(en); out.innerHTML = `${w.thumb?`<img src="${esc(w.thumb)}" alt="">`:''}<b>${esc(w.title||'')}</b>${w.author?`<div>Autors: ${esc(w.author)}</div>`:''}${w.license?`<div>Licence: ${esc(w.license)}</div>`:''}${w.desc?`<div class="hint">${esc(w.desc)}</div>`:''}${(w.checks||[]).map(c=>`<div>${esc(c)}</div>`).join('')}${w.copy?`<div>${w.copy.pct>=10?'<b class="flag">':''}${w.copy.pct}% darba teksta sakrīt ar šo rakstu vārds vārdā${w.copy.pct>=10?'</b>':''} (${w.copy.n} virknes)</div>`:''}`; }
  catch(err){ out.textContent = 'Neizdevās: '+err.message; }
  b.disabled=false;
});

/* Fontu analīze: kurš teksts rakstīts ar kuru fontu (dizaina/AI fonts pret PowerPoint/Word noklusējumu) */
const DEFAULT_FONTS = /^(Calibri|Calibri Light|Aptos|Aptos Display|Aptos Narrow|Arial|Times New Roman|Cambria|Segoe UI)$/i;
function fontAnalysis(r){
  const S = r.slideShapes; if(!S || !Object.keys(S).length) return;
  const D = r.design || {}, res = f => f==='+mj-lt' ? (D.major||'tēmas virsrakstu fonts') : f==='+mn-lt' ? (D.minor||'tēmas teksta fonts') : f;
  const tot = {}, blocks = {};
  Object.entries(S).forEach(([n,arr])=>(arr||[]).forEach(s=>Object.entries(s.fonts||{}).forEach(([f,c])=>{ const F=res(f); tot[F]=(tot[F]||0)+c; (blocks[F]=blocks[F]||[]).push({ slide:+n, name:s.name, text:s.text, chars:c, theme: f.startsWith('+') }); })));
  const all = Object.values(tot).reduce((a,b)=>a+b,0); if(!all) return;
  const list = Object.entries(tot).sort((a,b)=>b[1]-a[1]).map(([f,c])=>({ f, c, p: Math.round(c/all*100), def: DEFAULT_FONTS.test(f), blocks: blocks[f] }));
  r.fonts = { list, all, theme: [D.major, D.minor].filter(Boolean) };
  const main = list[0], defs = list.filter(x=>x.def && x!==main && x.c>=15), designNonDef = list.filter(x=>!x.def && x.c>=15);
  if(designNonDef.length && defs.length){
    const d = defs[0];
    addSig(r,'low',`Jaukti fonti: “${designNonDef[0].f}” un “${d.f}”`, `Prezentācijas dizains veidots ar fontu “${designNonDef[0].f}” (${designNonDef[0].p}% teksta), bet daļa teksta ir ar ${d.f} (${d.p}%) — PowerPoint noklusējuma fontu. Šie teksti, visticamāk, pievienoti vai pārrakstīti vēlāk pašā PowerPoint — salīdzini tos ar pārējo saturu.`, esc(d.blocks.slice(0,8).map(b=>`[Slaids ${b.slide}] ${b.name}: “${(b.text||'').slice(0,60)}”`).join('\n')));
  }
}
function fontHtml(r){
  const F = r.fonts; if(!F || F.list.length<1) return '';
  return `<details class="fontbox"><summary>${I('edit','sm')} Fonti <span class="cnt">(${F.list.map(x=>`${esc(x.f)} ${x.p}%`).join(' · ')})</span></summary>
    <p class="hint">Kurš teksts rakstīts ar kuru fontu. Ja dizains (vai AI rīks) lietojis vienu fontu, bet daļa teksta ir ar PowerPoint noklusējumu (Calibri, Aptos, Arial), tie bieži ir paša vēlāk pievienoti vai labotie teksti.</p>
    ${F.list.map(x=>`<div class="font-row"><div class="font-h"><b style="font-family:'${esc(x.f)}',sans-serif">${esc(x.f)}</b> <span class="hid-chip" style="background:${x.def?'#3b82f6':'#8b5cf6'}">${x.def?'PowerPoint/Office noklusējums':'dizaina / sagataves fonts'}</span> <span class="cnt">${x.p}% · ${x.c} zīmes</span></div>
      <div class="font-bar"><i style="width:${x.p}%;background:${x.def?'#3b82f6':'#8b5cf6'}"></i></div>
      <details><summary class="hint">Teksti ar šo fontu (${x.blocks.length})</summary>${x.blocks.slice(0,40).map(b=>`<div class="font-b"><span class="evl" data-where="Slaids ${b.slide}"><a class="goto">[Slaids ${b.slide}]</a> <mark>${esc((b.text||'').slice(0,40))}</mark>${esc((b.text||'').slice(40,120))}</span></div>`).join('')}</details></div>`).join('')}
  </details>`;
}

/* Kā saturs nonācis prezentācijā: ievietots no faila, ielīmēts (Ctrl+V), kopēts no citas prezentācijas, valodas atzīme */
function originAnalysis(r){
  if(!r.slideShapes || !Object.keys(r.slideShapes).length) return;
  const out = [];
  // attēli
  Object.entries(r.picInfo||{}).forEach(([path, uses])=>{
    const md = (r.media||[]).find(m=>m.path===path), F = md && md.info && md.info.fields || {}, p = uses[0];
    const ext = (path.split('.').pop()||'').toLowerCase(), keys = Object.keys(F).join(' ');
    const camera = /Make|Model|DateTimeOriginal|GPS/i.test(keys), anyMeta = Object.keys(F).length > 3;
    const fname = /\.(jpe?g|png|gif|webp|heic|bmp|tiff?)\b/i.test(p.alt||'') ? p.alt : '';
    let how, why, lvl='info';
    if(fname){ how='Ievietots no faila'; why=`aprakstā palicis faila nosaukums “${fname}”`; }
    else if(camera){ how='Ievietots no faila (oriģināls foto)'; why='saglabāti kameras EXIF dati'; }
    else if(ext==='png' && !anyMeta){ how='Visticamāk ielīmēts (Ctrl+V vai ekrānuzņēmums)'; why='PNG bez metadatiem — tā PowerPoint saglabā starpliktuves attēlus'; lvl='low'; }
    else if(/jpe?g/.test(ext) && !anyMeta){ how='Kopēts no tīmekļa vai saspiests'; why='JPEG bez EXIF datiem'; }
    else { how='Nav nosakāms'; why='metadati daļēji'; }
    if(p.alt && !fname && /^(A |An |Image of|Picture of|Attēls, kurā)/i.test(p.alt)) why += `; alternatīvais teksts ģenerēts automātiski (“${p.alt.slice(0,50)}”)`;
    out.push({ kind:'Attēls', where: uses.map(u=>'Slaids '+u.slide).filter((v,i,a)=>a.indexOf(v)===i).join(', '), name: p.name+' · '+path.split('/').pop(), how, why, lvl, thumb: md && md.url });
  });
  // formas: creationId (PowerPoint 365 to liek katrai jaunai formai) un valoda
  const all = Object.entries(r.slideShapes).flatMap(([n,S])=>(S||[]).map(s=>({...s, slide:+n})));
  const withCid = all.filter(s=>s.cid).length;
  if(withCid && withCid < all.length){
    all.filter(s=>!s.cid && (s.text||'').trim()).slice(0,20).forEach(s=>out.push({ kind:'Forma', where:'Slaids '+s.slide, name:s.name, how:'Ielīmēts / izveidots ar citu rīku', why:'nav PowerPoint 365 izveides ID, kas ir citām formām', lvl:'low', text:s.text }));
  }
  const L = {}; all.forEach(s=>Object.entries(s.langs||{}).forEach(([l,c])=>{ (L[l]=L[l]||{c:0,sh:[]}).c+=c; L[l].sh.push(s); }));
  const lvText = /[āčēģīķļņšūž]/i.test(r.text||'');
  if(lvText) Object.entries(L).filter(([l])=>/^(en|ru|de)-/i.test(l)).forEach(([l,v])=>v.sh.filter(s=>/[āčēģīķļņšūž]/i.test(s.text||'')).slice(0,12).forEach(s=>out.push({ kind:'Teksts', where:'Slaids '+s.slide, name:s.name, how:`Ielīmēts ar avota formatējumu (valoda ${l})`, why:'latviešu teksts atzīmēts kā citas valodas — tā notiek, ielīmējot no ChatGPT, tīmekļa vai angliskas sagataves', lvl:'low', text:s.text })));
  r.origin = out;
  const pasted = out.filter(o=>o.lvl==='low');
  if(pasted.filter(o=>o.kind==='Teksts').length) addSig(r,'low',`Teksts ielīmēts ar citas valodas atzīmi (${pasted.filter(o=>o.kind==='Teksts').length})`, 'Latviešu tekstam ir angļu (vai citas) valodas atzīme. Rakstot pašam PowerPoint, valoda ir latviešu; citas valodas atzīme paliek, ielīmējot no AI tērzēšanas, tīmekļa vai angliskas sagataves.', esc(pasted.filter(o=>o.kind==='Teksts').slice(0,6).map(o=>`[${o.where}] ${o.name}: “${(o.text||'').slice(0,60)}” — ${o.how}`).join('\n')));
}
function originHtml(r){
  const O = r.origin; if(!O || !O.length) return '';
  const cnt = k => O.filter(o=>o.how.startsWith(k)).length;
  return `<details class="fontbox"><summary>${I('list','sm')} Kā saturs ievietots <span class="cnt">(${O.length} elementi · no faila ${cnt('Ievietots')} · ielīmēti ${O.filter(o=>/ielīmēt|Ielīmēt/.test(o.how)).length})</span></summary>
    <p class="hint">Office neglabā tiešu ierakstu “Insert” vai “Copy”, bet pēdas paliek: faila nosaukums aprakstā, kameras dati, PNG bez metadatiem (starpliktuve), valodas atzīme, PowerPoint 365 izveides ID. Tās ir norādes, ne pierādījums.</p>
    ${O.map(o=>`<div class="font-row"><div class="font-h">${o.thumb?`<img src="${o.thumb}" alt="" style="width:44px;height:32px;object-fit:cover;border-radius:4px">`:''}<b>${esc(o.kind)}</b> <span class="hid-chip" style="background:${o.lvl==='low'?'#f59e0b':'#3b82f6'}">${esc(o.how)}</span></div>
      <div class="src-w"><span class="evl" data-where="${esc(o.where.split(',')[0])}"><a class="goto">[${esc(o.where)}]</a> ${o.text?`<mark>${esc(o.text.slice(0,40))}</mark>`:''}</span> ${esc(o.name)}</div><div class="src-w">${esc(o.why)}</div></div>`).join('')}
  </details>`;
}

async function commentScan(r, zip, read){
  // Komentāri un “neredzams” teksts (komentāri, atrisinātie komentāri, alternatīvais teksts, tagi)
  const NS_W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  try{
    r.hidden = r.hidden || []; const HC = r.hidden, txtOf = el => [...el.getElementsByTagNameNS('*','t')].map(x=>x.textContent).join(' ').replace(/\s+/g,' ').trim() || (el.getElementsByTagNameNS('*','text')[0]||{}).textContent || '';
    const slideNoOf = {}; (r.slidePaths||[]).forEach((p,i)=>slideNoOf[p]=i+1);
    const relSlide = async cpath => { // kurš slaids atsaucas uz šo komentāru failu
      for(const [p,n] of Object.entries(slideNoOf)){ const rx = await read(p.replace(/slides\/(slide\d+\.xml)$/,'slides/_rels/$1.rels')); if(rx && rx.includes(cpath.split('/').pop())) return n; } return 0; };
    // PowerPoint: klasiskie un modernie komentāri
    const A = {}; for(const ap of ['ppt/commentAuthors.xml','ppt/authors.xml']){ const ax=await read(ap); if(ax) [...xml(ax).getElementsByTagNameNS('*', ap.includes('commentAuthors')?'cmAuthor':'author')].forEach(e=>A[e.getAttribute('id')]=e.getAttribute('name')); }
    for(const p of Object.keys(zip.files).filter(p=>/^ppt\/comments\/.*\.xml$/.test(p))){
      const x = xml(await read(p)), n = await relSlide(p), hidSl = n && (r.hiddenSlides||[]).includes(n);
      [...x.getElementsByTagNameNS('*','cm')].forEach(c=>{ const tx = txtOf(c); if(!tx) return; const who = A[c.getAttribute('authorId')]||'nezināms';
        const replies = [...c.getElementsByTagNameNS('*','reply')].map(rp=>(A[rp.getAttribute('authorId')]||'?')+': '+txtOf(rp)).join(' | ');
        HC.push({ type:'comment', kind:'text', name:'Komentārs — '+who, why: (c.getAttribute('status')==='resolved'?'atrisināts (paslēpts) komentārs':'komentārs')+(hidSl?' slēptā slaidā':''), text: tx+(replies?' ↳ '+replies:''), slide:n, file:(r.slidePaths||[])[n-1], where: n?'Slaids '+n:'Prezentācija' }); });
    }
    // Word: atrisinātie komentāri
    const cx2 = await read('word/comments.xml'), ce = await read('word/commentsExtended.xml');
    if(cx2){ const done = new Set(); if(ce) [...xml(ce).getElementsByTagNameNS('*','commentEx')].forEach(e=>{ if((e.getAttributeNS('*','done')||e.getAttribute('w15:done'))==='1') done.add(e.getAttributeNS('*','paraId')||e.getAttribute('w15:paraId')); });
      [...xml(cx2).getElementsByTagNameNS(NS_W,'comment')].forEach(c=>{ const tx=txtOf(c); if(!tx) return; const pid=[...c.getElementsByTagNameNS(NS_W,'p')].map(p=>p.getAttributeNS('*','paraId')||p.getAttribute('w14:paraId')).pop();
        HC.push({ type:'comment', kind:'text', name:'Komentārs — '+(c.getAttributeNS(NS_W,'author')||c.getAttribute('w:author')||'?'), why: done.has(pid)?'atrisināts (paslēpts) komentārs':'komentārs', text:tx, where:'Dokuments' }); }); }
    // Alternatīvais teksts un nosaukumi (neredzami uz slaida / lapas)
    for(const p of Object.keys(zip.files).filter(p=>/^(ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml|word\/document\.xml)$/.test(p))){
      const x = xml(await read(p)), n = slideNoOf[p]||0;
      [...x.getElementsByTagNameNS('*','cNvPr'), ...x.getElementsByTagNameNS('*','docPr')].forEach(e=>{ const d=(e.getAttribute('descr')||'').trim(), ti=(e.getAttribute('title')||'').trim(); const v=[d,ti].filter(Boolean).join(' · ');
        if(v.length<4 || /\.(jpe?g|png|gif|svg|emf|wmf)$/i.test(v) || /^(A |An |Attēls, kurā|Picture \d|Image \d)/i.test(v)) return;
        const nW = v.split(/\s+/).length, host = (e.parentNode && e.parentNode.parentNode && e.parentNode.parentNode.localName) || '', isPic = /^(pic|graphicFrame|inline|anchor)$/.test(host) || e.localName==='docPr';
        // attēliem alt teksts ir laba prakse un Office ikonām tas ir automātisks — aizdomīgs tikai garš teksts vai alt teksts teksta formām
        if(/with solid fill|outline|^[A-Z][A-Za-z]+(Chart|Graph)\w*$|^Graphic \d|^Icon/i.test(v) || (isPic ? nW < 25 : nW < 5)) return;
        HC.push({ type:'alttext', kind:'text', name:e.getAttribute('name')||'Elements', why:'teksts paslēpts alternatīvajā tekstā (Alt Text)', text:v, slide:n, file:p, where: n?'Slaids '+n:p.startsWith('word')?'Dokuments':'Sagatave' }); });
    }
    // Tagi (p:tags) un custXml — vieta, kur rīki un cilvēki glabā neredzamu tekstu
    for(const p of Object.keys(zip.files).filter(p=>/^ppt\/tags\/.*\.xml$/.test(p))){ const x=xml(await read(p)); [...x.getElementsByTagNameNS('*','tag')].forEach(g=>{ const v=g.getAttribute('val')||''; if(/[a-zāčēģīķļņšūž]{3,}\s+[a-zāčēģīķļņšūž]{3,}/i.test(v)) HC.push({ type:'tag', kind:'text', name:'Tags '+g.getAttribute('name'), why:'neredzams teksts tagā', text:v.slice(0,300), where:'Prezentācija' }); }); }
    const cm = HC.filter(h=>h.type==='comment'), at = HC.filter(h=>h.type==='alttext'||h.type==='tag');
    if(cm.length) addSig(r, cm.some(c=>/ChatGPT|Copilot|Gemini|Claude|AI\b/i.test(c.name+c.text))?'high':'info', `Komentāri failā (${cm.length})`, 'Komentāri nav redzami slaidā vai drukā, bet saglabājas failā — tajos var būt sarakste, uzdevums vai AI atbildes.', esc(cm.slice(0,6).map(c=>`[${c.where}] ${c.name}: ${c.text.slice(0,90)}`).join('\n')));
    if(at.length) addSig(r,'low',`Teksts paslēpts alternatīvajā tekstā vai tagos (${at.length})`, 'Alt teksts un tagi slaidā nav redzami. Garš saturīgs teksts tur parasti ir no AI rīka vai apzināti paslēpts.', esc(at.slice(0,6).map(c=>`[${c.where}] ${c.name}: ${c.text.slice(0,90)}`).join('\n')));
  }catch(e){ console.warn('komentāri', e); }
}

/* Avotu esamības pārbaude: pogu ieliek, kad sadaļa tiek atvērta */
document.addEventListener('toggle', ev => {
  const d = ev.target; if (!d.open || !window.REFCHECK) return;
  d.querySelectorAll('.rc-host:not([data-ok])').forEach(h => {
    const card = h.closest('article.card'), r = card && results.find(x => 'card' + x.idx === card.id); if (!r) return;
    const refs = h.dataset.rc === 'acad' ? (r.acad && r.acad.refList || []).map(x => ({ t: x.t })) : (r.srcs && r.srcs.entries || []).filter(e => e.kind === 'list').map(e => ({ t: e.text }));
    if (!refs.length) return; h.dataset.ok = 1;
    REFCHECK.mount(h, refs, { btnClass: 'rc-btn' });
  });
}, true);

/* Word rakstīšanas vēsture: Word katrai rediģēšanas sesijai (saglabāšanas reizei) piešķir kodu (rsid) un
   ieraksta to pie teksta, kas tajā sesijā rakstīts. settings.xml glabā sesiju sarakstu hronoloģiskā secībā. */
async function writingHistory(r, zip, read){
  const st = await read('word/settings.xml'), doc = await read('word/document.xml'); if(!doc) return;
  const order = st ? [...st.matchAll(/<w:rsid w:val="([0-9A-Fa-f]+)"/g)].map(m=>m[1].toUpperCase()) : [];
  const idx = new Map(order.map((k,i)=>[k,i])), chars = new Map(), sample = new Map();
  for(const pm of doc.matchAll(/<w:p\b([^>]*)>([\s\S]*?)<\/w:p>/g)){
    const pd = (pm[1].match(/w:rsidRDefault="([0-9A-Fa-f]+)"/) || pm[1].match(/w:rsidR="([0-9A-Fa-f]+)"/) || [])[1];
    for(const rm of pm[2].matchAll(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g)){
      const tx = [...rm[2].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(x=>x[1]).join(''); if(!tx.trim()) continue;
      const k = ((rm[1].match(/w:rsidR="([0-9A-Fa-f]+)"/)||[])[1] || pd || '-').toUpperCase();
      chars.set(k, (chars.get(k)||0) + tx.length); if(!sample.has(k) || sample.get(k).length < 80) sample.set(k, ((sample.get(k)||'') + ' ' + tx).trim().slice(0,120));
    }
  }
  const tot = [...chars.values()].reduce((a,b)=>a+b,0);
  if(!order.length || tot < 2000){ r.hist = { none: true }; return; }
  const sorted = [...chars.entries()].filter(([k])=>k!=='-').sort((a,b)=>b[1]-a[1]);
  let acc=0, n80=0; for(const [,v] of sorted){ acc+=v; n80++; if(acc>=0.8*tot) break; }
  const top = sorted[0] || ['-',0], topShare = top[1]/tot;
  // histogramma pa sesijām hronoloģiski (līdz 60 stabiņiem)
  const B = Math.min(60, order.length), bins = new Array(B).fill(0);
  for(const [k,v] of chars){ const i = idx.get(k); if(i==null) continue; bins[Math.min(B-1, Math.floor(i/order.length*B))] += v; }
  r.hist = { sessions: order.length, withText: sorted.length, n80, topShare, topPos: idx.has(top[0]) ? idx.get(top[0])+1 : null, topSample: sample.get(top[0])||'', bins, tot };
  if(topShare >= 0.6 && order.length >= 3)
    addSig(r,'info',`${Math.round(topShare*100)}% teksta ievietoti vienā rediģēšanas sesijā`, `Word glabā, kurā rediģēšanas reizē katrs teksta gabals ierakstīts. Lielākā daļa šī darba teksta parādījās vienā sesijā (${r.hist.topPos}. no ${order.length}). Tā izskatās darbs, kas ielīmēts no cita faila vai rīka — piemēram, pārnests uz augstskolas veidni, rakstīts Google Docs vai ģenerēts. Tas pats par sevi nav pārkāpums — pajautā, kur darbs rakstīts.`, esc(r.hist.topSample));
}
function histHtml(r){
  const H = r.hist; if(!H) return '';
  if(H.none) return `<details class="fontbox"><summary>${I('chart','sm')} Rakstīšanas vēsture <span class="cnt">(nav pieejama)</span></summary><p class="hint">Failā nav Word rediģēšanas sesiju datu — tas veidots vai pēdējo reizi saglabāts citā programmā (Google Docs, LibreOffice, tiešsaistes rīks) vai teksta ir pārāk maz.</p></details>`;
  const mx = Math.max(...H.bins, 1);
  const tone = H.topShare >= 0.6 ? 'ielīmēts vienā piegājienā' : H.n80 <= 3 ? 'rakstīts dažās reizēs' : 'rakstīts pakāpeniski';
  return `<details class="fontbox"${H.topShare>=0.6?' open':''}><summary>${I('chart','sm')} Rakstīšanas vēsture <span class="cnt">(${H.sessions} rediģēšanas sesijas · ${tone})</span></summary>
    <div class="hist-bars" title="Teksta daudzums pa rediģēšanas sesijām — no pirmās (pa kreisi) līdz pēdējai">${H.bins.map(v=>`<i style="height:${Math.max(v?6:0, Math.round(v/mx*100))}%"></i>`).join('')}</div>
    <div class="hist-ax"><span>pirmā sesija</span><span>pēdējā</span></div>
    <div class="src-w">Teksts atrodams ${H.withText} sesijās · 80% teksta ierakstīti ${H.n80} sesijās · lielākā sesija: ${Math.round(H.topShare*100)}% teksta (${H.topPos}. no ${H.sessions})</div>
    <p class="hint">Word katrai rediģēšanas reizei piešķir kodu un atzīmē, kurā reizē katrs teksta gabals ierakstīts. Pakāpeniski rakstītam darbam teksts izkliedēts pa daudzām sesijām. Vienā sesijā ielīmētam darbam ir viens augsts stabiņš. To rada arī pārnešana uz jaunu veidni vai rakstīšana Google Docs — tāpēc tā ir norāde, ne pierādījums.</p>
  </details>`;
}

/* Jautājumi aizstāvēšanai */
function defList(r){
  if(r._dq) return r._dq;
  if(!window.DEFENSE || !(r.units||[]).length || (r.text||'').length < 800) return null;
  const ex = [];
  const o = r.acad && r.acad.orphan && r.acad.orphan[0];
  if(o) ex.push({ q:`Atsaucei ${o.fam||o.t||''}${o.year?' ('+o.year+')':''} nav avota sarakstā. No kurienes ņēmi šo informāciju?`, where:'', quote:'', aim:'Vai avots eksistē un ir lasīts.' });
  if(r.srcs && r.srcs.orphan && r.srcs.orphan[0]) ex.push({ q:`Slaidā ir atsauce [${r.srcs.orphan[0].n}], bet avotu sarakstā tādas nav. Kāds ir šis avots?`, where:r.srcs.orphan[0].where[0]||'', quote:'', aim:'Vai avots eksistē.' });
  if(r.hist && r.hist.topShare >= 0.6) ex.push({ q:'Kur un kādā programmā rakstīji darbu? Vai vari parādīt melnrakstus vai iepriekšējās versijas?', where:'', quote:'', aim:'Darba tapšanas process — gandrīz viss teksts failā parādījās vienā reizē.' });
  if((r.signals||[]).some(s=>s.lvl==='high')) ex.push({ q:'Vai un kā izmantoji AI rīkus? Parādi daļu, ko noteikti rakstīji pats, un pastāsti, kā tā tapa.', where:'', quote:'', aim:'Atklāta saruna par AI lietošanu.' });
  r._dq = DEFENSE.questions(r.units, r.acad, { kind: /PowerPoint|pptx/i.test(r.kind||r.name) ? 'pptx' : 'doc', extra: ex, max: 10 });
  return r._dq;
}
function defHtml(r){
  const L = defList(r); if(!L || !L.length) return '';
  const ai = window.__ckAI && __ckAI.ready();
  return `<details class="fontbox defbox"><summary>${I('chat','sm')} Jautājumi aizstāvēšanai <span class="cnt">(${L.length})</span></summary>
    <p class="hint">Jautājumi no paša darba — mērķis, metodes, dati, avoti, secinājumi. Ja autors uz tiem atbild brīvi, darbu, visticamāk, rakstījis pats.</p>
    ${DEFENSE.html(L)}
    <div class="ai-acts"><button type="button" class="rc-btn df-copy">Kopēt jautājumus</button>${ai?'<button type="button" class="rc-btn df-ai">Ģenerēt padziļinātus jautājumus ar AI</button>':''}</div>
    <div class="df-out">${r._dqAI?`<div class="ai-md">${__ckAI.md(r._dqAI)}</div>`:''}</div>
  </details>`;
}
document.addEventListener('click', async e=>{
  const b = e.target.closest('.df-copy, .df-ai'); if(!b) return;
  const card=b.closest('article.card'), r=card&&results.find(x=>'card'+x.idx===card.id); if(!r) return;
  if(b.classList.contains('df-copy')){ const t=DEFENSE.asText(defList(r)||[])+(r._dqAI?'\n\n'+r._dqAI:''); try{ await navigator.clipboard.writeText(t); b.textContent='Nokopēts'; setTimeout(()=>b.textContent='Kopēt jautājumus',1500); }catch(x){} return; }
  const out=b.closest('.defbox').querySelector('.df-out'); b.disabled=true; out.innerHTML='<p class="muted">AI gatavo jautājumus…</p>';
  try{
    r._dqAI = await __ckAI.ask('Tu esi pieredzējis komisijas loceklis akadēmisko darbu aizstāvēšanā Latvijā. Atbildi latviski, īsi un konkrēti.',
      'Sagatavo 8 jautājumus šī darba aizstāvēšanai, kas pārbauda, vai autors darbu rakstījis pats un saprot to. Katram: **jautājums**, vieta darbā (nodaļa/slaids un īss citāts) un ko sagaidīt labā atbildē (1 teikums). Prioritāte: paša iegūtie dati un metodes, konkrēti skaitļi, avotu izvēle, secinājumu pamatojums, pretrunas darbā.\n\n' + __ckAI.contextFor(r));
    out.innerHTML=`<div class="ai-md">${__ckAI.md(r._dqAI)}</div><p class="small muted">AI var kļūdīties — pārbaudi norādītās vietas.</p>`;
  }catch(x){ out.innerHTML=`<p class="ai-err">${esc(x.message||'Neizdevās')}</p>`; }
  b.disabled=false;
});

/* Klases skats: papildu kolonnas — vārdi, līdzīgākais ielādētais darbs, arhīva sakritība, rakstīšanas veids */
let _clsKey = '', _clsMax = new Map();
function clsPairs(){
  const items = results.filter(r=>!r.isLink), key = items.map(r=>r.idx+':'+(r.text||'').length).join(',');
  if(key===_clsKey) return; _clsKey = key; _clsMax = new Map();
  if(items.length<2) return;
  const sh = items.map(r=>shingles(r.text||''));
  for(let a=0;a<items.length;a++) for(let b=a+1;b<items.length;b++){
    const A=sh[a],B=sh[b]; if(!A.size||!B.size) continue; let n=0; for(const x of A) if(B.has(x)) n++;
    const pa=n/A.size, pb=n/B.size;
    if(!_clsMax.has(items[a].idx) || _clsMax.get(items[a].idx).p<pa) _clsMax.set(items[a].idx,{p:pa,name:items[b].name,i:items[b].idx});
    if(!_clsMax.has(items[b].idx) || _clsMax.get(items[b].idx).p<pb) _clsMax.set(items[b].idx,{p:pb,name:items[a].name,i:items[a].idx});
  }
}
function clsInfo(r){
  const w = (r.text||'').split(/\s+/).filter(Boolean).length, m = _clsMax.get(r.idx), am = r.arch && r.arch.matches && r.arch.matches[0], H = r.hist;
  return { w, sim: m && m.p>=0.05 ? m : null, arch: am && am.pct>=5 ? am : null,
    hist: !H ? '' : H.none ? 'nav datu' : H.topShare>=0.6 ? 'vienā piegājienā' : H.n80<=3 ? 'dažās reizēs' : 'pakāpeniski' };
}
function clsCells(r){
  const c = clsInfo(r), hi = p => p>=0.3 ? ' class="flag"' : '';
  return `<td>${c.w? c.w.toLocaleString('lv-LV') : '—'}</td>
    <td>${c.sim?`<b${hi(c.sim.p)}>${Math.round(c.sim.p*100)}%</b> <span class="muted">${esc(c.sim.name.length>28?c.sim.name.slice(0,26)+'…':c.sim.name)}</span>`:'—'}</td>
    <td>${c.arch?`<b${hi(c.arch.pct/100)}>${c.arch.pct}%</b> <span class="muted">${esc(c.arch.name.length>24?c.arch.name.slice(0,22)+'…':c.arch.name)}</span>`:'—'}</td>
    <td>${c.hist?`<span${c.hist==='vienā piegājienā'?' class="flag"':''}>${c.hist}</span>`:'—'}</td>`;
}
document.addEventListener('click', e=>{
  if(!e.target.closest('#clsCsv')) return;
  clsPairs();
  const q = v => '"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const rows = [['Fails','AI pēdas','Vārdi','Līdzīgākais ielādētais darbs','Sakritība %','Arhīva sakritība','Arhīvā %','Rakstīšana','Galvenā pazīme','Autors','Pēdējais labotājs','Lietotne','Rediģēšanas laiks (min)']];
  results.filter(navVisible).forEach(r=>{ const c=clsInfo(r), f=r.facts||{}, top=r.signals.find(s=>s.lvl!=='info'&&s.lvl!=='ok');
    rows.push([r.name, lbl(r.level), c.w, c.sim?c.sim.name:'', c.sim?Math.round(c.sim.p*100):'', c.arch?c.arch.name:'', c.arch?c.arch.pct:'', c.hist, top?unhtml(top.t):'', f.creator||'', f.lastBy||'', f.app||'', f.totalTime??'']); });
  const blob = new Blob(['﻿'+rows.map(r=>r.map(q).join(';')).join('\r\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'cheaker-klase-'+new Date().toISOString().slice(0,10)+'.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
});

/* OCR skenētiem PDF (Tesseract.js, latviešu + angļu; viss notiek pārlūkā, faili lib/ocr) */
const OCR_TEXT = new Map(), OCR_MAX = 60;
let ocrLib = null;
function loadOcr(){ if(ocrLib) return ocrLib; ocrLib = new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='lib/ocr/tesseract.min.js?v=5'; s.onload=()=>res(window.Tesseract); s.onerror=()=>{ ocrLib=null; rej(new Error('OCR bibliotēka neielādējās')); }; document.head.appendChild(s); }); return ocrLib; }
async function ocrPdf(file, onStep){
  const T = await loadOcr(), lib = await loadPdfJs();
  const base = new URL('lib/ocr/', location.href).href;
  const worker = await T.createWorker('lav+eng', 1, { workerPath: base+'worker.min.js', corePath: base+'core', langPath: base+'lang', gzip: true, workerBlobURL: false });
  try{
    const pdf = await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise, n = Math.min(pdf.numPages, OCR_MAX), units = [];
    for(let p=1;p<=n;p++){
      onStep && onStep(p, n);
      const pg = await pdf.getPage(p), vp = pg.getViewport({scale:2}), c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height; await pg.render({canvasContext:c.getContext('2d'), viewport:vp}).promise;
      const { data } = await worker.recognize(c);
      units.push({ label:'Lappuse '+p, text:(data.text||'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n') });
      c.width = c.height = 0;
    }
    return units;
  } finally { try{ await worker.terminate(); }catch(e){} }
}
document.addEventListener('click', async e=>{
  const b = e.target.closest('.ocr-run'); if(!b) return;
  const card=b.closest('article.card'), r=card&&results.find(x=>'card'+x.idx===card.id), file=r&&FILES.get(r.id);
  const st = b.parentNode.querySelector('.ocr-st');
  if(!file){ st.textContent='Oriģinālais fails vairs nav atmiņā — ielādē to vēlreiz.'; return; }
  b.disabled = true; b.textContent = 'Atpazīst…';
  try{
    const units = await ocrPdf(file, (p,n)=>{ st.textContent = `Lappuse ${p} no ${n}… (pirmā reize ielādē valodas datus ~4 MB)`; });
    OCR_TEXT.set(r.name+'|'+r.size, units);
    const nr = await analyzeFile(file); nr.idx = r.idx; if(r.path) nr.path = r.path;
    try{ freeUrls(r); }catch(x){} FILES.delete(r.id); results[r.idx] = nr; save(nr); try{ LOG.add('ocr',{file:r.name, pages:units.length}); }catch(x){}
    renderAll(); try{ openCard(nr.idx,{keep:true}); }catch(x){}
  }catch(x){ console.warn(x); b.disabled=false; b.textContent='Atpazīt tekstu (OCR)'; st.textContent = 'Neizdevās: '+(x.message||x); }
});

/* “Ko pārbaudīt šim darbam” — svarīgākie atradumi kartītes augšā (sadaļas zemāk paliek nemainītas) */
function todoList(r){
  if(r.isLink) return [];
  const out = [], firstSent = d => { const s = unhtml(d||'').split(/(?<=[.!?])\s/)[0]; return s.length>140 ? s.slice(0,138)+'…' : s; };
  const am = r.arch && r.arch.matches && r.arch.matches[0];
  if(am && (am.same || am.pct>=30)) out.push({ lvl:'high', t: am.same ? `Identisks fails jau pārbaudīts: ${am.name}` : `${am.pct}% teksta sakrīt ar agrāk pārbaudītu darbu`, d:`${am.name} (${am.date}${am.group?', '+am.group:''})`, sec:/Salīdzinājums ar arhīvu/ });
  try{ clsPairs(); const m = _clsMax.get(r.idx); if(m && m.p>=0.3) out.push({ lvl:'high', t:`${Math.round(m.p*100)}% teksta sakrīt ar ielādēto darbu`, d:m.name, panel:'#similar' }); }catch(e){}
  const rank = {high:0, med:1, low:2};
  (r.signals||[]).filter(s=>rank[s.lvl]!=null).sort((a,b)=>rank[a.lvl]-rank[b.lvl]).forEach(s=>out.push({ lvl:s.lvl, t:unhtml(s.t), d:firstSent(s.d), sk:unhtml(s.t).slice(0,80) }));
  const hidN = (r.hidden||[]).filter(h=>!/comment|alttext|tag|unused/.test(h.type)).length;
  if(hidN && !(r.signals||[]).some(s=>/Paslēpti|Nosegts|slēpt/i.test(s.t))) out.push({ lvl:'med', t:`${hidN} slēpti vai nosegti elementi`, d:'Elementi, ko slaidā vai lapā neredz.', sec:/Slēptie elementi/ });
  const cm = (r.hidden||[]).filter(h=>h.type==='comment').length;
  if(cm && !(r.signals||[]).some(s=>/Komentāri failā/.test(s.t))) out.push({ lvl:'low', t:`${cm} komentāri failā`, d:'Komentāri nav redzami slaidā vai drukā.', sec:/Slēptie elementi/ });
  if(r.hist && r.hist.topShare>=0.6 && !out.some(x=>/vienā rediģēšanas/.test(x.t))) out.push({ lvl:'info', t:'Gandrīz viss teksts ielīmēts vienā reizē', d:'Pajautā, kur darbs rakstīts.', sec:/Rakstīšanas vēsture/ });
  const seen = new Set(), list = out.filter(x=>{ const k=x.t.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0,5);
  if(list.length<5 && (r._dq || (r.units||[]).length) && /Word|PDF|PowerPoint|docx|pptx|pdf/i.test((r.kind||'')+r.name)) list.push({ lvl:'tip', t:'Uzdod jautājumus par darbu', d:'Ja autors atbild brīvi, darbu, visticamāk, rakstījis pats.', sec:/Jautājumi aizstāvēšanai/ });
  return list;
}
function todoHtml(r){
  const L = todoList(r); if(!L.length) return '';
  const LV2 = {high:'augsta', med:'vidēja', low:'zema', info:'info', tip:'ieteikums'};
  const real = L.filter(x=>x.lvl!=='tip').length;
  return `<div class="todo"><div class="todo-h">${I('list','sm')} Ko pārbaudīt šim darbam${real?'':' <span class="cnt">— būtisku atradumu nav</span>'}</div>
    <ol>${L.map(x=>`<li><span class="lvl ${x.lvl==='tip'?'ok':x.lvl}">${LV2[x.lvl]}</span><div><b>${esc(x.t)}</b>${x.d?`<div class="todo-d">${esc(x.d)}</div>`:''}</div><button type="button" class="todo-go" ${x.sk?`data-sk="${esc(x.sk)}"`:x.panel?`data-panel="${x.panel}"`:`data-sec="${esc(x.sec.source)}"`}>Skatīt</button></li>`).join('')}</ol></div>`;
}
function ckScrollTo(el){
  const off = (typeof window.ckStickBottom==='function' ? window.ckStickBottom() : (document.querySelector('.top')||{}).offsetHeight||0) + 8;
  window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - off), behavior:'smooth' });
  el.classList.add('flash'); setTimeout(()=>el.classList.remove('flash'), 1800);
}
document.addEventListener('click', e=>{
  const b = e.target.closest('.todo-go'); if(!b) return;
  if(b.dataset.panel){ const p=document.querySelector(b.dataset.panel); if(p){ p.hidden=false; p.open=true; ckScrollTo(p); } return; }
  const card = b.closest('article.card'); if(!card) return; let el = null;
  if(b.dataset.sk) el = [...card.querySelectorAll('.sig')].find(s=>s.dataset.sk===b.dataset.sk);
  else { const re = new RegExp(b.dataset.sec); const s = [...card.querySelectorAll('details > summary')].find(x=>re.test(x.textContent)); el = s && s.parentElement; }
  if(!el) return;
  let d = el.closest('details'); while(d){ d.open = true; d = d.parentElement && d.parentElement.closest('details'); }
  if(el.tagName==='DETAILS') el.open = true;
  ckScrollTo(el);
});

