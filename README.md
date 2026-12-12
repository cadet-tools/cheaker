# CHEAKER — failu un satura pārbaude

Instruktoru un skolotāju rīks iesniegto darbu pārbaudei: **metadati, saturs, slēptās saites, attēli un AI/kopēšanas pazīmes** vienuviet.
Viss notiek pārlūkā — **faili netiek augšupielādēti**.

Izstrādātājs: **[CADET.LV](https://cadet.lv)**

## Atbalstītie formāti

| Formāts | Ko nolasa |
|---|---|
| PPTX, DOCX, XLSX | core/app/custom metadati, ZIP struktūra (OS, laiki), teksts pa slaidiem, runātāja piezīmes, slēptie slaidi, attēlu apraksti, slēptās saites, labojumu autori, Word rsid, iegultie attēli |
| PPT, DOC, XLS | OLE metadati (autors, saglabāja, laiki, rediģēšanas laiks, lietotne), teksts (aptuveni) |
| PDF | Info + XMP metadati, saglabāšanas reizes, teksts, saites, priekšskatījums |
| JPG, PNG, HEIC, WEBP, TIFF | EXIF, XMP, IPTC, GPS, PNG teksta bloki (AI uzvednes), C2PA |
| TXT, MD, CSV, HTML, RTF | teksts, saites, ģenerators |
| Saites | Canva (ID, režīms), Google Slides/Docs (lejupielādes saites) |

## Galvenās iespējas

- **Sānu navigators** — visi darbi ar krāsu pēc līmeņa; atverot darbu, iepriekšējais aizveras un tiek atzīmēts ✓ “skatīts”; meklēšana, filtrs, taustiņi N/P/Esc
- **❓ Jautājumi sarunai** — blokos (A tapšana, B pazīmes, C saturs, D faktu pārbaude ar atbildēm); atzīmes ✓/✗ sarunas laikā, labošana, dzēšana, savi jautājumi; automātiski no darba satura: tapšana, atrastās pazīmes, sarežģītākie teikumi un vārdi, faktu pārbaude ar atbildēm instruktoram
- **📊 Satura un stila analīze** — stila indekss 0–100 ar redzamiem rādītājiem (“Jēdziens: skaidrojums” rindas, teikumu vienveidība, AI frāzes, uzskaitījumi, domuzīmes, pēdiņas, cilvēka rakstības kļūdas)
- **Patstāvīga darba pazīmes** — ilgs rediģēšanas laiks, revīzijas, Word sesijas, piezīmes 1. personā (samazina punktus, lai neapvainotu godīgus)
- **Mapju ielāde ar progresa joslu** — poga vai ievilkšana, ietver apakšmapes, izlaiž sistēmas failus; pēc ielādes neviens darbs neatveras automātiski
- **Vairāku darbu atzīmēšana un dzēšana**
- **Darba skatītājs ar iezīmēm** — darbs atveras pārlūkā, analizētās vietas iekrāsotas, sānu saraksts pārlec uz vietu
- **Valoda un loģika** — Hunspell latviešu pareizrakstība, valodas noteikšana (franc), leksikas rādītāji, atkārtojumi, pretrunīgi fakti
- **HTML pirmkoda AI pazīmes** — dizaina uzdevuma komentāri, ģenerēta koda struktūra
- **Pilna ExifTool analīze** (ExifTool 13.42 kā WebAssembly, pēc pieprasījuma) — visi metadati jebkuram failam, arī video/audio; rediģēšanas vēsture, GPS ar OpenStreetMap saiti; AI pēdas automātiski pievienojas pazīmēm
- **Vietas atvēršana** — uzspiežot uz vietas pazīmē vai jautājumā, atveras darba teksts tajā vietā ar iezīmētu fragmentu; PDF — arī pati lappuse ar iezīmējumu; Word dokumenti dalīti pa nodaļām
- **E — Pētījums un argumentācija** gariem/pētnieciskiem darbiem: mērķis, uzdevumi, hipotēze, metodes, dalībnieki, secinājumi, citētākie autori, jēdzieni (ar atbildēm no darba); satura rādītājs un literatūras saraksts analīzē izslēgti
- **📚 Akadēmiskā darba pārbaude** (Word/PDF ar ≥1500 vārdiem) — apjoms pa nodaļām, struktūra (ievada elementi, secinājumi, avotu saraksts), **atsauces tekstā ↔ avotu saraksts** (atsauces bez avota — iespējami izdomāti avoti; necitēti avoti), avotu saraksta kvalitāte (secība, dublikāti, DOI, datumi, jaukti stili), tabulu/attēlu numerācija, noformējuma sīkumi, **terminoloģija un valoda** (paralēli lietoti jēdzieni, nevēlami vārdi, saīsinājumi bez atšifrējuma). Pārbaudīts uz 13 reāliem darbiem. Modulis `academic.js` ir kopīgs ar [Terminālis](https://github.com/cadet-tools/TEACHING-PANEL) paneli
- **Savienojums ar Terminālis paneli** — students panelī spiež “Pārbaudīt CHEAKER”, darbs atveras šeit (fails tiek nodots pārlūka ietvaros ar `postMessage`, bez servera), un rezultāta kopsavilkums atgriežas panelī
- **Darbību un analīzes žurnāls** (cilne “Žurnāls”) — analīzes rezultāti, kļūdas, atzīmes, labojumi, kļūdainās pazīmes, neskaidri jautājumi, atsauksmes; eksports JSON (ar anonimizāciju) rīka uzlabošanai
- **Kopīgs Canva dizains** starp vairākiem darbiem (dizaina ID)

## Ko atklāj

- `utm_source=chatgpt.com` saitēs (arī paslēptās saitēs zem teksta)
- Autors/lietotne **OpenAI**, python-pptx sagatave (*Steve Canny*, `2013-01-27 09:14:16`), python-docx, PptxGenJS u.c.
- Faili, kas nav saglabāti Office (rediģēšanas laiks 0, Unix ZIP ar “Microsoft Office”)
- Markdown pēdas (`**…**`, `*…*`, `###`), neaizpildītas veidnes (`[gads]`), AI instrukcijas tekstā
- AI attēlu metadati un C2PA
- Līdzības starp vairākiem failiem (kopīgs teksts, autors, sagatave)
- **Saglabāšana pārlūkā** (pēc izvēles, IndexedDB) — rezultāti un ziņas pieejami arī vēlāk
- **Dzēšana** ar apstiprinājumu katram failam vai visiem
- **📨 Kopsavilkums izglītojamajam** — gatavs nosūtīšanai ar vienu klikšķi: rezultāts, atrastās pazīmes, labais, sarunas rezultāts (no ✓/✗ atzīmēm), rediģējams

> Pazīmes nav pierādījums. Rīks palīdz atrast, ko pajautāt autoram.

## Lietošana

Atver: **https://cadet-tools.github.io/cheaker/** (pēc GitHub Pages ieslēgšanas).

Lokāli: `python3 -m http.server` šajā mapē un atver `http://localhost:8000`.
(Atverot `index.html` tieši no diska, PDF lasītājs neielādējas pārlūka drošības dēļ — pārējais strādā.)

## GitHub Pages ieslēgšana

Settings → Pages → Source: **Deploy from a branch** → Branch: `main` / `(root)` → Save.

## Privātums

Nav servera daļas, sīkdatņu vai analītikas. Pēc noklusējuma saglabāta tiek tikai tēma un paraksts (`localStorage`). Rezultātu saglabāšana pārlūkā (`IndexedDB`) ir jāieslēdz pašam. Pilna politika — rīkā, cilnē “Privātums”.

## Bibliotēkas (iekļautas mapē `lib/`)

- [JSZip](https://github.com/Stuk/jszip) 3.10 — MIT/GPLv3
- [pdf.js](https://github.com/mozilla/pdf.js) 6.5 — Apache 2.0
- [exifr](https://github.com/MikeKovarik/exifr) 7.1 — MIT
- [hunspell-asm](https://github.com/kwonoj/hunspell-asm) — MIT; [dictionary-lv](https://github.com/wooorm/dictionaries) — LGPL-2.1 (`lib/dict/`)
- [franc](https://github.com/wooorm/franc) — MIT
- [mammoth.js](https://github.com/mwilliamson/mammoth.js) — BSD-2
- [SheetJS](https://sheetjs.com) 0.18 — Apache 2.0
- [ExifTool](https://exiftool.org) 13.42 — Perl Artistic/GPL; WebAssembly ar [@uswriting/exiftool](https://github.com/uswriting/exiftool) un [zeroperl](https://github.com/uswriting/zeroperl) — Apache 2.0 (`lib/zeroperl.wasm`, ~25 MB, ielādē tikai pēc pieprasījuma)
