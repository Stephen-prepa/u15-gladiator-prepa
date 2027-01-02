// Prépa U15 HBCCS — js/38-intention-guidee.js — dernière modification : version z151 (02/01/2027)
// ---------- Intention guidée (défense) + bouton « Exemple » du créateur de séance ----------
// Données d'une séance : crCur.intention_guidee = { on, sys, cas, arts: [articulations cochées], ck: { 'système|case|articulation': [comportements cochés] } }
// Listes partagées entre coachs (table app_settings, valeur = texte JSON) :
//   intention_systemes (liste de systèmes), intention_arts (liste d'articulations), intention_biblio ({ 'système|case|articulation': [comportements] })
var IG_SYS_DEF = ['la 0:6 de zone', 'la 0:6 HàH', 'la 1:5', 'la 3:3', 'la 2:4'];
var IG_ARTS_DEF = ['P1/P2', 'P2/P3 bas', 'P2/P3 haut'];
// cases du tableau à double entrée : [code, ligne (ballon), colonne (pivot), phrase de la problématique]
var IG_CAS = [
  ['cb-cp', 'côté ballon', 'côté pivot', 'côté ballon et côté pivot'],
  ['cb-op', 'côté ballon', 'opposé au pivot', 'côté ballon et à l\'opposé du pivot'],
  ['ob-cp', 'opposé ballon', 'côté pivot', 'à l\'opposé du ballon et côté pivot'],
  ['ob-op', 'opposé ballon', 'opposé au pivot', 'à l\'opposé du ballon et à l\'opposé du pivot']
];
var igDefOpen = true, igEdit = false, igAddOpen = '', igMsg = '';

function igParse(txt, def) { try { var v = JSON.parse(txt); return (v && typeof v === 'object') ? v : def; } catch (e) { return def; } }
function igList(key, def) { var v = igParse(typeof appSettings !== 'undefined' ? appSettings[key] : '', null); return Array.isArray(v) && v.length ? v : def.slice(); }
function igBiblio() { var v = igParse(typeof appSettings !== 'undefined' ? appSettings.intention_biblio : '', {}); return (v && !Array.isArray(v)) ? v : {}; }
function igG(p) { var g = p && p.intention_guidee; return (g && typeof g === 'object') ? g : null; }
function igEnsure() { if (!crCur) return null; if (!igG(crCur)) crCur.intention_guidee = { on: false, sys: '', cas: '', arts: [], ck: {} }; var g = crCur.intention_guidee; if (!Array.isArray(g.arts)) g.arts = []; if (!g.ck || typeof g.ck !== 'object') g.ck = {}; return g; }
function igKey(g, art) { return g.sys + '|' + g.cas + '|' + art; }
function igCasInfo(c) { for (var i = 0; i < IG_CAS.length; i++) { if (IG_CAS[i][0] === c) return IG_CAS[i]; } return null; }
function igRefresh() { var sy = window.scrollY; crRenderEditor(crCur); window.scrollTo(0, sy); }

// ----- Enregistrement des listes partagées : on relit la version du serveur, on applique le changement dessus, puis on réécrit (évite d'écraser un autre coach) -----
function igMut(key, def, fn) {
  var loc = igParse(appSettings[key], def); if (Array.isArray(def) && !Array.isArray(loc)) loc = def.slice();
  if (Array.isArray(def) && !loc.length) loc = def.slice();
  fn(loc); appSettings[key] = JSON.stringify(loc);
  igPersist(key, def, fn);
}
async function igPersist(key, def, fn) {
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/app_settings?select=value&key=eq.' + key, { headers: coachAuthHeaders() });
    var rows = r.ok ? await r.json() : [];
    var cur = igParse(rows[0] ? rows[0].value : '', def);
    if (Array.isArray(def) && (!Array.isArray(cur) || !cur.length)) cur = def.slice();
    fn(cur);
    var w = await fetch(SB_URL + '/rest/v1/app_settings?on_conflict=key', { method: 'POST', headers: Object.assign({}, coachAuthHeaders(), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify([{ key: key, value: JSON.stringify(cur), updated_at: new Date().toISOString() }]) });
    if (!w.ok) throw new Error('x');
    appSettings[key] = JSON.stringify(cur); igMsg = '';
  } catch (e) { igMsg = '⚠️ La liste n\'a pas pu être enregistrée pour les autres coachs. Réessaie.'; var m = document.getElementById('ig-msg'); if (m) m.textContent = igMsg; }
}

