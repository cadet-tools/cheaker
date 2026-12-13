/* Failu pārbaude — viss notiek pārlūkā. Bibliotēkas: JSZip, exifr, SheetJS (CFB), pdf.js (ielādē pēc vajadzības). */
'use strict';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const results = [];

/* ---------------- Pazīmju katalogs ---------------- */
const W = { high: 3, med: 2, low: 1, info: 0, ok: -1 };
const LVL = {high:'augsta',med:'vidēja',low:'zema',info:'info',ok:'patstāvīgs'};
const I = (n, c='') => `<svg class="i${c?' '+c:''}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const lbl = l => ({AUGSTA:'AUGSTA',VIDĒJA:'VIDĒJA',ZEMA:'NAV BŪTISKU',NAV:'SAITE'}[l]||l);

// Zināmi ģeneratori metadatos (creator, lastModifiedBy, Application, PDF Creator/Producer)
const GENERATORS = [
  { re: /\bopenai\b|chatgpt/i, lvl: 'high', t: 'Fails izveidots ar OpenAI/ChatGPT', d: 'Metadatos ierakstīts OpenAI vai ChatGPT — fails ģenerēts AI rīkā.' },
  { re: /steve canny/i, lvl: 'high', t: 'python-pptx noklusējuma autors “Steve Canny”', d: 'Tas ir python-pptx bibliotēkas autora vārds sagatavē. Šādi .pptx failus ģenerē ChatGPT un citi AI rīki ar Python kodu.' },
  { re: /python-pptx|python-docx|openpyxl|xlsxwriter|docx4j|apache poi|pptxgenjs|officegen|aspose|docx\.js|phpoffice|phpword|phppresentation/i, lvl: 'high', t: 'Fails ģenerēts ar programmēšanas bibliotēku', d: 'Šādas bibliotēkas cilvēki ikdienā nelieto; tās izmanto AI rīki un skripti, kas dokumentu uzraksta paši.' },
  { re: /gamma\.app|\bgamma\b|tome\.app|beautiful\.ai|slidesai|magicslides|plus ai|presentations\.ai|decktopus|pitch\.com|copilot|gemini|claude|perplexity|jasper|writesonic|quillbot/i, lvl: 'high', t: 'AI prezentāciju/teksta rīks metadatos', d: 'Metadatos minēts AI satura ģenerēšanas rīks.' },
  { re: /reportlab|weasyprint|wkhtmltopdf|pdf-lib|jspdf|fpdf|tcpdf|mpdf|pdfkit|headless ?chrome|puppeteer|playwright|pandoc|latex|xetex|pdftex/i, lvl: 'med', t: 'PDF ģenerēts ar programmu', d: 'PDF izveidots ar programmēšanas rīku, nevis eksportēts no Word/PowerPoint/Canva. Bieži tā PDF taisa AI rīki.' },
];

// Teksta pazīmes. Katrai: regex, līmenis, nosaukums, skaidrojums
const TEXT_SIGNALS = [
  { id:'utm-ai', re: /utm_source=(chatgpt\.com|openai|perplexity|copilot|gemini|claude)[^\s"'<>)]*/gi, lvl:'high', t:'Saite ar AI izsekošanas parametru', d:'Saites beigās ir utm_source=chatgpt.com (vai cita AI rīka nosaukums). Šādu parametru pievieno AI, kad tas iesaka avotu — saite kopēta no AI atbildes.' },
  { id:'utm', re: /\?utm_source(?:=(?:c|ch|cha|chat|chatg|chatgp|chatgpt)?)?(?=[\s"'<>)&]|$)/gim, lvl:'med', t:'Saite ar apgrieztu “utm_source” parametru', d:'Saites beigās ir apgriezts “?utm_source” — bieži tā ir AI atlieka (…?utm_source=chatgpt.com), kam nogriezta beigu daļa. Pārbaudi pilno saiti.' },
  { id:'share-google', re: /share\.google\/[\w-]+/gi, lvl:'low', t:'share.google saite', d:'Saīsināta Google kopīgošanas saite — bieži no Google meklētāja AI režīma vai lietotnes. Avots nav redzams.' },
  { id:'md-bold', re: /\*\*[^*\n]{2,80}\*\*/g, lvl:'high', t:'Markdown treknraksts **…**', d:'Zvaigznītes ap vārdiem ir ChatGPT formatējums. Tekstu iekopēja no AI bez pārlasīšanas.' },
  { id:'md-ital', re: /(^|[\s(])\*[“"„A-ZĀ-Ža-zā-ž][^*\n]{1,60}\*(?=[\s,.;:)]|$)/g, lvl:'high', t:'Markdown slīpraksts *…*', d:'Viena zvaigznīte ap vārdu (piem., *“Tēvija”*) — ChatGPT formatējums, iekopēts tieši.' },
  { id:'md-head', re: /(^|\n)\s{0,3}#{2,4}\s+\S.{2,80}/g, lvl:'high', t:'Markdown virsraksts ###', d:'Restītes virsraksta priekšā — AI atbildes formatējums.' },
  { id:'placeholder', re: /\[(gads|vārds|uzvārds|datums|autors|nosaukums|saite|avots|lappuse|lpp\.?|izdevējs|pilsēta|year|name|date|author|title|insert[^\]]*|your [^\]]*|URL)\]/gi, lvl:'high', t:'Neaizpildīta veidnes vieta […]', d:'AI uzrakstīja veidni ar aizpildāmām vietām (piem., [gads]), un tās palika neaizpildītas.' },
  { id:'lorem', re: /lorem ipsum|dolor sit amet/gi, lvl:'med', t:'Lorem ipsum aizpildteksts', d:'Sagataves aizpildteksts nav nomainīts.' },
  { id:'ai-meta-lv', re: /(saites ir aktīvas|uz tām var noklikšķināt|avotu saites ir klikšķināmas|saites ir klikšķināmas|secinājums veidots,? (pārstāstot|balstoties)|pārstāsts no avota|informācija (pieejama|pārbaudīta) (uz )?\d{1,2}\.|piezīme: izmantota informācija|kopēts teksts jāliek pēdiņās|pārstāstītam tekstam pēdiņas|ievadiet (tēmu|savu|šeit)|šeit (ir|būtu) (jūsu|tavs)|jūsu prezentācija|nomainiet (šo|ar)|aizstājiet ar|pielāgojiet (pēc|savai))/gi, lvl:'high', t:'AI paskaidrojums vai instrukcija tekstā', d:'Teikums, ko raksta AI (par saitēm, avotu pārstāstu vai norādījumi lietotājam), nevis skolēns par savu darbu.' },
  { id:'ai-meta-en', re: /(as an ai( language)? model|i hope this helps|here is (a|the|your)|certainly!|feel free to|let me know if|in this presentation, we will|knowledge cutoff)/gi, lvl:'high', t:'AI frāze angliski', d:'Tipiska AI tērzēšanas frāze, iekopēta tekstā.' },
  { id:'ai-meta-ru', re: /(как языковая модель|надеюсь, это поможет|вот (ваш|пример)|конечно!)/gi, lvl:'high', t:'AI frāze krieviski', d:'Tipiska AI tērzēšanas frāze krievu valodā.' },
  { id:'ru-ui', re: /маркер списка|рисунок \d|заголовок слайда|текст слайда|объект \d/gi, lvl:'med', t:'Krievu UI teksts iekopēts', d:'Piem., “Маркер списка” — saraksta zīmes apraksts, kas iekopēts no citas programmas/AI ar krievu valodas iestatījumiem.' },
  { id:'year-list', re: /(^|\n|[.!?]\s)1\. gad(ā|s|u)(?=[\s,.;:]|$)/g, lvl:'low', t:'“1. gadā” — iespējams pazudis gadskaitlis', d:'Ja te bija gadskaitlis (piem., 1880. gadā), Markdown to pārvērta par saraksta numuru “1.” — tipiska kļūda, kopējot no ChatGPT.' },
  { id:'citations', re: /\[\d{1,2}\](\s*\[\d{1,2}\]){0,4}/g, lvl:'low', t:'Atsauces [1], [2] tekstā', d:'Numurētas atsauces pie katra teikuma — raksturīgas AI meklēšanas atbildēm. Pārbaudi, vai skolēns zina, kas ir katrs avots.', min:3 },
  { id:'emdash', re: /\s—\s/g, lvl:'low', t:'Daudz garo domuzīmju “ — ”', d:'AI tekstos bieži lieto garo domuzīmi. Pati par sevi tā neko nepierāda.', min:6 },
];

/* ---------------- Palīgfunkcijas ---------------- */
function fmtSize(n){ if(n<1024) return n+' B'; if(n<1048576) return (n/1024).toFixed(1)+' KB'; return (n/1048576).toFixed(2)+' MB'; }
function fmtDate(d){ if(!d) return ''; const x = d instanceof Date ? d : new Date(d); if(isNaN(x)) return String(d);
  return x.toLocaleString('lv-LV',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}); }
function xml(str){ return new DOMParser().parseFromString(str, 'application/xml'); }
function firstText(doc, local){ const el = doc.getElementsByTagNameNS('*', local)[0]; return el ? el.textContent : null; }
function words(s){ return (s.match(/[\p{L}\p{N}]+/gu) || []).length; }
function snippet(text, idx, len){ const a = Math.max(0, idx-60), b = Math.min(text.length, idx+len+60);
  return (a>0?'…':'') + esc(text.slice(a, idx)) + '<mark>' + esc(text.slice(idx, idx+len)) + '</mark>' + esc(text.slice(idx+len, b)) + (b<text.length?'…':''); }
function decodeText(buf){
  const u8 = new Uint8Array(buf);
  if(u8[0]===0xFF && u8[1]===0xFE) return new TextDecoder('utf-16le').decode(u8);
  if(u8[0]===0xFE && u8[1]===0xFF) return new TextDecoder('utf-16be').decode(u8);
  try { return new TextDecoder('utf-8', {fatal:true}).decode(u8); } catch(e){ return new TextDecoder('windows-1257').decode(u8); }
}

/* MD5 (kompakts, ArrayBuffer) */
function md5(buf){
  const k=[],s=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  for(let i=0;i<64;i++) k[i]=Math.floor(Math.abs(Math.sin(i+1))*2**32)>>>0;
  const m=new Uint8Array(buf), l=m.length, n=(((l+8)>>>6)+1)*16, w=new Uint32Array(n);
  for(let i=0;i<l;i++) w[i>>2]|=m[i]<<((i%4)*8);
  w[l>>2]|=0x80<<((l%4)*8); w[n-2]=(l*8)>>>0; w[n-1]=Math.floor(l/536870912);
  let a=0x67452301,b=0xefcdab89,c=0x98badcfe,d=0x10325476;
  for(let i=0;i<n;i+=16){ let A=a,B=b,C=c,D=d;
    for(let j=0;j<64;j++){ let f,g;
      if(j<16){f=(B&C)|(~B&D);g=j;} else if(j<32){f=(D&B)|(~D&C);g=(5*j+1)%16;} else if(j<48){f=B^C^D;g=(3*j+5)%16;} else {f=C^(B|~D);g=(7*j)%16;}
      const t=D; D=C; C=B; const x=(A+f+k[j]+w[i+g])>>>0; B=(B+((x<<s[j])|(x>>>(32-s[j]))))>>>0; A=t; }
    a=(a+A)>>>0;b=(b+B)>>>0;c=(c+C)>>>0;d=(d+D)>>>0; }
  return [a,b,c,d].map(v=>[0,8,16,24].map(sh=>((v>>>sh)&255).toString(16).padStart(2,'0')).join('')).join('');
}
async function sha(algo, buf){
  if(!(window.crypto && crypto.subtle)) return '(nav pieejams — atver caur https vai localhost)';
  const h = await crypto.subtle.digest(algo, buf); return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

/* Faila tips pēc pirmajiem baitiem */
function sniff(u8, name){
  const h = n => [...u8.slice(0,n)].map(b=>b.toString(16).padStart(2,'0')).join(' ');
  const ext = (name.split('.').pop()||'').toLowerCase();
  if(u8[0]===0x50&&u8[1]===0x4B&&u8[2]===0x03&&u8[3]===0x04) return {fam:'zip', label:'ZIP konteiners (Office Open XML / ZIP)', hex:h(16)};
  if(u8[0]===0xD0&&u8[1]===0xCF&&u8[2]===0x11&&u8[3]===0xE0) return {fam:'ole', label:'OLE2 / vecais Office formāts (.doc/.ppt/.xls)', hex:h(16)};
  if(u8[0]===0x25&&u8[1]===0x50&&u8[2]===0x44&&u8[3]===0x46) return {fam:'pdf', label:'PDF', hex:h(16)};
  if(u8[0]===0xFF&&u8[1]===0xD8) return {fam:'img', label:'JPEG attēls', hex:h(16)};
  if(u8[0]===0x89&&u8[1]===0x50&&u8[2]===0x4E&&u8[3]===0x47) return {fam:'img', label:'PNG attēls', hex:h(16)};
  if(u8[0]===0x47&&u8[1]===0x49&&u8[2]===0x46) return {fam:'img', label:'GIF attēls', hex:h(16)};
  if(u8[0]===0x52&&u8[1]===0x49&&u8[2]===0x46&&u8[3]===0x46&&u8[8]===0x57&&u8[9]===0x45) return {fam:'img', label:'WEBP attēls', hex:h(16)};
  if(u8[4]===0x66&&u8[5]===0x74&&u8[6]===0x79&&u8[7]===0x70){ const br=String.fromCharCode(...u8.slice(8,12));
    if(/hei|mif|avif|heix|msf1/.test(br)) return {fam:'img', label:'HEIC/AVIF attēls ('+br+')', hex:h(16)}; return {fam:'media', label:'Video/audio (MP4/MOV/M4A — '+br.trim()+')', hex:h(16)}; }
  if((u8[0]===0x49&&u8[1]===0x49&&u8[2]===0x2A)||(u8[0]===0x4D&&u8[1]===0x4D&&u8[3]===0x2A)) return {fam:'img', label:'TIFF attēls', hex:h(16)};
  if(u8[0]===0x42&&u8[1]===0x4D) return {fam:'img', label:'BMP attēls', hex:h(16)};
  if(u8[0]===0x49&&u8[1]===0x44&&u8[2]===0x33) return {fam:'media', label:'Audio (MP3/ID3)', hex:h(16)};
  if(u8[0]===0x52&&u8[1]===0x49&&u8[2]===0x46&&u8[3]===0x46&&u8[8]===0x57&&u8[9]===0x41) return {fam:'media', label:'Audio (WAV)', hex:h(16)};
  if(u8[0]===0x4F&&u8[1]===0x67&&u8[2]===0x67&&u8[3]===0x53) return {fam:'media', label:'Audio/video (OGG)', hex:h(16)};
  if(u8[0]===0x1A&&u8[1]===0x45&&u8[2]===0xDF&&u8[3]===0xA3) return {fam:'media', label:'Video (MKV/WebM)', hex:h(16)};
  if(u8[0]===0x37&&u8[1]===0x7A&&u8[2]===0xBC) return {fam:'arch', label:'7z arhīvs', hex:h(16)};
  if(u8[0]===0x52&&u8[1]===0x61&&u8[2]===0x72) return {fam:'arch', label:'RAR arhīvs', hex:h(16)};
  if(u8[0]===0x7B&&u8[1]===0x5C&&u8[2]===0x72&&u8[3]===0x74) return {fam:'text', label:'RTF dokuments', hex:h(16)};
  if(['txt','md','csv','tsv','html','htm','json','xml','rtf','log','srt'].includes(ext)) return {fam:'text', label:'Teksta fails (.'+ext+')', hex:h(16)};
  // heuristika: vai izskatās pēc teksta
  let bin=0; for(let i=0;i<Math.min(u8.length,2048);i++){ const b=u8[i]; if(b===0||(b<9)||(b>13&&b<32)) bin++; }
  if(bin<5) return {fam:'text', label:'Teksts (noteikts pēc satura)', hex:h(16)};
  return {fam:'other', label:'Nezināms formāts', hex:h(16)};
}

/* ZIP centrālās direktorijas lasītājs — OS, laiki, failu saraksts */
function readZipDir(u8){
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for(let i=u8.length-22; i>=Math.max(0,u8.length-65557); i--){ if(dv.getUint32(i,true)===0x06054b50){ eocd=i; break; } }
  if(eocd<0) return null;
  const count = dv.getUint16(eocd+10,true); let p = dv.getUint32(eocd+16,true);
  const entries=[]; const td = new TextDecoder();
  for(let k=0;k<count && p+46<=u8.length;k++){
    if(dv.getUint32(p,true)!==0x02014b50) break;
    const made = dv.getUint16(p+4,true), t=dv.getUint16(p+12,true), d=dv.getUint16(p+14,true);
    const nl=dv.getUint16(p+28,true), xl=dv.getUint16(p+30,true), cl=dv.getUint16(p+32,true);
    const usize = dv.getUint32(p+24,true);
    const name = td.decode(u8.subarray(p+46,p+46+nl));
    const dt = `${((d>>9)&127)+1980}-${String((d>>5)&15).padStart(2,'0')}-${String(d&31).padStart(2,'0')} ${String(t>>11).padStart(2,'0')}:${String((t>>5)&63).padStart(2,'0')}:${String((t&31)*2).padStart(2,'0')}`;
    entries.push({name, os: made>>8, dt, usize});
    p += 46+nl+xl+cl;
  }
  return entries;
}
const OSNAME = {0:'MS-DOS/Windows',3:'Unix (Linux/macOS)',10:'Windows NTFS',19:'macOS',11:'MVS'};

/* ---------------- Rezultāta objekts ---------------- */
function newResult(name, size){
  return { id: Date.now().toString(36)+Math.random().toString(36).slice(2,8), addedAt: new Date().toISOString(), name, size, kind:'', sniff:null, hashes:{}, meta:[], units:[], links:[], media:[], signals:[], zip:null, thumb:null, notes:[], text:'' };
}
const addMeta = (r, sec, k, v, flag) => { if(v!==null && v!==undefined && v!=='') r.meta.push([sec,k,v,flag||'']); };
const addSig = (r, lvl, t, d, ev) => { if(!r.signals.some(s=>s.t===t && s.ev===ev)) r.signals.push({lvl,t,d,ev:ev||''}); };

function checkGenerators(r, value, field){
  if(!value) return;
  for(const g of GENERATORS){ if(g.re.test(value)){ addSig(r, g.lvl, g.t, g.d, field+': '+esc(value)); return; } }
}

/* Teksta pazīmes visiem formātiem; units = [{label, text, notes}] */
function scanText(r){
  const parts = [];
  r.units.forEach(u => { parts.push({where:u.label, text:u.text||''}); if(u.notes) parts.push({where:u.label+' (piezīmes)', text:u.notes}); });
  r.links.forEach(l => parts.push({where:'Saite ('+(l.where||'')+')', text:l.url}));
  for(const s of TEXT_SIGNALS){
    const hits=[];
    for(const p of parts){ s.re.lastIndex=0; let m; while((m=s.re.exec(p.text))){ hits.push({where:p.where, sn:snippet(p.text, m.index, m[0].length)}); if(m[0].length===0) s.re.lastIndex++; if(hits.length>40) break; } }
    if(hits.length >= (s.min||1)){
      const ev = hits.slice(0,4).map(h=>`<span class="evl" data-where="${esc(h.where)}"><a class="goto" title="Atvērt šo vietu darbā">[${esc(h.where)}]</a> ${h.sn}</span>`).join('\n') + (hits.length>4?`\n… vēl ${hits.length-4}`:'');
      addSig(r, s.lvl, s.t + (hits.length>1?` (${hits.length}×)`:''), s.d, ev);
    }
  }
  // Kirilica latīņu vārdā (jaukts raksts) — kopēšanas pazīme
  const mixed=[]; for(const p of parts){ const re=/[A-Za-zĀ-ž]+[Ѐ-ӿ]+[A-Za-zĀ-ž]*|[Ѐ-ӿ]+[A-Za-zĀ-ž]+/g; let m; while((m=re.exec(p.text))&&mixed.length<6){ if(/[a-zā-ž]/i.test(m[0])) mixed.push(`<span class="evl" data-where="${esc(p.where)}"><a class="goto" title="Atvērt šo vietu darbā">[${esc(p.where)}]</a> ${snippet(p.text,m.index,m[0].length)}</span>`); } }
  if(mixed.length) addSig(r,'low','Kirilicas burti latviešu vārdā', 'Vārdā sajaukti latīņu un krievu burti (piem., “patriotismа”). Tas rodas, rakstot ar krievu tastatūru vai kopējot no krieviska avota — nav AI pierādījums.', mixed.join('\n'));
  // Turnitin stila “karodziņi”: aizvietoti burti (grieķu, armēņu) un neredzamas rakstzīmes
  { const rep=[], inv=[]; let invN=0;
    for(const p of parts){
      const re=/[A-Za-zĀ-ž]*[Ͱ-Ͽ\u0530-\u058F][A-Za-zĀ-ž\u0370-\u03FF\u0530-\u058F]*/g; let m;
      while((m=re.exec(p.text)) && rep.length<6){ if(/[A-Za-zĀ-ž]/.test(m[0]) || /[\u0530-\u058F]/.test(m[0])) rep.push(`<span class="evl" data-where="${esc(p.where)}"><a class="goto" title="Atvērt šo vietu darbā">[${esc(p.where)}]</a> ${esc(m[0])} — ${[...m[0]].filter(ch=>/[\u0370-\u03FF\u0530-\u058F]/.test(ch)).map(ch=>'U+'+ch.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')).join(', ')}</span>`); }
      const ir=/[A-Za-zĀ-ž0-9][\u200B-\u200D\u2060\uFEFF\u00AD\u180E][A-Za-zĀ-ž0-9]/g; let k;
      while((k=ir.exec(p.text))){ invN++; if(inv.length<5) inv.push(`<span class="evl" data-where="${esc(p.where)}"><a class="goto" title="Atvērt šo vietu darbā">[${esc(p.where)}]</a> ${esc(p.text.slice(Math.max(0,k.index-15),k.index+16).replace(/[\u200B-\u200D\u2060\uFEFF\u00AD\u180E]/g,'⟦·⟧'))}</span>`); }
    }
    if(rep.length) addSig(r,'med','Aizvietoti burti (grieķu / armēņu)', 'Latīņu burti aizstāti ar vizuāli identiskiem citu alfabētu burtiem — tā mēģina apiet plaģiāta pārbaudi (Turnitin to sauc “Replaced characters”).', rep.join('\n'));
    if(invN>=2) addSig(r,'med',`Neredzamas rakstzīmes vārdu vidū (${invN})`, 'Nulles platuma atstarpes vai mīkstās defises vārdu iekšpusē — neredz, bet tās “salauž” vārdus, lai teksts nesakristu ar avotu. Var rasties arī, kopējot no tīmekļa.', inv.join('\n'));
  }
  r.text = parts.map(p=>p.text).join('\n');
}

