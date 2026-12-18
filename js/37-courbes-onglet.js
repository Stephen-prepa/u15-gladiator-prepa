// Prépa U15 HBCCS — js/37-courbes-onglet.js — dernière modification : version z126 (18/12/2026)
// ===================== COURBES DE SAISON (vue « Courbes » de Matchs & Stats) =====================
// Colle entre l'onglet et le module commun js/36-courbes.js (HBCourbes, identique à celui de l'appli Stats HBCCS et de l'outil d'analyse).
// Lit les matchs saisis dans l'appli Stats HBCCS (table Supabase `stats_matchs`, réservée aux coachs). Écrit pour les navigateurs anciens.
function crbLoad() {
  if (!coachSession || !coachSession.access_token) return Promise.reject(new Error('connexion coach nécessaire'));
  return ensureCoachSession().then(function () {
    return fetch(SB_URL + '/rest/v1/stats_matchs?select=data&order=updated_at.desc', { headers: coachAuthHeaders() });
  }).then(function (r) {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  });
}
function crbEnter() {
  var el = document.getElementById('ms-courbes');
  if (!el || typeof HBCourbes === 'undefined') return;
  HBCourbes.mount(el, { version: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '', load: crbLoad });
}
