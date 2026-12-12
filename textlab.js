/* CHEAKER — valodas un loģikas analīze (Hunspell lv, franc, leksiskie rādītāji, konsekvences pārbaudes).
   Izmanto globālās funkcijas no analysis.js/app.js: contentUnits, splitSentences, words, esc, unhtml. */
'use strict';

const TL = {
  ready:false, hs:null, franc:null, errs:[],
  async init(){
    if(this.ready) return this;
    if(this._p) return this._p;
    this._p = (async()=>{
      try{
        const { loadModule } = await import('./lib/hunspell.min.mjs');
        const f = await loadModule();
        const [aff, dic] = await Promise.all(['lib/dict/lv.aff','lib/dict/lv.dic'].map(u=>fetch(new URL(u, location.href)).then(r=>{ if(!r.ok) throw new Error(u+' '+r.status); return r.arrayBuffer(); })));
        this.hs = f.create(f.mountBuffer(new Uint8Array(aff),'lv.aff'), f.mountBuffer(new Uint8Array(dic),'lv.dic'));
      }catch(e){ this.errs.push('pareizrakstība: '+(e.message||e)); }
      try{ const m = await import('./lib/franc.min.mjs'); this.franc = m.franc; }catch(e){ this.errs.push('valoda: '+(e.message||e)); }
      this.ready = true; return this;
    })();
    return this._p;
  }
};

const LV_LETTERS = /[āēīņļķģ]/gi;
const LANG_NAMES = {lvs:'latviešu', eng:'angļu', rus:'krievu', deu:'vācu', lit:'lietuviešu', ekk:'igauņu', fra:'franču', spa:'spāņu', ukr:'ukraiņu', pol:'poļu'};
function langOf(text){
  const t = text.trim(); if(t.length < 80) return null;
  if((t.match(LV_LETTERS)||[]).length >= 2) return 'lvs';
  if(/[Ѐ-ӿ]{4,}/.test(t)) return (TL.franc && TL.franc(t,{only:['rus','ukr'],minLength:20})) || 'rus';
  if(!TL.franc) return null;
  const l = TL.franc(t, {only:Object.keys(LANG_NAMES), minLength:40});
  return l==='und' ? null : l;
}