// ----- Texte écrit dans « Comportements attendus » à partir des cases cochées -----
function igGenLines(g) { // lignes écrites par les cases cochées (système + case + articulations choisis)
  var ci = igCasInfo(g.cas), out = [];
  if (g.sys && ci) g.arts.forEach(function (a) { (g.ck[igKey(g, a)] || []).forEach(function (t) { out.push(a + ' : ' + t); }); });
  return out;
}
function igStrip(text, gen) { // retire du texte les lignes générées (une fois chacune) : reste le texte écrit à la main
  var left = gen.slice(), keep = [];
  String(text || '').split('\n').forEach(function (l) { var k = left.indexOf(l.trim()); if (k >= 0) left.splice(k, 1); else keep.push(l); });
  return keep.join('\n');
}
function igLibre(g) { if (typeof g.libre !== 'string') g.libre = igStrip(crCur.comportements_attendus, igGenLines(g)); return g.libre; }
function igGenerate() { // « Comportements attendus » = texte libre + lignes cochées
  var g = igG(crCur); if (!g || !g.on) return;
  var parts = [], lib = igLibre(g).replace(/\s+$/, ''); if (lib.trim()) parts.push(lib);
  igGenLines(g).forEach(function (l) { parts.push(l); });
  crCur.comportements_attendus = parts.join('\n');
  var rc = crIntRich(), lh = rc.comportements_libre_h, gl = igGenLines(g);
  if (lh && crRichHas(lh) && crRichText(lh).trim() === lib.trim()) rc.comportements_attendus_h = lh + (gl.length ? '<br>' + gl.map(crEsc).join('<br>') : ''); else delete rc.comportements_attendus_h;
  crTouch();
}
function igGenHtml(g) { var l = igGenLines(g); return l.length ? l.map(crEsc).join('<br>') : '<i>rien de coché pour le moment</i>'; }