/* ---------------- Attēli (arī iekš Office failiem) ---------------- */
function pngChunks(u8){
  const out=[]; if(!(u8[0]===0x89&&u8[1]===0x50)) return out;
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); let p=8;
  while(p+8<=u8.length && out.length<60){ const len=dv.getUint32(p); const type=String.fromCharCode(...u8.subarray(p+4,p+8));
    if(['tEXt','iTXt','zTXt','caBX','eXIf'].includes(type)){
      let s=''; try{ s=new TextDecoder('latin1').decode(u8.subarray(p+8,p+8+Math.min(len,4000))).replace(/\0+/g,' = ').replace(/[^\x20-\x7E -￿=\n]/g,''); }catch(e){}
      out.push({type, text:s.slice(0,600)}); }
    if(type==='IEND') break; p+=12+len; }
  return out;
}
async function thumbDataURL(blob, max){
  try{ const bmp = await createImageBitmap(blob); const k=Math.min(1, max/Math.max(bmp.width,bmp.height));
    const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(bmp.width*k)); c.height=Math.max(1,Math.round(bmp.height*k));
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height); bmp.close&&bmp.close(); return c.toDataURL('image/jpeg',0.78); }catch(e){ return null; }
}
function bytesContain(u8, str){ const n=new TextEncoder().encode(str); outer: for(let i=0;i<=u8.length-n.length;i++){ for(let j=0;j<n.length;j++) if(u8[i+j]!==n[j]) continue outer; return true; } return false; }
async function analyzeImageBytes(u8, label){
  const info={label, fields:{}, ai:[]};
  try{
    const ex = await exifr.parse(u8, {tiff:true, exif:true, gps:true, xmp:true, iptc:true, icc:false, ihdr:true, jfif:true, mergeOutput:true, translateValues:true, reviveValues:true});
    if(ex){ for(const [k,v] of Object.entries(ex)){ if(v===undefined||v===null) continue; if(typeof v==='object' && !(v instanceof Date) && !Array.isArray(v)) continue;
      const val = v instanceof Date ? fmtDate(v) : Array.isArray(v) ? v.slice(0,8).join(', ') : String(v); if(val.length<300) info.fields[k]=val; } }
  }catch(e){}
  for(const c of pngChunks(u8)) info.fields['PNG '+c.type+(c.text.split(' = ')[0]?(': '+c.text.split(' = ')[0]):'')] = c.text.split(' = ').slice(1).join(' = ') || c.text;
  const blob = Object.entries(info.fields).map(([k,v])=>k+'='+v).join('\n');
  const AIRE = /\b(midjourney|dall[·\-\s]?e|stable ?diffusion|automatic1111|comfyui|novelai|invokeai|firefly|adobe ai|openai|chatgpt|gpt-4o|gpt-image|sora|imagen|gemini|bing image creator|designer\.microsoft|leonardo\.ai|ideogram|flux(\.1)?|runwayml|trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|made with ai|ai[- ]generated|negative prompt|cfg scale)\b/i;
  const m = blob.match(AIRE); if(m) info.ai.push({lvl:'high', t:'AI ģenerēta attēla metadati', ev:m[0]});
  if(/(^|\n)PNG (tEXt|iTXt): (parameters|prompt|workflow)/i.test(blob)) info.ai.push({lvl:'high', t:'PNG satur ģenerēšanas uzvedni (prompt/parameters)', ev:''});
  const probe = u8.length>6e6 ? u8.subarray(0,6e6) : u8;
  if(bytesContain(probe,'c2pa')) info.ai.push({lvl:'med', t:'C2PA satura izcelsmes manifests', ev:'Attēlā ir C2PA (Content Credentials) dati — tos pievieno AI ģeneratori (OpenAI, Adobe Firefly, Google u.c.) un dažas kameras. Pārbaudi ar contentcredentials.org/verify.'});
  if(info.fields.latitude || info.fields.GPSLatitude) info.gps = `${info.fields.latitude||info.fields.GPSLatitude}, ${info.fields.longitude||info.fields.GPSLongitude}`;
  return info;
}

