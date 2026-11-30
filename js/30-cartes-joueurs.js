// Prépa U15 HBCCS — js/30-cartes-joueurs.js — dernière modification : version z103 (30/11/2026)
// Espace Joueurs : grille de grosses cartes (même style que l'« Accès rapide » des coachs).
// Une carte par rubrique visible (ordre, titres et affichage = Réglages › Espace Joueurs › Rubriques).
// Un clic ouvre UNE seule rubrique ; « ← Retour » ramène à la grille. Les rubriques elles-mêmes ne changent pas.
// Code classique (pas de ?. ni ??), fonctions préfixées ejt…

var ejtOpenId = null;
var EJT_INFO = {
  presence: { ic: '📊', n: 'Présences', s: 'Qui vient à l\'entraînement', cls: 'g3' },
  programme: { ic: '🗓️', n: 'Programme', s: 'Les objectifs du mois', cls: 'g4' },
  seance: { ic: '📋', n: 'Séance du jour', s: 'Ce qu\'on va faire', cls: 'g1' },
  enclenchements: { ic: '▶', n: 'Enclenchements', s: 'Les schémas en mouvement', cls: 'g1' },
  fonctionnement: { ic: '🧭', n: 'Fonctionnement', s: 'Nos principes de jeu', cls: 'g3' },
  questions: { ic: '❓', n: 'Questions', s: 'Pose ta question au coach', cls: 'g4' },
  devoirs: { ic: '🎬', n: '', s: 'Clips à regarder et défis', cls: 'g2' }
};
var EJT_CLS = ['g1', 'g2', 'g3', 'g4'];

function ejtEsc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
// Titre sans l'émoji du début (« 🎬 Replay Déclic » -> « Replay Déclic »)
function ejtPlain(t) { return String(t || '').replace(/^[^A-Za-z0-9À-ÿ]+/, ''); }
function ejtBadge(id) {
  try {
    if (id === 'devoirs' && typeof dvList !== 'undefined' && typeof dvQuestions === 'function') {
      var n = 0; dvList.forEach(function (d) { var nq = dvQuestions(d); if (nq && dvDone(d) < nq) n++; });
      return n;
    }
  } catch (e) {}
  return 0;
}
function ejtOpen(id) {
  ejtOpenId = id;
  if (typeof ejApplyLayout === 'function') ejApplyLayout();
  try { window.scrollTo(0, 0); } catch (e) {}
}
// Renvoie true si une rubrique était ouverte (on revient alors à la grille au lieu de quitter l'espace)
function ejtBack() {
  if (!ejtOpenId) return false;
  ejtOpenId = null;
  if (typeof ejApplyLayout === 'function') ejApplyLayout();
  try { window.scrollTo(0, 0); } catch (e) {}
  return true;
}
function ejtReset() { ejtOpenId = null; }

// Dessine la grille (appelé par ejApplyLayout)
function ejtRefresh() {
  var wrap = document.getElementById('ej-tiles'); if (!wrap) return;
  var list = (typeof ejOrdered === 'function' ? ejOrdered() : []).filter(function (m) { return m.box && document.getElementById(m.box) && ejModVisible(m.id); });
  var custom = (typeof ejCfg === 'function') ? ejCfg().titles : {};
  var k = 0;
  wrap.innerHTML = list.map(function (m) {
    var inf = EJT_INFO[m.id] || { ic: '📌', n: '', s: m.desc || '', cls: EJT_CLS[k % 4] };
    k++;
    var t = ejModTitle(m.id), name = (custom && custom[m.id]) ? ejtPlain(t) : (inf.n || ejtPlain(t));
    var bd = ejtBadge(m.id), sub = inf.s;
    if (m.id === 'devoirs' && typeof dvHasStats === 'function' && dvHasStats()) { try { sub = dvLevelLine(); } catch (e) {} }   // z103 : niveau et points sur la carte Replay
    return '<button type="button" class="home-tile ' + inf.cls + '" onclick="ejtOpen(\'' + m.id + '\')">' +
      (bd ? '<span class="ht-bd">' + bd + (m.id === 'devoirs' ? ' à faire' : '') + '</span>' : '') +
      '<span class="ht-ic">' + inf.ic + '</span><span><span class="ht-n" style="display:block">' + ejtEsc(name) + '</span>' +
      (sub ? '<span class="ht-s" style="display:block">' + ejtEsc(sub) + '</span>' : '') + '</span></button>';
  }).join('');
  wrap.style.display = (ejtOpenId || !list.length) ? 'none' : '';
  var lv = document.getElementById('ej-level');   // z103 : bandeau « Mon niveau » au-dessus de la grille
  if (lv) { var lh = ''; try { if (!ejtOpenId && typeof dvLevelBanner === 'function' && ejModVisible('devoirs')) lh = dvLevelBanner(); } catch (e) {} lv.innerHTML = lh; lv.style.display = lh ? '' : 'none'; }
  var back = document.getElementById('ej-back');
  if (back) back.style.display = ejtOpenId ? '' : 'none';
}

try { ejApplyLayout(); } catch (e) {}
