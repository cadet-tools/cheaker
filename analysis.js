/* CHEAKER — satura/stila analīze un jautājumi sarunai. Izmanto globālās funkcijas no app.js (esc, words, addSig, addMeta). */
'use strict';

/* Frāzes, ko AI latviešu tekstos lieto ievērojami biežāk nekā skolēni */
const AI_PHRASES = [
  /\bne tikai\b[^.]{1,80}\bbet arī\b/gi, /\bspilgt(s|u|a|ais|ākais|āko) (piemēr|simbol)/gi, /\bnozīmīg(u|a|o) lom/gi, /\bbūtisk(u|a|o) lom/gi,
  /\bneatņemam/gi, /\btādējādi\b/gi, /\bkopumā\b/gi, /\bjāatzīmē\b|\bsvarīgi atzīmēt\b|\bvērts atzīmēt\b/gi, /\bapliecin(a|āja|ot)\b/gi,
  /\bsimbolizē\b/gi, /\bkalpo kā\b/gi, /\biedvesmo(ja)? (citus|jauniešus|nākamās)/gi, /\bnākamajām paaudzēm\b/gi, /\bnacionālo pašapziņu\b|\bnacionālās identitātes\b/gi,
  /\bdziļ(a|u) mīlestīb/gi, /\bpašaizliedzīg/gi, /\bizšķiroš(a|ā|u|s) (lom|brīd|nozīm)/gi, /\bievērojam(u|s|a) ieguldījum/gi, /\bnovērtējam(s|u|a) ieguldījum/gi,
  /\bpierāda, ka\b|\bparāda, ka\b|\brāda, ka\b/gi, /\bliecina par\b/gi, /\bvienlaikus\b/gi, /\bpateicoties\b/gi, /\bmūsdienu (patriot|sabiedr|pasaul)/gi,
  /\bstiprin(āja|a|ot) (valsts|latviešu|nacionāl|sabiedr)/gi, /\bveicin(āja|a|ot)\b/gi, /\bizceļ(as)?\b/gi, /\bunikāl/gi, /\bpatiesu gandarījumu\b/gi,
];
const STOP = new Set('latvijas latvijā latviešu viņš viņa viņu tāpēc kas kā par ar uz no līdz arī bet vai jo lai tas tā tie tās šis šī šo ir bija būs gadā gada'.split(' '));

