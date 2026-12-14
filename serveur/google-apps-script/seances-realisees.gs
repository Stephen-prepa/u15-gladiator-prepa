// Prépa U15 HBCCS — script Google (Apps Script) à coller dans le Google Sheet « Planning annuel U15 ».
// Il reçoit la liste des séances envoyée par l'appli et réécrit l'onglet « Séances réalisées ».
// Il ne touche à AUCUN autre onglet. Version z125 (14/12/2026).
//
// 1) Remplace le mot de passe ci-dessous par un mot de passe de ton choix (le même sera collé dans l'appli).
var TOKEN = 'CHANGE-MOI';
var ONGLET = 'Séances réalisées';
var ONGLET_CYCLES = 'Cycles';

function doGet() { return ContentService.createTextOutput('Script prêt : ce lien reçoit les séances envoyées par l\'appli.'); }

function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var d = JSON.parse(e.postData.contents);
    if (!TOKEN || TOKEN === 'CHANGE-MOI' || d.token !== TOKEN) return out({ ok: false, err: 'mot de passe' });
    ecrire_(d.seances || [], d.today);
    return out({ ok: true, n: (d.seances || []).length });
  } catch (err) { return out({ ok: false, err: String(err) }); }
}

function norm_(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
function iso_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(v || '').trim()); if (!m) return null;
  var y = +m[3]; if (y < 100) y += 2000; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}
function lireCycles_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ONGLET_CYCLES); if (!sh) return [];
  var v = sh.getDataRange().getValues(), h = -1, i, j, c = {};
  for (i = 0; i < v.length; i++) { var a = norm_(v[i][0]); if (a === 'n°' || a === 'no' || a === 'n') { h = i; break; } }
  if (h < 0) return [];
  v[h].forEach(function (x, k) { var n = norm_(x); if (n === 'cycle') c.cycle = k; else if (n === 'debut') c.debut = k; else if (n.indexOf('fin') === 0) c.fin = k; else if (n.indexOf('seances du cycle') === 0) c.nb = k; });
  var out = [];
  for (j = h + 1; j < v.length; j++) {
    var d = iso_(v[j][c.debut]), f = iso_(v[j][c.fin]); if (!d || !f || !String(v[j][c.cycle]).trim()) continue;
    out.push({ n: v[j][0], name: String(v[j][c.cycle]).trim(), debut: d, fin: f, nb: parseInt(v[j][c.nb], 10) || 6 });
  }
  out.sort(function (a, b) { return a.debut < b.debut ? -1 : 1; });
  return out;
}
// Calcul pur (sans accès au classeur) : rattache chaque séance à son cycle et numérote « k / nb ».
function calcul_(seances, cycles, today) {
  var rows = seances.slice().sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  var cnt = {}, done = {}, out = [];
  rows.forEach(function (s) {
    var cy = null, i; for (i = 0; i < cycles.length; i++) { if (cycles[i].debut <= s.date && s.date <= cycles[i].fin) { cy = cycles[i]; break; } }
    var key = cy ? cy.name + '|' + cy.debut : '';
    cnt[key] = (cnt[key] || 0) + 1; if (s.statut === 'Terminée') done[key] = (done[key] || 0) + 1;
    out.push({ s: s, cy: cy, k: cnt[key] });
  });
  var cur = null, next = null;
  cycles.forEach(function (c) { if (c.debut <= today && today <= c.fin) cur = c; else if (c.debut > today && !next) next = c; });
  if (cur) { var ix = cycles.indexOf(cur); next = cycles[ix + 1] || null; }
  var curKey = cur ? cur.name + '|' + cur.debut : '';
  return { lignes: out, cur: cur, next: next, faites: cur ? (done[curKey] || 0) : 0, prevues: cur ? (cnt[curKey] || 0) : 0 };
}
function fr_(ds) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ds || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function ecrire_(seances, today) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ONGLET) || ss.insertSheet(ONGLET);
  var r = calcul_(seances, lireCycles_(), today || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'));
  sh.clear();
  var top = [
    ['Séances réalisées et à venir (alimenté par l\'appli — ne pas modifier cet onglet)'],
    ['Mis à jour le', Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm')],
    ['Cycle en cours', r.cur ? r.cur.name + ' (du ' + fr_(r.cur.debut) + ' au ' + fr_(r.cur.fin) + ')' : 'Entre deux cycles'],
    ['Où j\'en suis', r.cur ? r.faites + ' séance(s) terminée(s) sur ' + r.cur.nb + ' prévues dans ce cycle' : ''],
    ['Ensuite', r.next ? r.next.name + ' (dès le ' + fr_(r.next.debut) + ')' : '—'],
    ['']
  ];
  sh.getRange(1, 1, top.length, 2).setValues(top.map(function (x) { return [x[0], x[1] || '']; }));
  var head = ['Date', 'Titre', 'Thème', 'Statut', 'Comportements attendus', 'Cycle', 'Séance du cycle'];
  var h0 = top.length + 1; sh.getRange(h0, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#fde9a8');
  if (r.lignes.length) {
    var vals = r.lignes.map(function (l) {
      var p = l.s.date.split('-');
      return [new Date(+p[0], +p[1] - 1, +p[2]), l.s.title || '', l.s.theme || '', l.s.statut || '', l.s.comp || '', l.cy ? l.cy.name : '(hors cycle)', l.cy ? l.k + ' / ' + l.cy.nb : ''];
    });
    sh.getRange(h0 + 1, 1, vals.length, head.length).setValues(vals);
    sh.getRange(h0 + 1, 1, vals.length, 1).setNumberFormat('dd/mm/yyyy');
    sh.getRange(h0 + 1, 2, vals.length, 5).setWrap(true).setVerticalAlignment('top');
  }
  sh.getRange(1, 1).setFontWeight('bold').setFontSize(12); sh.getRange(2, 1, 4, 1).setFontWeight('bold');
  sh.setColumnWidth(1, 120); sh.setColumnWidth(2, 320); sh.setColumnWidth(3, 200); sh.setColumnWidth(4, 90); sh.setColumnWidth(5, 380); sh.setColumnWidth(6, 230); sh.setColumnWidth(7, 110);
  sh.setFrozenRows(h0);
}