/* ---------------- Office Open XML (docx/pptx/xlsx) ---------------- */
async function analyzeOOXML(r, u8){
  const zip = await JSZip.loadAsync(u8);
  const has = p => !!zip.file(p);
  const read = async p => zip.file(p) ? zip.file(p).async('string') : null;
  const dir = readZipDir(u8);
  let type = has('ppt/presentation.xml') ? 'pptx' : has('word/document.xml') ? 'docx' : has('xl/workbook.xml') ? 'xlsx' : 'zip';
  r.kind = {pptx:'PowerPoint prezentācija (.pptx)', docx:'Word dokuments (.docx)', xlsx:'Excel darbgrāmata (.xlsx)', zip:'ZIP arhīvs'}[type];

  // --- metadati
  const core = await read('docProps/core.xml'), app = await read('docProps/app.xml'), custom = await read('docProps/custom.xml');
  const M = {};
  if(core){ const d=xml(core); for(const k of ['title','subject','creator','keywords','description','lastModifiedBy','revision','created','modified','lastPrinted','category','contentStatus','language','identifier']) M[k]=firstText(d,k); }
  if(app){ const d=xml(app); for(const k of ['Application','AppVersion','TotalTime','Words','Characters','Paragraphs','Slides','Notes','HiddenSlides','Pages','Lines','Company','Manager','Template','PresentationFormat','DocSecurity']) M[k]=firstText(d,k); }
  addMeta(r,'Dokumenta īpašības','Autors (creator)',M.creator); addMeta(r,'Dokumenta īpašības','Pēdējais saglabāja',M.lastModifiedBy);
  addMeta(r,'Dokumenta īpašības','Izveidots',M.created?fmtDate(M.created)+'  ('+M.created+')':null); addMeta(r,'Dokumenta īpašības','Mainīts',M.modified?fmtDate(M.modified)+'  ('+M.modified+')':null);
  addMeta(r,'Dokumenta īpašības','Pēdējo reizi drukāts',M.lastPrinted); addMeta(r,'Dokumenta īpašības','Revīzija',M.revision);
  addMeta(r,'Dokumenta īpašības','Nosaukums',M.title); addMeta(r,'Dokumenta īpašības','Tēma',M.subject); addMeta(r,'Dokumenta īpašības','Apraksts',M.description); addMeta(r,'Dokumenta īpašības','Atslēgvārdi',M.keywords); addMeta(r,'Dokumenta īpašības','Kategorija',M.category);
  addMeta(r,'Programma','Lietotne',M.Application); addMeta(r,'Programma','Versija',M.AppVersion); addMeta(r,'Programma','Uzņēmums',M.Company); addMeta(r,'Programma','Vadītājs',M.Manager); addMeta(r,'Programma','Sagatave',M.Template);
  addMeta(r,'Programma','Rediģēšanas laiks (TotalTime)', M.TotalTime!=null ? M.TotalTime+' min' : null);
  addMeta(r,'Programma','Vārdi / rindkopas (pēc app.xml)', M.Words!=null ? `${M.Words} / ${M.Paragraphs??'?'}` : null);
  addMeta(r,'Programma','Slaidi / piezīmes / slēptie', M.Slides!=null ? `${M.Slides} / ${M.Notes??0} / ${M.HiddenSlides??0}` : null);
  addMeta(r,'Programma','Lappuses', M.Pages);
  if(custom){ const d=xml(custom); [...d.getElementsByTagNameNS('*','property')].forEach(p=>addMeta(r,'Pielāgotās īpašības',p.getAttribute('name'),p.textContent)); }
  const canvaOrigin = M.created==='2006-08-16T00:00:00Z';
  const canvaEdited = canvaOrigin && parseInt(M.TotalTime||'0',10)>0;
  const canvaId = /^DA[\w-]{9}$/.test(M.identifier||'') ? M.identifier : null;
  r.facts = { creator:M.creator, lastBy:M.lastModifiedBy, app: canvaOrigin ? (canvaEdited ? 'Canva → '+(M.Application||'Office') : 'Canva (eksports)') : M.Application,
    created: canvaOrigin?null:M.created, modified: canvaOrigin&&!canvaEdited?null:M.modified, totalTime: canvaOrigin&&!canvaEdited?null:M.TotalTime, canvaId };
  if(canvaId){ addMeta(r,'Canva','Dizaina ID', canvaId); addMeta(r,'Canva','Dizaina saite (atvērs tikai īpašnieks/kopīgotie)', 'https://www.canva.com/design/'+canvaId); }

  checkGenerators(r, M.creator, 'Autors'); checkGenerators(r, M.lastModifiedBy, 'Pēdējais saglabāja'); checkGenerators(r, M.Application, 'Lietotne'); checkGenerators(r, M.description, 'Apraksts');
  if(M.description && /generated by/i.test(M.description)) addSig(r,'high','Aprakstā “generated by …”','Dokumenta aprakstā norādīts ģenerators.', esc(M.description));

  // --- sagatavju pirkstu nospiedumi
  const isCanva = canvaOrigin;
  if(canvaEdited) addSig(r,'info','Sākotnēji Canva, pēc tam rediģēts Office',`Fails eksportēts no Canva${canvaId?' (dizains '+canvaId+')':''} un vēlāk ${M.TotalTime} min rediģēts ${esc(M.Application||'Office')} programmā.`,'');
  else if(canvaOrigin) addSig(r,'info','Eksportēts no Canva',`Canva eksporta sagatave${canvaId?' (dizains '+canvaId+')':''}. Canva nesaglabā autoru un rediģēšanas laiku — pārbaudi saturu.`,'');
  if(M.created==='2013-01-27T09:14:16Z') addSig(r,'high','python-pptx sagataves izveides datums (2013-01-27 09:14:16)','Šis precīzais datums ir python-pptx noklusējuma sagatavē. Fails sākotnēji ģenerēts ar Python kodu (tā .pptx taisa ChatGPT), pat ja vēlāk atvērts un saglabāts PowerPoint.', 'created = '+M.created);
  if(M.created==='2013-12-23T23:15:00Z') addSig(r,'high','python-docx sagataves izveides datums','Šis datums ir python-docx noklusējuma sagatavē — dokuments ģenerēts ar kodu.', 'created = '+M.created);
  if(M.created && M.modified && !isCanva){ const mins=(new Date(M.modified)-new Date(M.created))/60000;
    addMeta(r,'Dokumenta īpašības','Starp izveidi un pēdējo maiņu', mins>=0 ? (mins<120? Math.round(mins)+' min' : (mins/60).toFixed(1)+' h') : 'mainīts PIRMS izveides', mins<0?'flag':''); }
  if(M.creator && M.lastModifiedBy && M.creator.trim() && M.lastModifiedBy.trim() && M.creator.trim()!==M.lastModifiedBy.trim())
    addSig(r,'info','Izveidoja un saglabāja dažādi lietotāji',`Autors “${esc(M.creator)}”, pēdējais saglabāja “${esc(M.lastModifiedBy)}”. Fails varētu būt saņemts no cita cilvēka vai cita datora.`,'');

  // --- ZIP struktūra
  if(dir){
    const oss=[...new Set(dir.map(e=>e.os))], times=[...new Set(dir.map(e=>e.dt))];
    r.zip = { entries: dir.length, os: oss.map(o=>OSNAME[o]||('OS '+o)).join(', '), times: times.length, sample: times.slice(0,3).join(' | ') };
    addMeta(r,'ZIP struktūra','Ierakstu skaits',dir.length); addMeta(r,'ZIP struktūra','Arhivēts sistēmā',r.zip.os); addMeta(r,'ZIP struktūra','Dažādi laiki ierakstos', times.length+(times.length<=3?'  ('+r.zip.sample+')':''));
    const office1980 = times.length===1 && times[0].startsWith('1980-01-01');
    const msApp = /microsoft/i.test(M.Application||''), noEdit = (M.TotalTime==='0'||M.TotalTime==null) && (M.Words==='0'||M.Words==null);
    if(office1980) addMeta(r,'ZIP struktūra','Interpretācija','1980-01-01 visiem ierakstiem — kā saglabā Microsoft Office (vai bibliotēka, kas to atdarina)');
    else if(times.length===1) addMeta(r,'ZIP struktūra','Interpretācija','Visi ieraksti vienā sekundē — fails uzrakstīts ar programmu (eksports/ģenerators), nevis saglabāts Office');
    if(oss.includes(3) && msApp && /office powerpoint|office word|excel$/i.test(M.Application||'') && !/macintosh/i.test(M.Application||''))
      addSig(r,'med','Arhīvs veidots Unix sistēmā, bet metadatos “Microsoft Office”','Windows Office neveido Unix ZIP. Visticamāk, fails ģenerēts serverī (AI rīks/skripts), un “Microsoft Office” ir tikai sagataves ieraksts.', `ZIP OS: ${esc(r.zip.os)}; Lietotne: ${esc(M.Application)}`);
    if(!isCanva && msApp && noEdit && times.length===1 && !office1980)
      addSig(r,'med','Nav saglabāts PowerPoint/Word programmā','Rediģēšanas laiks 0, vārdu skaits 0, visi ZIP ieraksti vienā sekundē — fails nav saglabāts Office programmā, bet uzrakstīts ar rīku (ģenerators, Google/cits eksports).', `TotalTime=${M.TotalTime}, Words=${M.Words}, ZIP laiks ${esc(times[0])}`);
    else if(!isCanva && msApp && M.TotalTime==='0' && type!=='xlsx')
      addSig(r,'low','Rediģēšanas laiks 0 minūtes','Fails nav ticis rediģēts Office programmā (vai tika eksportēts no citas programmas).', 'TotalTime=0');
  }

  // --- saturs
  if(type==='pptx') await pptxContent(r, zip, read);
  else if(type==='docx') await docxContent(r, zip, read);
  else if(type==='xlsx'){ try{ const wb=XLSX.read(u8,{type:'array'}); wb.SheetNames.forEach(n=>r.units.push({label:'Lapa: '+n, text:XLSX.utils.sheet_to_csv(wb.Sheets[n]).split('\n').slice(0,300).join('\n')})); }catch(e){ r.notes.push('Excel saturu neizdevās nolasīt: '+e.message); } }

  // vārdu skaita salīdzinājums
  const realWords = r.units.reduce((s,u)=>s+words(u.text||''),0);
  addMeta(r,'Saturs','Vārdu skaits tekstā (saskaitīts)', realWords);
  if(M.Words && +M.Words>0 && realWords>0 && Math.abs(+M.Words-realWords)/realWords>0.6) addMeta(r,'Saturs','Piezīme','app.xml vārdu skaits būtiski atšķiras no īstā — teksts mainīts ārpus Office vai metadati no citas versijas','flag');

  if(type==='pptx'||type==='docx') await commentScan(r, zip, read);
  if(type==='docx') { try{ await writingHistory(r, zip, read); }catch(e){ console.warn('vēsture', e); } }
  // --- mediji
  const media = Object.keys(zip.files).filter(p=>/\/media\//.test(p) && !zip.files[p].dir);
  for(const p of media.slice(0,60)){
    const b = await zip.file(p).async('uint8array');
    const it = {name:p.split('/').pop(), size:b.length, path:p};
    if(/\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(p)){
      it.url = await thumbDataURL(new Blob([b]), 320);
      if(b.length < 25e6){ const info = await analyzeImageBytes(b, it.name); it.info=info; info.ai.forEach(a=>addSig(r,a.lvl,a.t+' — '+it.name,'Attēls prezentācijā/dokumentā satur ģenerēšanas pazīmes.', esc(a.ev))); }
    }
    r.media.push(it);
  }
  if(media.length>60) r.notes.push(`Parādīti 60 no ${media.length} mediju failiem.`);
  const th = zip.file('docProps/thumbnail.jpeg') || zip.file('docProps/thumbnail.png');
  if(th) r.thumb = await thumbDataURL(new Blob([await th.async('uint8array')]), 480);

  // tēma (sagatave)
  const theme = Object.keys(zip.files).find(p=>/theme\/theme1\.xml$/.test(p));
  if(theme){ const t = await read(theme); const m = t && t.match(/<a:theme[^>]*name="([^"]*)"/); if(m){ addMeta(r,'Programma','Dizaina tēma',m[1]); r.facts.theme=m[1]; } }
  if(theme){ const tx = await read(theme) || '';
    const font = (tag) => ((tx.match(new RegExp('<a:'+tag+'>\\s*<a:latin typeface="([^"]*)"')) || [])[1] || '');
    const cs = (tx.match(/<a:clrScheme name="([^"]*)"/) || [])[1] || '', fs = (tx.match(/<a:fontScheme name="([^"]*)"/) || [])[1] || '';
    r.design = { theme: r.facts.theme || '', major: font('majorFont'), minor: font('minorFont'), colors: cs, fontScheme: fs };
    if(r.design.major || r.design.minor) addMeta(r,'Dizains','Tēmas fonti (virsraksti / teksts)', `${r.design.major||'–'} / ${r.design.minor||'–'}`);
    if(cs) addMeta(r,'Dizains','Krāsu shēma', cs);
    const layouts = Object.keys(zip.files).filter(p=>/slideLayouts\/slideLayout\d+\.xml$/.test(p)); const lnames=[];
    for(const lp of layouts.slice(0,40)){ const lx = await read(lp); const mm = lx && lx.match(/<p:cSld[^>]*name="([^"]*)"/); if(mm) lnames.push(mm[1]); }
    r.design.layouts = lnames; if(lnames.length) addMeta(r,'Dizains','Izkārtojumi (layouts)', lnames.length+': '+lnames.slice(0,8).join(', ')+(lnames.length>8?'…':''));
    r.design.verdict = designVerdict(r.design); if(r.design.verdict) addMeta(r,'Dizains','Salīdzinājums ar PowerPoint', r.design.verdict.t, r.design.verdict.flag?'flag':'');
  }
}

async function relsOf(zip, path){
  const rp = path.replace(/([^/]+)$/,'_rels/$1.rels'); const f = zip.file(rp); if(!f) return [];
  const d = xml(await f.async('string'));
  return [...d.getElementsByTagNameNS('*','Relationship')].map(e=>({id:e.getAttribute('Id'), type:(e.getAttribute('Type')||'').split('/').pop(), target:e.getAttribute('Target'), ext:e.getAttribute('TargetMode')==='External'}));
}
function resolvePath(base, target){ if(target.startsWith('/')) return target.slice(1); const parts=base.split('/'); parts.pop(); for(const seg of target.split('/')){ if(seg==='..') parts.pop(); else if(seg!=='.') parts.push(seg); } return parts.join('/'); }
const NS_A='http://schemas.openxmlformats.org/drawingml/2006/main';
function paraJoin(p, ns, tLocal){ let s=''; for(const e of p.getElementsByTagNameNS(ns,'*')){ if(e.localName===tLocal) s+=e.textContent; else if(e.localName==='br'||e.localName==='cr') s+='\n'; else if(e.localName==='tab') s+='\t'; } return s; }
function drawingText(doc){
  return [...doc.getElementsByTagNameNS(NS_A,'p')].map(p=>paraJoin(p,NS_A,'t')).filter(s=>s.trim()).join('\n');
}

async function pptxContent(r, zip, read){
  const pres = xml(await read('ppt/presentation.xml'));
  const prels = await relsOf(zip,'ppt/presentation.xml');
  r.slideIds = [...pres.getElementsByTagNameNS('*','sldId')].map(s=>+s.getAttribute('id')||0);
  { const sz = pres.getElementsByTagNameNS('*','sldSz')[0]; r.slideSize = sz ? { w: Math.round(+sz.getAttribute('cx')/3600)/100, h: Math.round(+sz.getAttribute('cy')/3600)/100 } : { w: 33.87, h: 19.05 }; }
  let order = [...pres.getElementsByTagNameNS('*','sldId')].map(s=>{ const rid=s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||s.getAttribute('r:id'); const rel=prels.find(x=>x.id===rid); return rel?resolvePath('ppt/presentation.xml',rel.target):null; }).filter(Boolean);
  if(!order.length) order = Object.keys(zip.files).filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a,b)=>parseInt(a.match(/\d+/))-parseInt(b.match(/\d+/)));
  r.slidePaths = order.slice();
  let i=0;
  for(const sp of order){
    i++; const sx = await read(sp); if(!sx) continue; const sd = xml(sx);
    const hidden = sd.documentElement.getAttribute('show')==='0';
    const rels = await relsOf(zip, sp);
    let notes='';
    const nrel = rels.find(x=>x.type==='notesSlide'); if(nrel){ const nx=await read(resolvePath(sp,nrel.target)); if(nx){ notes = drawingText(xml(nx)).split('\n').filter(l=>!/^\d+$/.test(l.trim())).join('\n'); } }
    rels.filter(x=>x.ext && x.type==='hyperlink').forEach(x=>r.links.push({url:x.target, where:'slaids '+i}));
    // attēlu alt teksti
    const alts=[...sd.getElementsByTagNameNS('*','cNvPr')].map(e=>e.getAttribute('descr')).filter(Boolean);
    // slaida elementi: attēli (alt teksts, nosaukums, novietojums), teksta lauki, ikonas, diagrammas, SmartArt, video
    { const R_NS='http://schemas.openxmlformats.org/officeDocument/2006/relationships', cm = v => Math.round((+v||0)/3600)/100;
      const lay = rels.find(x=>x.type==='slideLayout'); let layName='';
      r.slideLayoutOf = r.slideLayoutOf || {}; if(lay) r.slideLayoutOf[i] = resolvePath(sp, lay.target);
      const layPh = {};
      if(lay){ const lx = await read(resolvePath(sp,lay.target)); const mm = lx && lx.match(/<p:cSld[^>]*name="([^"]*)"/); layName = mm ? mm[1] : '';
        const phScan = (doc, only) => [...doc.getElementsByTagNameNS('*','sp'), ...doc.getElementsByTagNameNS('*','pic')].forEach(s=>{ const ph=s.getElementsByTagNameNS('*','ph')[0], xf=s.getElementsByTagNameNS('*','xfrm')[0]; if(!ph||!xf) return; const o=xf.getElementsByTagNameNS('*','off')[0], e=xf.getElementsByTagNameNS('*','ext')[0]; if(!o||!e) return; const box={x:cm(o.getAttribute('x')),y:cm(o.getAttribute('y')),w:cm(e.getAttribute('cx')),h:cm(e.getAttribute('cy'))}; const tk='t:'+(ph.getAttribute('type')||'body'); if(!layPh[tk]) layPh[tk]=box; if(ph.getAttribute('idx') && !only && !layPh['i:'+ph.getAttribute('idx')]) layPh['i:'+ph.getAttribute('idx')]=box; });
        // vispirms izkārtojums, tad galvenais slaids (master), no kura izkārtojums manto novietojumu
        if(lx){ const ld = xml(lx); phScan(ld, false); const lrels = await relsOf(zip, resolvePath(sp,lay.target)); const mr = lrels.find(x=>x.type==='slideMaster'); if(mr){ const mx = await read(resolvePath(resolvePath(sp,lay.target), mr.target)); if(mx) phScan(xml(mx), true); } }
        if(false && lx){ const ld = xml(lx); [...ld.getElementsByTagNameNS('*','sp'), ...ld.getElementsByTagNameNS('*','pic')].forEach(s=>{ const ph=s.getElementsByTagNameNS('*','ph')[0], xf=s.getElementsByTagNameNS('*','xfrm')[0]; if(!ph||!xf) return; const o=xf.getElementsByTagNameNS('*','off')[0], e=xf.getElementsByTagNameNS('*','ext')[0]; if(!o||!e) return; const box={x:cm(o.getAttribute('x')),y:cm(o.getAttribute('y')),w:cm(e.getAttribute('cx')),h:cm(e.getAttribute('cy'))}; layPh['t:'+(ph.getAttribute('type')||'body')]=layPh['t:'+(ph.getAttribute('type')||'body')]||box; if(ph.getAttribute('idx')) layPh['i:'+ph.getAttribute('idx')]=box; }); } }
      const boxOf = el => { const xf=[...el.children].find(c=>c.localName==='spPr'||c.localName==='grpSpPr'); const x2 = xf && xf.getElementsByTagNameNS('*','xfrm')[0]; const o=x2&&x2.getElementsByTagNameNS('*','off')[0], e=x2&&x2.getElementsByTagNameNS('*','ext')[0];
        if(o&&e) return {x:cm(o.getAttribute('x')),y:cm(o.getAttribute('y')),w:cm(e.getAttribute('cx')),h:cm(e.getAttribute('cy'))};
        const ph = el.getElementsByTagNameNS('*','ph')[0]; if(!ph) return null; const ty=ph.getAttribute('type')||'body', ix=ph.getAttribute('idx');
        return (ix && layPh['i:'+ix]) || layPh['t:'+ty] || (ty==='ctrTitle' && layPh['t:title']) || (ty==='subTitle' && layPh['t:body']) || null; };
      r.slideShapes = r.slideShapes || {};
      const zOrder = [...sd.getElementsByTagName('*')];
      r.slideShapes[i] = [...sd.getElementsByTagNameNS('*','sp'), ...sd.getElementsByTagNameNS('*','pic'), ...sd.getElementsByTagNameNS('*','graphicFrame')].map(el=>{
        const nv = el.getElementsByTagNameNS('*','cNvPr')[0]; const b = boxOf(el); if(!b) return null;
        const kind = el.localName==='pic' ? 'pic' : el.localName==='graphicFrame' ? 'frame' : 'text';
        let path=''; if(kind==='pic'){ const bl=el.getElementsByTagNameNS('*','blip')[0]; const rid=bl&&(bl.getAttributeNS(R_NS,'embed')||bl.getAttribute('r:embed')); const rel=rels.find(x=>x.id===rid); path = rel ? resolvePath(sp,rel.target) : ''; }
        const text = kind==='text' ? [...el.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(x=>x.textContent).join('')).filter(Boolean).join('\n') : '';
        const spPr=[...el.children].find(c=>c.localName==='spPr'); const fk = spPr ? [...spPr.children].map(c=>c.localName) : [];
        const fill = kind==='pic' ? 'pic' : fk.includes('noFill') ? 'none' : fk.includes('solidFill') ? (/<a:alpha val="([0-5]\d{0,4})"/.test(new XMLSerializer().serializeToString(spPr)) && +RegExp.$1<60000 ? 'semi' : 'solid') : fk.includes('gradFill') ? 'solid' : fk.includes('blipFill') ? 'pic' : (el.getElementsByTagNameNS('*','style')[0] && el.getElementsByTagNameNS('*','fillRef')[0] && el.getElementsByTagNameNS('*','fillRef')[0].getAttribute('idx')!=='0' ? 'solid' : 'none');
        const rprs = [...el.getElementsByTagNameNS('*','rPr')].filter(x=>x.parentNode && x.parentNode.localName==='r');
        const minSz = rprs.map(x=>+x.getAttribute('sz')||0).filter(Boolean).reduce((m,v)=>Math.min(m,v), 99999);
        const clr = x => { const c = x && x.getElementsByTagNameNS('*','srgbClr')[0]; return c ? c.getAttribute('val').toUpperCase() : ''; };
        const txtColors = [...new Set(rprs.map(x=>clr([...x.children].find(c=>c.localName==='solidFill'))).filter(Boolean))];
        const fillColor = spPr ? clr([...spPr.children].find(c=>c.localName==='solidFill')) : '';
        const alphaEl = (spPr && spPr.getElementsByTagNameNS('*','alpha')[0]) || el.getElementsByTagNameNS('*','alphaModFix')[0];
        const alpha = alphaEl ? (+alphaEl.getAttribute('val')||+alphaEl.getAttribute('amt')||0)/1000 : 100;
        // fonti pa rakstzīmēm (tēmas fonti +mj-lt / +mn-lt atrisina vēlāk)
        const fonts = {}, langs = {}; const isTitle = /title|ctrTitle/i.test((el.getElementsByTagNameNS('*','ph')[0]||{getAttribute:()=>''}).getAttribute('type')||'');
        const lstLat = el.getElementsByTagNameNS('*','lstStyle')[0] && el.getElementsByTagNameNS('*','lstStyle')[0].getElementsByTagNameNS('*','latin')[0];
        [...el.getElementsByTagNameNS('*','r')].forEach(run=>{ const tx=[...run.getElementsByTagNameNS('*','t')].map(x=>x.textContent).join(''); if(!tx.trim()) return; const rp=[...run.children].find(c=>c.localName==='rPr'); const lat = rp && [...rp.children].find(c=>c.localName==='latin');
          const f = (lat && lat.getAttribute('typeface')) || (lstLat && lstLat.getAttribute('typeface')) || (isTitle ? '+mj-lt' : '+mn-lt'); fonts[f]=(fonts[f]||0)+tx.length; const lg=(rp&&rp.getAttribute('lang'))||'?'; langs[lg]=(langs[lg]||0)+tx.length; });
        return { kind, name: nv&&nv.getAttribute('name')||'', id: nv&&nv.getAttribute('id')||'', hidden: nv&&nv.getAttribute('hidden')==='1', path, text, fill, z: zOrder.indexOf(el), minSz: minSz<99999 ? minSz/100 : 0, txtColors, fillColor, alpha, fonts, langs, cid: !!(nv && nv.parentNode && nv.getElementsByTagNameNS('*','creationId')[0]), ...b };
      }).filter(Boolean);
      const pics = [...sd.getElementsByTagNameNS('*','pic')].map(pc=>{ const nv=pc.getElementsByTagNameNS('*','cNvPr')[0], bl=pc.getElementsByTagNameNS('*','blip')[0], xf=pc.getElementsByTagNameNS('*','xfrm')[0], off=xf&&xf.getElementsByTagNameNS('*','off')[0], ext=xf&&xf.getElementsByTagNameNS('*','ext')[0];
        const rid = bl && (bl.getAttributeNS(R_NS,'embed')||bl.getAttribute('r:embed')); const rel = rels.find(x=>x.id===rid);
        const svg = [...pc.getElementsByTagNameNS('*','svgBlip')].length>0, crop = pc.getElementsByTagNameNS('*','srcRect')[0];
        return { path: rel ? resolvePath(sp,rel.target) : '', name: nv&&nv.getAttribute('name')||'', alt: nv&&nv.getAttribute('descr')||'', title: nv&&nv.getAttribute('title')||'', svg, cropped: !!(crop && [...crop.attributes].some(a=>+a.value)),
          x: off?cm(off.getAttribute('x')):null, y: off?cm(off.getAttribute('y')):null, w: ext?cm(ext.getAttribute('cx')):null, h: ext?cm(ext.getAttribute('cy')):null, video: [...pc.getElementsByTagNameNS('*','videoFile')].length>0, cid: !!(nv && nv.getElementsByTagNameNS('*','creationId')[0]), dpi: pc.getElementsByTagNameNS('*','useLocalDpi').length>0 }; });
      const sps = [...sd.getElementsByTagNameNS('*','sp')], txt = sps.filter(s=>s.getElementsByTagNameNS('*','txBody')[0] && (s.textContent||'').trim()).length;
      const gfs = [...sd.getElementsByTagNameNS('*','graphicData')].map(g=>g.getAttribute('uri')||'');
      r.slideInfo = r.slideInfo || {}; r.slideInfo[i] = { layout: layName, pics: pics.length, svg: pics.filter(p=>p.svg).length, text: txt, shapes: sps.length,
        charts: gfs.filter(u=>/chart/.test(u)).length, smartart: gfs.filter(u=>/diagram/.test(u)).length, tables: gfs.filter(u=>/table/.test(u)).length, video: pics.filter(p=>p.video).length };
      r.picInfo = r.picInfo || {}; pics.forEach(p=>{ if(p.path) (r.picInfo[p.path] = r.picInfo[p.path] || []).push({ ...p, slide: i, layout: layName }); });
    }
    r.mediaWhere = r.mediaWhere || {}; rels.filter(x=>!x.ext && x.type==='image').forEach(x=>{ const p=resolvePath(sp,x.target); (r.mediaWhere[p]=r.mediaWhere[p]||[]).push({where:'Slaids '+i, slide:i}); });
    r.units.push({label:`Slaids ${i}${hidden?' (SLĒPTS)':''}`, text:drawingText(sd), notes, alts});
  }
  // --- izkārtojumi un galvenie slaidi: attēli, saites, paslēpti un ārpus slaida novietoti elementi
  { const R_NS='http://schemas.openxmlformats.org/officeDocument/2006/relationships', cm = v => Math.round((+v||0)/3600)/100, Z = r.slideSize;
    const shapesOf = (doc, base, rls) => [...doc.getElementsByTagNameNS('*','sp'), ...doc.getElementsByTagNameNS('*','pic'), ...doc.getElementsByTagNameNS('*','graphicFrame'), ...doc.getElementsByTagNameNS('*','cxnSp')].map(el=>{
      const nv = el.getElementsByTagNameNS('*','cNvPr')[0], xf = el.getElementsByTagNameNS('*','xfrm')[0], o = xf&&xf.getElementsByTagNameNS('*','off')[0], e = xf&&xf.getElementsByTagNameNS('*','ext')[0];
      if(!o||!e) return null; const kind = el.localName==='pic' ? 'pic' : el.localName==='graphicFrame' ? 'frame' : 'text';
      let path=''; if(kind==='pic'){ const bl=el.getElementsByTagNameNS('*','blip')[0]; const rid=bl&&(bl.getAttributeNS(R_NS,'embed')||bl.getAttribute('r:embed')); const rel=rls.find(x=>x.id===rid); path = rel ? resolvePath(base,rel.target) : ''; }
      const hl = el.getElementsByTagNameNS('*','hlinkClick')[0]; const hrid = hl && (hl.getAttributeNS(R_NS,'id')||hl.getAttribute('r:id')); const hrel = hrid && rls.find(x=>x.id===hrid);
      const text = [...el.getElementsByTagNameNS('*','t')].map(x=>x.textContent).join(' ').trim();
      return { kind, name: nv&&nv.getAttribute('name')||'', hidden: nv&&nv.getAttribute('hidden')==='1', path, text, link: hrel&&hrel.ext ? hrel.target : '', isPh: !!el.getElementsByTagNameNS('*','ph')[0],
        x:cm(o.getAttribute('x')), y:cm(o.getAttribute('y')), w:cm(e.getAttribute('cx')), h:cm(e.getAttribute('cy')) };
    }).filter(Boolean);
    const outside = s => Z && (s.x+s.w <= 0.05 || s.y+s.h <= 0.05 || s.x >= Z.w-0.05 || s.y >= Z.h-0.05);
    const partly = s => Z && !outside(s) && (s.x < -0.3 || s.y < -0.3 || s.x+s.w > Z.w+0.3 || s.y+s.h > Z.h+0.3);
    r.layoutShapes = {}; const usage = {}; // izkārtojums -> slaidi
    for(const [k, sl] of Object.entries(r.slideLayoutOf||{})) (usage[sl] = usage[sl] || []).push(+k);
    const files = Object.keys(zip.files).filter(p=>/^ppt\/(slideLayouts\/slideLayout|slideMasters\/slideMaster)\d+\.xml$/.test(p));
    const odd = [];
    for(const lp of files){
      const lx = await read(lp); if(!lx) continue; const ld = xml(lx), rls = await relsOf(zip, lp);
      const isM = /slideMaster/.test(lp), name = (lx.match(/<p:cSld[^>]*name="([^"]*)"/)||[])[1] || (isM ? 'Galvenais slaids' : 'Izkārtojums');
      const shapes = shapesOf(ld, lp, rls); let slides = isM ? Object.keys(r.slideLayoutOf||{}).map(Number) : (usage[lp]||[]);
      r.layoutShapes[lp] = { name, master: isM, shapes, slides };
      const label = (isM ? 'Galvenais slaids' : 'Izkārtojums') + ` “${name}”`;
      shapes.filter(s=>s.kind==='pic' && s.path && !s.isPh).forEach(s=>{ r.mediaWhere = r.mediaWhere || {}; (r.mediaWhere[s.path] = r.mediaWhere[s.path] || []).push({ where: label + (slides.length ? ` — ${slides.length} slaidos` : ' — netiek lietots'), lay: lp, slide: slides[0]||0, name: s.name, off: outside(s)||partly(s) }); });
      rls.filter(x=>x.ext && x.type==='hyperlink').forEach(x=>{ r.links.push({ url:x.target, where: label }); checkGenerators(r, x.target, 'Saite sagatavē ('+label+')'); });
      shapes.filter(s=>!s.isPh && (s.hidden || outside(s) || partly(s))).forEach(s=>odd.push({ where: label, s, why: s.hidden ? 'paslēpts' : outside(s) ? 'ārpus slaida' : 'daļēji ārpus slaida' }));
    }
    Object.entries(r.slideShapes||{}).forEach(([n, S])=>{ (S||[]).forEach(s=>{ if(s.hidden || outside(s) || partly(s)) odd.push({ where:'Slaids '+n, s, why: s.hidden ? 'paslēpts' : outside(s) ? 'ārpus slaida' : 'daļēji ārpus slaida' }); }); });
    // nosegti elementi: izkārtojuma/galvenā slaida vai paša slaida elements, kam virsū ir necaurspīdīga forma
    const area = s => Math.max(0,s.w)*Math.max(0,s.h), inter = (a,b) => Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)) * Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
    const covers = (u, c) => area(u) > 0.05 && inter(u,c)/area(u) >= 0.7;
    const masterOf = {}; for(const lp of Object.keys(r.layoutShapes)){ if(/slideMaster/.test(lp)) continue; const lr = await relsOf(zip, lp); const mr = lr.find(x=>x.type==='slideMaster'); if(mr) masterOf[lp] = resolvePath(lp, mr.target); }
    r.covered = [];
    Object.entries(r.slideShapes||{}).forEach(([n, S])=>{
      const L = (r.slideLayoutOf||{})[n], M = L && masterOf[L];
      const under = [...((r.layoutShapes[L]||{}).shapes||[]).map(s=>({s, file:L})), ...((r.layoutShapes[M]||{}).shapes||[]).map(s=>({s, file:M}))].filter(x=>!x.s.isPh && (x.s.kind==='pic' || x.s.text) && !outside(x.s));
      const opaque = (S||[]).filter(c=>c.fill==='solid'||c.fill==='pic');
      under.forEach(u=>{ const c = opaque.find(c=>covers(u.s,c) && !(c.kind==='pic' && c.path && c.path===u.s.path)); if(c) r.covered.push({ slide:+n, under:u.s, underFile:u.file, cover:c, from: u.file===M ? 'galvenā slaida' : 'izkārtojuma' }); });
      (S||[]).filter(a=>a.kind==='pic' || a.text).forEach(a=>{ const c = opaque.find(c=>c!==a && c.z > a.z && covers(a,c)); if(c) r.covered.push({ slide:+n, under:a, underFile:(r.slidePaths||[])[n-1], cover:c, from:'slaida' }); });
    });
    if(r.covered.length){
      const sus = r.covered.some(c=>c.under.kind==='pic' && c.from!=='slaida') || r.covered.some(c=>/gamma|canva|made with|tome|beautiful|copilot|ai/i.test(c.under.name+' '+(c.under.text||'')+' '+(c.under.link||'')));
      addSig(r, sus ? 'high' : 'med', `Nosegts elements — virsū uzlikta forma (${r.covered.length})`, 'Zem citas necaurspīdīgas formas ir elements, ko prezentācijā neredz. Tā mēdz aizsegt AI rīka zīmi (piem., “Made with Gamma” sagatavē) vai citu saturu. “Iezīmēt PowerPoint” to padara redzamu.', esc(r.covered.slice(0,8).map(c=>`[Slaids ${c.slide}] ${c.from} ${c.under.kind==='pic'?'attēls':'teksts'} “${c.under.name}”${c.under.text?' — '+c.under.text.slice(0,40):''} nosegts ar “${c.cover.name}”`).join('\n')));
      addMeta(r,'Saturs','Nosegti elementi', r.covered.length, 'flag');
    }
    // --- Slēpto elementu kopsaraksts
    const H = r.hidden = [];
    const fileLabel = f => { const L = r.layoutShapes[f]; return L ? (L.master ? 'Galvenais slaids' : 'Izkārtojums')+` “${L.name}”` : ''; };
    const hpush = (o) => { if(!H.some(h=>h.name===o.name && h.slide===o.slide && h.file===o.file && h.why===o.why)) H.push(o); };
    odd.forEach(o=>{ const sm = o.where.match(/^Slaids (\d+)/); const file = sm ? (r.slidePaths||[])[+sm[1]-1] : Object.entries(r.layoutShapes).find(([p,L])=>L.shapes.includes(o.s))?.[0];
      const L = file && r.layoutShapes[file]; hpush({ type: o.why==='paslēpts'?'hidden':'outside', why: o.why, name:o.s.name, kind:o.s.kind, path:o.s.path, text:o.s.text, link:o.s.link, file, slide: sm ? +sm[1] : (L && L.slides[0]) || 0, where: o.where + (L && !sm ? (L.slides.length?` — ${L.slides.length} slaidos`:' — netiek lietots') : '') }); });
    (r.covered||[]).forEach(c=>hpush({ type:'covered', why:`nosegts ar “${c.cover.name}”`, name:c.under.name, kind:c.under.kind, path:c.under.path, text:c.under.text, link:c.under.link, file:c.underFile, slide:c.slide, where:`Slaids ${c.slide}${c.from!=='slaida'?' · '+fileLabel(c.underFile):''}`, cover:c.cover.name }));
    Object.entries(r.slideShapes||{}).forEach(([n,S])=>(S||[]).forEach(s=>{
      const w = 'Slaids '+n, base = { name:s.name, kind:s.kind, path:s.path, text:s.text, file:(r.slidePaths||[])[n-1], slide:+n, where:w };
      if(s.text && s.minSz && s.minSz < 4) hpush({ ...base, type:'tiny', why:`ļoti mazs teksts (${s.minSz} pt)` });
      if(s.w*s.h < 0.04 && (s.text || s.kind==='pic')) hpush({ ...base, type:'tiny', why:`ļoti mazs elements (${s.w}×${s.h} cm)` });
      if(s.alpha < 12 && (s.text || s.kind==='pic')) hpush({ ...base, type:'transparent', why:`gandrīz caurspīdīgs (${Math.round(s.alpha)}%)` });
      if(s.text && s.fillColor && s.txtColors.includes(s.fillColor)) hpush({ ...base, type:'samecolor', why:`teksta krāsa = fona krāsa (#${s.fillColor})` });
    }));
    // slēptie slaidi
    (r.units||[]).filter(u=>/\(SLĒPTS\)$/.test(u.label)).forEach(u=>{ const n=+u.label.match(/\d+/)[0]; hpush({ type:'hiddenslide', why:'slēpts slaids (prezentējot netiek rādīts)', name:u.label.replace(' (SLĒPTS)',''), kind:'slide', text:(u.text||'').slice(0,200), slide:n, file:(r.slidePaths||[])[n-1], where:'Slaids '+n }); });
    // iepakojumā ir, bet nekur netiek lietots
    { const used = new Set(); for(const p of Object.keys(zip.files).filter(p=>/_rels\/.*\.rels$/.test(p))){ const base = p.replace(/_rels\/(.*)\.rels$/,'$1'); (await relsOf(zip, base)).filter(x=>!x.ext).forEach(x=>used.add(resolvePath(base, x.target))); }
      (r.media||[]).filter(m=>!used.has(m.path)).forEach(m=>hpush({ type:'unused', why:'iepakojumā ir, bet netiek lietots (atlikums no citas prezentācijas vai rīka)', name:m.name, kind:'pic', path:m.path, slide:0, where:'Faila iekšpusē' })); }
    Object.entries(r.layoutShapes).filter(([p,L])=>!L.master && !L.slides.length).forEach(([p,L])=>L.shapes.filter(s=>!s.isPh && (s.kind==='pic' || (s.text && s.text.length>3))).forEach(s=>hpush({ type:'unusedlayout', why:'neizmantotā izkārtojumā (sagataves atlikums)', name:s.name, kind:s.kind, path:s.path, text:s.text, link:s.link, file:p, slide:0, where:fileLabel(p) })));
    if(H.length) addMeta(r,'Saturs','Slēptie elementi', H.length, 'flag');
    // paslēpti elementi slaidos
    r.hiddenOdd = odd;
    if(odd.length){
      addSig(r, 'med', `Paslēpti vai ārpus slaida novietoti elementi (${odd.length})`, 'Elementi, kurus prezentācijā neredz: paslēpti, novietoti ārpus slaida malām vai galvenajā slaidā/izkārtojumā. Tā mēdz paslēpt AI rīka zīmi (piem., “Made with Gamma”) vai liekus atlikumus.', esc(odd.slice(0,8).map(o=>`[${o.where}] ${o.s.name}${o.s.kind==='pic'?' (attēls)':''}${o.s.text?' “'+o.s.text.slice(0,50)+'”':''}${o.s.link?' → '+o.s.link:''} — ${o.why}`).join('\n')));
      addMeta(r,'Saturs','Paslēpti / ārpus slaida elementi', odd.length, 'flag');
    }
  }
  if(r.units.some(u=>u.notes)) addMeta(r,'Saturs','Slaidi ar runātāja piezīmēm', r.units.filter(u=>u.notes).length);
}