function splitSentences(t){
  return t.split(/\n+/).flatMap(line=>line.replace(/\s+/g,' ').split(/(?<=[.!?…])\s+(?=[A-ZĀČĒĢĪĶĻŅŠŪŽ„"“(])/)).map(s=>s.trim()).filter(s=>s.split(/\s+/).length>=4);
}
const clamp = x => Math.max(0, Math.min(1, x));

/* ---------- Stila analīze ---------- */
function styleAnalysis(r){
  const main = r.units.map(u=>u.text||'').join('\n');
  const notes = r.units.map(u=>u.notes||'').join('\n');
  const text = (main+'\n'+notes).replace(/https?:\/\/\S+/g,' ').replace(/\b[\w.-]+\.(lv|com|org|net|eu|ai|io|gov|edu|info|de|ru|uk)\b\S*/gi,' ');
  const wc = words(text);
  const st = { words: wc, indicators: [], index: null };
  if(wc < 120){ st.note='Par maz teksta stila analīzei (vajag vismaz ~120 vārdus).'; return st; }
  const k = 1000/wc;
  const lines = text.split('\n').map(l=>l.trim()).filter(l=>l.length>15);
  const labelLines = lines.filter(l=>/^(•\s*|-\s*|\d+[.)]\s*)?[A-ZĀČĒĢĪĶĻŅŠŪŽ][^:.!?]{2,60}:\s+\S/.test(l)).length;
  const labels = lines.length ? labelLines/lines.length : 0;
  const sents = splitSentences(main);
  const lens = sents.map(s=>s.split(/\s+/).length);
  let cv = null; if(lens.length>=10){ const m=lens.reduce((a,b)=>a+b,0)/lens.length; const sd=Math.sqrt(lens.reduce((a,b)=>a+(b-m)**2,0)/lens.length); cv = sd/m; }
  let phr=0; const phrHits=[]; for(const re of AI_PHRASES){ re.lastIndex=0; const m=text.match(re); if(m){ phr+=m.length; phrHits.push(m[0]); } }
  const triads = (text.match(/\b[\p{L}-]{3,}(,\s+[\p{L}-]{3,}){1,3},?\s+un\s+[\p{L}-]{3,}/gu)||[]).length;
  const em = (text.match(/\s—\s/g)||[]).length, en = (text.match(/\s–\s/g)||[]).length;
  const engQ = (text.match(/[“][^”„]{2,80}[”]/g)||[]).length, lvQ = (text.match(/„[^”"]{2,80}[”"]/g)||[]).length, straightQ = (text.match(/"[^"]{2,80}"/g)||[]).length;
  const noise = (text.match(/[a-zāčēģīķļņšūž]{2},[a-zāčēģīķļņšūž]{2}/g)||[]).length          // trūkst atstarpes pēc komata
              + (text.match(/[a-zāčēģīķļņšūž]{3}\.[A-ZĀČĒĢĪĶĻŅŠŪŽ][a-zāčēģīķļņšūž]/g)||[]).length         // trūkst atstarpes pēc punkta
              + (text.replace(/\b(asoc|prof|piem|apm|utt|resp|plkst|lpp|nr|sk|att|tab)\.\s/gi,'').match(/[a-zāčēģīķļņšūž]{4}[.!?] +[a-zāčēģīķļņšūž]{4,}/g)||[]).length  // mazais burts teikuma sākumā (tajā pašā rindā)
              + (text.match(/([a-zāčēģīķļņšūž])\1\1/g)||[]).length                       // trīs vienādi burti
              + (text.match(/\s[,.;:](?=\s|$)/g)||[]).length                       // atstarpe pirms pieturzīmes
              + (text.match(/\b(latvija|latvijas|riga|rīga)\b/g)||[]).length;       // īpašvārds ar mazo burtu
  const N = {
    labels: clamp(labels/0.3),
    cv: cv==null ? 0.3 : clamp((0.62-cv)/0.32),
    phr: clamp(phr*k/9),
    tri: clamp(triads*k/7),
    em: clamp(em*k/4),
    quotes: engQ>2 && lvQ===0 && straightQ<2 ? 0.7 : 0,
    noise: clamp(noise*k/3),
  };
  const raw = 0.24*N.labels + 0.18*N.cv + 0.26*N.phr + 0.12*N.tri + 0.12*N.em + 0.08*N.quotes - 0.45*N.noise;
  st.index = Math.round(100*clamp(raw/0.8));
  const I = (label, val, n, note) => st.indicators.push({label, val, n, note});
  I('“Virsraksts: teksts” rindas', `${labelLines} no ${lines.length} rindām (${Math.round(labels*100)}%)`, N.labels, 'AI bieži raksta katru punktu kā “Jēdziens: skaidrojums”.');
  I('Teikumu garuma vienveidība', cv==null?'par maz teikumu':`variācija ${cv.toFixed(2)} (${lens.length} teikumi)`, N.cv, 'AI teikumi ir līdzīgi gari (variācija < 0,35). Cilvēku teksts ir “nelīdzenāks”.');
  I('AI iecienītās frāzes', `${phr} (${(phr*k).toFixed(1)} uz 1000 vārdiem)${phrHits.length?': '+phrHits.slice(0,6).map(h=>'„'+h+'”').join(', '):''}`, N.phr, '“ne tikai…, bet arī”, “spilgts piemērs”, “nozīmīga loma”, “tādējādi”, “kopumā” u.c.');
  I('Uzskaitījumi “X, Y un Z”', `${triads} (${(triads*k).toFixed(1)} uz 1000)`, N.tri, 'AI mīl trīs lietu uzskaitījumus.');
  I('Garā domuzīme “ — ”', `${em} (latviešu “ – ”: ${en})`, N.em, 'AI parasti lieto garo domuzīmi; latviešu tekstos ierasta vidējā.');
  I('Pēdiņu stils', `angļu “ ”: ${engQ}, latviešu „ ”: ${lvQ}, taisnās " ": ${straightQ}`, N.quotes, 'Tikai angļu stila pēdiņas — raksturīgas AI/tulkotam tekstam.');
  I('Cilvēka rakstības “troksnis”', `${noise} (${(noise*k).toFixed(1)} uz 1000)`, -N.noise, 'Iztrūkstošas atstarpes, mazais burts teikuma sākumā, dubultatstarpes — liecina par paša rakstītu tekstu (samazina indeksu).');
  st.level = st.index>=65 ? 'izteikts' : st.index>=40 ? 'daļējs' : 'neizteikts';
  return st;
}

/* ---------- Patstāvīga darba pazīmes (pretsvars) ---------- */
function humanEvidence(r, st){
  const f = r.facts||{}; const ev=[];
  const slides = r.units.filter(u=>/^Slaids/.test(u.label)).length;
  const tt = parseInt(f.totalTime,10);
  if(tt>0){ const per = slides ? tt/slides : tt;
    if((slides && per>=6) || (!slides && tt>=45)) ev.push(['Ilgs rediģēšanas laiks', `${tt>=120?(tt/60).toFixed(1)+' h':tt+' min'}${slides?` (${per.toFixed(0)} min uz slaidu)`:''} — fails ilgi strādāts Office programmā.`]); }
  const rev = parseInt((r.meta.find(m=>m[1]==='Revīzija')||[])[2],10); if(rev>=10 && tt>0) ev.push(['Daudz saglabāšanas reižu', `revīzija ${rev} — darbs saglabāts daudzas reizes.`]);
  const rsid = parseInt((r.meta.find(m=>/rsid/.test(m[1]))||[])[2],10); if(rsid>=10) ev.push(['Daudz Word rediģēšanas sesiju', `${rsid} sesijas — teksts rakstīts pakāpeniski.`]);
  const notes = r.units.filter(u=>u.notes && /\b(es|mans|mana|manuprāt|izstrādāju|novēroju|veidoju|uzskatu)\b/i.test(u.notes)).length;
  if(notes>=3) ev.push(['Runātāja piezīmes pirmajā personā', `${notes} slaidos — autors sagatavojis savu runu.`]);
  if(st && st.indicators){ const n = st.indicators.find(i=>/troksnis/.test(i.label)); if(n && n.n<=-0.5) ev.push(['Cilvēka rakstības pazīmes', 'tekstā ir drukas un formatējuma kļūdas, kādas AI parasti nepieļauj.']); }
  return ev;
}

/* ---------- Jautājumi sarunai ---------- */
function pickSentences(r){
  const out=[];
  r.units.forEach(u=>{ for(const t of [u.text||'', u.notes||'']){ splitSentences(t.replace(/https?:\/\/\S+/g,'')).filter(s=>!/wikimedia|commons|cc[ -]by|cc0|licen[cz]|foto:|attēls:|avots:|public domain|©/i.test(s)).forEach(s=>out.push({s, where:u.label})); } });
  return out;
}
function scoreHard(s){
  const w = s.split(/\s+/); if(w.length<8 || w.length>45) return -1;
  let sc = w.filter(x=>x.replace(/[^\p{L}]/gu,'').length>=10).length*1.5;
  for(const re of AI_PHRASES){ re.lastIndex=0; if(re.test(s)) sc+=2; }
  if(/[:;]/.test(s)) sc+=0.5; if(/\d{4}/.test(s)) sc-=1;
  return sc;
}
const short = (s,n=26) => { const w=s.split(/\s+/); return w.length>n ? w.slice(0,n).join(' ')+' …' : s; };

function buildQuestionGroups(r){
  const sents = pickSentences(r);
  const f = r.facts||{};
  // A. tapšana
  const A=['Pastāsti, kā tu veidoji šo darbu — no kā sāki un cik ilgi strādāji?','Kurā programmā to taisīji? Parādi, kur fails glabājas (Canva/Drive/dators).','Kādus avotus izmantoji? Kurš bija visnoderīgākais un kāpēc?','Vai izmantoji AI rīkus (ChatGPT, Gemini, Copilot u.c.)? Ja jā — kam tieši un kā pārbaudīji rezultātu?'];
  if(f.creator && f.lastBy && f.creator!==f.lastBy) A.push(`Failā kā autors norādīts „${f.creator}”, saglabāja „${f.lastBy}”. Kas tie ir?`);
  else if(f.creator && !/^(user|lietotājs|admin|)$/i.test(String(f.creator).trim())) A.push(`Failā kā autors norādīts „${f.creator}”. Kas tas ir?`);
  // B. pazīmes
  const B=[];
  const has = re => r.signals.find(s=>re.test(s.t));
  const firstLink = l => (r.links.find(x=>re_utm.test(x.url))||{}).url;
  const re_utm = /utm_source=(chatgpt|openai|perplexity|copilot|gemini|claude)/i;
  if(has(/AI izsekošanas/)){ const u=firstLink(); B.push(`Tavā darbā ir saite${u?` „${u.length>90?u.slice(0,90)+'…':u}”`:''} ar „chatgpt.com”. No kurienes tu to nokopēji?`); }
  if(has(/Markdown/)) B.push('Tekstā ir zvaigznītes/restītes (**, *, ###). No kurienes šis teksts nāk?');
  if(has(/veidnes vieta/)) B.push('Tekstā palikušas vietas kā „[gads]”. Ko tur bija jāieraksta un kāpēc palika neaizpildīts?');
  const meta = has(/AI paskaidrojums|AI frāze/); if(meta){ const m=(meta.ev.match(/<mark>([\s\S]*?)<\/mark>/)||[])[1]; B.push(`Tavā darbā ir teikums ${m?'„'+unhtml(m)+'”':'ar paskaidrojumu par avotiem/saitēm'}. Kāpēc tu to uzrakstīji, un ko tas nozīmē?`); }
  if(has(/OpenAI|ChatGPT|python|bibliotēk|AI prezentāciju/)) B.push('Faila tehniskie dati rāda, ka prezentācija izveidota ar programmu vai AI rīku. Kā tu to izveidoji?');
  if(has(/Nav saglabāts|Unix|Rediģēšanas laiks 0/)) B.push('Fails nav rediģēts PowerPoint/Word. Kur tu to taisīji un kā saglabāji?');
  if(has(/attēla metadati|uzvedni|C2PA/)) B.push('Daži attēli izskatās AI ģenerēti. No kurienes tie ir?');
  if(has(/Krievu UI/)) B.push('Tekstā ir „Маркер списка” vai līdzīgs tehnisks teksts. No kurienes tu kopēji tekstu?');
  if(has(/share\.google/)) B.push('Avoti norādīti kā share.google saites. Atver vienu un parādi, kas tur ir.');
  if(r.style && r.style.index>=40) B.push('Teksts ir ļoti “gluds” un vienveidīgs. Izvēlies vienu slaidu un pastāsti to vienkāršiem vārdiem, kā draugam.');
  // C. saturs
  const hard = sents.map(x=>({...x, sc:scoreHard(x.s)})).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc);
  const usedW = new Set(); const C=[];
  for(const h of hard){ if(C.length>=3) break; if(usedW.has(h.where) && hard.length>6) continue; usedW.add(h.where); C.push(`Paskaidro ar saviem vārdiem (${h.where}): „${short(h.s)}”`); }
  // termini
  const freq = new Map();
  for(const {s} of sents){ for(const w of (s.match(/[\p{L}-]{11,}/gu)||[])){ const lw=w.toLowerCase(); if(STOP.has(lw)||/^[A-ZĀČĒĢĪĶĻŅŠŪŽ]/.test(w)&&s.indexOf(w)===0) continue; const stem=lw.slice(0,8); if(!freq.has(stem)) freq.set(stem,{w,c:0}); freq.get(stem).c++; } }
  const terms = [...freq.values()].filter(x=>x.c<=3).sort((a,b)=>b.w.length-a.w.length).slice(0,4).map(x=>x.w);
  if(terms.length) C.push(`Ko nozīmē šie vārdi tavā darbā: ${terms.map(t=>'„'+t+'”').join(', ')}?`);
  const dense = r.units.filter(u=>(u.text||'').trim()).map(u=>({l:u.label, w:words(u.text)})).sort((a,b)=>b.w-a.w)[0];
  if(dense && dense.w>30) C.push(`Izstāsti „${dense.l}” saturu, neskatoties ekrānā.`);
  C.push('Nosauc vienu faktu par šo tēmu, kura NAV tavā darbā.');
  // D. faktu pārbaude ar atbildēm
  const D=[]; const seen=new Set();
  const factS = sents.filter(({s,where})=>where!=='Slaids 1' && where!=='Lappuse 1' && !/\d{1,2}\.\d{1,2}\.\d{4}|EK\s?2\d|KD\s?2\d|EP\s?2\d/.test(s));
  for(const {s,where} of factS){ if(D.length>=3) break;
    const m = s.match(/\b(1[0-9]{3}|20[0-2][0-9])\.?\s*(gad|g\.)/) || s.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
    if(!m || seen.has(m[1]) || s.split(/\s+/).length<6 || s.split(/\s+/).length>40) continue; seen.add(m[1]);
    D.push({q:`Kurā gadā? (${where}) „${short(s.replace(m[1],'____'),30)}”`, a:m[1]}); }
  const num = factS.find(({s})=>/\b\d{2,6}\b/.test(s.replace(/\b(1[0-9]{3}|20[0-2][0-9])\b/g,'')) && s.split(/\s+/).length<35);
  if(num && D.length<4){ const m=num.s.replace(/\b(1[0-9]{3}|20[0-2][0-9])\b/g,'Y').match(/\b(\d{2,6})\b/); if(m) D.push({q:`Cik? (${num.where}) „${short(num.s.replace(m[1],'____'),30)}”`, a:m[1]}); }
  const G = (id,title,hint,arr)=>({id,title,hint,items:arr.map(x=>typeof x==='string'?{q:x}:x)});
  return [
    G('A','Darba tapšana','Kā darbs radās — programmas, avoti, AI izmantošana.',A),
    G('B','Par atrastajām pazīmēm','Konkrētas pēdas, ko rīks atrada šajā darbā.',B),
    G('C','Par saturu','No paša darba — vai autors saprot savus teikumus un vārdus.',C),
    G('D','Faktu pārbaude','Atbilde redzama tikai tev; kopējot tā netiek iekļauta.',D),
  ];
}
function questionsText(r, withAnswers){
  const g = qGroupsFor(r); const L=[`JAUTĀJUMI SARUNAI — ${r.name}`];
  for(const grp of g){ if(!grp.items.length) continue; L.push('', `${grp.id}. ${grp.title}`);
    grp.items.forEach((it,i)=>L.push(`${i+1}. ${it.q}${withAnswers&&it.a?`   [atbilde: ${it.a}]`:''}${it.st==='ok'?'   ✓':it.st==='bad'?'   ✗':''}`)); }
  return L.join('\n');
}
function qGroupsFor(r){
  if(!r.qGroups){ r.qGroups = buildQuestionGroups(r);
    if(r.level && r.level!=='ZEMA'){ const B=r.qGroups.find(g=>g.id==='B'), C=r.qGroups.find(g=>g.id==='C'); if(B) B.items.forEach(it=>it.inSum=true); if(C&&C.items[0]) C.items[0].inSum=true; } }
  return r.qGroups; }
function qFor(r){ return questionsText(r, true); }
function qStats(r){ let ok=0,bad=0,n=0; for(const g of qGroupsFor(r)) for(const it of g.items){ n++; if(it.st==='ok') ok++; else if(it.st==='bad') bad++; } return {ok,bad,n}; }
