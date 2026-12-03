// Prépa U15 HBCCS — js/32-sociogramme.js — dernière modification : version z111 (03/12/2026)
// ===================== SOCIOGRAMME (onglet réservé au compte Stephen) =====================
// Les joueurs répondent un par un sur la tablette (mode « passation » verrouillé) ; seul Stephen lit les résultats.
// Tout passe par des fonctions serveur socio_* (jamais de lecture directe des réponses). Écrit pour les navigateurs anciens (pas de ?. ni ??).
var sgS = { sessions: [], parts: {}, roster: [], sel: {}, title: '', code: '', res: null, resCode: null, rq: 'aff', notes: false, view: 'list', busy: false, msg: '' };
var sgP = null;            // état de la passation (null = pas de passation)
var SG_KEY = 'sg_pass_session';   // seul l'identifiant de la session est gardé sur la tablette (jamais une réponse)

var SG_Q = [null,
  { t: 'Avec qui as-tu le plus envie de jouer sur le terrain ?', h: 'Choisis 3 coéquipiers. Le 1er que tu touches est ton premier choix.', max: 3, min: 3, rank: true },
  { t: 'Avec qui passes-tu du temps en dehors du handball ?', h: 'Choisis 3 coéquipiers.', max: 3, min: 3, rank: true },
  { t: 'Dans un match très serré, à qui fais-tu le plus confiance ?', h: 'Choisis 3 coéquipiers.', max: 3, min: 3, rank: true },
  { t: 'Avec qui progresses-tu le mieux à l’entraînement ?', h: 'Choisis 2 coéquipiers.', max: 2, min: 2 },
  { t: 'Qui met la bonne ambiance dans l’équipe ?', h: 'Choisis 2 coéquipiers.', max: 2, min: 2 },
  { t: 'Qui serait un bon capitaine ?', h: 'Choisis 1 ou 2 coéquipiers.', max: 2, min: 1 },
  { t: 'Avec qui aimerais-tu mieux t’entendre ?', h: 'Facultatif : choisis 1 coéquipier, ou passe cette question.', max: 1, min: 0 }
];