async function docxContent(r, zip, read){
  const NS_W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const paraText = d => [...d.getElementsByTagNameNS(NS_W,'p')].map(p=>paraJoin(p,NS_W,'t')).filter(s=>s.trim()).join('\n');
  const doc = xml(await read('word/document.xml'));
  // stili -> virsrakstu noteikšana, dokuments tiek dalīts pa nodaļām
  const smap = {}; const stx = await read('word/styles.xml');
  if(stx){ [...xml(stx).getElementsByTagNameNS(NS_W,'style')].forEach(st=>{ const id=st.getAttributeNS(NS_W,'styleId')||st.getAttribute('w:styleId'); const nm=st.getElementsByTagNameNS(NS_W,'name')[0]; const ol=st.getElementsByTagNameNS(NS_W,'outlineLvl')[0];
    smap[id] = { name:((nm&&(nm.getAttributeNS(NS_W,'val')||nm.getAttribute('w:val')))||'').toLowerCase(), ol: ol? +(ol.getAttributeNS(NS_W,'val')||ol.getAttribute('w:val')) : null }; }); }
  const isHead = p => { const ps=p.getElementsByTagNameNS(NS_W,'pStyle')[0]; const id=ps&&(ps.getAttributeNS(NS_W,'val')||ps.getAttribute('w:val')); const st=smap[id]||{name:(id||'').toLowerCase(),ol:null};
    if(/^(heading|virsraksts)\s?[1-3]$|^title$|^nosaukums$/.test(st.name.replace(/\s+/g,' ')) || /^(heading|virsraksts)[1-3]$/i.test(id||'')) return true;
    const ol=p.getElementsByTagNameNS(NS_W,'outlineLvl')[0]; const lvl = ol ? +(ol.getAttributeNS(NS_W,'val')||ol.getAttribute('w:val')) : st.ol; return lvl!=null && lvl<=2; };
  const body = doc.getElementsByTagNameNS(NS_W,'body')[0] || doc;
  const parts=[]; let cur={label:'Sākums', lines:[]}; const seenL={};
  const drels = await relsOf(zip,'word/document.xml'); r.mediaWhere = r.mediaWhere || {}; let picK = 0;
  for(const p of body.getElementsByTagNameNS(NS_W,'p')){ const t=paraJoin(p,NS_W,'t');
    for(const bl of p.getElementsByTagNameNS('*','blip')){ const rid=bl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')||bl.getAttribute('r:embed'); const rel=drels.find(x=>x.id===rid); const inl = !!(bl.closest && bl.closest('inline')); if(rel){ const mp=resolvePath('word/document.xml',rel.target); (r.mediaWhere[mp]=r.mediaWhere[mp]||[]).push({where:cur.label, k: inl ? picK : -1, near: t.trim().slice(0,80)}); } if(inl) picK++; }
    if(!t.trim()) continue;
    if(isHead(p) && t.trim().length<160){ if(cur.lines.length) parts.push(cur); let lab=t.trim().replace(/\s+/g,' ').slice(0,70); if(seenL[lab]){ seenL[lab]++; lab+=` (${seenL[lab]})`; } else seenL[lab]=1; cur={label:lab, lines:[], head:true}; }
    else cur.lines.push(t); }
  if(cur.lines.length) parts.push(cur);
  if(parts.length<=1) r.units.push({label:'Dokumenta teksts', text:(parts[0]?parts[0].lines:[]).join('\n')});
  else parts.forEach(pt=>r.units.push({label:pt.label, text:pt.lines.join('\n'), section:true}));
  if(parts.length>1) addMeta(r,'Saturs','Nodaļas (pēc virsrakstiem)', parts.length);
  for(const [p,l] of [['word/footnotes.xml','Zemsvītras piezīmes'],['word/endnotes.xml','Beigu piezīmes'],['word/comments.xml','Komentāri']]){ const x=await read(p); if(x){ const t=paraText(xml(x)); if(t.trim()) r.units.push({label:l, text:t}); } }
  // slēpts teksts Word: paslēpts (vanish), balts, ļoti mazs
  { r.hidden = r.hidden || []; let cur2 = 'Sākums';
    for(const p of body.getElementsByTagNameNS(NS_W,'p')){
      const st = p.getElementsByTagNameNS(NS_W,'pStyle')[0], sv = st && st.getAttributeNS(NS_W,'val'), pt = paraJoin(p,NS_W,'t').trim(); if(sv && /^(Heading|Virsraksts)/i.test(sv) && pt) cur2 = pt.slice(0,60);
      for(const run of p.getElementsByTagNameNS(NS_W,'r')){
        const rp = run.getElementsByTagNameNS(NS_W,'rPr')[0]; if(!rp) continue; const tx = [...run.getElementsByTagNameNS(NS_W,'t')].map(x=>x.textContent).join(''); if(!tx.trim()) continue;
        const has = n => rp.getElementsByTagNameNS(NS_W,n)[0], val = (n,a='val') => has(n) && has(n).getAttributeNS(NS_W,a);
        let why = '';
        if(has('vanish') && val('vanish')!=='0' && val('vanish')!=='false') why = 'paslēpts teksts (Word “Hidden”)';
        else if(/^FFFFFF$/i.test(val('color')||'') && !has('shd') && !has('highlight')) why = 'balts teksts (uz balta fona neredzams)';
        else if(+val('sz') && +val('sz') <= 4) why = `ļoti mazs teksts (${+val('sz')/2} pt)`;
        if(why){ const last = r.hidden[r.hidden.length-1]; if(last && last.where===cur2 && last.why===why) { last.text = (last.text+' '+tx).slice(0,300); } else r.hidden.push({ type:'hiddentext', why, name:'Teksts', kind:'text', text:tx.slice(0,300), where:cur2, slide:0 }); }
      }
    }
    if(r.hidden.length) addMeta(r,'Saturs','Slēptie elementi', r.hidden.length, 'flag');
  }
  // galvenes / kājenes: attēli un ūdenszīmes
  for(const hp of Object.keys(zip.files).filter(p=>/^word\/(header|footer)\d*\.xml$/.test(p))){
    const hx = await read(hp); if(!hx) continue; const hd = xml(hx), isH = /header/.test(hp), lab = isH ? 'Galvene' : 'Kājene';
    const wm = [...hd.getElementsByTagNameNS('*','shape')].filter(s=>/WaterMark/i.test(s.getAttribute('id')||'')||/WaterMark/i.test(s.getAttribute('o:spid')||''));
    const wmText = wm.map(s=>{ const tp=s.getElementsByTagNameNS('*','textpath')[0]; return tp ? tp.getAttribute('string') : ''; }).filter(Boolean);
    const hrels = await relsOf(zip, hp);
    [...hd.getElementsByTagNameNS('*','blip'), ...hd.getElementsByTagNameNS('*','imagedata')].forEach(bl=>{ const rid=bl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')||bl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||bl.getAttribute('r:embed')||bl.getAttribute('r:id'); const rel=hrels.find(x=>x.id===rid); if(rel){ const mp=resolvePath(hp,rel.target); const isWm = wm.some(s=>s.contains(bl)) || /behindDoc="1"/.test(hx); (r.mediaWhere[mp]=r.mediaWhere[mp]||[]).push({where: lab + (isWm?' (ūdenszīme)':''), header: isH ? 'h' : 'f', wm: isWm}); } });
    if(wmText.length){ addMeta(r,'Saturs','Ūdenszīme (teksts)', wmText.join(' · '), 'flag'); r.units.push({label: lab + ' (ūdenszīme)', text: wmText.join('\n'), wm:true}); }
    else if(wm.length) addMeta(r,'Saturs','Ūdenszīme (attēls)', lab, 'flag');
    const ht = paraText(hd).trim(); if(ht && !wmText.length && !r.units.some(u=>u.label===lab)) r.units.push({label: lab, text: ht});
  }
  // labojumu autori
  const authors = new Set(); [...doc.getElementsByTagNameNS(NS_W,'ins'),...doc.getElementsByTagNameNS(NS_W,'del')].forEach(e=>{ const a=e.getAttributeNS(NS_W,'author')||e.getAttribute('w:author'); if(a) authors.add(a); });
  const cx = await read('word/comments.xml'); if(cx){ [...xml(cx).getElementsByTagNameNS(NS_W,'comment')].forEach(e=>{ const a=e.getAttributeNS(NS_W,'author')||e.getAttribute('w:author'); if(a) authors.add(a+' (komentārs)'); }); }
  const people = await read('word/people.xml'); if(people){ [...xml(people).getElementsByTagNameNS('*','person')].forEach(e=>authors.add((e.getAttributeNS('*','author')||e.getAttribute('w15:author'))+' (people.xml)')); }
  if(authors.size) addMeta(r,'Saturs','Labojumu/komentāru autori',[...authors].join(', '));

  // rsid — saglabāšanas sesijas
  const st = await read('word/settings.xml');
  if(st){ const n = (st.match(/<w:rsid w:val=/g)||[]).length + (st.match(/<w:rsidRoot /g)||[]).length;
    addMeta(r,'Saturs','Word rediģēšanas sesijas (rsid)', n);
    const wc = r.units.reduce((a,u)=>a+words(u.text||''),0);
    if(n<=2 && wc>300) addSig(r,'low','Garš teksts ar 1–2 rediģēšanas sesijām',`Dokumentā ${wc} vārdi, bet Word to saglabājis tikai ${n} sesijās — teksts, visticamāk, ielīmēts vienā piegājienā.`, `rsid = ${n}`);
    if(n===0) addSig(r,'med','Nav Word rediģēšanas sesiju (rsid)','Word katrā saglabāšanā pievieno rsid. To trūkums nozīmē, ka dokuments nav saglabāts Word programmā (ģenerēts vai eksportēts).','');
  } else addSig(r,'med','Nav word/settings.xml','Dokumentam trūkst Word iestatījumu faila — tipiski ģenerētiem (python-docx u.c.) vai citu programmu eksportētiem failiem.','');
  const rels = await relsOf(zip,'word/document.xml'); rels.filter(x=>x.ext && x.type==='hyperlink').forEach(x=>r.links.push({url:x.target, where:'dokuments'}));
}

/* ---------------- Vecie formāti (OLE2: .doc .ppt .xls) ---------------- */
function readPropertySet(u8){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); const out={};
  if(u8.length<48) return out;
  const nsets=dv.getUint32(24,true); if(!nsets) return out;
  const off=dv.getUint32(44,true); const nprops=dv.getUint32(off+4,true);
  let cp=1252; const raw=[];
  for(let i=0;i<nprops && off+8+i*8+8<=u8.length;i++){ raw.push([dv.getUint32(off+8+i*8,true), dv.getUint32(off+12+i*8,true)]); }
  for(const [id,po] of raw){ if(id===1){ cp=dv.getUint16(off+po+4,true); } }
  const decName = cp===65001?'utf-8':cp===1200?'utf-16le':'windows-'+cp;
  for(const [id,po] of raw){ const p=off+po; if(p+4>u8.length) continue; const vt=dv.getUint16(p,true);
    try{
      if(vt===0x1E){ const len=dv.getUint32(p+4,true); let td; try{ td=new TextDecoder(decName); }catch(e){ td=new TextDecoder('windows-1252'); } out[id]=td.decode(u8.subarray(p+8,p+8+len)).replace(/\0+$/,''); }
      else if(vt===0x1F){ const len=dv.getUint32(p+4,true); out[id]=new TextDecoder('utf-16le').decode(u8.subarray(p+8,p+8+len*2)).replace(/\0+$/,''); }
      else if(vt===0x03){ out[id]=dv.getInt32(p+4,true); }
      else if(vt===0x02){ out[id]=dv.getInt16(p+4,true); }
      else if(vt===0x40){ const lo=dv.getUint32(p+4,true), hi=dv.getUint32(p+8,true); out[id]={ft: hi*4294967296+lo}; }
    }catch(e){}
  }
  return out;
}
const ftToDate = ft => new Date(ft/10000 - 11644473600000);
function utf16Runs(u8, min=5){
  const out=[]; let cur='';
  for(let i=0;i+1<u8.length;i+=2){ const c=u8[i]|(u8[i+1]<<8);
    if((c>=32&&c<0xD800&&c!==0xFFFF)||c===10||c===13){ cur+=String.fromCharCode(c); } else { if(cur.trim().length>=min && /\p{L}{3}/u.test(cur)) out.push(cur.trim()); cur=''; } }
  if(cur.trim().length>=min) out.push(cur.trim());
  return out;
}
async function analyzeOLE(r, u8){
  let cfb; try{ cfb = XLSX.CFB.read(u8,{type:'array'}); }catch(e){ r.notes.push('OLE struktūru neizdevās nolasīt: '+e.message); return; }
  const names = cfb.FullPaths.map(p=>p.split('/').filter(Boolean).pop()||'');
  const get = n => { const i=cfb.FullPaths.findIndex(p=>p.endsWith('/'+n)); return i>=0 ? cfb.FileIndex[i].content : null; };
  const isPpt = names.includes('PowerPoint Document'), isDoc = names.includes('WordDocument'), isXls = names.includes('Workbook')||names.includes('Book');
  r.kind = isPpt?'PowerPoint 97–2003 (.ppt)':isDoc?'Word 97–2003 (.doc)':isXls?'Excel 97–2003 (.xls)':'OLE2 konteiners';
  const si = get('\u0005SummaryInformation'), dsi = get('\u0005DocumentSummaryInformation');
  const S = si ? readPropertySet(new Uint8Array(si)) : {}, D = dsi ? readPropertySet(new Uint8Array(dsi)) : {};
  const T = v => v && v.ft ? fmtDate(ftToDate(v.ft)) : v;
  addMeta(r,'Dokumenta īpašības','Nosaukums',S[2]); addMeta(r,'Dokumenta īpašības','Tēma',S[3]); addMeta(r,'Dokumenta īpašības','Autors',S[4]); addMeta(r,'Dokumenta īpašības','Atslēgvārdi',S[5]); addMeta(r,'Dokumenta īpašības','Komentāri',S[6]);
  addMeta(r,'Dokumenta īpašības','Sagatave',S[7]); addMeta(r,'Dokumenta īpašības','Pēdējais saglabāja',S[8]); addMeta(r,'Dokumenta īpašības','Revīzija',S[9]);
  const edit = S[10] && S[10].ft!=null ? Math.round(S[10].ft/600000000) : null; addMeta(r,'Programma','Rediģēšanas laiks', edit!=null? edit+' min':null);
  addMeta(r,'Dokumenta īpašības','Izveidots',T(S[12])); addMeta(r,'Dokumenta īpašības','Saglabāts',T(S[13])); addMeta(r,'Dokumenta īpašības','Drukāts',T(S[11]));
  addMeta(r,'Programma','Lietotne',S[18]); addMeta(r,'Programma','Lappuses/slaidi',S[14]); addMeta(r,'Programma','Vārdi',S[15]); addMeta(r,'Programma','Uzņēmums',D[15]); addMeta(r,'Programma','Vadītājs',D[14]);
  r.facts={creator:S[4], lastBy:S[8], app:S[18], created:S[12]&&S[12].ft?ftToDate(S[12].ft).toISOString():null, modified:S[13]&&S[13].ft?ftToDate(S[13].ft).toISOString():null, totalTime:edit};
  checkGenerators(r,S[4],'Autors'); checkGenerators(r,S[8],'Pēdējais saglabāja'); checkGenerators(r,S[18],'Lietotne');
  if(S[4] && S[8] && S[4]!==S[8]) addSig(r,'info','Izveidoja un saglabāja dažādi lietotāji',`Autors “${esc(S[4])}”, pēdējais saglabāja “${esc(S[8])}”.`,'');
  addMeta(r,'Struktūra','Plūsmas', names.filter(Boolean).slice(0,40).join(', '));
  if(isXls){ try{ const wb=XLSX.read(u8,{type:'array'}); wb.SheetNames.forEach(n=>r.units.push({label:'Lapa: '+n, text:XLSX.utils.sheet_to_csv(wb.Sheets[n]).split('\n').slice(0,300).join('\n')})); }catch(e){} }
  else { const main = get(isPpt?'PowerPoint Document':'WordDocument'); const extra = isDoc ? (get('1Table')||get('0Table')) : null;
    let runs = main ? utf16Runs(new Uint8Array(main)) : [];
    if(isDoc && main){ // Word glabā tekstu arī 8-bitu formā
      const s8 = new TextDecoder('windows-1257').decode(new Uint8Array(main)).match(/[\p{L}\p{N}\p{P}\s]{25,}/gu)||[]; if(s8.join('').length > runs.join('').length) runs = s8.map(s=>s.trim()); }
    r.units.push({label:'Teksts (aptuveni — vecais formāts)', text:runs.join('\n')});
    r.notes.push('Vecajos formātos teksts izgūts aptuveni. Precīzākai pārbaudei atver failu PowerPoint/Word un saglabā kā .pptx/.docx.'); }
}

/* ---------------- PDF ---------------- */
let pdfjsLib = null;
async function loadPdfJs(){
  if(pdfjsLib) return pdfjsLib;
  pdfjsLib = await import('./lib/pdf.min.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.mjs', location.href).href;
  return pdfjsLib;
}
function pdfToISO(s){ if(!s) return null; const m=String(s).match(/D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+\-])?(\d{2})?'?(\d{2})?/); if(!m) return null;
  const d=new Date(`${m[1]}-${m[2]||'01'}-${m[3]||'01'}T${m[4]||'00'}:${m[5]||'00'}:${m[6]||'00'}${m[7]==='Z'||!m[7]?'Z':m[7]+(m[8]||'00')+':'+(m[9]||'00')}`); return isNaN(d)?null:d.toISOString(); }
function pdfDate(s){ if(!s) return null; const m=String(s).match(/D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+\-])?(\d{2})?'?(\d{2})?/); if(!m) return s;
  const iso=`${m[1]}-${m[2]||'01'}-${m[3]||'01'}T${m[4]||'00'}:${m[5]||'00'}:${m[6]||'00'}${m[7]==='Z'||!m[7]?'Z':m[7]+(m[8]||'00')+':'+(m[9]||'00')}`; const d=new Date(iso); return isNaN(d)?s:fmtDate(d)+'  ('+s+')'; }