// ----- « Comportements attendus » : lignes numérotées (4 au départ, « + Ajouter une ligne ») ; la donnée reste un texte, une ligne par comportement -----
var igCmpRows = 0; // nombre de lignes demandées par « + Ajouter » (remis à 0 à l'ouverture d'une séance)
function igCmpSrc() { var g = igG(crCur); return (g && g.on) ? igLibre(g) : String(crCur.comportements_attendus || ''); }
function igCmpLines() { return igCmpSrc().split('\n').map(function (l) { return l.replace(/\s+$/, ''); }).filter(function (l) { return l.trim(); }); }
function igCmpRow(n, v, vh) { // v = texte, vh = même ligne mise en forme (z150 : zone G/I/S)
  return '<div class="ig-row"><span class="ig-n ig-grab" title="Glisse pour changer l\u2019ordre" onpointerdown="igCmpDrag(event,this)">' + n + '</span><div class="cr-in cr-rich ig-ci" contenteditable="true" role="textbox" data-ph="Un comportement observable" oninput="igCmpIn()" onkeydown="igCmpKey(event,this)" onpaste="igCmpPaste(event,this)">' + (vh != null ? vh : crEsc(v)) + '</div><button type="button" class="ig-x" title="Vider ou retirer la ligne" onclick="igCmpDel(this)">✕</button></div>';
}
function igCmpField() {
  var g = igG(crCur), on = !!(g && g.on), lines = igCmpLines(), hl = igCmpHtmlLines(), n = Math.max(4, lines.length, igCmpRows), h = '';
  h += '<label class="cr-lbl">4. Comportements attendus</label><div class="cr-rf-wrap"><div id="ig-cmp">';
  for (var i = 0; i < n; i++) h += igCmpRow(i + 1, lines[i] || '', (lines[i] && hl[i] != null) ? hl[i] : null);
  if (on) igGenLines(g).forEach(function (t, k) { h += '<div class="ig-row ig-gen-row"><span class="ig-n">' + (n + k + 1) + '</span><div class="ig-gentxt">' + crEsc(t) + ' <small>Défense</small></div></div>'; });
  h += '<button type="button" class="ig-chip add" id="ig-cmp-add" onclick="igCmpAdd()">+ Ajouter une ligne</button></div>' + crRichBar() + '</div>';
  if (on) h += '<div class="ig-sub" style="margin-top:4px;">Les lignes « Défense » viennent des cases cochées dans la zone Défense (décoche-les là-bas pour les retirer).</div>';
  return h;
}
// mêmes lignes, mises en forme (G/I/S) quand la version enregistrée correspond encore au texte
function igCmpHtmlLines() {
  var g = igG(crCur), rich = (g && g.rich) || {};
  if (g && g.on) return crFLines(igCmpSrc(), rich.comportements_libre_h);
  return crFLines(igCmpSrc(), rich.comportements_attendus_h);
}
function igCmpInputs() { return Array.prototype.slice.call(document.querySelectorAll('#ig-cmp .ig-ci')); }
// Glisser-déposer : on attrape le numéro de la ligne et on la fait monter ou descendre (souris ou doigt)
var igDrag = null;
function igCmpDrag(ev, handle) {
  if (ev.button !== undefined && ev.button > 0) return;
  var row = handle.parentNode; ev.preventDefault();
  igDrag = { row: row }; row.classList.add('ig-drag');
  // écoute sur toute la page : déplacer la ligne dans le DOM ferait perdre la « prise » sur la poignée
  document.addEventListener('pointermove', igCmpDragMove);
  document.addEventListener('pointerup', igCmpDragEnd);
  document.addEventListener('pointercancel', igCmpDragEnd);
}
function igCmpDragMove(ev) {
  if (!igDrag) return; var y = ev.clientY, rows = igCmpInputs().map(function (e) { return e.parentNode; }).filter(function (r) { return r !== igDrag.row; }), placed = false;
  for (var i = 0; i < rows.length; i++) { var b = rows[i].getBoundingClientRect(); if (y < b.top + b.height / 2) { if (igDrag.row.nextSibling !== rows[i]) rows[i].parentNode.insertBefore(igDrag.row, rows[i]); placed = true; break; } }
  if (!placed && rows.length) { var last = rows[rows.length - 1]; if (last.nextSibling !== igDrag.row) last.parentNode.insertBefore(igDrag.row, last.nextSibling); }
  igCmpRenum();
  if (y < 70) window.scrollBy(0, -14); else if (y > window.innerHeight - 70) window.scrollBy(0, 14); // défilement en bord d'écran
}
function igCmpDragEnd() {
  if (!igDrag) return; var d = igDrag; igDrag = null; d.row.classList.remove('ig-drag');
  document.removeEventListener('pointermove', igCmpDragMove); document.removeEventListener('pointerup', igCmpDragEnd); document.removeEventListener('pointercancel', igCmpDragEnd);
  igCmpRenum(); igCmpIn();
}
function igCmpRenum() { var k = 0; Array.prototype.forEach.call(document.querySelectorAll('#ig-cmp .ig-row'), function (r) { k++; var s = r.querySelector('.ig-n'); if (s) s.textContent = k; }); }
function igCmpIn() { // enregistre : lignes vides ignorées, ordre conservé (texte brut + version mise en forme)
  var rows = igCmpInputs().map(function (e) { var h = crRichSan(e).replace(/(<br>)+$/, ''); return { t: crRichText(h).replace(/\s+$/, ''), h: h }; }).filter(function (r) { return r.t.trim(); });
  var lines = rows.map(function (r) { return r.t; }), hs = rows.map(function (r) { return r.h; }), fmt = hs.some(crRichHas), g = igG(crCur);
  if (g && g.on) { g.libre = lines.join('\n'); var rc = crIntRich(); if (fmt) rc.comportements_libre_h = hs.join('<br>'); else delete rc.comportements_libre_h; igGenerate(); }
  else { crSetField('comportements_attendus', lines.join('\n')); var rc2 = crIntRich(); if (fmt) rc2.comportements_attendus_h = hs.join('<br>'); else delete rc2.comportements_attendus_h; }
  if (typeof crIntCountRefresh === 'function') crIntCountRefresh();
}
function igCmpAdd(focus) { // ajoute une ligne vide à la fin des lignes de saisie
  var ins = igCmpInputs(), last = ins[ins.length - 1]; if (!last) return null;
  var row = last.parentNode, tmp = document.createElement('div'); tmp.innerHTML = igCmpRow(0, '');
  row.parentNode.insertBefore(tmp.firstChild, row.nextSibling); igCmpRows = igCmpInputs().length; igCmpRenum();
  var all = igCmpInputs(), nw = all[all.length - 1]; if (focus !== false && nw) nw.focus(); return nw;
}
function igCmpDel(btn) {
  var row = btn.parentNode, ins = igCmpInputs(), inp = row.querySelector('.ig-ci');
  if (ins.length > 4) { row.parentNode.removeChild(row); igCmpRows = igCmpInputs().length; igCmpRenum(); } else { inp.innerHTML = ''; }
  igCmpIn();
}
function igCmpKey(e, el) {
  if (e.key !== 'Enter') return; e.preventDefault();
  var ins = igCmpInputs(), i = ins.indexOf(el);
  if (i < ins.length - 1) ins[i + 1].focus(); else igCmpAdd();
}
function igCmpPaste(e, el) { // un texte de plusieurs lignes collé se répartit sur les lignes suivantes ; toujours collé en texte brut
  var t = (e.clipboardData || window.clipboardData) ? (e.clipboardData || window.clipboardData).getData('text') : ''; if (!t) return;
  e.preventDefault(); if (t.indexOf('\n') < 0) { document.execCommand('insertText', false, t); return; }
  var parts = t.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(function (x) { return x; }); if (!parts.length) return;
  var ins = igCmpInputs(), i = ins.indexOf(el);
  parts.forEach(function (txt, k) { var tgt = ins[i + k]; if (!tgt) { tgt = igCmpAdd(false); ins = igCmpInputs(); } tgt.textContent = txt; });
  igCmpIn();
}
function igProblem() { // phrase de la problématique, proposée quand on touche une case
  var g = igG(crCur), ci = g && igCasInfo(g.cas); if (!g || !ci) return;
  crCur.constat = 'Défendre ' + ci[3] + (g.sys ? ' (' + g.sys + ')' : '');
}

