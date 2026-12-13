/* Failu pārbaude — viss notiek pārlūkā. Bibliotēkas: JSZip, exifr, SheetJS (CFB), pdf.js (ielādē pēc vajadzības). */
'use strict';
const VERSION = '2.21.0 · 2026-12-13';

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

/* Turpinājums: ck-formats.js, ck-ui.js, ck-events.js, ck-features.js (ielādē šajā secībā). */