// ---------- Accès : compte Stephen uniquement (la base le refuse aux autres de toute façon) ----------
function sgCanSee() { return !!(coachSession && coachSession.login === 'stephen'); }
function sgUpdateTab() {
  var b = document.getElementById('cs-subtab-socio');
  if (b) b.style.display = sgCanSee() ? '' : 'none';
  if (sgCanSee() && !sgP) { var id = null; try { id = localStorage.getItem(SG_KEY); } catch (e) {} if (id) sgPassOpen(id, true); }
  if (!sgCanSee() && sgP) sgPassClose(true);
}
function sgEsc(s) { return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
async function sgRpc(fn, args) {
  await ensureCoachSession();
  var h = coachAuthHeaders(); h['Content-Type'] = 'application/json';
  var r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args || {}) });
  var t = await r.text();
  if (!r.ok) { var m = ''; try { m = JSON.parse(t).message || ''; } catch (e) {} throw new Error(m || 'network'); }
  return t ? JSON.parse(t) : null;
}
async function sgGet(path) {
  await ensureCoachSession();
  var r = await fetch(SB_URL + '/rest/v1/' + path, { headers: coachAuthHeaders() });
  if (!r.ok) throw new Error('network');
  return await r.json();
}
function sgErr(e) {
  var m = String((e && e.message) || e);
  if (m.indexOf('code_faux') >= 0) return 'Code incorrect.';
  if (m.indexOf('code_requis') >= 0) return 'Code de session requis.';
  if (m.indexOf('acces_refuse') >= 0) return 'Accès refusé (réservé au compte Stephen).';
  if (m.indexOf('code_invalide') >= 0) return 'Le code doit faire entre 4 et 20 caractères.';
  if (m.indexOf('participants_invalides') >= 0) return 'Coche entre 3 et 60 joueurs.';
  if (m.indexOf('network') >= 0 || m.indexOf('Failed to fetch') >= 0) return 'Pas de connexion. Réessaie.';
  return 'Erreur : ' + m;
}
function sgDateFr(s) { var d = new Date(s); return isNaN(d.getTime()) ? '' : ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
function sgDefTitle() { var d = new Date(); return 'Sociogramme ' + ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }

// ====================== ONGLET COACH : liste, création ======================
async function sgEnter() {
  if (!sgCanSee()) return;
  sgS.view = 'list'; sgRender();
  try {
    var s = await sgGet('socio_sessions?select=id,title,status,created_at,ended_at&order=created_at.desc');
    var p = await sgGet('socio_participants?select=session_id,state&limit=2000');
    sgS.sessions = s; sgS.parts = {};
    p.forEach(function (x) { var o = sgS.parts[x.session_id] || (sgS.parts[x.session_id] = { n: 0, done: 0, skip: 0 }); o.n++; if (x.state === 'fait') o.done++; if (x.state === 'passe') o.skip++; });
    sgS.msg = '';
  } catch (e) { sgS.msg = sgErr(e); }
  sgRender();
}
async function sgLoadRoster() {
  if (sgS.roster.length) return;
  var r = await sgGet('players?select=id,name,role,claimed_at&order=name');
  sgS.roster = r.filter(function (p) { return p.name && String(p.name).replace(/\s/g, ''); });
  sgS.sel = {};
  sgS.roster.forEach(function (p) { if (p.claimed_at && (p.role === 'joueur' || p.role === 'gb')) sgS.sel[p.id] = true; });
}
function sgRender() {
  var el = document.getElementById('sg-body'); if (!el) return;
  if (!sgCanSee()) { el.innerHTML = '<div class="sg-note">Cet onglet est réservé à Stephen.</div>'; return; }
  var msg = sgS.msg ? '<div class="sg-err">' + sgEsc(sgS.msg) + '</div>' : '';
  if (sgS.view === 'new') { el.innerHTML = msg + sgNewHtml(); return; }
  if (sgS.view === 'res') { el.innerHTML = msg + sgResHtml(); return; }
  var rows = sgS.sessions.map(function (s) {
    var o = sgS.parts[s.id] || { n: 0, done: 0, skip: 0 }, enc = s.status === 'en_cours';
    return '<div class="sg-sess"><div class="sg-sess-i"><b>' + sgEsc(s.title) + '</b><small>' + sgDateFr(s.created_at) + ' · ' + (enc ? 'en cours' : 'terminée') + ' · ' + o.done + ' / ' + o.n + ' ont répondu' + (o.skip ? ' · ' + o.skip + ' passé(s)' : '') + '</small></div>'
      + '<div class="sg-sess-a">' + (enc ? '<button type="button" class="sg-btn" onclick="sgPassOpen(\'' + s.id + '\')">▶ Reprendre la passation</button>' : '')
      + '<button type="button" class="sg-btn pri" onclick="sgOpenRes(\'' + s.id + '\')">📊 Résultats</button>'
      + '<button type="button" class="sg-btn dng" onclick="sgDel(\'' + s.id + '\')" aria-label="Supprimer">🗑</button></div></div>';
  }).join('');
  el.innerHTML = msg
    + '<div class="sg-top"><button type="button" class="sg-btn pri" onclick="sgNew()">＋ Nouvelle session</button>'
    + (sgS.sessions.length ? '<button type="button" class="sg-btn dng" onclick="sgDelAll()">🗑 Tout supprimer</button>' : '') + '</div>'
    + (rows || '<div class="sg-note">Aucune session pour l’instant. Crée-en une, puis pose la tablette devant les joueurs.</div>')
    + '<div class="sg-note sm">Les réponses ne sont lisibles que par toi, ici, dans « Résultats ». Pendant la passation, la tablette ne montre jamais les réponses.<br>Sur iPad, active aussi « Accès guidé » (Réglages › Accessibilité) pour que les joueurs ne puissent pas quitter l’appli.</div>';
}
async function sgNew() {
  sgS.view = 'new'; sgS.title = sgDefTitle(); sgS.code = ''; sgS.msg = ''; sgRender();
  try { await sgLoadRoster(); } catch (e) { sgS.msg = sgErr(e); }
  sgRender();
}
function sgNewHtml() {
  var n = 0, list = sgS.roster.map(function (p, i) {
    var on = !!sgS.sel[p.id]; if (on) n++;
    return '<label class="sg-chk' + (on ? ' on' : '') + '"><input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="sgTog(' + i + ',this.checked)"> ' + sgEsc(p.name) + (p.claimed_at ? '' : ' <small>(pas encore inscrit)</small>') + '</label>';
  }).join('');
  return '<div class="sg-top"><button type="button" class="sg-btn" onclick="sgEnter()">← Retour</button></div>'
    + '<label class="sg-lbl">Nom de la session</label><input class="sg-in" id="sg-title" value="' + sgEsc(sgS.title) + '" oninput="sgS.title=this.value">'
    + '<label class="sg-lbl">Code coach (4 à 20 caractères) : il permet de sortir, de passer un joueur ou de terminer</label><input class="sg-in" id="sg-code" type="password" autocomplete="off" value="' + sgEsc(sgS.code) + '" oninput="sgS.code=this.value" placeholder="Ex. un mot que les joueurs ne connaissent pas">'
    + '<div class="sg-lbl">Joueurs qui répondent (' + n + ') — les joueurs se choisissent entre eux dans cette liste, jamais les coachs</div>'
    + '<div class="sg-top"><button type="button" class="sg-btn" onclick="sgTogAll(true)">Tout cocher</button><button type="button" class="sg-btn" onclick="sgTogAll(false)">Tout décocher</button></div>'
    + '<div class="sg-roster">' + (list || '<div class="sg-note">Chargement…</div>') + '</div>'
    + '<div class="sg-top"><button type="button" class="sg-btn pri big" onclick="sgCreate()" ' + (sgS.busy ? 'disabled' : '') + '>▶ Lancer la passation</button></div>'
    + '<div class="sg-note sm">Chaque joueur répond une seule fois. Ordre alphabétique des prénoms.</div>';
}
function sgTog(i, on) { var p = sgS.roster[i]; if (p) sgS.sel[p.id] = !!on; sgRender(); var t = document.getElementById('sg-title'); }
function sgTogAll(on) { sgS.roster.forEach(function (p) { sgS.sel[p.id] = !!on; }); sgRender(); }
async function sgCreate() {
  var arr = sgS.roster.filter(function (p) { return sgS.sel[p.id]; }).map(function (p) { return { id: p.id, name: String(p.name).trim() }; });
  if (arr.length < 3) { sgS.msg = 'Coche au moins 3 joueurs.'; sgRender(); return; }
  if (!sgS.code || sgS.code.length < 4) { sgS.msg = 'Choisis un code coach d’au moins 4 caractères.'; sgRender(); return; }
  sgS.busy = true; sgS.msg = ''; sgRender();
  try {
    var id = await sgRpc('socio_creer_session', { p_title: sgS.title, p_code: sgS.code, p_participants: arr });
    sgS.busy = false; sgS.code = '';
    await sgPassOpen(id);
  } catch (e) { sgS.busy = false; sgS.msg = sgErr(e); sgRender(); }
}
async function sgDel(id) {
  if (!confirm('Supprimer cette session et toutes ses réponses ? C’est définitif.')) return;
  try { await sgRpc('socio_supprimer', { p_session: id }); } catch (e) { sgS.msg = sgErr(e); }
  sgEnter();
}
async function sgDelAll() {
  if (!confirm('Supprimer TOUTES les sessions et toutes les réponses ? C’est définitif.')) return;
  if (!confirm('Dernière confirmation : tout effacer ?')) return;
  try { await sgRpc('socio_tout_supprimer', {}); try { localStorage.removeItem(SG_KEY); } catch (e) {} } catch (e) { sgS.msg = sgErr(e); }
  sgEnter();
}

// ====================== PASSATION (mode verrouillé) ======================
function sgShuffle(a) { var b = a.slice(), i, j, t; for (i = b.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = b[i]; b[i] = b[j]; b[j] = t; } return b; }
function sgPNext() {
  if (!sgP) return null;
  if (sgP.forced) { var fp = null; sgP.parts.forEach(function (p) { if (p.id === sgP.forced && p.state !== 'fait') fp = p; }); if (fp) return fp; sgP.forced = null; }   // joueur appelé par le coach
  var q = sgP.parts.filter(function (p) { return p.state === 'a_faire'; });
  if (!q.length && sgP.incPassed) q = sgP.parts.filter(function (p) { return p.state === 'passe'; });
  return q.length ? q[0] : null;
}
function sgBlockBack(e) { if (sgP) { try { history.pushState({ sg: 1 }, '', location.href); } catch (x) {} } }
function sgBlockUnload(e) { if (sgP) { e.preventDefault(); e.returnValue = ''; return ''; } }
function sgBlockMenu(e) { if (sgP) e.preventDefault(); }
async function sgPassOpen(id, silent) {
  try {
    var st = await sgRpc('socio_etat', { p_session: id });
    if (st.session.status !== 'en_cours') { try { localStorage.removeItem(SG_KEY); } catch (e) {} if (!silent) { sgS.msg = 'Cette session est terminée.'; sgRender(); } return; }
    sgP = { sid: id, title: st.session.title, parts: st.participants, me: null, step: 'turn', qi: 1, ans: {}, order: {}, incPassed: false, err: '', menu: null, mcode: '', busy: false };
    try { localStorage.setItem(SG_KEY, id); } catch (e) {}
    var ov = document.getElementById('sg-pass'); if (!ov) return;
    ov.style.display = 'flex'; document.body.classList.add('sg-lock');
    try { history.pushState({ sg: 1 }, '', location.href); } catch (e) {}
    window.addEventListener('popstate', sgBlockBack); window.addEventListener('beforeunload', sgBlockUnload); document.addEventListener('contextmenu', sgBlockMenu);
    if (!silent) { try { var de = document.documentElement; if (de.requestFullscreen) de.requestFullscreen(); else if (de.webkitRequestFullscreen) de.webkitRequestFullscreen(); } catch (e) {} }
    try { if (typeof acquireWakeLock === 'function') acquireWakeLock(); } catch (e) {}
    sgPGo();
  } catch (e) {
    var m = String((e && e.message) || e);
    if (m.indexOf('session_introuvable') >= 0) { try { localStorage.removeItem(SG_KEY); } catch (x) {} }
    if (!silent) { sgS.msg = sgErr(e); sgRender(); }
  }
}
function sgPassClose(noRefresh) {
  window.removeEventListener('popstate', sgBlockBack); window.removeEventListener('beforeunload', sgBlockUnload); document.removeEventListener('contextmenu', sgBlockMenu);
  sgP = null; document.body.classList.remove('sg-lock');
  var ov = document.getElementById('sg-pass'); if (ov) { ov.style.display = 'none'; ov.innerHTML = ''; }
  try { localStorage.removeItem(SG_KEY); } catch (e) {}
  try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen(); } catch (e) {}
  if (!noRefresh) sgEnter();
}
// Passe au joueur suivant (écran « C'est au tour de… ») ou à l'écran de fin
function sgPGo() {
  var nx = sgPNext(); sgP.forced = null; sgP.ans = {}; sgP.order = {}; sgP.qi = 1; sgP.err = ''; sgP.busy = false;
  if (!nx) { sgP.me = null; sgP.step = 'fin'; } else { sgP.me = nx; sgP.step = 'turn'; }
  sgPRender();
}
function sgPStart() { sgP.step = 'intro'; sgPRender(); }
function sgPBegin() { sgP.step = 'q'; sgP.qi = 1; sgPRender(); }
function sgPOpts() {
  var q = sgP.qi; if (!sgP.order[q]) sgP.order[q] = sgShuffle(sgP.parts.filter(function (p) { return p.id !== sgP.me.id; }).map(function (p) { return p.id; }));
  return sgP.order[q];
}
function sgPName(id) { for (var i = 0; i < sgP.parts.length; i++) if (sgP.parts[i].id === id) return sgP.parts[i].name; return ''; }
function sgPMin(q) { var c = SG_Q[q], n = sgP.parts.length - 1; return c.text ? 0 : Math.min(c.min, n); }
function sgPOk() {
  var q = sgP.qi, c = SG_Q[q], a = sgP.ans[q];
  if (c.text) return !c.req || !!(a && String(a).replace(/\s/g, ''));
  return (a ? a.length : 0) >= sgPMin(q);
}
function sgPPick(id) {
  var q = sgP.qi, c = SG_Q[q], a = sgP.ans[q] || (sgP.ans[q] = []), i = a.indexOf(id);
  if (i >= 0) a.splice(i, 1); else if (a.length < c.max) a.push(id); else if (c.max === 1) { a.length = 0; a.push(id); }
  sgPRender();
}
function sgPTxt(v) { sgP.ans[sgP.qi] = v; var b = document.getElementById('sg-next'); if (b) b.disabled = !sgPOk(); }
function sgPPrev() { if (sgP.qi > 1) { sgP.qi--; sgPRender(); } }
function sgPForward() {
  if (!sgPOk()) return;
  if (sgP.qi < 7) { sgP.qi++; sgPRender(); return; }
  sgPSubmit();
}
async function sgPSubmit() {
  if (sgP.busy) return; sgP.busy = true; sgP.err = ''; sgPRender();
  var rep = [], q;
  for (q = 1; q <= 7; q++) { if (SG_Q[q].text) rep.push({ q: q, txt: String(sgP.ans[q] || '') }); else rep.push({ q: q, to: sgP.ans[q] || [] }); }
  var me = sgP.me;
  try { await sgRpc('socio_enregistrer', { p_session: sgP.sid, p_player: me.id, p_reponses: rep }); }
  catch (e) {
    var m = String((e && e.message) || e);
    if (m.indexOf('deja_fait') < 0) { sgP.busy = false; sgP.err = (m.indexOf('network') >= 0 || m.indexOf('Failed') >= 0) ? 'Pas de connexion. Touche « Réessayer ».' : 'Un souci est survenu. Touche « Réessayer ».'; sgPRender(); return; }
  }
  me.state = 'fait'; sgP.ans = {}; sgP.order = {}; sgP.busy = false;
  var nx = sgPNext(); sgP.step = 'merci'; sgP.nextName = nx ? nx.name : ''; sgP.me = null; sgPRender();
}
function sgPRender() {
  var ov = document.getElementById('sg-pass'); if (!ov || !sgP) return;
  var lock = '<button type="button" class="sg-lockbtn" onclick="sgPMenu()" aria-label="Entraîneur">🔒</button>', h = '';
  if (sgP.menu) { ov.innerHTML = sgPMenuHtml(); var ci = document.getElementById('sg-mcode'); if (ci) ci.focus(); return; }
  if (sgP.step === 'turn') h = '<div class="sg-pw"><div class="sg-pbig">C’est au tour de</div><div class="sg-pname">' + sgEsc(sgP.me.name) + '</div><button type="button" class="sg-go" onclick="sgPStart()">Commencer</button></div>';
  else if (sgP.step === 'intro') h = '<div class="sg-pw"><div class="sg-pname sm">Bonjour ' + sgEsc(sgP.me.name) + '</div><p class="sg-ptxt">Tes réponses sont lues <b>uniquement par l’entraîneur</b>.<br>Personne d’autre ne les verra, pas même tes coéquipiers.<br>Réponds sincèrement : il n’y a pas de bonne ou de mauvaise réponse.</p><button type="button" class="sg-go" onclick="sgPBegin()">J’ai compris</button></div>';
  else if (sgP.step === 'merci') h = '<div class="sg-pw"><div class="sg-pname">Merci !</div>' + (sgP.nextName ? '<p class="sg-ptxt">Au suivant : <b>' + sgEsc(sgP.nextName) + '</b></p><button type="button" class="sg-go" onclick="sgPGo()">Continuer</button>' : '<p class="sg-ptxt">Rends la tablette à l’entraîneur.</p><button type="button" class="sg-go" onclick="sgPGo()">Continuer</button>') + '</div>';
  else if (sgP.step === 'fin') h = '<div class="sg-pw"><div class="sg-pname">Merci à tous !</div><p class="sg-ptxt">C’est terminé pour le moment.<br>Rends la tablette à l’entraîneur.</p></div>';
  else h = sgPQHtml();
  ov.innerHTML = lock + h;
  var ta = document.getElementById('sg-ta'); if (ta) ta.focus();
}
function sgPQHtml() {
  var q = sgP.qi, c = SG_Q[q], a = sgP.ans[q], body = '';
  if (c.text) body = '<textarea id="sg-ta" class="sg-ta" rows="5" maxlength="1000" oninput="sgPTxt(this.value)" placeholder="Écris ici…">' + sgEsc(a || '') + '</textarea>';
  else {
    body = '<div class="sg-opts">' + sgPOpts().map(function (id) {
      var i = a ? a.indexOf(id) : -1;
      return '<button type="button" class="sg-opt' + (i >= 0 ? ' on' : '') + '" onclick="sgPPick(\'' + id + '\')">' + (i >= 0 ? '<span class="sg-rk">' + (c.rank ? (i + 1) : '✓') + '</span>' : '') + sgEsc(sgPName(id)) + '</button>';
    }).join('') + '</div>';
  }
  var last = q === 7;
  return '<div class="sg-pq"><div class="sg-prog">Question ' + q + ' sur 7 · ' + sgEsc(sgP.me.name) + '</div><div class="sg-qt">' + sgEsc(c.t) + '</div><div class="sg-qh">' + sgEsc(c.h) + '</div>' + body
    + (sgP.err ? '<div class="sg-err">' + sgEsc(sgP.err) + '</div>' : '')
    + '<div class="sg-pnav"><button type="button" class="sg-btn" onclick="sgPPrev()" ' + (q === 1 ? 'disabled' : '') + '>← Précédent</button>'
    + '<button type="button" class="sg-go sm" id="sg-next" onclick="sgPForward()" ' + ((sgPOk() && !sgP.busy) ? '' : 'disabled') + '>' + (sgP.busy ? 'Envoi…' : (last ? (sgP.err ? 'Réessayer' : 'Terminer') : (q === 7 && !(a && a.length) ? 'Passer →' : 'Suivant →'))) + '</button></div></div>';
}
// ---- Menu entraîneur (derrière le code) ----
function sgPMenu() { sgP.menu = { ok: false, msg: '' }; sgP.mcode = ''; sgPRender(); }
function sgPMenuHtml() {
  var m = sgP.menu, lock = '';
  if (!m.ok) return '<div class="sg-pw"><div class="sg-pname sm">Espace entraîneur</div><input id="sg-mcode" class="sg-in" type="password" autocomplete="off" placeholder="Code coach" oninput="sgP.mcode=this.value" onkeydown="if(event.key===\'Enter\')sgPMenuOk()"><div class="sg-err">' + sgEsc(m.msg) + '</div><div class="sg-pnav"><button type="button" class="sg-btn" onclick="sgPMenuClose()">Annuler</button><button type="button" class="sg-go sm" onclick="sgPMenuOk()">Valider</button></div></div>';
  var nSk = sgP.parts.filter(function (p) { return p.state === 'passe'; }).length, nTodo = sgP.parts.filter(function (p) { return p.state === 'a_faire'; }).length;
  return '<div class="sg-pw"><div class="sg-pname sm">Espace entraîneur</div><p class="sg-ptxt">' + (sgP.parts.length - nTodo - nSk) + ' / ' + sgP.parts.length + ' ont répondu' + (nSk ? ' · ' + nSk + ' passé(s)' : '') + '</p><div class="sg-col">'
    + (sgP.me && (sgP.step === 'turn' || sgP.step === 'intro' || sgP.step === 'q') ? '<button type="button" class="sg-btn big" onclick="sgPSkip()">⏭ Passer ' + sgEsc(sgP.me.name) + ' (il reprendra plus tard)</button>' : '')
    + (nSk && !sgP.incPassed ? '<button type="button" class="sg-btn big" onclick="sgPResume()">↩ Reprendre les joueurs passés (' + nSk + ')</button>' : '')
    + '<div class="sg-plab">Appeler un joueur (touche son prénom) :</div><div class="sg-plist">' + sgP.parts.map(function (p, i) {
      var cur = sgP.me && sgP.me.id === p.id, nxt = !sgP.me && sgP.step === 'merci' && sgP.nextName === p.name;
      return '<button type="button" class="sg-pl ' + p.state + (cur || nxt ? ' cur' : '') + '" ' + (p.state === 'fait' ? 'disabled' : 'onclick="sgPChoose(' + i + ')"') + '>' + sgEsc(p.name) + '<small>' + (p.state === 'fait' ? 'a répondu' : p.state === 'passe' ? 'passé' : cur ? 'en cours' : nxt ? 'prochain' : 'à passer') + '</small></button>';
    }).join('') + '</div>'
    + '<button type="button" class="sg-btn big" onclick="sgPQuit()">⏏ Quitter la passation (la session reste ouverte)</button>'
    + '<button type="button" class="sg-btn big dng" onclick="sgPEnd()">✔ Terminer la session</button>'
    + '<button type="button" class="sg-btn big" onclick="sgPMenuClose()">← Retour aux joueurs</button></div><div class="sg-err">' + sgEsc(m.msg) + '</div></div>';
}
function sgPChoose(i) {
  var p = sgP.parts[i]; if (!p || p.state === 'fait') return;
  sgP.forced = p.id; sgP.menu = null; sgP.mcode = '';
  if (sgP.step === 'merci') { sgP.nextName = p.name; sgPRender(); } else sgPGo();
}
function sgPMenuClose() { sgP.menu = null; sgP.mcode = ''; sgPRender(); }
async function sgPMenuOk() {
  try { var ok = await sgRpc('socio_verifier_code', { p_session: sgP.sid, p_code: sgP.mcode }); if (ok === true) { sgP.menu = { ok: true, msg: '' }; } else sgP.menu.msg = 'Code incorrect.'; }
  catch (e) { sgP.menu.msg = sgErr(e); }
  sgPRender();
}
async function sgPSkip() {
  try { await sgRpc('socio_passer', { p_session: sgP.sid, p_player: sgP.me.id, p_code: sgP.mcode }); sgP.me.state = 'passe'; sgP.menu = null; sgPGo(); }
  catch (e) { sgP.menu.msg = sgErr(e); sgPRender(); }
}
function sgPResume() { sgP.incPassed = true; sgP.menu = null; if (sgP.step === 'fin') sgPGo(); else sgPRender(); }
function sgPQuit() { var s = sgP.sid; sgPassClose(); }
async function sgPEnd() {
  if (!confirm('Terminer la session ? Les joueurs restants ne pourront plus répondre.')) return;
  try { await sgRpc('socio_terminer', { p_session: sgP.sid, p_code: sgP.mcode }); sgPassClose(); } catch (e) { sgP.menu.msg = sgErr(e); sgPRender(); }
}

