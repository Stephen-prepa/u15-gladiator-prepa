// Prépa U15 HBCCS — js/39-opposition.js — dernière modification : version z147 (01/01/2027)
// ===== Bloc d'opposition (z147) : pas d'exercice ni de schéma, mais des thèmes, une durée et les équipes créées dans Présence =====
// Donnée : bloc.opposition = { on, themes, themes_h } ; la durée est celle du bloc (bloc.minutes). Les équipes sont relues dans « outils_composition » pour la date de la séance.
const OPP_COLORS = ['jaune', 'orange', 'bleu', 'vert'];
let oppNames = null;            // code joueur → nom
const oppCache = {};            // date → { mode, teams: [[noms]] } | { none: true } | { err: true }
function oppOn(b) { return !!(b && b.opposition && b.opposition.on); }
async function oppLoadNames() {
  if (oppNames) return oppNames;
  const m = {}; (typeof presenceRoster !== 'undefined' ? presenceRoster : []).forEach(p => { m[p.code] = p.name; });
  if (Object.keys(m).length) { oppNames = m; return m; }
  try { await ensureCoachSession(); const r = await fetch(SB_URL + '/rest/v1/players?select=code,name&claimed_at=not.is.null', { headers: coachAuthHeaders() }); if (r.ok) (await r.json()).forEach(p => { m[p.code] = p.name; }); } catch (e) { }
  oppNames = m; return m;
}
async function oppTeams(date, force) {
  if (!date) return { nodate: true };
  if (!force && oppCache[date]) return oppCache[date];
  let out;
  try {
    await ensureCoachSession();
    const r = await fetch(SB_URL + '/rest/v1/outils_composition?select=player_code,team_index,mode&session_date=eq.' + date, { headers: coachAuthHeaders() });
    if (!r.ok) throw new Error('http ' + r.status);
    const rows = await r.json(), names = await oppLoadNames();
    if (!rows.length) out = { none: true };
    else {
      const n = Math.max.apply(null, rows.map(x => x.team_index)) + 1, teams = Array.from({ length: n }, () => []);
      rows.forEach(x => { if (teams[x.team_index]) teams[x.team_index].push(names[x.player_code] || x.player_code); });
      teams.forEach(t => t.sort((a, b) => String(a).localeCompare(String(b), 'fr')));
      out = { mode: rows[0].mode || 'mixte', teams: teams };
    }
  } catch (e) { out = { err: true }; }
  oppCache[date] = out; return out;
}
function oppTeamLabel(i) { return 'Équipe ' + (i + 1) + (OPP_COLORS[i] ? ' (' + OPP_COLORS[i] + ')' : ''); }
function oppTeamsText(t) {
  if (!t || !t.teams) return '';
  return t.teams.map((m, i) => oppTeamLabel(i) + ' : ' + (m.length ? m.join(', ') : '—')).join('\n');
}
function oppTeamsHtml(t, date) {
  if (!t || t.nodate) return '<div class="opp-none">Renseigne la date de la séance pour voir les équipes créées dans Présence.</div>';
  if (t.err) return '<div class="opp-none">Équipes indisponibles pour le moment (connexion).</div>';
  if (t.none) return '<div class="opp-none">Aucune équipe créée dans Présence pour le ' + crEsc(String(date).split('-').reverse().join('/')) + '.</div>';
  const col = (typeof TEAM_COLORS !== 'undefined') ? TEAM_COLORS : ['#F5C400', '#e67e22', '#3498db', '#2ecc71'];
  return t.teams.map((m, i) => '<div class="opp-team"><span class="opp-dot" style="background:' + col[i % col.length] + '"></span><b>' + crEsc(oppTeamLabel(i)) + '</b> <span class="opp-n">' + m.length + ' joueurs</span><div class="opp-m">' + (m.length ? m.map(crEsc).join(', ') : '—') + '</div></div>').join('');
}
function oppRefresh(bi, force) {
  const el = document.getElementById('opp-teams-' + bi); if (!el || !crCur) return;
  const date = crCur.seance_date || '';
  el.innerHTML = '<div class="opp-none">Chargement des équipes…</div>';
  oppTeams(date, force).then(t => { const e2 = document.getElementById('opp-teams-' + bi); if (e2) e2.innerHTML = oppTeamsHtml(t, date); });
}
// partie du bloc affichée quand l'opposition est activée (à la place des exercices)
function oppBlockHtml(b, bi, nEx) {
  const on = oppOn(b);
  const sw = `<label class="opp-sw${nEx && !on ? ' off' : ''}" title="${nEx && !on ? 'Vide d’abord le bloc de ses exercices' : ''}"><input type="checkbox" ${on ? 'checked' : ''} ${nEx && !on ? 'disabled' : ''} onchange="oppToggle(${bi},this.checked)"><span class="opp-sl"></span><span>Bloc d’opposition</span></label>`;
  if (!on) return `<div class="opp-bar">${sw}</div>`;
  const o = b.opposition;
  return `<div class="opp-bar">${sw}</div><div class="opp-box">
    <label class="cr-lbl" style="margin-top:4px;">Thèmes de l’opposition</label>
    ${crFBox('cr-opp-' + bi, 'crCur.blocks[' + bi + '].opposition', 'themes', 'Fonctionnement, thèmes travaillés, règles particulières…', 'crOppSet(' + bi + ',v)', o.themes || '', o.themes_h)}
    <div class="opp-th"><span>Équipes du jour (Présence)</span><button type="button" class="cr-blink" onclick="oppRefresh(${bi},true)">↻ Actualiser</button></div>
    <div id="opp-teams-${bi}"></div></div>`;
}
function oppAfterRender() { if (!crCur) return; crCur.blocks.forEach((b, bi) => { if (oppOn(b)) oppRefresh(bi, false); }); }
function crOppSet(bi, v) { const b = crCur.blocks[bi]; if (b && b.opposition) b.opposition.themes = v; }
function oppToggle(bi, on) {
  const b = crCur.blocks[bi]; if (!b) return;
  if (on) { if ((b.exercises || []).length) return; b.opposition = Object.assign({ themes: '' }, b.opposition || {}, { on: true }); if (!crTxt(b.name)) b.name = 'Opposition'; if (!(parseInt(b.minutes, 10) > 0)) { b.minutes = 20; b.set = true; } }
  else if (b.opposition) b.opposition.on = false;
  crTouch(); crRenderBlocks();
}
// Lecture / terrain : le bloc devient une étape du déroulé (même écran qu'un jeu : thèmes en « but », équipes du jour)
function oppLectItem(b, bi, t) {
  const o = b.opposition || {};
  const x = crNormEx({ id: 'opp-' + (b.id || bi), kind: 'jeu', name: b.name || 'Opposition', minutes: parseInt(b.minutes, 10) || 0, jeu: { goal: o.themes || '', goal_h: o.themes_h, teams: oppTeamsText(t) } });
  x._opp = true; x.jeu.goal_h = o.themes_h;
  return { x: x, bname: b.name || 'Opposition', bi: bi, ei: -1, opp: true };
}
function oppLectLoad(S) {
  const p = S.p; if (!S.items.some(i => i.opp)) return;
  oppTeams(p.seance_date || '', true).then(t => {
    S.items.forEach(i => { if (i.opp) { i.x.jeu.teams = oppTeamsText(t) || (t && t.none ? 'Aucune équipe créée dans Présence pour cette date.' : ''); } });
    if (typeof crLect !== 'undefined' && crLect === S && document.getElementById('cr-lect').classList.contains('show')) crLectRender();
  });
}