// ----- Actions (boutons) -----
function igToggle() { var g = igEnsure(); if (!g) return; g.on = !g.on; if (g.on) { g.libre = igStrip(crCur.comportements_attendus, igGenLines(g)); var rc0 = crIntRich(); if (rc0.comportements_attendus_h) rc0.comportements_libre_h = rc0.comportements_attendus_h; igGenerate(); } crTouch(); igRefresh(); }
function igPickSys(i) { var g = igEnsure(), l = igList('intention_systemes', IG_SYS_DEF); if (!g || !l[i]) return; g.sys = (g.sys === l[i]) ? '' : l[i]; if (g.cas) igProblem(); igGenerate(); crTouch(); igRefresh(); }
function igPickCas(c) { var g = igEnsure(); if (!g) return; g.cas = (g.cas === c) ? '' : c; if (g.cas) igProblem(); igGenerate(); crTouch(); igRefresh(); }
function igPickArt(i) {
  var g = igEnsure(), l = igList('intention_arts', IG_ARTS_DEF); if (!g || !l[i]) return;
  var k = g.arts.indexOf(l[i]); if (k >= 0) g.arts.splice(k, 1); else g.arts.push(l[i]);
  igGenerate(); crTouch(); igRefresh();
}
function igCk(ai, bi) { // coche / décoche le comportement n° bi de l'articulation cochée n° ai
  var g = igEnsure(); if (!g) return; var art = g.arts[ai]; if (!art) return;
  var lib = igBiblio()[igKey(g, art)] || [], t = lib[bi]; if (t === undefined) return;
  var key = igKey(g, art), cur = g.ck[key] || [], k = cur.indexOf(t);
  if (k >= 0) cur.splice(k, 1); else cur.push(t);
  g.ck[key] = cur; igGenerate(); crTouch(); igRefresh();
}
function igDefToggle() { igDefOpen = !igDefOpen; var d = document.getElementById('ig-def'); if (d) d.style.display = igDefOpen ? '' : 'none'; var s = document.querySelector('.ig-zh span'); if (s) s.textContent = igDefOpen ? '▲' : '▼'; if (igDefOpen) document.querySelectorAll('#ig-def textarea.cr-grow').forEach(crGrow); }
function igEditToggle() { igEdit = !igEdit; igAddOpen = ''; igRefresh(); }
function igOpenAdd(what) { igAddOpen = (igAddOpen === what) ? '' : what; igRefresh(); setTimeout(function () { var e = document.getElementById('ig-new'); if (e) e.focus(); }, 60); }
function igAddSubmit(what, ai) {
  var e = document.getElementById('ig-new'), v = e ? e.value.replace(/\s+/g, ' ').trim() : ''; if (!v) return;
  var g = igEnsure();
  if (what === 'sys') igMut('intention_systemes', IG_SYS_DEF, function (l) { if (l.indexOf(v) < 0) l.push(v); });
  else if (what === 'art') igMut('intention_arts', IG_ARTS_DEF, function (l) { if (l.indexOf(v) < 0) l.push(v); });
  else if (what === 'cmp') {
    var art = g.arts[ai], key = igKey(g, art);
    igMut('intention_biblio', {}, function (o) { var l = Array.isArray(o[key]) ? o[key] : []; if (l.indexOf(v) < 0) l.push(v); o[key] = l; });
    var cur = g.ck[key] || []; if (cur.indexOf(v) < 0) cur.push(v); g.ck[key] = cur; igGenerate(); crTouch(); // un comportement ajouté est coché tout de suite
  }
  igAddOpen = ''; igRefresh();
}
function igDel(what, i, ai) {
  var g = igEnsure();
  if (what === 'sys') { var ls = igList('intention_systemes', IG_SYS_DEF), s = ls[i]; if (s === undefined) return; if (!confirm('Retirer « ' + s + ' » de la liste ? (Les comportements déjà enregistrés pour ce système sont conservés.)')) return; igMut('intention_systemes', IG_SYS_DEF, function (l) { var k = l.indexOf(s); if (k >= 0) l.splice(k, 1); }); if (g.sys === s) g.sys = ''; }
  else if (what === 'art') { var la = igList('intention_arts', IG_ARTS_DEF), a = la[i]; if (a === undefined) return; if (!confirm('Retirer « ' + a + ' » de la liste ?')) return; igMut('intention_arts', IG_ARTS_DEF, function (l) { var k = l.indexOf(a); if (k >= 0) l.splice(k, 1); }); var q = g.arts.indexOf(a); if (q >= 0) g.arts.splice(q, 1); }
  else if (what === 'cmp') {
    var art = g.arts[ai], key = igKey(g, art), lib = igBiblio()[key] || [], t = lib[i]; if (t === undefined) return;
    if (!confirm('Supprimer ce comportement de la liste ?')) return;
    igMut('intention_biblio', {}, function (o) { var l = Array.isArray(o[key]) ? o[key] : []; var k = l.indexOf(t); if (k >= 0) l.splice(k, 1); o[key] = l; });
    var cur = g.ck[key] || [], c = cur.indexOf(t); if (c >= 0) cur.splice(c, 1); g.ck[key] = cur;
  }
  igGenerate(); crTouch(); igRefresh();
}
function igRename(ai, bi, inp) { // modifie le texte d'un comportement de la liste
  var g = igEnsure(); if (!g) return; var art = g.arts[ai], key = igKey(g, art), lib = igBiblio()[key] || [], old = lib[bi];
  var v = String(inp.value || '').replace(/\s+/g, ' ').trim(); if (old === undefined || !v || v === old) { inp.value = old === undefined ? '' : old; return; }
  igMut('intention_biblio', {}, function (o) { var l = Array.isArray(o[key]) ? o[key] : []; var k = l.indexOf(old); if (k >= 0) l[k] = v; else if (l.indexOf(v) < 0) l.push(v); o[key] = l; });
  var cur = g.ck[key] || [], c = cur.indexOf(old); if (c >= 0) cur[c] = v; g.ck[key] = cur;
  igGenerate(); crTouch(); igRefresh();
}