/* Saikļi un diskursa marķieri, ko AI lieto ļoti bieži */
const CONNECTORS = ['turklāt','tādējādi','savukārt','līdz ar to','kopumā','visbeidzot','pirmkārt','otrkārt','treškārt','tomēr','tāpat','jo īpaši','piemēram','proti','respektīvi','attiecīgi','galvenokārt','būtiski','svarīgi atzīmēt','noslēgumā','rezumējot','kopsavilkumā'];
const ABSOLUTES = /\b(vienmēr|nekad|visi|visas|neviens|nevienam|noteikti|pierādīts|zinātnieki (ir )?(atklājuši|pierādījuši)|visiem zināms|bez šaubām|neapšaubāmi)\b/i;
const HAS_SOURCE = /\(\s*[\p{Lu}][\p{L}'-]+.*?\d{4}\s*\)|\[\d+\]|https?:\/\//u;

function mtld(tokens, thr=0.72){
  const pass = arr => { let f=0, types=new Set(), cnt=0;
    for(const w of arr){ cnt++; types.add(w); const ttr = types.size/cnt; if(ttr<=thr){ f++; types=new Set(); cnt=0; } }
    if(cnt>0){ const ttr=types.size/cnt; f += (1-ttr)/(1-thr); }
    return f>0 ? arr.length/f : arr.length; };
  if(tokens.length<50) return null;
  return (pass(tokens) + pass([...tokens].reverse()))/2;
}

async function languageAnalysis(r){
  await TL.init();
  const t0 = performance.now();
  const cu = contentUnits(r);
  const lab = { spell:null, langs:{}, foreign:[], lex:{}, issues:[], ms:0, errs:[...TL.errs] };
  // ---- pareizrakstība
  if(TL.hs){
    const errMap = new Map(); let checked = 0, proper = 0, foreignTok = 0;
    outer: for(const u of cu){
      for(const src of [u.text||'', u.notes||'']){
        for(const line of src.split('\n')){
          if(langOf(line) && langOf(line)!=='lvs') continue;                 // svešvalodas rinda — nepārbauda
          const toks = line.replace(/https?:\/\/\S+|\S+@\S+|\b[\w.-]+\.(lv|com|org|net|eu|ai|io|gov)\b\S*/gi,' ').match(/[\p{L}][\p{L}'’-]*/gu) || [];
          toks.forEach((w,i)=>{
            if(w.length<3 || /[qwxy]/i.test(w) || /^[\p{Lu}]{2,}$/u.test(w) || /[-'’]/.test(w)) { if(/[qwxy]/i.test(w)) foreignTok++; return; }
            const atStart = i===0 || /[.!?:]\s*$/.test(line.slice(0, line.indexOf(w)));
            if(/^\p{Lu}/u.test(w) && !atStart){ proper++; return; }            // īpašvārdi teikuma vidū
            checked++;
            let ok = TL.hs.spell(w); if(!ok && /^\p{Lu}/u.test(w)) ok = TL.hs.spell(w.toLowerCase());
            if(!ok && /^\p{Lu}/u.test(w)){ proper++; checked--; return; }   // lielais burts teikuma sākumā — iespējams vārds/uzvārds, nevērtē
            if(!ok){ const k=w.toLowerCase(); const e=errMap.get(k)||{w, n:0, where:u.label, ctx:line.trim().slice(0,160)}; e.n++; errMap.set(k,e); }
          });
          if(checked>12000) break outer;
        }
      }
    }
    const errs = [...errMap.values()].sort((a,b)=>b.n-a.n);
    errs.slice(0,30).forEach(e=>{ try{ e.sug = (TL.hs.suggest(e.w)||[]).slice(0,3); }catch(_){ e.sug=[]; } });
    const occ = errs.reduce((a,e)=>a+e.n,0);
    lab.spell = { checked, errors:errs.length, occurrences:occ, rate: checked? +(occ*100/checked).toFixed(2) : 0, proper, foreignTok, list:errs.slice(0,60) };
  }
  // ---- valodas pa rindkopām
  for(const u of cu){ for(const para of (u.text||'').split('\n')){ const l = langOf(para); if(!l) continue; lab.langs[l]=(lab.langs[l]||0)+1; if(l!=='lvs' && lab.foreign.length<12) lab.foreign.push({lang:l, where:u.label, text:para.trim().slice(0,220)}); } }
  // ---- leksiskie rādītāji
  const all = cu.map(u=>(u.text||'')+'\n'+(u.notes||'')).join('\n');
  const toks = (all.toLowerCase().match(/\p{L}+/gu)||[]);
  const freq = new Map(); toks.forEach(w=>freq.set(w,(freq.get(w)||0)+1));
  const hapax = [...freq.values()].filter(c=>c===1).length;
  const sents = cu.flatMap(u=>splitSentences(u.text||''));
  const starts = new Map(); sents.forEach(s=>{ const w=(s.match(/\p{L}+/u)||[''])[0].toLowerCase(); if(w) starts.set(w,(starts.get(w)||0)+1); });
  const topStart = [...starts.entries()].sort((a,b)=>b[1]-a[1])[0];
  const low = ' '+all.toLowerCase().replace(/\s+/g,' ')+' ';
  const conn = CONNECTORS.map(c=>[c,(low.match(new RegExp('[\\s,(]'+c+'[\\s,.;:]','g'))||[]).length]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
  const connTotal = conn.reduce((a,x)=>a+x[1],0);
  lab.lex = {
    tokens: toks.length, types: freq.size, mtld: mtld(toks) ? +mtld(toks).toFixed(1) : null,
    hapaxRatio: toks.length ? +(hapax/freq.size).toFixed(2) : null,
    avgWordLen: toks.length ? +(toks.reduce((a,w)=>a+w.length,0)/toks.length).toFixed(2) : null,
    sentences: sents.length, avgSentLen: sents.length ? +(sents.reduce((a,s)=>a+s.split(/\s+/).length,0)/sents.length).toFixed(1) : null,
    topStart: topStart && sents.length>=8 ? {w:topStart[0], n:topStart[1], share:+(topStart[1]/sents.length).toFixed(2)} : null,
    connectors: conn.slice(0,8), connPer1000: toks.length ? +(connTotal*1000/toks.length).toFixed(1) : 0,
    punct: { semicolon:(all.match(/;/g)||[]).length, colon:(all.match(/:/g)||[]).length, emdash:(all.match(/—/g)||[]).length, endash:(all.match(/–/g)||[]).length, paren:(all.match(/\(/g)||[]).length, excl:(all.match(/!/g)||[]).length, quest:(all.match(/\?/g)||[]).length },
  };
  // ---- loģika un konsekvence
  const sw = cu.flatMap(u=>splitSentences((u.text||'')+'\n'+(u.notes||'')).map(s=>({s, where:u.label})));
  // dzimšanas dati
  const births = sw.filter(x=>/\bdzim(is|usi|uši|ušas|šanas)\b|\bdz\.\s/i.test(x.s));
  const byYear = new Map(), byPlace = new Map();
  births.forEach(x=>{ (x.s.match(/\b(1[5-9]\d\d|20[0-2]\d)\b/g)||[]).slice(0,1).forEach(y=>{ if(!byYear.has(y)) byYear.set(y,x); });
    const pm = x.s.match(/dzim(?:is|usi)\b[^.]{0,50}?\b([\p{Lu}][\p{Ll}]{2,}(?:\s[\p{Lu}][\p{Ll}]+)?)(?:ā|os|ē|ī|ū|\b)/u); if(pm && !/^(Latvij|Krievij|PSRS|Rīg)$/.test(pm[1].slice(0,7))) { const k=pm[1].slice(0,5); if(!byPlace.has(k)) byPlace.set(k,{x,p:pm[1]}); } });
  if(byYear.size>=2) lab.issues.push({type:'birth-year', lvl:'low', title:'Pretrunīgi dzimšanas gadi', detail:`Darbā pie dzimšanas minēti dažādi gadi: ${[...byYear.keys()].join(', ')}. Vai tie ir par dažādām personām? Ja par vienu — viens ir kļūdains (bieži kopējot no dažādiem avotiem).`, ev:[...byYear.values()].slice(0,3)});
  if(byPlace.size>=2 && births.length<=6) lab.issues.push({type:'birth-place', lvl:'low', title:'Atšķirīgas dzimšanas vietas', detail:`Pie dzimšanas minētas dažādas vietas: ${[...byPlace.values()].map(v=>v.p).join(', ')}. Pārbaudi, vai tās nav pretrunā par vienu personu.`, ev:[...byPlace.values()].map(v=>v.x).slice(0,3)});
  // skaitļi vienam jēdzienam
  const numMap = new Map();
  sw.forEach(x=>{ const re=/\b(\d{2,5})\s+(respondent\p{L}*|dalībniek\p{L}*|skolēn\p{L}*|student\p{L}*|patron\p{L}*|magazīn\p{L}*|karavīr\p{L}*|cilvēk\p{L}*|bērn\p{L}*|izglītojam\p{L}*)/giu; let m; while((m=re.exec(x.s))){ const k=m[2].slice(0,6).toLowerCase(); const e=numMap.get(k)||new Map(); if(!e.has(m[1])) e.set(m[1],x); numMap.set(k,e); } });
  for(const [k,e] of numMap) if(e.size>=2) lab.issues.push({type:'numbers', lvl:'info', title:`Dažādi skaitļi jēdzienam „${k}…”`, detail:`Darbā minēti ${[...e.keys()].join(', ')}. Pārliecinies, ka skaitļi ir saskanīgi (vai tie attiecas uz dažādām grupām).`, ev:[...e.values()].slice(0,3)});
  // atkārtoti teikumi
  const seen = new Map(); sw.forEach(x=>{ if(x.s.split(/\s+/).length<8) return; const k=x.s.toLowerCase().replace(/\s+/g,' '); const e=seen.get(k)||[]; e.push(x); seen.set(k,e); });
  const dups = [...seen.values()].filter(v=>v.length>=2);
  if(dups.length) lab.issues.push({type:'duplicates', lvl: dups.length>=3?'med':'low', title:`Atkārtoti teikumi (${dups.length})`, detail:'Viens un tas pats teikums darbā atkārtojas vairākkārt — kopēšanas vai neuzmanīgas sagatavošanas pazīme.', ev:dups.slice(0,3).map(v=>v[0])});
  // apgalvojumi bez avota
  const abs = sw.filter(x=>ABSOLUTES.test(x.s) && !HAS_SOURCE.test(x.s));
  if(abs.length>=2) lab.issues.push({type:'absolutes', lvl:'info', title:`Kategoriski apgalvojumi bez avota (${abs.length})`, detail:'Teikumi ar “vienmēr, nekad, visi, pierādīts…” bez atsauces. Labs jautājums sarunai: “Kā tu to zini? Kur tas rakstīts?”', ev:abs.slice(0,3)});
  lab.ms = Math.round(performance.now()-t0);
  return lab;
}

/* Signālu un stila korekcija pēc valodas analīzes */
function applyLanguage(r){
  const lab = r.lab; if(!lab) return;
  const S = lab.spell;
  if(S && S.checked>=150){
    if(S.rate>=1.2) addSig(r,'ok',`Pareizrakstības kļūdas (${S.occurrences} — ${S.rate} uz 100 vārdiem)`, 'Tekstā ir tipiskas cilvēka rakstības kļūdas. AI teksts parasti ir bez kļūdām.', esc(S.list.slice(0,6).map(e=>`${e.w}${e.sug&&e.sug[0]?' → '+e.sug[0]:''}`).join(', ')));
    else if(S.occurrences===0 && S.checked>=400) addSig(r,'low','Garā tekstā nav nevienas pareizrakstības kļūdas', `Pārbaudīti ${S.checked} vārdi — kļūdu nav. Tas raksturīgs AI vai rūpīgi rediģētam tekstam (nav pierādījums).`, '');
  }
  if(lab.foreign.length){
    const lv = lab.langs.lvs||0, fo = lab.foreign.length;
    if(lv>0 || fo<4){
      const ev = lab.foreign.slice(0,4).map(f=>`<span class="evl" data-where="${esc(f.where)}"><a class="goto" title="Atvērt šo vietu darbā">[${esc(f.where)}]</a> <mark>${esc(f.text.slice(0,70))}</mark>${f.text.length>70?'…':''} (${LANG_NAMES[f.lang]||f.lang})</span>`).join('\n');
      addSig(r,'low',`Rindkopas citā valodā (${fo})`, 'Latviešu darbā ir rindkopas citā valodā — iespējams, neiztulkots kopējums vai AI teksts.', ev);
    }
  }
  for(const is of lab.issues){
    const ev = (is.ev||[]).map(x=>`<span class="evl" data-where="${esc(x.where)}"><a class="goto" title="Atvērt šo vietu darbā">[${esc(x.where)}]</a> <mark>${esc(x.s.slice(0,90))}</mark>${x.s.length>90?'…':''}</span>`).join('\n');
    addSig(r, is.lvl, is.title, esc(is.detail), ev);
  }
  // stila indekss ar pareizrakstību
  if(r.style && r.style.index!=null && S && S.checked>=150){
    const n = S.rate>=1.2 ? -Math.min(1, S.rate/3) : (S.occurrences===0 && S.checked>=400 ? 0.6 : 0);
    r.style.indicators.push({label:'Pareizrakstība (Hunspell lv)', val:`${S.occurrences} kļūdas ${S.checked} vārdos (${S.rate}%)`, n, note:'Cilvēku tekstos ir kļūdas; AI tekstā parasti 0. Kļūdas samazina indeksu, pilnīga bezkļūdainība garā tekstā — nedaudz palielina.'});
    r.style.index = Math.max(0, Math.min(100, Math.round(r.style.index + n*15)));
    r.style.level = r.style.index>=65 ? 'izteikts' : r.style.index>=40 ? 'daļējs' : 'neizteikts';
  }
}

/* Jautājumi no loģikas pārbaudēm (pievieno B blokam) */
function logicQuestions(r){
  const out=[]; const lab=r.lab; if(!lab) return out;
  for(const is of lab.issues){
    const x=(is.ev||[])[0];
    if(is.type==='birth-year') out.push({q:`Darbā minēti dažādi dzimšanas gadi (${is.detail.match(/gadi: ([^.]+)\./)?.[1]||''}). Kurš ir pareizs, un no kura avota tu to ņēmi?`, w:x&&x.where, qt:x&&x.s});
    if(is.type==='birth-place') out.push({q:'Darbā minētas dažādas dzimšanas vietas. Kur tad persona dzimusi, un kāpēc darbā ir pretruna?', w:x&&x.where, qt:x&&x.s});
    if(is.type==='duplicates') out.push({q:'Daži teikumi darbā atkārtojas vārds vārdā. Kā tas radās?', w:x&&x.where, qt:x&&x.s});
    if(is.type==='numbers') out.push({q:`${is.title.replace('Dažādi skaitļi jēdzienam','Darbā ir dažādi skaitļi par')}: ${is.detail.match(/minēti ([^.]+)\./)?.[1]||''}. Kurš ir pareizs?`, w:x&&x.where, qt:x&&x.s});
    if(is.type==='absolutes' && x) out.push({q:`Tu raksti: „${x.s.split(/\s+/).slice(0,16).join(' ')}…”. Kā tu to zini — kur tas ir pierādīts?`, w:x.where, qt:x.s});
  }
  if(lab.foreign.length){ const f=lab.foreign[0]; out.push({q:`Darbā ir teksts ${LANG_NAMES[f.lang]||'citā'} valodā (${f.where}). No kurienes tas ir, un ko tas nozīmē?`, w:f.where, qt:f.text}); }
  return out;
}
