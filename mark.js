/* Iezīmēta kopija: CHEAKER atrastos elementus prezentācijā apvelk ar sarkanu rāmi un pieliek uzrakstu,
   paslēptos parāda, ārpus slaida esošos ievieto slaidā. Oriģināls netiek mainīts —
   PowerPoint atver JAUNU prezentāciju (PowerPoint 2021 un jaunāks), pārlūkā — lejupielāde. */
(function () {
  const P_NS = 'http://schemas.openxmlformats.org/presentationml/2006/main', A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const EMU = cm => Math.round(cm * 360000);
  const unhtml = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  function targets(r) {
    const T = []; // {file, name, reason, move}
    const add = (file, name, reason, move) => { if (!file || !name) return; const ex = T.find(t => t.file === file && t.name === name); if (ex) { if (!ex.reason.includes(reason)) ex.reason += '; ' + reason; ex.move = ex.move || move; } else T.push({ file, name, reason, move }); };
    // 1) pazīmju citāti slaidos
    (r.signals || []).filter(s => s.lvl !== 'ok' && s.lvl !== 'info').forEach(s => {
      const box = document.createElement('div'); box.innerHTML = s.ev || '';
      box.querySelectorAll('.evl[data-where]').forEach(l => { const w = l.dataset.where, sm = w.match(/^Slaids (\d+)$/); if (!sm) return; const n = +sm[1];
        const q = (l.querySelector('mark') || {}).textContent || ''; if (!q) return; const hit = window.slideTarget && slideTarget(r, n, { quote: q }).t; if (hit) add((r.slidePaths || [])[n - 1], hit.name, unhtml(s.t)); });
    });
    // 2) attēli ar AI pazīmēm
    (r.media || []).forEach(md => { if (!(md.info && md.info.ai && md.info.ai.length)) return; Object.entries(r.slideShapes || {}).forEach(([n, S]) => (S || []).filter(x => x.kind === 'pic' && x.path === md.path).forEach(x => add((r.slidePaths || [])[n - 1], x.name, 'attēlā AI pazīmes'))); });
    // 3) paslēpti / ārpus slaida (slaidos, izkārtojumos, galvenajā slaidā)
    (r.hiddenOdd || []).forEach(o => {
      let file = ''; const sm = o.where.match(/^Slaids (\d+)/); if (sm) file = (r.slidePaths || [])[+sm[1] - 1];
      else file = Object.entries(r.layoutShapes || {}).find(([p, L]) => L.shapes.includes(o.s))?.[0] || '';
      add(file, o.s.name, (o.s.text ? `“${o.s.text.slice(0, 40)}” — ` : '') + o.why + (o.s.link ? ' → ' + o.s.link : ''), o.why !== 'paslēpts' ? 'in' : 'show');
    });
    // 3b) mikroskopisks, caurspīdīgs, fona krāsā
    (r.hidden || []).filter(h => ['tiny', 'transparent', 'samecolor'].includes(h.type) && h.file).forEach(h => add(h.file, h.name, h.why));
    // 4) nosegti elementi: apakšējo iezīmē, virsējo padara caurspīdīgu
    (r.covered || []).forEach(c => { add(c.underFile, c.under.name, `nosegts ar “${c.cover.name}” (slaids ${c.slide})`); add((r.slidePaths || [])[c.slide - 1], c.cover.name, `šī forma sedz “${c.under.name}”`, 'unfill'); });
    return T;
  }
  function markXml(xmlText, list, Z) {
    const d = new DOMParser().parseFromString(xmlText, 'application/xml');
    const tree = d.getElementsByTagNameNS(P_NS, 'spTree')[0]; if (!tree) return xmlText;
    let maxId = 1; [...d.getElementsByTagNameNS(P_NS, 'cNvPr')].forEach(e => maxId = Math.max(maxId, +e.getAttribute('id') || 0));
    const els = [...d.getElementsByTagNameNS(P_NS, 'sp'), ...d.getElementsByTagNameNS(P_NS, 'pic'), ...d.getElementsByTagNameNS(P_NS, 'graphicFrame'), ...d.getElementsByTagNameNS(P_NS, 'cxnSp')];
    let num = 0; const badges = [], legend = [];
    const sp = (spPr, body, name) => new DOMParser().parseFromString(`<p:sp xmlns:p="${P_NS}" xmlns:a="${A_NS}"><p:nvSpPr><p:cNvPr id="${++maxId}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${spPr}</p:spPr><p:txBody>${body}</p:txBody></p:sp>`, 'application/xml').documentElement;
    list.forEach(t => {
      const el = els.find(e => (e.getElementsByTagNameNS(P_NS, 'cNvPr')[0] || {}).getAttribute?.('name') === t.name); if (!el) return;
      const nv = el.getElementsByTagNameNS(P_NS, 'cNvPr')[0]; nv.removeAttribute('hidden');
      let spPr = [...el.children].find(c => c.localName === 'spPr'); if (!spPr) { spPr = d.createElementNS(P_NS, 'p:spPr'); el.appendChild(spPr); }
      // sarkans biezs rāmis
      [...spPr.children].filter(c => c.localName === 'ln').forEach(c => c.remove());
      const ln = d.createElementNS(A_NS, 'a:ln'); ln.setAttribute('w', '38100'); const sf = d.createElementNS(A_NS, 'a:solidFill'); const c = d.createElementNS(A_NS, 'a:srgbClr'); c.setAttribute('val', 'FF0000'); sf.appendChild(c); ln.appendChild(sf);
      const after = [...spPr.children].find(c => ['effectLst', 'effectDag', 'scene3d', 'sp3d', 'extLst'].includes(c.localName)); spPr.insertBefore(ln, after || null);
      if (t.move === 'unfill') { // virsējā forma: 15% necaurspīdīga + raustīts rāmis, lai zem tās redz
        [...spPr.children].filter(c => ['solidFill', 'gradFill', 'blipFill', 'pattFill'].includes(c.localName)).forEach(c => { const f = d.createElementNS(A_NS, 'a:solidFill'), cl = d.createElementNS(A_NS, 'a:srgbClr'), al = d.createElementNS(A_NS, 'a:alpha'); cl.setAttribute('val', 'FFFFFF'); al.setAttribute('val', '15000'); cl.appendChild(al); f.appendChild(cl); spPr.replaceChild(f, c); });
        const pd = d.createElementNS(A_NS, 'a:prstDash'); pd.setAttribute('val', 'dash'); ln.appendChild(pd);
        if (el.localName === 'pic') { const bf = [...el.children].find(c => c.localName === 'blipFill'); const bl = bf && bf.getElementsByTagNameNS(A_NS, 'blip')[0]; if (bl) { const a = d.createElementNS(A_NS, 'a:alphaModFix'); a.setAttribute('amt', '20000'); bl.appendChild(a); } }
      }
      // novietojums: ārpus slaida — ievieto slaida labajā apakšējā stūrī
      const xf = spPr.getElementsByTagNameNS(A_NS, 'xfrm')[0]; let x = 1, y = 1, w = 6, h = 2;
      if (xf) { const o = xf.getElementsByTagNameNS(A_NS, 'off')[0], e = xf.getElementsByTagNameNS(A_NS, 'ext')[0]; if (o && e) { x = +o.getAttribute('x') / 360000; y = +o.getAttribute('y') / 360000; w = +e.getAttribute('cx') / 360000; h = +e.getAttribute('cy') / 360000;
        if (t.move === 'in' && Z) { const nw = Math.min(w, Z.w * 0.4), nh = h * (nw / (w || 1)); x = Z.w - nw - 0.6; y = Z.h - nh - 0.6; w = nw; h = nh; o.setAttribute('x', EMU(x)); o.setAttribute('y', EMU(y)); e.setAttribute('cx', EMU(w)); e.setAttribute('cy', EMU(h)); } } }
      // numurēts aplītis elementa stūrī (sīks, lai nesedz saturu); apraksts — sānu sarakstā
      const no = ++num; let bx = Math.max(0, Math.min(x - 0.35, (Z ? Z.w : 33) - 0.9)), by = Math.max(0, Math.min(y - 0.35, (Z ? Z.h : 19) - 0.9));
      while (badges.some(b => Math.abs(b[0] - bx) < 0.9 && Math.abs(b[1] - by) < 0.9)) { bx += 0.95; if (bx > (Z ? Z.w : 33) - 0.9) { bx = 0.1; by += 0.95; } }
      badges.push([bx, by]);
      tree.appendChild(d.importNode(sp(`<a:xfrm><a:off x="${EMU(bx)}" y="${EMU(by)}"/><a:ext cx="${EMU(0.85)}" cy="${EMU(0.85)}"/></a:xfrm><a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln>`,
        `<a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="lv-LV" sz="1200" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${no}</a:t></a:r></a:p>`, 'CHEAKER nr ' + no), true));
      legend.push([no, t.reason]);
    });
    // sānu saraksts ārpus slaida labajā pusē: redzams rediģēšanas skatā, nerādās slaidrādē
    if (legend.length && Z) {
      const lw = 11, paras = legend.map(([n, why]) => `<a:p><a:pPr marL="0" indent="0"><a:spcAft><a:spcPts val="600"/></a:spcAft></a:pPr><a:r><a:rPr lang="lv-LV" sz="1100" b="1"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${n}. </a:t></a:r><a:r><a:rPr lang="lv-LV" sz="1100"><a:solidFill><a:srgbClr val="222222"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${xmlEsc(why.slice(0, 260))}</a:t></a:r></a:p>`).join('');
      tree.appendChild(d.importNode(sp(`<a:xfrm><a:off x="${EMU(Z.w + 0.4)}" y="0"/><a:ext cx="${EMU(lw)}" cy="${EMU(Math.max(Z.h, 2 + legend.length * 1.6))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFF4F4"/></a:solidFill><a:ln w="28575"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:ln>`,
        `<a:bodyPr wrap="square" lIns="144000" tIns="144000" rIns="144000" bIns="144000" anchor="t"><a:normAutofit/></a:bodyPr><a:p><a:r><a:rPr lang="lv-LV" sz="1400" b="1"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>CHEAKER — ${legend.length} atradumi šajā slaidā</a:t></a:r></a:p>${paras}`, 'CHEAKER saraksts'), true));
    }
    return new XMLSerializer().serializeToString(d);
  }
  function xmlEsc(v) { return String(v).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); }
  async function build(r) {
    const file = (typeof FILES !== 'undefined') && FILES.get(r.id); if (!file || !/pptx/i.test(r.kind || '')) throw new Error('iezīmēt var tikai PowerPoint (.pptx) prezentāciju');
    const T = targets(r); if (!T.length) throw new Error('nav elementu, ko iezīmēt');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const byFile = {}; T.forEach(t => (byFile[t.file] = byFile[t.file] || []).push(t));
    for (const [p, list] of Object.entries(byFile)) { const f = zip.file(p); if (!f) continue; zip.file(p, markXml(await f.async('string'), list, r.slideSize)); }
    return { zip, count: T.length };
  }
  window.ckMarkedCopy = async function (r, btn) {
    const say = m => { const b = document.querySelector('.office-bar .ob-t'); if (b) b.textContent = m; const s = document.getElementById('status'); if (s) s.textContent = m; };
    try {
      if (btn) btn.disabled = true; say('Veido iezīmētu kopiju…');
      const { zip, count } = await build(r);
      if (window.PowerPoint && PowerPoint.createPresentation && Office.context.requirements && Office.context.requirements.isSetSupported('PowerPointApi', '1.1')) {
        const b64 = await zip.generateAsync({ type: 'base64' });
        await PowerPoint.createPresentation(b64);
        say(`Atvērta iezīmēta kopija jaunā logā (${count} elementi sarkanā rāmī). Oriģināls nav mainīts.`);
      } else {
        const blob = await zip.generateAsync({ type: 'blob' }); const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = r.name.replace(/\.pptx$/i, '') + ' — CHEAKER iezīmes.pptx'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
        say(`Lejupielādēta iezīmēta kopija (${count} elementi sarkanā rāmī).`);
      }
    } catch (e) { say('Iezīmēšana: ' + e.message); }
    if (btn) btn.disabled = false;
  };
  window.ckMarkTargets = targets; window.ckMarkBuild = build;
})();