// ----- Affichage -----
function igChip(label, on, click, del) {
  return '<span class="ig-chipw"><button type="button" class="ig-chip' + (on ? ' on' : '') + '" onclick="' + click + '">' + crEsc(label) + '</button>' + (igEdit && del ? '<button type="button" class="ig-x" title="Retirer de la liste" onclick="' + del + '">✕</button>' : '') + '</span>';
}
function igAddRow(what, ai, ph) {
  if (igAddOpen !== what + (ai === undefined ? '' : ai)) return '';
  return '<div class="ig-addrow"><input class="cr-in" id="ig-new" placeholder="' + crEsc(ph) + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();igAddSubmit(\'' + what + '\',' + (ai === undefined ? 'null' : ai) + ');}"><button type="button" class="cr-btn" onclick="igAddSubmit(\'' + what + '\',' + (ai === undefined ? 'null' : ai) + ')">Ajouter</button></div>';
}
function igHtml() { // bloc guidé : système, tableau, articulations, comportements à cocher
  var g = igEnsure(), sy = igList('intention_systemes', IG_SYS_DEF), ar = igList('intention_arts', IG_ARTS_DEF), lib = igBiblio(), h = '';
  h += '<div class="ig-box">';
  h += '<div class="ig-zh" onclick="igDefToggle()"><b>🛡️ Défense</b><span>' + (igDefOpen ? '▲' : '▼') + '</span></div><div id="ig-def"' + (igDefOpen ? '' : ' style="display:none;"') + '>';
  h += '<div class="ig-top">Choisis le système, la case du tableau et l\'articulation.<br><button type="button" class="ig-ed' + (igEdit ? ' on' : '') + '" onclick="igEditToggle()">' + (igEdit ? '✓ Terminer' : '✎ Modifier les listes') + '</button></div>';
  h += '<label class="cr-lbl">Système</label><div class="ig-chips">' + sy.map(function (s, i) { return igChip(s, g.sys === s, 'igPickSys(' + i + ')', 'igDel(\'sys\',' + i + ')'); }).join('') + '<button type="button" class="ig-chip add" onclick="igOpenAdd(\'sys\')">+ Ajouter</button></div>' + igAddRow('sys', undefined, 'Nouveau système (ex. la 5:1)');
  h += '<label class="cr-lbl">Problématique : où est le problème ?</label>';
  h += '<table class="ig-tab"><tr><th></th><th>côté pivot</th><th>opposé au pivot</th></tr>';
  [['côté ballon', 0, 1], ['opposé ballon', 2, 3]].forEach(function (row) {
    h += '<tr><th>' + row[0] + '</th>';
    [row[1], row[2]].forEach(function (n) { var c = IG_CAS[n]; h += '<td><button type="button" class="ig-cell' + (g.cas === c[0] ? ' on' : '') + '" onclick="igPickCas(\'' + c[0] + '\')">' + crEsc(c[1]) + '<br>' + crEsc(c[2]) + '</button></td>'; });
    h += '</tr>';
  });
  h += '</table>';
  h += '<label class="cr-lbl">Articulations concernées</label><div class="ig-chips">' + ar.map(function (a, i) { return igChip(a, g.arts.indexOf(a) >= 0, 'igPickArt(' + i + ')', 'igDel(\'art\',' + i + ')'); }).join('') + '<button type="button" class="ig-chip add" onclick="igOpenAdd(\'art\')">+ Ajouter</button></div>' + igAddRow('art', undefined, 'Nouvelle articulation (ex. P3/P4)');
  var ci = igCasInfo(g.cas);
  h += '<label class="cr-lbl">Comportements attendus' + (ci && g.sys ? ' <span class="ig-sub">· ' + crEsc(g.sys) + ' · ' + crEsc(ci[1]) + ' / ' + crEsc(ci[2]) + '</span>' : '') + '</label>';
  if (!g.sys || !ci || !g.arts.length) {
    h += '<div class="ig-grey">Choisis d\'abord un système, une case du tableau et au moins une articulation.</div>';
  } else {
    g.arts.forEach(function (a, ai) {
      var key = igKey(g, a), items = Array.isArray(lib[key]) ? lib[key] : [], cur = g.ck[key] || [];
      h += '<div class="ig-art"><div class="ig-arth">' + crEsc(a) + ' <small>· ' + crEsc(ci[1]) + ' / ' + crEsc(ci[2]) + '</small></div>';
      if (!items.length) h += '<div class="ig-empty">Aucun comportement enregistré ici pour le moment : ajoute le premier.</div>';
      items.forEach(function (t, bi) {
        if (igEdit) h += '<div class="ig-line"><input class="cr-in" value="' + crEsc(t) + '" onchange="igRename(' + ai + ',' + bi + ',this)"><button type="button" class="ig-x" title="Supprimer" onclick="igDel(\'cmp\',' + bi + ',' + ai + ')">🗑</button></div>';
        else h += '<label class="ig-line ig-ckl"><input type="checkbox"' + (cur.indexOf(t) >= 0 ? ' checked' : '') + ' onchange="igCk(' + ai + ',' + bi + ')"><span>' + crEsc(t) + '</span></label>';
      });
      h += '<button type="button" class="ig-chip add" style="margin-top:6px;" onclick="igOpenAdd(\'cmp' + ai + '\')">+ Ajouter un comportement à la liste</button>' + igAddRow('cmp', ai, 'Un comportement observable');
      h += '</div>';
    });
  }
  h += '<div class="ig-gen"><b>Ajouté à « Comportements attendus » de la séance :</b><div id="ig-gen-t">' + igGenHtml(g) + '</div></div>';
  h += '<div id="ig-msg" class="ig-msg">' + crEsc(igMsg) + '</div></div></div>';
  return h;
}
function igBar() { // ligne d'en-tête : interrupteur + bouton exemple
  var g = igG(crCur), on = !!(g && g.on);
  return '<div class="ig-bar"><button type="button" class="ig-ex" onclick="igExemple()">💡 Exemple</button>' +
    '<button type="button" class="ig-sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" onclick="igToggle()"><span>Séance guidée</span><i></i></button></div>';
}

// ----- Image d'exemple : un clic l'ouvre en grand, un clic la ferme (rien n'est enregistré) -----
function igExemple() {
  var old = document.getElementById('ig-ov'); if (old) { old.parentNode.removeChild(old); return; }
  var d = document.createElement('div'); d.id = 'ig-ov'; d.className = 'ig-ov';
  d.setAttribute('onclick', 'igExemple()');
  d.innerHTML = '<img src="images/exemple-intention.png" alt="Exemple : du thème aux comportements attendus"><div class="ig-ovx">✕ Fermer</div>';
  document.body.appendChild(d);
}
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var o = document.getElementById('ig-ov'); if (o) o.parentNode.removeChild(o); } });
