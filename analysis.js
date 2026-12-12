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

/* ---------- Satura filtrs: bez satura rādītāja un literatūras saraksta ---------- */
const REF_HEAD = /^(izmantot(ā|ās|ie)\s+(literatūra|literatūras|avoti|informācijas avoti|literatūras un avotu)|literatūras (saraksts|un avotu saraksts)|avotu saraksts|bibliogrāfija|avoti|references|bibliography|izmantotās literatūras un avotu saraksts)\b/i;
const APP_HEAD = /^(pielikum|annex|appendix)/i;
const TOC_LINE = /(\.{4,}|…{2,}|\s{4,}|\t)\s*\d{1,3}\s*$/;
const isRefLine = l => /^\s*(\[\d+\]|\d+\.)?\s*[A-ZĀČĒĢĪĶĻŅŠŪŽ][\p{L}'-]+,\s*[A-ZĀČĒĢĪĶĻŅŠŪŽ]\.|\(\d{4}[a-z]?\)\.|https?:\/\/|doi\.org|Pieejams:|Skatīts|Retrieved|ISBN|ISSN/u.test(l);
function contentUnits(r){
  if(r._cu) return r._cu;
  let inRef=false; const out=[];
  for(const u of r.units){
    const lab=(u.label||'').trim();
    if(REF_HEAD.test(lab)){ inRef=true; continue; }
    if(APP_HEAD.test(lab)){ inRef=false; }
    if(inRef && u.section) continue;
    let lines=(u.text||'').split('\n'); const keep=[];
    for(const l of lines){ const t=l.trim();
      if(TOC_LINE.test(l) || /^(saturs|satura rādītājs|contents)$/i.test(t)) continue;
      if(REF_HEAD.test(t) && t.length<70 && !/\d\s*$/.test(t)){ inRef=true; continue; }
      if(APP_HEAD.test(t) && t.length<60 && !/\d\s*$/.test(t)){ inRef=false; }
      if(inRef) continue;
      keep.push(l); }
    const refR = keep.filter(isRefLine).length/Math.max(1,keep.length);
    if(keep.length>4 && refR>0.45) continue;
    out.push({...u, text:keep.join('\n')});
  }
  Object.defineProperty(r,'_cu',{value:out, enumerable:false, configurable:true});
  return out;
}

function splitSentences(t){
  return t.split(/\n+/).flatMap(line=>line.replace(/\s+/g,' ').split(/(?<=[.!?…])\s+(?=[A-ZĀČĒĢĪĶĻŅŠŪŽ„"“(])/)).map(s=>s.trim()).filter(s=>s.split(/\s+/).length>=4);
}
const clamp = x => Math.max(0, Math.min(1, x));

/* ---------- Stila analīze ---------- */
function styleAnalysis(r){
  const cu = contentUnits(r);
  const main = cu.map(u=>u.text||'').join('\n');
  const notes = cu.map(u=>u.notes||'').join('\n');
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
  contentUnits(r).forEach(u=>{ for(const t of [u.text||'', u.notes||'']){ splitSentences(t.replace(/https?:\/\/\S+/g,'')).filter(s=>!/wikimedia|commons|cc[ -]by|cc0|licen[cz]|foto:|attēls:|avots:|public domain|©/i.test(s)).forEach(s=>out.push({s, where:u.label})); } });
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
  if(has(/dizaina uzdevuma|AI rīka nosaukums koda|sadaļu dalītāju|Mūsdienīgu tīmekļa/)) B.push('Pastāsti, kā tu uzrakstīji šo lapu: kurā programmā, cik ilgi, un paskaidro, kā darbojas viena no animācijām vai interaktīvajām daļām.');
  if(has(/OpenAI|ChatGPT|python|bibliotēk|AI prezentāciju/)) B.push(`Faila tehniskie dati rāda, ka ${/PowerPoint|prezent/i.test(r.kind||'')?'prezentācija izveidota':'fails izveidots'} ar programmu vai AI rīku. Kā tu to izveidoji?`);
  if(has(/Nav saglabāts|Unix|Rediģēšanas laiks 0/)) B.push('Fails nav rediģēts PowerPoint/Word. Kur tu to taisīji un kā saglabāji?');
  if(has(/attēla metadati|uzvedni|C2PA/)) B.push('Daži attēli izskatās AI ģenerēti. No kurienes tie ir?');
  if(has(/Krievu UI/)) B.push('Tekstā ir „Маркер списка” vai līdzīgs tehnisks teksts. No kurienes tu kopēji tekstu?');
  if(has(/share\.google/)) B.push('Avoti norādīti kā share.google saites. Atver vienu un parādi, kas tur ir.');
  if(typeof logicQuestions==='function') logicQuestions(r).forEach(x=>B.push(x));
  if(r.style && r.style.index>=40) B.push('Teksts ir ļoti “gluds” un vienveidīgs. Izvēlies vienu slaidu un pastāsti to vienkāršiem vārdiem, kā draugam.');
  // C. saturs
  const hard = sents.map(x=>({...x, sc:scoreHard(x.s)})).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc);
  const usedW = new Set(); const C=[];
  const totalW = sents.reduce((a,x)=>a+x.s.split(/\s+/).length,0); const LONG = totalW>2500; const maxC = LONG?5:3;
  for(const h of hard){ if(C.length>=maxC) break; if(usedW.has(h.where) && (LONG || hard.length>6)) continue; usedW.add(h.where); C.push(`Paskaidro ar saviem vārdiem (${h.where}): „${short(h.s)}”`); }
  // termini
  const freq = new Map();
  for(const {s} of sents){ for(const w of (s.match(/[\p{L}-]{11,}/gu)||[])){ const lw=w.toLowerCase(); if(STOP.has(lw)||/^[A-ZĀČĒĢĪĶĻŅŠŪŽ]/.test(w)&&s.indexOf(w)===0) continue; const stem=lw.slice(0,8); if(!freq.has(stem)) freq.set(stem,{w,c:0}); freq.get(stem).c++; } }
  const terms = [...freq.values()].filter(x=>x.c<=3).sort((a,b)=>b.w.length-a.w.length).slice(0,4).map(x=>x.w);
  if(terms.length) C.push(`Ko nozīmē šie vārdi tavā darbā: ${terms.map(t=>'„'+t+'”').join(', ')}?`);
  const dense = contentUnits(r).filter(u=>(u.text||'').trim()).map(u=>({l:u.label, w:words(u.text)})).sort((a,b)=>b.w-a.w)[0];
  if(dense && dense.w>30) C.push(`Izstāsti „${dense.l}” saturu, neskatoties ekrānā.`);
  C.push('Nosauc vienu faktu par šo tēmu, kura NAV tavā darbā.');
  // D. faktu pārbaude ar atbildēm
  const D=[]; const seen=new Set();
  const factS = sents.filter(({s,where})=>where!=='Slaids 1' && where!=='Lappuse 1' && !/\d{1,2}\.\d{1,2}\.\d{4}|EK\s?2\d|KD\s?2\d|EP\s?2\d/.test(s));
  for(const {s,where} of factS){ if(D.length>=(LONG?5:3)) break;
    const m = s.match(/\b(1[0-9]{3}|20[0-2][0-9])\.?\s*(gad|g\.)/) || s.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
    if(!m || seen.has(m[1]) || s.split(/\s+/).length<6 || s.split(/\s+/).length>40) continue;
    if(new RegExp(`(\\(|,|;|&|un|et al\\.)\\s*${m[1]}[a-z]?\\s*[),;:]`).test(s)) continue; // citāta gads — nav faktu jautājums
    seen.add(m[1]);
    D.push({q:`Kurā gadā? (${where}) „${short(s.replace(m[1],'____'),30)}”`, a:m[1]}); }
  const num = factS.find(({s})=>/\b\d{2,6}\b/.test(s.replace(/\b(1[0-9]{3}|20[0-2][0-9])\b/g,'')) && s.split(/\s+/).length<35);
  if(num && D.length<4){ const m=num.s.replace(/\b(1[0-9]{3}|20[0-2][0-9])\b/g,'Y').match(/\b(\d{2,6})\b/); if(m) D.push({q:`Cik? (${num.where}) „${short(num.s.replace(m[1],'____'),30)}”`, a:m[1]}); }
  const E = thesisQuestions(r, sents, LONG);
  const G = (id,title,hint,arr)=>({id,title,hint,items:arr.map(x=>typeof x==='string'?{q:x}:x)});
  return [
    G('A','Darba tapšana','Kā darbs radās — programmas, avoti, AI izmantošana.',A),
    G('B','Par atrastajām pazīmēm','Konkrētas pēdas, ko rīks atrada šajā darbā.',B),
    G('C','Par saturu','No paša darba — vai autors saprot savus teikumus un vārdus.',C),
    G('D','Faktu pārbaude','Atbilde redzama tikai tev; kopējot tā netiek iekļauta.',D),
    ...(E.length?[G('E','Pētījums un argumentācija','Pētnieciskiem darbiem: mērķis, metodes, dalībnieki, secinājumi, avoti. Atbilde — no darba.',E)]:[]),
  ];
}
/* ---------- Pētnieciska darba jautājumi (bakalaura, kursa, diplomdarbi) ---------- */
const METHODS = [[/anketēšan|anket(a|u|as)\b/i,'anketēšana'],[/aptauj/i,'aptauja'],[/intervij/i,'intervija'],[/fokusgrup/i,'fokusgrupa'],[/eksperiment/i,'eksperiments'],[/novērojum|novērošan/i,'novērošana'],
  [/dokumentu analīz/i,'dokumentu analīze'],[/kontentanalīz|satura analīz/i,'satura analīze'],[/gadījuma izpēt/i,'gadījuma izpēte'],[/literatūras (analīz|apskat)/i,'literatūras analīze'],[/testēšan|tests?\b/i,'testēšana'],
  [/korelācij/i,'korelācijas analīze'],[/regresij/i,'regresijas analīze'],[/\bspss\b/i,'SPSS'],[/jamovi/i,'jamovi'],[/likert/i,'Likerta skala'],[/t-tests|stjudent|student'?s t/i,'t-tests'],[/anova/i,'ANOVA'],
  [/hī kvadrāt|chi[- ]square/i,'hī kvadrāta tests'],[/mann[- ]whitney/i,'Mann–Whitney tests'],[/wilcoxon|vilkoksona/i,'Vilkoksona tests'],[/spīrmen|spearman/i,'Spīrmena korelācija'],[/pīrson|pearson/i,'Pīrsona korelācija'],[/kolmogorov|šapiro|shapiro/i,'normalitātes tests']];
const CONCEPT_STOP = /^(pētījuma|pētījums|pētījumā|rezultāti|rezultātu|rezultātā|rezultātos|nodaļā|attēlā|tabulā|respondentu|respondenti|izmantojot|attiecībā|piemēram|savukārt|vairākums|aptaujāto|dalībnieku|dalībnieki|kvalifikācijas|bakalaura|pētījumu|informācijas|izstrādāts|izstrādātā|sekojoši|nepieciešams|nozīmīgs|nozīmīgi|iespējams|vispārējā|attiecīgi|lielākoties)$/;
function thesisQuestions(r, sents, LONG){
  const all = sents.map(x=>x.s).join(' ');
  const thesis = LONG || /darba mērķis|pētījuma (objekts|priekšmets|jautājum)|hipotēz|bakalaura|maģistra|kvalifikācijas darb|diplomdarb|kursa darb/i.test(all);
  if(!thesis) return [];
  const E=[]; const find = re => sents.find(x=>re.test(x.s));
  const add = (q, x, ans) => E.push({q, a: ans || (x ? `${x.where}: „${short(x.s,28)}”` : undefined), w: x?x.where:undefined, qt: x?x.s:undefined});
  const m1=find(/\b(darba|pētījuma|projekta)\s+mērķis\b|\bmērķis\s*(ir|:|–|-)/i); if(m1) add('Kāds ir tava darba mērķis? Pastāsti ar saviem vārdiem, nelasot.', m1);
  const m2=find(/(darba|pētījuma)\s+uzdevumi|\buzdevumi\s*:/i); if(m2) add('Nosauc darba uzdevumus. Kā katrs no tiem palīdzēja sasniegt mērķi?', m2);
  const m3=find(/hipotēz|pētījuma jautājum/i); if(m3) add('Kāda ir tava hipotēze vai pētījuma jautājums? Vai tā apstiprinājās, un kā tu to pierādīji?', m3);
  const m4=find(/pētījuma (objekts|priekšmets)/i); if(m4) add('Kas ir tava pētījuma objekts un priekšmets? Ar ko tie atšķiras?', m4);
  const meth=[...new Set(METHODS.filter(([re])=>re.test(all)).map(([,n])=>n))];
  const stat=meth.filter(n=>/korelācij|regresij|tests|ANOVA|SPSS|jamovi|Mann|Vilkok|Spīrmen|Pīrson|normalit|hī/i.test(n));
  const qual=meth.filter(n=>!stat.includes(n));
  if(qual.length) add(`Kāpēc izvēlējies metodi „${qual[0]}”? Kā tieši to veici un kādas bija tās nepilnības?`, null, 'darbā minētās metodes: '+qual.join(', '));
  if(stat.length) add(`Ko tavā darbā parāda „${stat[0]}”? Kā tu interpretē šo rezultātu?`, null, 'darbā minētā analīze: '+stat.join(', '));
  let n=null, nx=null; for(const x of sents){ const mm = x.s.match(/\bn\s*=\s*(\d{2,5})\b/i) || x.s.match(/\b(\d{2,5})\s+(respondent|dalībniek|aptaujāt|skolēn|studen|sportist|audzēkņ|personas|cilvēk|bērn|pedagog|treneri)/i) || x.s.match(/(respondent|dalībniek)\w*\s*(skaits)?\s*(bija|:|–|-)\s*(\d{2,5})/i);
    if(mm){ n = mm[4]||mm[1]; nx=x; break; } }
  if(n) add('Cik dalībnieku bija tavā pētījumā, un kā tu viņus atlasīji?', nx, `${n} — ${nx.where}`);
  const concl = contentUnits(r).find(u=>/secinājum|nobeigum|conclusion/i.test(u.label||''));
  if(concl){ const cs = splitSentences(concl.text||'').filter(s=>s.split(/\s+/).length>=6).slice(0,2); if(cs.length) add('Nosauc divus galvenos sava darba secinājumus.', null, cs.map(s=>'„'+short(s,22)+'”').join(' | ')); }
  const auth = new Map(); const ARE = /\(([A-ZĀČĒĢĪĶĻŅŠŪŽ][\p{L}'-]{2,})(?: et al\.| u\.c\.| & [A-ZĀČĒĢĪĶĻŅŠŪŽ][\p{L}'-]+| un [A-ZĀČĒĢĪĶĻŅŠŪŽ][\p{L}'-]+)?,\s*(\d{4})/gu, ARE2 = /([A-ZĀČĒĢĪĶĻŅŠŪŽ][\p{L}'-]{2,})(?: et al\.| u\.c\.)?\s*\((\d{4})\)/gu;
  for(const re of [ARE,ARE2]){ let mm; re.lastIndex=0; while((mm=re.exec(all))) auth.set(mm[1],(auth.get(mm[1])||0)+1); }
  const top=[...auth.entries()].filter(([,c])=>c>=2).sort((x,y)=>y[1]-x[1]).slice(0,3);
  if(top.length) add(`Kurš autors ir svarīgākais tavā darbā (piem., ${top[0][0]})? Ko viņš apgalvo, un kāpēc tas ir svarīgi tavam pētījumam?`, null, 'biežāk citētie: '+top.map(([a,c])=>`${a} (${c}×)`).join(', '));
  const freq=new Map(); for(const w of (all.toLowerCase().match(/[\p{L}-]{9,}/gu)||[])){ if(STOP.has(w)||CONCEPT_STOP.test(w)) continue; const st=w.slice(0,7); const e=freq.get(st)||{forms:new Map(),c:0}; e.c++; e.forms.set(w,(e.forms.get(w)||0)+1); freq.set(st,e); }
  const baseForm = forms => { const fs=[...forms.keys()]; return fs.find(f=>/(a|e|s|š|is|us)$/.test(f) && !/(as|es|ās|ēs|os)$/.test(f)) || fs.find(f=>/[aes]$/.test(f)) || [...forms.entries()].sort((x,y)=>y[1]-x[1])[0][0]; };
  for(const e of freq.values()) e.w = baseForm(e.forms);
  const cons=[...freq.values()].filter(x=>x.c>=5).sort((x,y)=>y.c-x.c).slice(0,2);
  for(const c of cons){ const st7=c.w.slice(0,7); const def = sents.map(x=>{ const low=x.s.toLowerCase(); const i=low.indexOf(st7); if(i<0) return null; let sc=0; const after=low.slice(i, i+40);
      if(/^[\p{L}-]+\s+(ir|nozīmē|tiek definēt|tiek saprast)/u.test(after)) sc+=5; if(i<25) sc+=2; if(/\(\p{Lu}[\p{L}-]+,?\s*\d{4}\)/u.test(x.s)) sc+=2; if(/definē|jēdzien|izprot|saprot/.test(low)) sc+=2; return sc>0?{x,sc}:null; }).filter(Boolean).sort((p,q)=>q.sc-p.sc)[0];
    add(`Kā tu definē jēdzienu „${c.w}”, ko darbā lieto ${c.c} reizes? Uz kuru avotu balstās šī definīcija?`, def?def.x:null); }
  E.push({q:'Kas bija grūtākais darba izstrādē, un ko tu darītu citādi, ja sāktu no jauna?'});
  return E;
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