// ====================== RÉSULTATS ======================
var SG_RQ = [['aff', 'Affinités (jouer ensemble + hors hand)'], ['1', 'Jouer ensemble'], ['2', 'Hors handball'], ['3', 'Confiance (match serré)'], ['4', 'Progresser ensemble'], ['5', 'Ambiance']];
function sgW(r) { return r.q <= 3 ? (r.r === 1 ? 3 : r.r === 2 ? 2 : 1) : 1; }
async function sgOpenRes(id, code) {
  sgS.msg = '';
  var s = null; sgS.sessions.forEach(function (x) { if (x.id === id) s = x; });
  var cd = code === undefined ? null : code;
  if (s && s.status === 'en_cours' && cd === null) {
    var c = prompt('Session en cours : entre le code coach pour voir les résultats.'); if (c === null) return; cd = c;
  }
  try {
    sgS.res = await sgRpc('socio_resultats', { p_session: id, p_code: cd }); sgS.resCode = cd; sgS.rq = 'aff'; sgS.notes = false; sgS.view = 'res';
  } catch (e) { sgS.msg = sgErr(e); sgS.view = 'list'; }
  sgRender();
}
// Modèle : matrice des points donnés (de → vers) pour les questions retenues
function sgModel() {
  var R = sgS.res, ids = R.participants.map(function (p) { return p.id; }), idx = {}, n = ids.length, M = [], i, j;
  ids.forEach(function (id, k) { idx[id] = k; });
  for (i = 0; i < n; i++) { M.push([]); for (j = 0; j < n; j++) M[i].push(0); }
  var qs = sgS.rq === 'aff' ? [1, 2] : [parseInt(sgS.rq, 10)];
  R.reponses.forEach(function (r) { if (r.t && qs.indexOf(r.q) >= 0 && idx[r.f] !== undefined && idx[r.t] !== undefined) M[idx[r.f]][idx[r.t]] += sgW(r); });
  var rec = [], who = [], lead = [];
  for (j = 0; j < n; j++) { var s = 0, c = 0; for (i = 0; i < n; i++) { s += M[i][j]; if (M[i][j] > 0) c++; } rec.push(s); who.push(c); lead.push(0); }
  R.reponses.forEach(function (r) { if (r.t && (r.q === 3 || r.q === 6) && idx[r.t] !== undefined) lead[idx[r.t]] += sgW(r); });
  // sous-groupes : liens réciproques
  var comp = [], seen = [], k;
  for (i = 0; i < n; i++) { comp.push(-1); }
  var cid = 0;
  for (i = 0; i < n; i++) if (comp[i] < 0) { var st = [i]; comp[i] = cid; while (st.length) { var a = st.pop(); for (j = 0; j < n; j++) if (comp[j] < 0 && M[a][j] > 0 && M[j][a] > 0) { comp[j] = cid; st.push(j); } } cid++; }
  var done = R.participants.filter(function (p) { return p.state === 'fait'; }).length;
  return { ids: ids, idx: idx, n: n, M: M, rec: rec, who: who, lead: lead, comp: comp, ncomp: cid, done: done };
}
function sgShort(nm) { nm = String(nm); return nm.length > 11 ? nm.slice(0, 10) + '…' : nm; }
function sgGraphSvg(m) {
  var R = sgS.res, n = m.n, W = 760, H = 560, cx = W / 2, cy = H / 2 - 4, rad = Math.min(W, H) / 2 - 70, i, j;
  var order = []; for (i = 0; i < n; i++) order.push(i);
  order.sort(function (a, b) { return m.comp[a] - m.comp[b] || m.rec[b] - m.rec[a]; });
  var pos = {}; order.forEach(function (k, p) { var ang = -Math.PI / 2 + 2 * Math.PI * p / Math.max(1, n); pos[k] = [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang), ang]; });
  var mx = 1; for (i = 0; i < n; i++) if (m.rec[i] > mx) mx = m.rec[i];
  var e = '', nodes = '';
  for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (m.M[i][j] > 0) {
    var mut = m.M[j][i] > 0, w = m.M[i][j];
    if (mut && j < i) continue;
    e += '<line x1="' + pos[i][0].toFixed(1) + '" y1="' + pos[i][1].toFixed(1) + '" x2="' + pos[j][0].toFixed(1) + '" y2="' + pos[j][1].toFixed(1) + '" stroke="' + (mut ? 'var(--jaune)' : 'var(--gris-texte)') + '" stroke-opacity="' + (mut ? 0.85 : 0.32) + '" stroke-width="' + (mut ? 1.6 + Math.min(3, (w + m.M[j][i]) / 3) : 0.8 + Math.min(2, w / 3)).toFixed(1) + '"/>';
  }
  for (i = 0; i < n; i++) {
    var p = pos[i], r = 8 + 11 * m.rec[i] / mx, iso = m.who[i] <= 1, tx = p[0] + (r + 6) * Math.cos(p[2]), ty = p[1] + (r + 6) * Math.sin(p[2]) + 4, an = Math.cos(p[2]) > 0.2 ? 'start' : Math.cos(p[2]) < -0.2 ? 'end' : 'middle';
    nodes += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + (iso ? 'var(--rouge-light)' : 'var(--bleu-light)') + '" stroke="var(--blanc)" stroke-width="1.2"/><text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="' + an + '" font-size="12" fill="var(--blanc)">' + escapeSvgText(sgShort(R.participants[i].name)) + '</text>';
  }
  return '<svg id="sg-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Réseau des affinités">' + e + nodes + '</svg>';
}
function sgHeat(m) {
  var R = sgS.res, n = m.n, i, j, mx = 1;
  for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (m.M[i][j] > mx) mx = m.M[i][j];
  var h = '<div class="sg-scroll"><table class="sg-heat"><thead><tr><th></th>' + R.participants.map(function (p) { return '<th><span>' + sgEsc(sgShort(p.name)) + '</span></th>'; }).join('') + '</tr></thead><tbody>';
  for (i = 0; i < n; i++) {
    h += '<tr><th class="rw">' + sgEsc(sgShort(R.participants[i].name)) + '</th>';
    for (j = 0; j < n; j++) { var v = m.M[i][j]; h += i === j ? '<td class="d"></td>' : '<td style="' + (v ? 'background:rgba(245,196,0,' + (0.2 + 0.75 * v / mx).toFixed(2) + ');color:#0A1628;' : '') + '">' + (v || '') + '</td>'; }
    h += '</tr>';
  }
  h += '<tr><th class="rw tot">Total reçu</th>' + m.rec.map(function (v) { return '<td class="tot">' + v + '</td>'; }).join('') + '</tr></tbody></table></div>';
  return h;
}
function sgHist(m) {
  var R = sgS.res, o = [], i, mx = 1;
  for (i = 0; i < m.n; i++) { o.push(i); if (m.rec[i] > mx) mx = m.rec[i]; }
  o.sort(function (a, b) { return m.rec[b] - m.rec[a]; });
  return '<div class="sg-hist">' + o.map(function (k) { return '<div class="sg-hr"><span class="nm">' + sgEsc(R.participants[k].name) + '</span><span class="bar"><i style="width:' + (100 * m.rec[k] / mx).toFixed(1) + '%"></i></span><span class="v">' + m.rec[k] + '</span></div>'; }).join('') + '</div>';
}
function sgResHtml() {
  var R = sgS.res; if (!R) return '';
  var m = sgModel(), i, k, nm = function (x) { return sgEsc(R.participants[x].name); };
  var tabs = SG_RQ.map(function (q) { return '<button type="button" class="sg-chip' + (sgS.rq === q[0] ? ' on' : '') + '" onclick="sgS.rq=\'' + q[0] + '\';sgRender()">' + q[1] + '</button>'; }).join('');
  // leaders (confiance + capitaine)
  var ld = []; for (i = 0; i < m.n; i++) if (m.lead[i] > 0) ld.push(i); ld.sort(function (a, b) { return m.lead[b] - m.lead[a]; });
  var leaders = ld.slice(0, 5).map(function (x, r) { return '<li><b>' + nm(x) + '</b> <span>' + m.lead[x] + ' pts</span></li>'; }).join('') || '<li>Pas encore de données.</li>';
  // isolés : peu cités dans la question affichée
  var iso = []; for (i = 0; i < m.n; i++) if (m.who[i] <= 1) iso.push(i); iso.sort(function (a, b) { return m.who[a] - m.who[b]; });
  var isoH = iso.map(function (x) { return '<li><b>' + nm(x) + '</b> <span>' + (m.who[x] === 0 ? 'cité par personne' : 'cité par 1 joueur') + '</span></li>'; }).join('') || '<li>Aucun joueur isolé.</li>';
  // sous-groupes
  var gs = {}; for (i = 0; i < m.n; i++) (gs[m.comp[i]] = gs[m.comp[i]] || []).push(i);
  var grp = [], alone = [];
  Object.keys(gs).forEach(function (c) { if (gs[c].length >= 2) grp.push(gs[c]); else alone.push(gs[c][0]); });
  grp.sort(function (a, b) { return b.length - a.length; });
  var grpH = grp.map(function (g, gi) { return '<li><b>Groupe ' + (gi + 1) + ' (' + g.length + ')</b> <span>' + g.map(nm).join(', ') + '</span></li>'; }).join('') + (alone.length ? '<li><b>Sans lien réciproque</b> <span>' + alone.map(nm).join(', ') + '</span></li>' : '') || '<li>Pas encore de données.</li>';
  // réponses libres
  var free = '';
  if (sgS.notes) {
    var nmById = function (id) { var o = ''; R.participants.forEach(function (p) { if (p.id === id) o = p.name; }); return sgEsc(o); };
    var q7 = R.reponses.filter(function (r) { return r.q === 7; });
    free = '<div class="sg-card"><h4>Mieux s’entendre (question 7)</h4><ul class="sg-l">' + (q7.map(function (r) { return '<li><b>' + nmById(r.f) + '</b> <span>aimerait mieux s’entendre avec ' + nmById(r.t) + '</span></li>'; }).join('') || '<li>Aucune réponse.</li>') + '</ul></div>'
      ;
  } else free = '<button type="button" class="sg-btn" onclick="sgS.notes=true;sgRender()">👁 Afficher les souhaits de mieux s’entendre (Q7)</button>';
  return '<div class="sg-top"><button type="button" class="sg-btn" onclick="sgEnter()">← Sessions</button><button type="button" class="sg-btn" onclick="sgExportImg()">📷 Image du réseau</button><button type="button" class="sg-btn" onclick="sgPrint()">🖨 PDF / imprimer</button></div>'
    + '<div id="sg-print-src"><h3 class="sg-h">' + sgEsc(R.session.title) + '</h3><div class="sg-note sm">' + m.done + ' / ' + m.n + ' joueurs ont répondu · ' + (R.session.status === 'en_cours' ? 'session en cours' : 'session terminée') + '</div>'
    + '<div class="sg-warn">⚠ Ce sont des <b>affinités perçues</b> par les joueurs, pas un leadership réel ni un jugement sur eux. À utiliser pour constituer des groupes et accompagner, jamais pour étiqueter un joueur.</div>'
    + '<div class="sg-chips">' + tabs + '</div>'
    + '<div class="sg-grid"><div class="sg-card wide"><h4>Réseau des affinités</h4><div class="sg-leg"><span><i style="background:var(--jaune)"></i>choix réciproque</span><span><i style="background:var(--rouge-light)"></i>peu cité (0 ou 1 joueur)</span><span>Gros rond = beaucoup de points reçus</span></div>' + sgGraphSvg(m) + '</div>'
    + '<div class="sg-card"><h4>Points reçus par joueur</h4>' + sgHist(m) + '</div>'
    + '<div class="sg-card"><h4>Repères de leadership perçu</h4><div class="sg-note sm">Confiance en match serré + capitaine</div><ol class="sg-l">' + leaders + '</ol></div>'
    + '<div class="sg-card"><h4>Joueurs peu cités</h4><ul class="sg-l">' + isoH + '</ul></div>'
    + '<div class="sg-card"><h4>Sous-groupes (liens réciproques)</h4><ul class="sg-l">' + grpH + '</ul></div>'
    + '<div class="sg-card wide"><h4>Tableau croisé (qui a choisi qui)</h4><div class="sg-note sm">Ligne = celui qui choisit, colonne = celui qui est choisi. Points : 1er choix 3, 2e 2, 3e 1 (questions classées) ; 1 point sinon.</div>' + sgHeat(m) + '</div></div></div>'
    + '<div class="sg-free">' + free + '</div>';
}
function sgExportImg() {
  var svg = document.getElementById('sg-svg'); if (!svg) return;
  try {
    var cs = getComputedStyle(document.documentElement), x = new XMLSerializer().serializeToString(svg);
    ['--jaune', '--rouge-light', '--bleu-light', '--blanc', '--gris-texte'].forEach(function (v) { x = x.split('var(' + v + ')').join(cs.getPropertyValue(v).trim() || '#888'); });
    var bg = cs.getPropertyValue('--gris-fonce').trim() || '#ffffff';
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = 1520; c.height = 1120; var g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'sociogramme.png'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800); }, 'image/png');
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x);
  } catch (e) { sgS.msg = 'Export impossible sur cet appareil.'; sgRender(); }
}
function sgPrint() {
  var src = document.getElementById('sg-print-src'); if (!src) return;
  var d = document.createElement('div'); d.id = 'sg-print'; d.innerHTML = src.innerHTML; document.body.appendChild(d); document.body.classList.add('sg-printing');
  var done = function () { document.body.classList.remove('sg-printing'); if (d.parentNode) d.parentNode.removeChild(d); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done); setTimeout(function () { window.print(); }, 60);
}
