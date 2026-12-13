/* CHEAKER — darba skatītājs ar iezīmētām vietām (PPTX, PDF, DOCX, HTML, attēli, teksts, Excel).
   Izmanto globālos: results, FILES, I, esc, unhtml, qGroupsFor, loadPdfJs, LOG, JSZip, XLSX. */
'use strict';

const VIEW = { r:null, marks:[], frame:null, objUrls:[] };
const MARK_TYPES = {
  ai:   {label:'AI / rīka pēda', cls:'vm-ai'},
  style:{label:'Stils / frāze', cls:'vm-style'},
  logic:{label:'Loģika / konsekvence', cls:'vm-logic'},
  spell:{label:'Pareizrakstība', cls:'vm-spell'},
  q:    {label:'Jautājums sarunai', cls:'vm-q'},
};

/* ---------- iezīmējamās vietas no analīzes ---------- */
function collectMarks(r){
  const out=[]; const add=(type,where,text,label)=>{ text=(text||'').replace(/[„”“"]/g,'').replace(/\s*…\s*$/,'').trim(); if(text.length<2) return; if(out.some(m=>m.text===text&&m.where===where)) return; out.push({type,where:where||'',text:text.slice(0,160),label}); };
  for(const s of r.signals){
    if(!s.ev || s.lvl==='ok' || s.lvl==='info' && !/Pretrunīg|Atšķirīg|skaitļi|Atkārtoti|Kategoriski/.test(s.t)) continue;
    const d=document.createElement('div'); d.innerHTML=s.ev;
    const t = unhtml(s.t); const type = /Pretrunīg|Atšķirīg|skaitļi|Atkārtoti|Kategoriski|citā valodā/.test(t)?'logic' : /stil|frāz|domuzīm|Kirilic|1\. gadā/.test(t)?'style' : 'ai';
    d.querySelectorAll('.evl').forEach(l=>{ const mk=l.querySelector('mark'); if(mk) add(type, l.dataset.where, mk.textContent, t); });
  }
  if(r.lab && r.lab.spell) r.lab.spell.list.slice(0,40).forEach(e=>add('spell', e.where, e.w, `Pareizrakstība: ${e.w}${e.sug&&e.sug[0]?' → '+e.sug[0]:''}`));
  if(!r.isLink) for(const g of qGroupsFor(r)) for(const it of g.items){ const q = it.qt || (it.q.match(/„([^”]{12,})”/)||[])[1]; if(q){ const loc = it.w || (it.q.match(/\(([^()]{3,90})\)/)||[])[1]; add('q', loc, q.split(/\s+/).slice(0,12).join(' '), `${g.id}: ${it.q.slice(0,90)}`); } }
  return out;
}

/* ---------- teksta iezīmēšana DOM kokā ---------- */
const vEscRe = t => t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function markIn(root, m, idx){
  const words = m.text.split(/\s+/).filter(Boolean); if(!words.length) return 0;
  const nodes=[]; let concat='';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode:n=>n.parentElement && !n.parentElement.closest('mark.vm,script,style,.vslide-no,.vnotes b') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT});
  let n; while((n=walker.nextNode())){ nodes.push({n, start:concat.length}); concat += n.data; }
  if(!concat) return 0;
  const tries = m.type==='spell' ? [words] : [words.slice(0,12), words.slice(0,7), words.slice(0,4)].filter((w,i,a)=>i===0||w.length<a[i-1].length);
  for(const w of tries){
    const body = w.map(vEscRe).join('[\\s\\u00a0]*');
    const re = m.type==='spell' ? new RegExp('(?<![\\p{L}])'+body+'(?![\\p{L}])','u') : new RegExp(body,'iu');
    const mm = concat.match(re); if(!mm) continue;
    const a = mm.index, b = a + mm[0].length;
    const hit = nodes.filter(x=>x.start < b && x.start + x.n.data.length > a);
    for(let k=hit.length-1;k>=0;k--){
      const {n:node, start} = hit[k]; const ls = Math.max(0, a-start), le = Math.min(node.data.length, b-start); if(le<=ls) continue;
      const mid = node.splitText(ls); mid.splitText(le-ls);
      const el = document.createElement('mark'); el.className='vm '+MARK_TYPES[m.type].cls; el.dataset.mi=idx; el.title=m.label; mid.parentNode.insertBefore(el, mid); el.appendChild(mid);
    }
    return 1;
  }
  return 0;
}

/* ---------- PPTX slaidu attēlošana ---------- */
const EMU = 9525; // 1 px = 9525 EMU
function attr(el, name){ return el ? (el.getAttribute(name)) : null; }
async function renderPptx(r, host){
  const zip = await JSZip.loadAsync(await FILES.get(r.id).arrayBuffer());
  const rd = async p => zip.file(p) ? zip.file(p).async('string') : null;
  const X = s => new DOMParser().parseFromString(s,'application/xml');
  const pres = X(await rd('ppt/presentation.xml')); const sz = pres.getElementsByTagNameNS('*','sldSz')[0];
  const W = +(attr(sz,'cx')||12192000)/EMU, H = +(attr(sz,'cy')||6858000)/EMU;
  const prels = X(await rd('ppt/_rels/presentation.xml.rels')||'<x/>');
  const relMap = {}; [...prels.getElementsByTagNameNS('*','Relationship')].forEach(e=>relMap[e.getAttribute('Id')]=e.getAttribute('Target'));
  const ids = [...pres.getElementsByTagNameNS('*','sldId')].map(e=>e.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||e.getAttribute('r:id'));
  const slides = ids.map(id=>'ppt/'+(relMap[id]||'').replace(/^\//,'').replace(/^ppt\//,''));
  const scale = Math.min(1, (host.clientWidth-40)/W);
  for(let i=0;i<slides.length;i++){
    const sp = slides[i]; const sx = await rd(sp); if(!sx) continue; const d = X(sx);
    const rels = X(await rd(sp.replace(/([^/]+)$/,'_rels/$1.rels'))||'<x/>'); const rm={}; [...rels.getElementsByTagNameNS('*','Relationship')].forEach(e=>rm[e.getAttribute('Id')]=e.getAttribute('Target'));
    const wrap = document.createElement('div'); wrap.className='vslide-wrap'; wrap.dataset.label=`Slaids ${i+1}`;
    wrap.innerHTML = `<div class="vslide-no">Slaids ${i+1}</div>`;
    const sl = document.createElement('div'); sl.className='vslide'; sl.style.width=W+'px'; sl.style.height=H+'px'; sl.style.transform=`scale(${scale})`;
    const outer = document.createElement('div'); outer.className='vslide-outer'; outer.style.width=(W*scale)+'px'; outer.style.height=(H*scale)+'px'; outer.appendChild(sl); wrap.appendChild(outer);
    const media = async (rid) => { const t=rm[rid]; if(!t) return null; const p=new URL(t,'http://x/'+sp).pathname.slice(1); const f=zip.file(p); if(!f) return null; const u=URL.createObjectURL(new Blob([await f.async('uint8array')])); VIEW.objUrls.push(u); return u; };
    const bgBlip = d.getElementsByTagNameNS('*','bg')[0];
    if(bgBlip){ const b=bgBlip.getElementsByTagNameNS('*','blip')[0]; if(b){ const u=await media(b.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')); if(u) sl.style.background=`url(${u}) center/cover`; } else { const c=bgBlip.getElementsByTagNameNS('*','srgbClr')[0]; if(c) sl.style.background='#'+c.getAttribute('val'); } }
    const tree = d.getElementsByTagNameNS('*','spTree')[0]; if(!tree){ host.appendChild(wrap); continue; }
    const walk = async (parent, ox, oy) => {
      for(const el of parent.children){
        const ln = el.localName;
        if(ln==='grpSp'){ const xf=el.getElementsByTagNameNS('*','xfrm')[0]; const off=xf&&xf.getElementsByTagNameNS('*','off')[0], ch=xf&&xf.getElementsByTagNameNS('*','chOff')[0];
          await walk(el, ox + (off?+off.getAttribute('x'):0) - (ch?+ch.getAttribute('x'):0), oy + (off?+off.getAttribute('y'):0) - (ch?+ch.getAttribute('y'):0)); continue; }
        if(!['sp','pic','graphicFrame','cxnSp'].includes(ln)) continue;
        const xf = [...el.getElementsByTagNameNS('*','xfrm')][0] || [...el.getElementsByTagNameNS('*','off')].map(o=>o.parentNode)[0];
        const off = xf && xf.getElementsByTagNameNS('*','off')[0], ext = xf && xf.getElementsByTagNameNS('*','ext')[0];
        if(!off||!ext) continue;
        const box = document.createElement('div'); box.className='vbox';
        const x=(+off.getAttribute('x')+ox)/EMU, y=(+off.getAttribute('y')+oy)/EMU, w=+ext.getAttribute('cx')/EMU, h=+ext.getAttribute('cy')/EMU;
        Object.assign(box.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
        const rot = xf.getAttribute && xf.getAttribute('rot'); if(rot) box.style.transform=`rotate(${+rot/60000}deg)`;
        if(ln==='pic'){ const b=el.getElementsByTagNameNS('*','blip')[0]; const u=b&&await media(b.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')); if(u){ const img=document.createElement('img'); img.src=u; img.alt=''; box.appendChild(img); } }
        else {
          const spPr = el.getElementsByTagNameNS('*','spPr')[0]; const fill = spPr && [...spPr.children].find(c=>c.localName==='solidFill'); const fc = fill && fill.getElementsByTagNameNS('*','srgbClr')[0]; if(fc) box.style.background='#'+fc.getAttribute('val');
          const bf = spPr && [...spPr.children].find(c=>c.localName==='blipFill'); if(bf){ const b=bf.getElementsByTagNameNS('*','blip')[0]; const u=b&&await media(b.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')); if(u) box.style.background=`url(${u}) center/cover`; }
          const tx = el.getElementsByTagNameNS('*','txBody')[0] || el.getElementsByTagNameNS('*','tbl')[0];
          if(tx){ const bp = tx.getElementsByTagNameNS('*','bodyPr')[0]; if(bp && bp.getAttribute('anchor')==='ctr') box.classList.add('vmid'); if(bp && bp.getAttribute('anchor')==='b') box.classList.add('vbot');
            for(const p of tx.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main','p')){
              const pe = document.createElement('p'); const ppr = p.getElementsByTagNameNS('*','pPr')[0]; const al = ppr && ppr.getAttribute('algn'); if(al) pe.style.textAlign = {ctr:'center',r:'right',just:'justify'}[al]||'left';
              for(const run of p.children){ if(run.localName==='br'){ pe.appendChild(document.createElement('br')); continue; } if(run.localName!=='r' && run.localName!=='fld') continue;
                const t = run.getElementsByTagNameNS('*','t')[0]; if(!t) continue; const spn=document.createElement('span'); spn.textContent=t.textContent;
                const rp = run.getElementsByTagNameNS('*','rPr')[0]; if(rp){ const szv=rp.getAttribute('sz'); if(szv) spn.style.fontSize=(+szv/100*1.333)+'px'; if(rp.getAttribute('b')==='1') spn.style.fontWeight='700'; if(rp.getAttribute('i')==='1') spn.style.fontStyle='italic';
                  const c=rp.getElementsByTagNameNS('*','srgbClr')[0]; if(c && c.parentNode.localName==='solidFill') spn.style.color='#'+c.getAttribute('val'); const lt=rp.getElementsByTagNameNS('*','latin')[0]; if(lt && lt.getAttribute('typeface')) spn.style.fontFamily=`"${lt.getAttribute('typeface')}", system-ui, sans-serif`; }
                pe.appendChild(spn); }
              if(pe.childNodes.length) box.appendChild(pe); else box.appendChild(Object.assign(document.createElement('p'),{innerHTML:'&nbsp;'}));
            } }
        }
        sl.appendChild(box);
      }
    };
    await walk(tree, 0, 0);
    const notes = (r.units.find(u=>u.label===`Slaids ${i+1}`)||{}).notes;
    if(notes){ const n=document.createElement('div'); n.className='vnotes'; n.innerHTML=`<b>Runātāja piezīmes:</b> ${esc(notes)}`; wrap.appendChild(n); }
    host.appendChild(wrap);
  }
}

/* ---------- PDF lappuses ar iezīmējumiem ---------- */
async function renderPdfAll(r, host){
  const lib = await loadPdfJs(); const doc = await lib.getDocument({data:new Uint8Array(await FILES.get(r.id).arrayBuffer())}).promise;
  const n = Math.min(doc.numPages, 60);
  for(let p=1;p<=n;p++){
    const page = await doc.getPage(p); const vp0 = page.getViewport({scale:1}); const sc = Math.min(1.6, (host.clientWidth-40)/vp0.width); const vp = page.getViewport({scale:sc});
    const wrap = document.createElement('div'); wrap.className='vslide-wrap'; wrap.dataset.label=`Lappuse ${p}`; wrap.innerHTML=`<div class="vslide-no">Lappuse ${p}</div>`;
    const holder = document.createElement('div'); holder.className='vpdf'; holder.style.width=vp.width+'px'; holder.style.height=vp.height+'px';
    const c = document.createElement('canvas'); c.width=vp.width; c.height=vp.height; holder.appendChild(c); wrap.appendChild(holder); host.appendChild(wrap);
    await page.render({canvasContext:c.getContext('2d'), viewport:vp}).promise;
    // teksta slānis iezīmēšanai
    const tc = await page.getTextContent(); const layer=document.createElement('div'); layer.className='vtext';
    for(const it of tc.items){ if(!it.str || !it.str.trim()) continue; const t = lib.Util.transform(vp.transform, it.transform); const h=Math.hypot(t[2],t[3]);
      const s=document.createElement('span'); s.textContent=it.str; Object.assign(s.style,{left:t[4]+'px', top:(t[5]-h)+'px', fontSize:h+'px', width:(it.width*sc)+'px'}); layer.appendChild(s); }
    holder.appendChild(layer);
  }
  if(doc.numPages>n){ const m=document.createElement('p'); m.className='hint'; m.textContent=`Parādītas ${n} no ${doc.numPages} lappusēm.`; host.appendChild(m); }
}

/* ---------- DOCX (mammoth) ---------- */
let mammothP=null;
function loadMammoth(){ if(window.mammoth) return Promise.resolve(window.mammoth); if(!mammothP) mammothP = new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='lib/mammoth.browser.min.js'; s.onload=()=>res(window.mammoth); s.onerror=()=>rej(new Error('mammoth')); document.head.appendChild(s); }); return mammothP; }
async function renderDocx(r, host){
  const m = await loadMammoth(); const res = await m.convertToHtml({arrayBuffer: await FILES.get(r.id).arrayBuffer()});
  const d=document.createElement('div'); d.className='vdoc'; d.innerHTML=res.value; d.querySelectorAll('script,iframe,object,embed').forEach(x=>x.remove()); d.querySelectorAll('a[href]').forEach(a=>{ a.target='_blank'; a.rel='noopener noreferrer'; });
  // nodaļu etiķetes pēc virsrakstiem (sakrīt ar analīzes vienībām)
  d.querySelectorAll('h1,h2,h3').forEach(hh=>{ hh.dataset.label = hh.textContent.trim().replace(/\s+/g,' ').slice(0,70); });
  host.appendChild(d);
}

/* ---------- HTML (izolēts iframe ar iezīmēšanas skriptu) ---------- */
async function renderHtml(r, host, marks){
  let src = await FILES.get(r.id).text();
  const payload = JSON.stringify(marks.map(m=>({t:m.text, type:m.type, label:m.label, spell:m.type==='spell'})));
  const inj = `<style>mark.vm{border-radius:3px;padding:0 1px;outline:2px solid;outline-offset:1px;color:inherit}mark.vm-ai{background:rgba(214,69,61,.35);outline-color:#d6453d}mark.vm-style{background:rgba(217,145,0,.35);outline-color:#d99100}mark.vm-logic{background:rgba(155,89,182,.35);outline-color:#9b59b6}mark.vm-spell{background:transparent;text-decoration:underline wavy #e0457b;outline:none}mark.vm-q{background:rgba(47,109,246,.3);outline-color:#2f6df6}mark.vm.cur{box-shadow:0 0 0 4px #ffcc00}</style>
<script>(function(){var M=${payload};function esc(t){return t.replace(/[.*+?^\${}()|[\\]\\\\]/g,'\\\\$&')}
function mark(m,i){var w=m.t.split(/\\s+/).filter(Boolean),tries=m.spell?[w]:[w.slice(0,10),w.slice(0,6),w.slice(0,3)];for(var a=0;a<tries.length;a++){var re=new RegExp(tries[a].map(esc).join('[\\\\s\\\\u00a0]+'),'i');var tw=document.createTreeWalker(document.body,4,{acceptNode:function(n){return n.parentElement&&!n.parentElement.closest('script,style,mark.vm')?1:2}});var n;while(n=tw.nextNode()){var mm=n.data.match(re);if(mm){var r=document.createRange();r.setStart(n,mm.index);r.setEnd(n,mm.index+mm[0].length);var el=document.createElement('mark');el.className='vm vm-'+m.type;el.dataset.mi=i;el.title=m.label;try{r.surroundContents(el)}catch(e){continue}return 1}}}return 0}
function run(){var found=M.map(function(m,i){return mark(m,i)});parent.postMessage({cheaker:'found',found:found},'*')}
addEventListener('message',function(e){var d=e.data||{};if(d.cheaker==='goto'){var el=document.querySelector('mark.vm[data-mi="'+d.i+'"]');document.querySelectorAll('mark.vm.cur').forEach(function(x){x.classList.remove('cur')});if(el){el.classList.add('cur');var sl=el.closest('section,.slide');if(sl&&sl.parentElement){var dk=sl.parentElement;if(dk.scrollWidth>dk.clientWidth+5)dk.scrollTo({left:sl.offsetLeft,behavior:'smooth'})}el.scrollIntoView({behavior:'smooth',block:'center',inline:'center'})}}});
if(document.readyState==='loading')addEventListener('DOMContentLoaded',function(){setTimeout(run,300)});else setTimeout(run,300)})();<\/script>`;
  src = /<\/body>/i.test(src) ? src.replace(/<\/body>/i, inj+'</body>') : src+inj;
  const f = document.createElement('iframe'); f.className='vframe'; f.setAttribute('sandbox','allow-scripts'); f.setAttribute('referrerpolicy','no-referrer'); f.srcdoc = src; host.appendChild(f); VIEW.frame=f;
  return new Promise(res=>{ const h=e=>{ if(e.source===f.contentWindow && e.data && e.data.cheaker==='found'){ removeEventListener('message',h); res(e.data.found); } }; addEventListener('message',h); setTimeout(()=>{ removeEventListener('message',h); res(null); }, 8000); });
}

/* ---------- atvēršana ---------- */
async function openViewer(r){
  closeViewer();
  if(!FILES.has(r.id)){ { const s=document.getElementById('status'); if(s) s.textContent='Fails šajā sesijā nav pieejams (atjaunots no saglabātajiem). Ievelc to vēlreiz.'; return; } }
  VIEW.r=r; VIEW.marks=collectMarks(r);
  const ov=document.createElement('div'); ov.id='viewer'; ov.setAttribute('role','dialog'); ov.setAttribute('aria-label','Darba skatītājs');
  const counts = {}; VIEW.marks.forEach(m=>counts[m.type]=(counts[m.type]||0)+1);
  ov.innerHTML = `<div class="vhead"><div class="vtitle">${I('eye','sm')} <b>${esc(r.name)}</b> <span class="muted small">${esc(r.kind)}</span></div>
      <div class="vlegend">${Object.entries(MARK_TYPES).map(([k,v])=>`<label class="vleg ${v.cls}"><input type="checkbox" data-t="${k}" checked> ${v.label} <b>${counts[k]||0}</b></label>`).join('')}</div>
      <button class="vclose" title="Aizvērt (Esc)" aria-label="Aizvērt">${I('x')}</button></div>
    <div class="vbody"><aside class="vlist"><div class="vlist-hd">Iezīmētās vietas <span class="muted">(${VIEW.marks.length})</span></div><ol id="vmarks"></ol></aside><div class="vmain" id="vmain"><div class="vloading">${I('loader','spin')} Atver darbu…</div></div></div>`;
  document.body.appendChild(ov); document.body.classList.add('noscroll');
  const host = ov.querySelector('#vmain'); const t0=performance.now(); let found=null;
  try{
    const k = r.kind||'';
    host.innerHTML='';
    if(/PowerPoint prezentācija/.test(k)) await renderPptx(r, host);
    else if(/^PDF/.test(k)) await renderPdfAll(r, host);
    else if(/Word dokuments/.test(k)) await renderDocx(r, host);
    else if(/\.html|HTML/i.test(k) || /\.html?$/i.test(r.name)) found = await renderHtml(r, host, VIEW.marks);
    else if(/attēls/i.test(k)){ const u=URL.createObjectURL(FILES.get(r.id)); VIEW.objUrls.push(u); host.innerHTML=`<img class="vimg" src="${u}" alt="">`; }
    else if(/Excel/.test(k)){ const wb=XLSX.read(new Uint8Array(await FILES.get(r.id).arrayBuffer()),{type:'array'}); host.innerHTML = wb.SheetNames.map(n=>`<h3>${esc(n)}</h3><div class="vdoc vsheet">${XLSX.utils.sheet_to_html(wb.Sheets[n])}</div>`).join(''); host.querySelectorAll('script').forEach(x=>x.remove()); }
    else { host.innerHTML = r.units.map(u=>`<div class="vslide-wrap" data-label="${esc(u.label)}"><div class="vslide-no">${esc(u.label)}</div><pre class="vpre">${esc(u.text||'')}</pre></div>`).join(''); }
    if(!found) found = VIEW.marks.map((m,i)=>{ let root = host; if(m.where){ const sec=[...host.querySelectorAll('[data-label]')].find(e=>e.dataset.label===m.where); if(sec && sec.classList.contains('vslide-wrap')) root=sec; } return markIn(root,m,i) || (root!==host ? markIn(host,m,i) : 0); });
  }catch(e){ console.error(e); host.innerHTML = `<p class="hint">${I('alert','il')} Neizdevās attēlot darbu: ${esc(e.message||e)}. Saturu var redzēt sadaļā “Saturs — teksts”.</p>`; LOG.add('error',{stage:'viewer', file:r.name, kind:r.kind, message:String(e.message||e)}); }
  const ol = ov.querySelector('#vmarks');
  ol.innerHTML = VIEW.marks.map((m,i)=>`<li class="vmi ${MARK_TYPES[m.type].cls}${found&&!found[i]?' miss':''}" data-mi="${i}" data-t="${m.type}"><span class="vdot"></span><div><b>${esc(m.label.slice(0,90))}</b><span>${m.where?esc(m.where)+' · ':''}„${esc(m.text.slice(0,70))}”${found&&!found[i]?' <i>(nav atrasts attēlā)</i>':''}</span></div></li>`).join('') || '<li class="muted">Nav iezīmējamu vietu.</li>';
  const hits = found ? found.filter(Boolean).length : 0;
  LOG.add('viewer-open', {file:r.name, kind:r.kind, marks:VIEW.marks.length, found:hits, byType:counts, ms:Math.round(performance.now()-t0)});
}
function closeViewer(){ const ov=document.getElementById('viewer'); if(ov) ov.remove(); document.body.classList.remove('noscroll'); VIEW.objUrls.forEach(u=>URL.revokeObjectURL(u)); VIEW.objUrls=[]; VIEW.frame=null; }
function gotoMark(i){
  const ov=document.getElementById('viewer'); if(!ov) return;
  ov.querySelectorAll('.vmi.cur').forEach(x=>x.classList.remove('cur')); const li=ov.querySelector(`.vmi[data-mi="${i}"]`); if(li) li.classList.add('cur');
  if(VIEW.frame){ VIEW.frame.contentWindow.postMessage({cheaker:'goto', i}, '*'); return; }
  ov.querySelectorAll('mark.vm.cur').forEach(x=>x.classList.remove('cur'));
  const el = ov.querySelector(`mark.vm[data-mi="${i}"]`);
  if(el){ el.classList.add('cur'); el.scrollIntoView({behavior:'smooth', block:'center'}); }
  else { const m=VIEW.marks[i]; const sec=m&&[...ov.querySelectorAll('[data-label]')].find(e=>e.dataset.label===m.where); if(sec) sec.scrollIntoView({behavior:'smooth', block:'start'}); }
  LOG.add('viewer-jump',{file:VIEW.r&&VIEW.r.name, type:VIEW.marks[i]&&VIEW.marks[i].type, found:!!el||!!VIEW.frame});
}
document.addEventListener('click', e => {
  const vb = e.target.closest('.view-open'); if(vb){ const card=vb.closest('.card'); openViewer(results[+card.dataset.i]); return; }
  if(e.target.closest('#viewer .vclose')){ closeViewer(); return; }
  const li = e.target.closest('#viewer .vmi'); if(li){ gotoMark(+li.dataset.mi); return; }
  const mk = e.target.closest('#viewer mark.vm'); if(mk){ const li2=document.querySelector(`#viewer .vmi[data-mi="${mk.dataset.mi}"]`); if(li2){ document.querySelectorAll('#viewer .vmi.cur').forEach(x=>x.classList.remove('cur')); li2.classList.add('cur'); li2.scrollIntoView({block:'nearest'}); } }
});
document.addEventListener('change', e => { const cb=e.target.closest('#viewer .vleg input'); if(!cb) return; const ov=document.getElementById('viewer'); ov.classList.toggle('hide-'+cb.dataset.t, !cb.checked); });
document.addEventListener('keydown', e => { if(e.key==='Escape' && document.getElementById('viewer')){ e.stopPropagation(); closeViewer(); } }, true);
