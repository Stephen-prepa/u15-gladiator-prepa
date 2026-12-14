// Prépa U15 HBCCS — js/35-notes-riches.js — dernière modification : version z123 (14/12/2026)
// ===================== NOTES LIBRES (mini éditeur de texte) =====================
// Champ de texte libre avec mise en forme de base, pour les exercices « Jeu ludique » et « Renforcement musculaire ».
// Stocké dans x.notes_riches (HTML nettoyé : seules quelques balises sont gardées). Prefixe rn… Navigateurs anciens : pas de ?. ni ??.
var RN_TAGS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', H3: 'h3', H4: 'h3', H2: 'h3', H1: 'h3', UL: 'ul', OL: 'ol', LI: 'li', P: 'p', DIV: 'div', BR: 'br', SPAN: 'span', FONT: 'span' };
var RN_COLORS = [['#c0392b', 'Rouge'], ['#1e8449', 'Vert'], ['#1f4e9c', 'Bleu'], ['#b9770e', 'Orange']];
function rnColorOk(c) { c = String(c || '').trim().toLowerCase(); var m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c); if (m) { c = '#' + [m[1], m[2], m[3]].map(function (v) { return ('0' + (+v).toString(16)).slice(-2); }).join(''); } return /^#[0-9a-f]{6}$/.test(c) ? c : ''; }
function rnSanitize(html) {
  var doc; try { doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html'); } catch (e) { return ''; }
  function walk(node, out) {
    var i, n, tag, el, col;
    for (i = 0; i < node.childNodes.length; i++) {
      n = node.childNodes[i];
      if (n.nodeType === 3) { out.appendChild(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      tag = RN_TAGS[n.tagName];
      if (!tag) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|IMG|LINK|META)$/.test(n.tagName)) continue; walk(n, out); continue; }
      el = document.createElement(tag);
      if (tag === 'span') { col = rnColorOk(n.tagName === 'FONT' ? n.getAttribute('color') : (n.style && n.style.color)); if (!col) { walk(n, out); continue; } el.style.color = col; }
      if (tag !== 'br') walk(n, el);
      out.appendChild(el);
    }
  }
  var tmp = document.createElement('div'); walk(doc.body, tmp);
  return tmp.innerHTML.replace(/(<br>\s*){3,}/g, '<br><br>').trim();
}
function rnIsEmpty(h) { return !String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim(); }
function rnView(x) { var h = rnSanitize(x && x.notes_riches); return rnIsEmpty(h) ? '' : h; }
// ----- Éditeur (dans la fiche de l'exercice) -----
function rnEditorHtml(x) {
  var b = function (cmd, lab, title, extra) { return '<button type="button" class="rn-b" title="' + title + '" onmousedown="event.preventDefault()" onclick="rnCmd(\'' + cmd + '\'' + (extra ? ',\'' + extra + '\'' : '') + ')">' + lab + '</button>'; };
  var cols = RN_COLORS.map(function (c) { return '<button type="button" class="rn-b rn-col" title="' + c[1] + '" style="color:' + c[0] + ';" onmousedown="event.preventDefault()" onclick="rnCmd(\'foreColor\',\'' + c[0] + '\')">A</button>'; }).join('');
  return '<div class="cr-card rn-card"><div class="cr-card-t">📝 Notes libres</div>' +
    '<div class="rn-bar">' + b('bold', '<b>G</b>', 'Gras') + b('italic', '<i>I</i>', 'Italique') + b('underline', '<u>S</u>', 'Souligné') + b('formatBlock', 'Titre', 'Titre', 'H3') + b('insertUnorderedList', '• Liste', 'Liste à puces') + b('insertOrderedList', '1. Liste', 'Liste numérotée') + cols + b('removeFormat', '⌫ Format', 'Enlever la mise en forme') + b('undo', '↶', 'Annuler') + b('redo', '↷', 'Rétablir') + '</div>' +
    '<div id="rn-ed" class="rn-ed" contenteditable="true" data-ph="Écris ici : consignes, variantes, rappels…" oninput="rnSave()" onblur="rnSave(true)">' + rnView(x) + '</div></div>';
}
function rnCmd(cmd, val) {
  var ed = document.getElementById('rn-ed'); if (!ed) return; ed.focus();
  try { if (cmd === 'formatBlock') { var cur = String(document.queryCommandValue('formatBlock') || '').toLowerCase(); document.execCommand('formatBlock', false, cur === 'h3' ? 'div' : '<h3>'); } else document.execCommand(cmd, false, val || null); } catch (e) {}
  rnSave();
}
function rnSave(fin) {
  var ed = document.getElementById('rn-ed'); if (!ed || typeof crCurEx !== 'function') return;
  var x = crCurEx(); if (!x) return;
  var h = rnSanitize(ed.innerHTML); if (rnIsEmpty(h)) h = '';
  if (h !== (x.notes_riches || '')) { x.notes_riches = h; if (typeof crTouch === 'function') crTouch(); }
}
// ----- Affichages en lecture seule -----
function rnFiche(x) { var h = rnView(x); return h ? '<div class="cr-fx-notes"><h4>📝 Notes</h4><div class="rn-view">' + h + '</div></div>' : ''; }
function rnLect(x) { var h = rnView(x); return h ? '<section class="crl-sec"><h3>Notes</h3><div class="rn-view">' + h + '</div></section>' : ''; }
