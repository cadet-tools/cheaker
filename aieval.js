/* CHEAKER — AI vērtētājs (instruktora paša AI atslēga, glabājas tikai šajā pārlūkā).
   Vērtē nopietni un pamatoti: katram secinājumam — citāts vai konkrēta vieta darbā. */
(function(){
  const CFG_KEY = 'cheaker-ai', KEY_KEY = 'cheaker-ai-key';
  const PROV = {
    gemini:    { name:'Google Gemini',      keyUrl:'https://aistudio.google.com/apikey', pref:/pro|flash/i },
    openai:    { name:'OpenAI (ChatGPT)',   keyUrl:'https://platform.openai.com/api-keys', pref:/gpt|o\d/i },
    anthropic: { name:'Anthropic (Claude)', keyUrl:'https://console.anthropic.com/settings/keys', pref:/sonnet|opus/i },
    xai:       { name:'xAI (Grok)',         keyUrl:'https://console.x.ai/', pref:/grok/i },
    compat:    { name:'Cits (OpenAI-saderīgs)', keyUrl:'', pref:/./ },
  };
  const cfg = () => { try{ return JSON.parse(localStorage.getItem(CFG_KEY)||'{}'); }catch(e){ return {}; } };
  const setCfg = c => { try{ localStorage.setItem(CFG_KEY, JSON.stringify(c)); }catch(e){} };
  const key = () => { try{ return localStorage.getItem(KEY_KEY)||''; }catch(e){ return ''; } };
  const ready = () => { const c=cfg(); return !!(c.provider && c.model && (key() || c.provider==='compat')); };
  const errTxt = st => st===400||st===401||st===403 ? 'Atslēga nav derīga vai tai nav piekļuves ('+st+')' : st===429 ? 'Sasniegts lietošanas limits — pamēģini vēlāk' : 'AI pakalpojuma kļūda '+st;

  async function models(){
    const c=cfg(), k=key();
    if(c.provider==='gemini'){ const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key='+encodeURIComponent(k)); if(!r.ok) throw new Error(errTxt(r.status)); return ((await r.json()).models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/','')).filter(n=>/gemini/i.test(n)); }
    if(c.provider==='anthropic'){ const r=await fetch('https://api.anthropic.com/v1/models?limit=100',{headers:{'x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}}); if(!r.ok) throw new Error(errTxt(r.status)); return ((await r.json()).data||[]).map(m=>m.id); }
    const base = c.provider==='openai'?'https://api.openai.com/v1':c.provider==='xai'?'https://api.x.ai/v1':(c.base||'').replace(/\/$/,'');
    const r=await fetch(base+'/models',{headers:k?{Authorization:'Bearer '+k}:{}}); if(!r.ok) throw new Error(errTxt(r.status));
    return ((await r.json()).data||[]).map(m=>m.id).filter(id=>c.provider==='openai'?/^(gpt|o\d)/.test(id)&&!/audio|image|realtime|tts|transcribe|search/.test(id):true);
  }
  async function ask(system, user){
    const c=cfg(), k=key();
    if(c.provider==='gemini'){
      const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent?key=${encodeURIComponent(k)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{temperature:0.2}})});
      if(!r.ok) throw new Error(errTxt(r.status)); const d=await r.json(); return (d.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('') || 'AI atbildi nesniedza.';
    }
    if(c.provider==='anthropic'){
      const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true','content-type':'application/json'},body:JSON.stringify({model:c.model,max_tokens:6000,temperature:0.2,system,messages:[{role:'user',content:user}]})});
      if(!r.ok) throw new Error(errTxt(r.status)); const d=await r.json(); return (d.content||[]).map(x=>x.text||'').join('');
    }
    const base = c.provider==='openai'?'https://api.openai.com/v1':c.provider==='xai'?'https://api.x.ai/v1':(c.base||'').replace(/\/$/,'');
    const r=await fetch(base+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',...(k?{Authorization:'Bearer '+k}:{})},body:JSON.stringify({model:c.model,temperature:0.2,messages:[{role:'system',content:system},{role:'user',content:user}]})});
    if(!r.ok) throw new Error(errTxt(r.status)); const d=await r.json(); return d.choices?.[0]?.message?.content||'';
  }

  const SYSTEM = `Tu esi pieredzējis, prasīgs un objektīvs akadēmisko darbu vērtētājs (instruktora/pasniedzēja palīgs) Latvijā. Tavs uzdevums — NOPIETNI un PAMATOTI izvērtēt iesniegto darbu.
Stingri noteikumi:
- Katram secinājumam dod pierādījumu: īsu citātu (ar lappusi/slaidu/nodaļu, ja zināma) vai konkrētu norādi darbā. Bez pierādījuma — neapgalvo.
- Atšķir “konstatēts” no “aizdomas, jāpārbauda”. Nekad nepasludini darbu par AI rakstītu vai plaģiātu kā faktu — dod varbūtību un pamatojumu.
- Neesi iecietīgs pret vispārīgām frāzēm, bet arī neizdomā problēmas. Ja darbs ir labs, pasaki to skaidri.
- Atbildi latviski, strukturēti (virsraksti, saraksti, tabulas), bez liekvārdības.`;
  const TASK = `Izvērtē darbu pēc šīm sadaļām:
## 1. Kopvērtējums
Riska līmenis (ZEMS / VIDĒJS / AUGSTS) par: a) AI ģenerēta teksta izmantošanu bez apstrādes, b) neatbilstošiem vai izdomātiem avotiem, c) satura kvalitāti. 3–5 teikumos — kāpēc.
## 2. AI teksta pazīmes
Konkrētas vietas ar citātiem: vispārīgas “tukšas” frāzes, šablona struktūra, neraksturīgi gludi vai pēkšņi mainīgs stils, izdomātas detaļas, nepamatoti apgalvojumi. Norādi arī pretējās pazīmes (personīga pieredze, konkrēti dati, autora balss).
## 3. Avoti un atsauces
Vai atsauces tekstā atbilst avotu sarakstam; aizdomīgi avoti (neeksistējoši žurnāli, nereāli gadi/autori, nesakritības); apgalvojumi bez atsauces; vai avots, spriežot pēc nosaukuma, atbilst apgalvojumam.
## 4. Saturs un loģika
Mērķis ↔ uzdevumi ↔ secinājumi; metodoloģijas reālisms (izlase, dati, vai rezultāti ir ticami un iekšēji konsekventi); faktu kļūdas; pretrunas.
## 5. Ko pārbaudīt un jautāt autoram
5–10 konkrēti jautājumi, kas palīdz pārliecināties par autorību un izpratni (piem., “Paskaidro, kā ieguvi 2. tabulas datus”).
## 6. Vērtējums
Īsa tabula: kritērijs | vērtējums (1–10) | pamatojums.`;

  function contextFor(r){
    const units = (r.units||[]).filter(u=>(u.text||'').trim());
    let text = units.map(u=>`[${u.label||''}]\n${u.text}`).join('\n\n'); if(text.length>160000) text = text.slice(0,160000)+'\n[… saīsināts …]';
    const sig = (r.signals||[]).filter(s=>s.lvl!=='ok').map(s=>`- (${s.lvl}) ${unhtml(s.t)}`).join('\n');
    const f = r.facts||{}, a = r.acad;
    return `=== FAILS ===\n${r.name} · ${r.kind||''} · CHEAKER līmenis: ${r.level||'?'}${r.style&&r.style.index!=null?' · stila indekss '+r.style.index+'/100':''}
Metadati: autors ${f.creator||'—'}, pēdējais labotājs ${f.lastBy||'—'}, programma ${f.app||'—'}, izveidots ${f.created||'—'}, labots ${f.modified||'—'}, rediģēšanas laiks ${f.totalTime??'—'}
${a?`Akadēmiskā analīze: ${a.words} vārdi, ${a.cites} atsauces tekstā, ${a.refsCount} avoti sarakstā, ${a.orphan.length} atsauces bez avota, ${a.uncited.length} necitēti avoti.`:''}
CHEAKER automātiskās pazīmes:\n${sig||'—'}
${a&&a.refList?`\n=== AVOTU SARAKSTS ===\n${a.refList.map((x,i)=>`${i+1}. ${x.t}`).join('\n').slice(0,30000)}`:''}
\n=== DARBA TEKSTS ===\n${text}`;
  }
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
  function md(src){
    const lines = String(src||'').split('\n'), out=[]; let tbl=null, list=null;
    const flushT=()=>{ if(tbl){ out.push(`<table class="ai-t">${tbl.map((r,ri)=>`<tr>${r.map(c=>ri===0?`<th>${inline(c)}</th>`:`<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table>`); tbl=null; } };
    const flushL=()=>{ if(list){ out.push(`<${list.t}>${list.items.map(x=>`<li>${inline(x)}</li>`).join('')}</${list.t}>`); list=null; } };
    for(const raw of lines){ const l=raw.trimEnd();
      if(/^\s*\|.*\|\s*$/.test(l)){ flushL(); const cells=l.trim().slice(1,-1).split('|').map(c=>c.trim()); if(cells.every(c=>/^:?-{2,}:?$/.test(c))) continue; (tbl=tbl||[]).push(cells); continue; }
      flushT();
      let m;
      if((m=l.match(/^\s*[-*•]\s+(.*)$/))){ if(!list||list.t!=='ul'){ flushL(); list={t:'ul',items:[]}; } list.items.push(m[1]); continue; }
      if((m=l.match(/^\s*\d+[.)]\s+(.*)$/))){ if(!list||list.t!=='ol'){ flushL(); list={t:'ol',items:[]}; } list.items.push(m[1]); continue; }
      flushL();
      if((m=l.match(/^#{1,2}\s+(.*)$/))) out.push(`<h4>${inline(m[1])}</h4>`);
      else if((m=l.match(/^#{3,}\s+(.*)$/))) out.push(`<h5>${inline(m[1])}</h5>`);
      else if(l.trim()) out.push(`<p>${inline(l)}</p>`);
    }
    flushT(); flushL(); return out.join('');
  }

  function settingsHTML(){
    const c=cfg(), p=PROV[c.provider], k=key();
    return `<div class="ai-set"><div class="ai-row">
      <label>Pakalpojums<select class="ai-prov">${['<option value="">— izvēlies —</option>',...Object.entries(PROV).map(([id,x])=>`<option value="${id}" ${c.provider===id?'selected':''}>${x.name}</option>`)].join('')}</select></label>
      ${c.provider==='compat'?`<label>Adrese (base URL)<input class="ai-base" value="${esc(c.base||'')}" placeholder="http://localhost:11434/v1"></label>`:''}
      ${c.provider?`<label>API atslēga ${p&&p.keyUrl?`<a href="${p.keyUrl}" target="_blank" rel="noopener">iegūt</a>`:''}<input class="ai-key" type="password" value="${esc(k)}" placeholder="${c.provider==='compat'?'(nav obligāta)':'ielīmē atslēgu'}" autocomplete="off"></label>`:''}
      ${c.provider?`<label>Modelis<span class="ai-mrow"><select class="ai-model">${(c.models||[]).length?c.models.map(m=>`<option ${c.model===m?'selected':''}>${esc(m)}</option>`).join(''):`<option>${esc(c.model||'— ielādē sarakstu —')}</option>`}</select><button type="button" class="mini ai-load">Ielādēt</button></span></label>`:''}
    </div><p class="small muted">Atslēga glabājas tikai šajā pārlūkā. Darba teksts tiek sūtīts tieši izvēlētajam pakalpojumam (ne caur CHEAKER). Ieteicams spēcīgs modelis (piem., Gemini Pro, GPT, Claude Sonnet/Opus, Grok).</p></div>`;
  }
  function boxHTML(r){
    const ev = r.aiEval, busy = r._aiBusy;
    return `<details class="aibox" data-i="${r.idx}" ${busy||ev?'open':''}><summary>${I('chat','sm')} AI vērtējums <span class="cnt">— ${ev&&ev.text?`${esc(ev.model||'')} · ${fmtDate(ev.at)}`:ready()?'nopietns padziļināts izvērtējums':'pieslēdz savu AI'}</span></summary>
      ${ready()&&!r._aiSet?'':settingsHTML()}
      <div class="ai-acts"><button type="button" class="primary ai-run" ${ready()&&!busy?'':'disabled'}>${I('scan')} ${ev&&ev.text?'Vērtēt vēlreiz':'Vērtēt ar AI'}</button>${ready()?`<button type="button" class="mini ai-cfg">${r._aiSet?'Paslēpt iestatījumus':'AI iestatījumi'}</button>`:''}${ev&&ev.text?`<button type="button" class="mini ai-copy">Kopēt</button>`:''}</div>
      ${busy?`<p class="muted">AI vērtē darbu… (lieliem darbiem līdz minūtei)</p>`:ev&&ev.error?`<p class="ai-err">${esc(ev.error)}</p>`:ev&&ev.text?`<div class="ai-md">${md(ev.text)}</div><p class="small muted">AI var kļūdīties — lēmumu pieņem pasniedzējs, pārbaudot norādītās vietas.</p>`:''}
    </details>`;
  }
  // iekļauj AI bloku katrā rezultāta kartītē (aiz “AI pēdas un pazīmes”)
  const orig = renderCard;
  renderCard = function(r){
    const h = orig(r); if(r.isLink) return h;
    const at = h.indexOf('AI pēdas un pazīmes'); if(at<0) return h;
    const end = h.indexOf('</details>', at); if(end<0) return h;
    return h.slice(0,end+10) + boxHTML(r) + h.slice(end+10);
  };
  function redraw(r){ const old=document.querySelector(`#card${r.idx} details.aibox`); if(!old) return; const t=document.createElement('div'); t.innerHTML=boxHTML(r); old.replaceWith(t.firstElementChild); }
  document.addEventListener('change', e=>{
    const box=e.target.closest('.aibox'); if(!box) return; const r=results[+box.dataset.i]; const c=cfg();
    if(e.target.matches('.ai-prov')){ setCfg({provider:e.target.value, model:'', models:[]}); r._aiSet=true; redraw(r); }
    else if(e.target.matches('.ai-key')){ try{ localStorage.setItem(KEY_KEY, e.target.value.trim()); }catch(x){} redraw(r); }
    else if(e.target.matches('.ai-base')){ setCfg({...c, base:e.target.value.trim()}); }
    else if(e.target.matches('.ai-model')){ setCfg({...c, model:e.target.value}); redraw(r); }
  });
  document.addEventListener('click', async e=>{
    const box=e.target.closest('.aibox'); if(!box) return; const r=results[+box.dataset.i]; if(!r) return;
    if(e.target.closest('.ai-cfg')){ r._aiSet=!r._aiSet; redraw(r); return; }
    if(e.target.closest('.ai-copy')){ copyText(e.target.closest('.ai-copy'), r.aiEval?.text||''); return; }
    if(e.target.closest('.ai-load')){ const b=e.target.closest('.ai-load'); b.disabled=true; b.textContent='…';
      try{ const list=await models(); const c=cfg(), pref=PROV[c.provider].pref; setCfg({...c, models:list, model:c.model&&list.includes(c.model)?c.model:(list.find(m=>pref.test(m))||list[0]||'')}); }
      catch(x){ r.aiEval={error:'Neizdevās ielādēt modeļus: '+x.message}; } redraw(r); return; }
    if(e.target.closest('.ai-run')){
      if(!ready()) return;
      r._aiBusy=true; r._aiSet=false; redraw(r);
      try{ const out = await ask(SYSTEM, TASK+'\n\n'+contextFor(r)); r.aiEval={text:out, at:new Date().toISOString(), model:cfg().model}; try{ LOG.add('ai-eval',{file:r.name, model:cfg().model, provider:cfg().provider}); }catch(x){} }
      catch(x){ r.aiEval={error:(x.message||'').includes('fetch')?'Neizdevās sazināties ar AI pakalpojumu (internets vai pārlūka bloķēšana).':x.message}; }
      r._aiBusy=false; redraw(r); try{ saveSoon(r); }catch(x){}
    }
  });
  window.__ckAI = { cfg, ready, contextFor, ask, md };
})();