async function analyzePDF(r, u8){
  r.kind='PDF dokuments';
  // neapstrādāta Info vārdnīca kā rezerve (strādā arī bez pdf.js)
  const head = new TextDecoder('latin1').decode(u8.length>3e6? new Uint8Array([...u8.subarray(0,1.5e6),...u8.subarray(u8.length-1.5e6)]) : u8);
  const incr = (head.match(/%%EOF/g)||[]).length; addMeta(r,'Struktūra','Saglabāšanas reizes (%%EOF)', incr, incr>1?'':'');
  if(incr>1) addMeta(r,'Struktūra','Interpretācija','PDF vairākkārt papildināts (inkrementāli saglabājumi) — mainīts pēc izveides');
  let lib; try{ lib = await loadPdfJs(); }catch(e){
    r.notes.push('PDF lasītājs neielādējās (atver rīku caur GitHub Pages vai lokālu serveri, ne kā failu no diska). Parādīti tikai pamata metadati.');
    for(const k of ['Author','Creator','Producer','CreationDate','ModDate','Title']){ const m=head.match(new RegExp('/'+k+'\\s*\\(([^)]*)\\)')); if(m) addMeta(r,'PDF Info',k, /Date/.test(k)?pdfDate(m[1]):m[1]); }
    return; }
  const pdf = await lib.getDocument({data:u8.slice()}).promise;
  const md = await pdf.getMetadata().catch(()=>({}));
  const I = md.info||{};
  addMeta(r,'PDF Info','Nosaukums',I.Title); addMeta(r,'PDF Info','Autors',I.Author); addMeta(r,'PDF Info','Tēma',I.Subject); addMeta(r,'PDF Info','Atslēgvārdi',I.Keywords);
  addMeta(r,'PDF Info','Izveidoja (Creator)',I.Creator); addMeta(r,'PDF Info','Producents (Producer)',I.Producer);
  addMeta(r,'PDF Info','Izveidots',pdfDate(I.CreationDate)); addMeta(r,'PDF Info','Mainīts',pdfDate(I.ModDate)); addMeta(r,'PDF Info','PDF versija',I.PDFFormatVersion);
  addMeta(r,'PDF Info','Lappuses',pdf.numPages);
  if(md.metadata){ try{ for(const [k,v] of Object.entries(md.metadata.getAll())) if(v && String(v).length<400) addMeta(r,'XMP metadati',k, Array.isArray(v)?v.join(', '):String(v)); }catch(e){} }
  r.facts={creator:I.Author, lastBy:null, app:[I.Creator,I.Producer].filter(Boolean).join(' / '), created:pdfToISO(I.CreationDate), modified:pdfToISO(I.ModDate), totalTime:null};
  checkGenerators(r,I.Author,'Autors'); checkGenerators(r,I.Creator,'Creator'); checkGenerators(r,I.Producer,'Producer');
  if(/canva/i.test((I.Creator||'')+(I.Producer||''))) addSig(r,'info','Eksportēts no Canva','PDF izveidots Canva. Autors ir Canva konta vārds — pārbaudi, vai tas sakrīt ar skolēnu.', I.Author?'Autors: '+esc(I.Author):'');
  if(/microsoft.*print to pdf/i.test(I.Producer||'')) addSig(r,'info','Izdrukāts uz “Microsoft Print to PDF”','PDF izveidots, drukājot no programmas — oriģinālā faila metadati zuduši.','');
  if(/skia\/pdf/i.test(I.Producer||'') && !/canva/i.test(I.Creator||'')) addSig(r,'info','PDF no pārlūka (Chrome “Saglabāt kā PDF”)','Izdrukāts no tīmekļa lapas vai tiešsaistes rīka (Google Docs, Canva u.c.).', esc(I.Producer));
  const pages = Math.min(pdf.numPages, 150);
  for(let p=1;p<=pages;p++){
    const pg = await pdf.getPage(p);
    const tc = await pg.getTextContent(); let txt=''; let lastY=null;
    for(const it of tc.items){ if(lastY!==null && Math.abs(it.transform[5]-lastY)>4) txt+='\n'; else if(txt && !txt.endsWith(' ') && !txt.endsWith('\n')) txt+=' '; txt+=it.str; lastY=it.transform[5]; }
    r.units.push({label:'Lappuse '+p, text:txt.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n')});
    const ann = await pg.getAnnotations(); ann.filter(a=>a.url).forEach(a=>r.links.push({url:a.url, where:'lpp. '+p}));
    if(p===1){ try{ const vp=pg.getViewport({scale:0.6}); const c=document.createElement('canvas'); c.width=vp.width; c.height=vp.height; await pg.render({canvasContext:c.getContext('2d'), viewport:vp}).promise; r.thumb=c.toDataURL('image/jpeg',0.8); }catch(e){} }
  }
  if(pdf.numPages>pages) r.notes.push(`Teksts nolasīts pirmajām ${pages} no ${pdf.numPages} lappusēm.`);
  // URL tekstā (Canva PDF saites bieži ir tikai teksts)
  const tot = r.units.map(u=>u.text).join('\n'); (tot.match(/https?:\/\/[^\s)"'<>]+/g)||[]).forEach(u=>{ if(!r.links.some(l=>l.url===u)) r.links.push({url:u, where:'teksts'}); });
  const realWords = words(tot); addMeta(r,'Saturs','Vārdu skaits tekstā', realWords);
  const ocrKey = r.name+'|'+r.size;
  if(realWords<20 && pdf.numPages>0 && OCR_TEXT.has(ocrKey)){
    r.units = OCR_TEXT.get(ocrKey); OCR_TEXT.delete(ocrKey); r.ocr = true;
    addMeta(r,'Saturs','Teksts iegūts ar OCR', `${r.units.length} lpp. atpazītas no attēla`);
    r.notes.push('Teksts atpazīts no attēla (OCR). Atpazīšanā var būt kļūdas, tāpēc valodas un stila pazīmes ir mazāk precīzas.');
  } else if(realWords<20 && pdf.numPages>0){
    r.ocrable = Math.min(pdf.numPages, OCR_MAX);
    r.notes.push('PDF gandrīz nav teksta — iespējams, tas ir skenēts vai teksts pārvērsts attēlos. Spied “Atpazīt tekstu (OCR)”, lai nolasītu tekstu no lappušu attēliem.');
  }
}

/* ---------------- Attēla fails ---------------- */
async function analyzeImage(r, u8, file){
  r.kind = r.sniff.label;
  const info = await analyzeImageBytes(u8, r.name);
  for(const [k,v] of Object.entries(info.fields)) addMeta(r,'Attēla metadati (EXIF/XMP/IPTC)',k,v);
  if(!Object.keys(info.fields).length) addMeta(r,'Attēla metadati (EXIF/XMP/IPTC)','—','Metadatu nav (noņemti — tā dara ekrānuzņēmumi, sociālie tīkli, tērzēšanas lietotnes un daudzi AI rīki)');
  info.ai.forEach(a=>addSig(r,a.lvl,a.t,'Attēlā atrastas AI ģenerēšanas vai satura izcelsmes pazīmes.', esc(a.ev)));
  const soft = info.fields.Software || info.fields.CreatorTool || ''; if(soft) checkGenerators(r, soft, 'Programma');
  if(info.gps){ const [la,lo]=info.gps.split(',').map(x=>parseFloat(x)); const osm = isFinite(la)&&isFinite(lo) ? `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=16/${la}/${lo}` : '';
    addSig(r,'info','Attēlā ir GPS koordinātes','Attēls uzņemts ar ierīci, kas saglabāja atrašanās vietu. Ievēro privātumu.', esc(info.gps)); if(osm) addMeta(r,'Atrašanās vieta','Karte (OpenStreetMap)', osm); }
  if(info.fields.Make || info.fields.Model) addSig(r,'info','Uzņemts ar kameru/tālruni', 'Metadatos ir ierīces ražotājs/modelis — liecina par īstu fotogrāfiju (metadatus var arī viltot).', esc([info.fields.Make,info.fields.Model].filter(Boolean).join(' ')));
  r.facts={creator:info.fields.Artist||info.fields.creator||null, lastBy:null, app:soft||null, created:info.fields.DateTimeOriginal||info.fields.CreateDate||null, modified:info.fields.ModifyDate||null};
  if(!/heic|avif|tiff/i.test(r.kind)) r.thumb = await thumbDataURL(file, 640);
}

/* ---------------- Teksta fails ---------------- */
async function analyzeTextFile(r, u8){
  r.kind = r.sniff.label;
  let t = decodeText(u8.buffer.slice(u8.byteOffset, u8.byteOffset+u8.byteLength));
  addMeta(r,'Teksts','Rakstzīmes', t.length); addMeta(r,'Teksts','Rindas', t.split('\n').length);
  if(/\.html?$/i.test(r.name) || /^\s*<(!doctype|html)/i.test(t)){
    const d = new DOMParser().parseFromString(t,'text/html');
    [...d.querySelectorAll('meta[name],meta[property]')].forEach(m=>addMeta(r,'HTML meta', m.getAttribute('name')||m.getAttribute('property'), m.getAttribute('content')));
    [...d.querySelectorAll('a[href]')].forEach(a=>r.links.push({url:a.getAttribute('href'), where:'html'}));
    const gen = d.querySelector('meta[name=generator]'); if(gen) checkGenerators(r, gen.content, 'generator');
    htmlSourceSignals(r, t, d);
    // teksts bez skriptiem/stiliem; prezentācijas sadalītas pa sadaļām (slaidiem)
    d.querySelectorAll('script,style,noscript,template,svg defs').forEach(el=>el.remove());
    const secs = [...d.querySelectorAll('section,.slide,article')].filter(el=>!el.parentElement.closest('section,.slide,article'));
    const txtOf = el => { const parts=[]; el.querySelectorAll('h1,h2,h3,h4,p,li,td,th,figcaption,blockquote,div.card,label,button,text,span.tag').forEach(x=>{ if(x.querySelector('p,li,h1,h2,h3,h4,div.card')) return; const v=(x.textContent||'').replace(/\s+/g,' ').trim(); if(v) parts.push(v); }); return [...new Set(parts)].join('\n') || (el.textContent||'').replace(/[ \t]+/g,' ').trim(); };
    if(secs.length>=2){ secs.forEach((el,i)=>{ const h=(el.querySelector('h1,h2,h3')||{}).textContent||''; r.units.push({label:`Slaids ${i+1}`, text:txtOf(el), title:h.trim().slice(0,60)}); }); addMeta(r,'HTML','Sadaļas / slaidi', secs.length);
      (t.match(/https?:\/\/[^\s)"'<>\]]+/g)||[]).forEach(u=>{ if(!r.links.some(l=>l.url===u)) r.links.push({url:u, where:'html'}); }); r.rawHtml = true; return; }
    t = d.body ? txtOf(d.body) : t;
  } else if(/^\{\\rtf/.test(t)){ const gm=t.match(/\{\\\*\\generator ([^;}]*)/); if(gm){ addMeta(r,'RTF','Ģenerators',gm[1]); checkGenerators(r,gm[1],'RTF generator'); } t = t.replace(/\\'[0-9a-f]{2}|\\[a-z]+-?\d* ?|[{}]/gi,''); }
  (t.match(/https?:\/\/[^\s)"'<>\]]+/g)||[]).forEach(u=>{ if(!r.links.some(l=>l.url===u)) r.links.push({url:u, where:'teksts'}); });
  r.units.push({label:'Saturs', text:t.slice(0, 400000)});
  addMeta(r,'Teksts','Vārdi', words(t));
}

/* ---------------- HTML pirmkoda AI pazīmes ---------------- */
const HTML_MODERN = [/text-wrap\s*:\s*balance/i, /\b100dvh\b|\b100svh\b/i, /clamp\(/i, /color-scheme\s*:/i, /prefers-reduced-motion/i, /:focus-visible/i, /\bmin-width\s*:\s*0\b/i, /scroll-snap-type/i, /color-mix\(/i, /\binset\s*:\s*0\b/i, /place-items\s*:/i, /font-variant-numeric/i, /accent-color/i, /aria-label=/i, /grid-template-columns\s*:\s*repeat\(/i, /backdrop-filter/i];
function htmlSourceSignals(r, src, d){
  const lines = src.split('\n').length;
  const comments = (src.match(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm)||[]);
  const ctext = comments.join('\n');
  const brief = ['VOICE','IDEA','PICTURE','COLOU?R(?: and TYPE)?','LAYOUT','TYPE','MOOD','AUDIENCE'].filter(k=>new RegExp('(^|\\n|\\*)\\s*'+k+'\\s*:', 'i').test(ctext));
  if(brief.length>=2) addSig(r,'high','AI dizaina uzdevuma komentārs pirmkodā', `Koda komentārā ir dizaina “brīfs” (${brief.join(', ')}) — šādu plānu pirms lapas izveides raksta AI rīki (piem., Claude, ChatGPT). Cilvēks to savā failā parasti neraksta.`, esc((ctext.match(/\/\*[\s\S]{0,400}?\*\//)||[''])[0].slice(0,380)));
  const aiName = ctext.match(/\b(claude|anthropic|chatgpt|openai|gpt-4o?|gemini|copilot|v0\.dev|lovable|bolt\.new|gamma\.app|cursor|windsurf|generated by ai|ai[- ]generated)\b/i);
  if(aiName) addSig(r,'high','AI rīka nosaukums koda komentāros', 'Pirmkoda komentāros minēts AI rīks.', esc(aiName[0]));
  const dividers = (src.match(/\/\*\s*[-=]{3,}\s*[^*\n]{2,50}?[-=]{3,}\s*\*\/|<!--\s*\d{1,2}(\s*[:\-–].{0,40})?\s*-->|\/\/\s*[-=]{4,}/g)||[]).length;
  if(dividers>=4) addSig(r,'med',`Ģenerēta koda struktūra: sadaļu dalītāju komentāri (${dividers})`, 'Komentāri kā “/* ---------- SADAĻA ---------- */” vai “<!-- 3 -->” pie katra slaida ir tipiski AI ģenerētam kodam.', '');
  const modern = HTML_MODERN.filter(re=>re.test(src)).length;
  if(modern>=7) addSig(r,'med',`Mūsdienīgu tīmekļa paņēmienu kopums (${modern} no ${HTML_MODERN.length})`, 'Vienā failā izmantoti daudzi jaunākie CSS/HTML paņēmieni (text-wrap: balance, 100dvh, clamp(), prefers-reduced-motion, aria-label…). Skolēna paša rakstītā lapā tas ir ļoti neparasti; AI rīki tos lieto pēc noklusējuma.', '');
  const scripts = [...d.querySelectorAll('script:not([src])')].map(x=>x.textContent).join('\n');
  const jsLines = scripts.split('\n').length, svgN = d.querySelectorAll('svg').length;
  if(/const\s+\$\s*=\s*\(?s\)?\s*=>\s*document\.querySelector/.test(scripts) || /\$\$\s*=\s*s\s*=>\s*\[\.\.\.document\.querySelectorAll/.test(scripts)) addSig(r,'low','Kompakti JavaScript palīgi ($, $$, cl, lerp…)', 'Kods rakstīts ļoti saspiestā, “eksperta” stilā (vienas rindas palīgfunkcijas). Pajautā, lai autors paskaidro kādu funkciju.', '');
  addMeta(r,'HTML','Koda rindas', lines); addMeta(r,'HTML','Iekļautais JavaScript (rindas)', jsLines); addMeta(r,'HTML','SVG grafikas', svgN); addMeta(r,'HTML','Komentāri', comments.length);
  if(lines>300 && (jsLines>150 || svgN>3)) addSig(r,'info',`Apjomīgs pašrakstīts kods (${lines} rindas, ${jsLines} JS rindas, ${svgN} SVG)`, 'Interaktīva lapa ar animācijām un modeļiem. Pajautā autoram paskaidrot, kā darbojas kāda animācija vai funkcija, un parādīt, kā viņš to rakstīja.', '');
  r.htmlCode = { lines, jsLines, svgN, comments:comments.length, modern, dividers, brief };
}

/* ---------------- Saites (Canva, Google u.c.) ---------------- */
function analyzeLink(url){
  const r = newResult(url, 0); r.kind='Saite'; r.isLink=true;
  let u; try{ u = new URL(url.trim()); }catch(e){ r.notes.push('Nederīga saite.'); return r; }
  addMeta(r,'Saite','Domēns',u.hostname); addMeta(r,'Saite','Ceļš',u.pathname);
  for(const [k,v] of u.searchParams) addMeta(r,'Parametri',k,v);
  r.links.push({url:u.href, where:'ievadīta saite'});
  const h = u.hostname.replace(/^www\./,'');
  if(/canva\.(com|site)$|canva\.link$/.test(h)){
    const m = u.pathname.match(/\/design\/([^/]+)\/([^/]+)\/(view|edit|watch|present)/);
    if(m){ addMeta(r,'Canva','Dizaina ID',m[1]); addMeta(r,'Canva','Piekļuves žetons',m[2]); addMeta(r,'Canva','Režīms',{view:'Skatīšanās (tikai lasīt)',edit:'Rediģēšana — skolēns iedeva rediģēšanas tiesības!',watch:'Video/prezentācija',present:'Prezentēšana'}[m[3]], m[3]==='edit'?'flag':''); }
    if(u.searchParams.get('utm_source')) addMeta(r,'Canva','Kā saite iegūta', {viewer:'Nokopēta no skatītāja režīma (Kopīgot → Saite)', sharebutton:'Kopīgot poga', editor:'No redaktora'}[u.searchParams.get('utm_source')] || u.searchParams.get('utm_source'));
    addSig(r,'info','Canva saturu pārlūks nevar nolasīt','Canva bloķē automātisku lasīšanu. Atver saiti → Kopīgot → Lejupielādēt → PDF (vai PPTX) un ievelc failu šeit. Lejupielādētajā PDF būs autora konta vārds un izveides laiks.','');
    r.open = u.href;
  } else if(/docs\.google\.com$/.test(h)){
    const m = u.pathname.match(/\/(presentation|document|spreadsheets)\/d\/([\w-]+)/);
    if(m){ const fmt={presentation:'pptx',document:'docx',spreadsheets:'xlsx'}[m[1]];
      r.download = `https://docs.google.com/${m[1]}/d/${m[2]}/export/${m[1]==='spreadsheets'?'?format=xlsx':fmt}`;
      if(m[1]!=='spreadsheets') r.download = `https://docs.google.com/${m[1]}/d/${m[2]}/export/${fmt}`;
      r.pdf = `https://docs.google.com/${m[1]}/d/${m[2]}/export/pdf`;
      addMeta(r,'Google','Dokumenta ID',m[2]);
      addSig(r,'info','Google fails — lejupielādē un pārbaudi','Spied “Lejupielādēt” zemāk (ja dokuments ir kopīgots, tiks lejupielādēts .'+fmt+'), tad ievelc failu šeit. Versiju vēsturi (kas un kad rakstīja) redzi Google: Fails → Versiju vēsture — tas ir labākais pierādījums, vai teksts ielīmēts vienā reizē.','');
    }
  } else if(/gamma\.app$|tome\.app$|beautiful\.ai$|pitch\.com$|prezi\.com$/.test(h)){
    addSig(r,/prezi/.test(h)?'info':'high', /prezi/.test(h)?'Prezi prezentācija':'AI prezentāciju rīka saite', /prezi/.test(h)?'Prezi saturu pārlūks nevar nolasīt — eksportē PDF.':'Šis serviss ģenerē prezentācijas ar AI no īsa apraksta.', esc(h));
  } else {
    addSig(r,'info','Ārēja saite','Saturu nolasīt pārlūks nevar (drošības ierobežojumi). Lejupielādē failu un ievelc to šeit.','');
    r.open = u.href;
  }
  scanText(r); return r;
}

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
  const sigRow = s => `<div class="sig"><span class="lvl ${s.lvl}">${LVL[s.lvl]}</span><span class="t">${s.t}<button class="sig-fb${s.wrong?' on':''}" data-t="${esc(unhtml(s.t))}" title="Atzīmēt kā kļūdainu pazīmi (žurnālam, rīka uzlabošanai)" aria-label="Kļūdaina pazīme">${I('flag')}</button></span><span class="d">${s.d}</span>${s.ev?`<span class="ev">${s.ev}</span>`:''}</div>`;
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
const VERSION = '2.20.0 · 2026-12-13';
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
