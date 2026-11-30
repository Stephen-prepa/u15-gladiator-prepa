// Prépa U15 HBCCS — js/29-devoirs-video.js — dernière modification : version z96 (30/11/2026)
// ===================== DEVOIRS VIDÉO =====================
// Le coach prépare un « devoir » : 1 à 5 clips (liens Google Drive / Dropbox / lien direct) avec, pour chaque clip,
// 0 à 3 questions (choix unique, choix multiples, réponse libre). Tous les joueurs U15 (équipes 1 et 2) le voient dans
// leur espace, regardent le clip dans un lecteur simple et répondent comme dans un quiz en ligne.
// Tables Supabase : devoirs (lecture publique si visible) et devoir_reponses (JAMAIS lisible par les joueurs : coachs seulement).
// Un joueur enregistre sa réponse via la fonction serveur joueur_devoir_repondre(code, jeton, devoir, question, réponse).
// Clé Google (lecture Drive) : app_settings.drive_key. Code classique (pas de ?. ni ??), fonctions préfixées dv…

var DV_COLORS = ['#E21B3C', '#1368CE', '#D89E00', '#26890C'], DV_SHAPES = ['▲', '◆', '●', '■'];
var DV_TYPES = { single: 'Choix unique', multi: 'Choix multiples', free: 'Réponse libre' };
var DV_MAXCLIPS = 5, DV_MAXQ = 3;
function dvEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function dvUid() { return 'q' + Math.random().toString(36).slice(2, 9); }
function dvKey() { try { return String((typeof appSettings !== 'undefined' && appSettings.drive_key) || '').replace(/\s+/g, ''); } catch (e) { return ''; } }

// Lien → adresse lisible par le lecteur. { url } ou { error }
function dvVideoUrl(raw) {
  raw = String(raw || '').replace(/^\s+|\s+$/g, ''); if (!raw) return { error: 'Pas de lien.' };
  var u; try { u = new URL(raw); } catch (e) { return { error: 'Lien invalide.' }; }
  if (!/^https?:$/.test(u.protocol)) return { error: 'Lien invalide.' };
  if (/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$/.test(u.hostname)) {
    var mt = /\/d\/([\w-]+)/.exec(u.pathname), id = mt ? mt[1] : u.searchParams.get('id');
    if (!id) return { error: 'Lien Drive invalide.' };
    if (!dvKey()) return { error: 'Clé Google manquante.', nokey: true };
    return { url: 'https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&key=' + encodeURIComponent(dvKey()) };
  }
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) { u.searchParams.delete('dl'); u.searchParams.set('raw', '1'); return { url: u.toString() }; }
  return { url: u.toString() };
}
function dvFmt(t) { t = isFinite(t) ? Math.max(0, Math.floor(t)) : 0; return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }

// ============================== CÔTÉ JOUEUR ==============================
var dvList = [], dvMine = {}, dvOk = false, dvRun = null, dvSel = [];
function dvTok() { try { return getOrCreateDeviceToken(); } catch (e) { return ''; } }
async function dvLoad() {
  try {
    var res = await fetch(SB_URL + '/rest/v1/devoirs?select=*&visible=eq.true&order=published_at.desc.nullslast&limit=30', { headers: SB_HEADERS });
    if (!res.ok) throw new Error('x');
    dvList = await res.json(); dvOk = true;
  } catch (e) { dvOk = false; }
  try {
    if (appState && appState.playerCode) {
      var rows = await sbRpc('joueur_devoir_reponses', { p_code: appState.playerCode, p_token: dvTok() });
      (rows || []).forEach(function (r) { dvMine[r.devoir_id + '|' + r.question_id] = r.answer; });
    }
  } catch (e) {}
  dvRender();
}
function dvQuestions(d) { var n = 0; (d.clips || []).forEach(function (c) { n += (c.questions || []).length; }); return n; }
function dvDone(d) { var n = 0; (d.clips || []).forEach(function (c) { (c.questions || []).forEach(function (q) { if (dvMine[d.id + '|' + q.id]) n++; }); }); return n; }
function dvRender() {
  var el = document.getElementById('ej-c-devoirs'); if (!el) return;
  if (!dvList.length) { el.innerHTML = '<div style="text-align:center;padding:14px;color:var(--gris-texte);font-size:12px;">' + (dvOk ? 'Pas de devoir vidéo pour le moment.' : 'Contenu indisponible (connexion ?).') + '</div>'; return; }
  el.innerHTML = dvList.map(function (d, i) {
    var nq = dvQuestions(d), nd = dvDone(d), nc = (d.clips || []).length;
    var state = nq && nd >= nq ? '✔ Fait' : (nd ? 'Continuer' : '▶ Commencer');
    var bar = nq ? '<div class="dv-bar"><i style="width:' + Math.round(100 * nd / nq) + '%"></i></div>' : '';
    return '<div class="dv-card"><div class="dv-card-t">' + dvEsc(d.title) + '</div><div class="dv-card-s">' + nc + ' clip' + (nc > 1 ? 's' : '') + (nq ? ' · ' + nq + ' question' + (nq > 1 ? 's' : '') : '') + '</div>' + bar +
      '<button type="button" class="dv-go' + (nq && nd >= nq ? ' done' : '') + '" onclick="dvStart(' + i + ')">' + state + '</button></div>';
  }).join('');
}

// ----- le parcours plein écran -----
function dvStart(i) {
  var d = dvList[i]; if (!d) return;
  var steps = [];
  (d.clips || []).forEach(function (c, ci) { var qs = c.questions || []; if (!qs.length) steps.push({ ci: ci, qi: -1 }); else qs.forEach(function (q, qi) { steps.push({ ci: ci, qi: qi }); }); });
  if (!steps.length) return;
  // reprend à la première question sans réponse
  var s0 = 0; for (var k = 0; k < steps.length; k++) { var st = steps[k], q = st.qi >= 0 ? d.clips[st.ci].questions[st.qi] : null; if (q && !dvMine[d.id + '|' + q.id]) { s0 = k; break; } if (k === steps.length - 1) s0 = 0; }
  dvRun = { d: d, steps: steps, s: s0, ci: -1, edit: false, good: 0 };
  var ov = document.getElementById('dv-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'dv-ov'; document.body.appendChild(ov); }
  ov.style.display = 'flex'; document.body.style.overflow = 'hidden';
  dvShow();
}
function dvClose() {
  var ov = document.getElementById('dv-ov'); if (ov) { var v = document.getElementById('dv-v'); if (v) { try { v.pause(); } catch (e) {} } ov.style.display = 'none'; ov.innerHTML = ''; }
  document.body.style.overflow = ''; dvRun = null; dvRender();
}
function dvShow() {
  var R = dvRun, ov = document.getElementById('dv-ov'); if (!R || !ov) return;
  if (R.s >= R.steps.length) { dvEnd(); return; }
  var st = R.steps[R.s], clip = R.d.clips[st.ci];
  if (R.ci !== st.ci) {   // nouveau clip : on recrée le lecteur
    R.ci = st.ci;
    ov.innerHTML = '<div class="dv-top"><button type="button" class="dv-x" onclick="dvClose()" aria-label="Fermer">✕</button><div class="dv-prog"><i id="dv-pg"></i></div></div>' +
      '<div class="dv-body"><div class="dv-ct">' + dvEsc(clip.title || 'Clip ' + (st.ci + 1)) + (clip.player ? '<span class="dv-chip">🎯 ' + dvEsc(clip.player) + '</span>' : '') + '</div><div id="dv-vid"></div><div id="dv-q"></div></div>';
    dvPlayerInit(clip);
  }
  var pg = document.getElementById('dv-pg'); if (pg) pg.style.width = Math.round(100 * R.s / R.steps.length) + '%';
  dvQuestionShow();
}
function dvPlayerInit(clip) {
  var box = document.getElementById('dv-vid'); if (!box) return;
  var r = dvVideoUrl(clip.url);
  if (r.error || !r.url) {
    box.innerHTML = '<div class="dv-novid">' + (r.nokey ? 'La vidéo n\'est pas encore prête (réglage manquant côté coach).' : 'Vidéo indisponible.') + (clip.url ? '<br><a href="' + dvEsc(clip.url) + '" target="_blank" rel="noopener noreferrer">Ouvrir la vidéo ↗</a>' : '') + '</div>'; return;
  }
  box.innerHTML = '<div class="dv-vw"><video id="dv-v" playsinline webkit-playsinline preload="metadata" src="' + dvEsc(r.url) + '"></video><button type="button" class="dv-big" id="dv-big" onclick="dvPlay()" aria-label="Lecture">▶</button></div>' +
    '<input type="range" id="dv-rg" min="0" max="1000" value="0" aria-label="Position dans la vidéo"><div class="dv-time"><span id="dv-t0">0:00</span><span id="dv-t1">0:00</span></div>' +
    '<div class="dv-ctl"><button type="button" onclick="dvSkip(-5)">⏪ 5 s</button><button type="button" id="dv-pp" onclick="dvPlay()">▶ Lecture</button><button type="button" onclick="dvSkip(5)">5 s ⏩</button><button type="button" id="dv-sp" onclick="dvSpeed()">×1</button></div>' +
    '<div class="dv-err" id="dv-err" style="display:none;">Je n\'arrive pas à lire la vidéo. <a href="' + dvEsc(clip.url) + '" target="_blank" rel="noopener noreferrer">Ouvrir dans Drive ↗</a></div>';
  var v = document.getElementById('dv-v'), rg = document.getElementById('dv-rg'), dragging = false;
  v.addEventListener('timeupdate', function () { if (!dragging && v.duration) rg.value = Math.round(1000 * v.currentTime / v.duration); document.getElementById('dv-t0').textContent = dvFmt(v.currentTime); });
  v.addEventListener('loadedmetadata', function () { document.getElementById('dv-t1').textContent = dvFmt(v.duration); });
  v.addEventListener('play', dvPlayUi); v.addEventListener('pause', dvPlayUi); v.addEventListener('ended', dvPlayUi);
  v.addEventListener('error', function () { var e = document.getElementById('dv-err'); if (e) e.style.display = 'block'; });
  v.addEventListener('click', dvPlay);
  rg.addEventListener('input', function () { dragging = true; if (v.duration) { v.currentTime = v.duration * rg.value / 1000; } });
  rg.addEventListener('change', function () { dragging = false; });
}
function dvPlay() { var v = document.getElementById('dv-v'); if (!v) return; if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }
function dvPlayUi() { var v = document.getElementById('dv-v'); if (!v) return; var b = document.getElementById('dv-big'), p = document.getElementById('dv-pp'); if (b) b.style.display = v.paused ? 'flex' : 'none'; if (p) p.textContent = v.paused ? '▶ Lecture' : '⏸ Pause'; }
function dvSkip(s) { var v = document.getElementById('dv-v'); if (!v) return; v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + s)); }
function dvSpeed() { var v = document.getElementById('dv-v'); if (!v) return; var n = v.playbackRate === 1 ? 0.5 : 1; v.playbackRate = n; document.getElementById('dv-sp').textContent = n === 1 ? '×1' : '×0,5'; }

function dvCurQ() { var R = dvRun, st = R.steps[R.s]; return st.qi >= 0 ? R.d.clips[st.ci].questions[st.qi] : null; }
function dvIsRight(q, a) {
  if (!q.correct || !q.correct.length || !a || q.type === 'free') return null;
  var got = q.type === 'single' ? [a.v] : (a.v || []), want = q.correct;
  if (got.length !== want.length) return false;
  for (var i = 0; i < got.length; i++) if (want.indexOf(got[i]) < 0) return false;
  return true;
}
function dvQuestionShow() {
  var R = dvRun, box = document.getElementById('dv-q'); if (!R || !box) return;
  var q = dvCurQ();
  if (!q) { box.innerHTML = '<button type="button" class="dv-next" onclick="dvNext()">Suivant →</button>'; return; }
  var mine = dvMine[R.d.id + '|' + q.id];
  if (mine && !R.edit) { dvFeedback(q, mine); return; }
  dvSel = (mine && q.type === 'multi' && mine.v) ? mine.v.slice() : [];
  var h = '<div class="dv-qt">' + dvEsc(q.text) + '</div>';
  if (q.type === 'free') {
    h += '<textarea id="dv-free" class="dv-free" maxlength="280" rows="3" placeholder="Écris ta réponse…">' + dvEsc(mine && mine.l ? mine.l : '') + '</textarea><button type="button" class="dv-next" onclick="dvSubmitFree()">Valider ✓</button>';
  } else {
    h += '<div class="dv-choices">' + (q.choices || []).map(function (c, i) {
      return '<button type="button" class="dv-ch' + (dvSel.indexOf(i) >= 0 ? ' on' : '') + '" id="dv-c' + i + '" style="background:' + DV_COLORS[i % 4] + '" onclick="dvPick(' + i + ')"><b>' + DV_SHAPES[i % 4] + '</b><span>' + dvEsc(c) + '</span></button>';
    }).join('') + '</div>' + (q.type === 'multi' ? '<div class="dv-hint">Plusieurs réponses possibles</div><button type="button" class="dv-next" onclick="dvSubmitMulti()">Valider ✓</button>' : '');
  }
  box.innerHTML = h;
}
function dvPick(i) {
  var q = dvCurQ();
  if (q.type === 'single') { dvSave(q, { t: 'single', v: i, l: q.choices[i] }); return; }
  var k = dvSel.indexOf(i); if (k >= 0) dvSel.splice(k, 1); else dvSel.push(i);
  var b = document.getElementById('dv-c' + i); if (b) b.classList.toggle('on', dvSel.indexOf(i) >= 0);
}
function dvSubmitMulti() {
  var q = dvCurQ(); if (!dvSel.length) { dvMsg('Choisis au moins une réponse.'); return; }
  var s = dvSel.slice().sort(function (a, b) { return a - b; });
  dvSave(q, { t: 'multi', v: s, l: s.map(function (i) { return q.choices[i]; }) });
}
function dvSubmitFree() {
  var q = dvCurQ(), t = String((document.getElementById('dv-free') || {}).value || '').replace(/^\s+|\s+$/g, '');
  if (t.length < 2) { dvMsg('Écris quelques mots.'); return; }
  dvSave(q, { t: 'free', v: t, l: t });
}
function dvMsg(t) { var q = document.getElementById('dv-q'); if (!q) return; var m = document.getElementById('dv-m'); if (!m) { m = document.createElement('div'); m.id = 'dv-m'; m.className = 'dv-hint'; m.style.color = '#ff8a8a'; q.appendChild(m); } m.textContent = t; }
async function dvSave(q, ans) {
  var R = dvRun; if (!R) return;
  var testCoach = !(appState && appState.playerCode) || appState.playerCode === 'COACHTEST';
  try {
    if (!testCoach) {
      var res = await fetch(SB_URL + '/rest/v1/rpc/joueur_devoir_repondre', { method: 'POST', headers: Object.assign({}, SB_HEADERS, { 'Content-Type': 'application/json' }), body: JSON.stringify({ p_code: appState.playerCode, p_token: dvTok(), p_devoir: R.d.id, p_question: q.id, p_answer: ans }) });
      if (!res.ok) throw new Error('x');
    }
  } catch (e) { dvMsg('Pas de réseau : ta réponse n\'est pas envoyée. Réessaie.'); return; }
  dvMine[R.d.id + '|' + q.id] = ans; R.edit = false;
  dvFeedback(q, ans);
}
function dvFeedback(q, a) {
  var box = document.getElementById('dv-q'); if (!box) return;
  var ok = dvIsRight(q, a), lab = a.t === 'free' ? '“' + dvEsc(a.l) + '”' : dvEsc([].concat(a.l || []).join(' · '));
  var h = '<div class="dv-qt">' + dvEsc(q.text) + '</div>';
  if (ok === true) h += '<div class="dv-fb ok">✔ Bien vu !</div>';
  else if (ok === false) h += '<div class="dv-fb ko">Presque ! La bonne réponse : <b>' + dvEsc(q.correct.map(function (i) { return q.choices[i]; }).join(' · ')) + '</b></div>';
  else h += '<div class="dv-fb neutral">Réponse enregistrée 👍</div>';
  h += '<div class="dv-mine">Ta réponse : ' + lab + '</div><div class="dv-row"><button type="button" class="dv-alt" onclick="dvEdit()">Modifier</button><button type="button" class="dv-next" onclick="dvNext()">Suivant →</button></div>';
  box.innerHTML = h;
}
function dvEdit() { dvRun.edit = true; dvQuestionShow(); }
function dvNext() { dvRun.edit = false; dvRun.s++; dvShow(); }
function dvEnd() {
  var R = dvRun, ov = document.getElementById('dv-ov'), n = 0, tot = 0, v = document.getElementById('dv-v'); if (v) { try { v.pause(); } catch (e) {} }
  R.d.clips.forEach(function (c) { (c.questions || []).forEach(function (q) { var a = dvMine[R.d.id + '|' + q.id]; if (q.correct && q.correct.length && q.type !== 'free') { tot++; if (dvIsRight(q, a)) n++; } }); });
  ov.innerHTML = '<div class="dv-end"><div style="font-size:54px;">🎉</div><div class="dv-end-t">Devoir terminé !</div>' + (tot ? '<div class="dv-end-s">' + n + ' bonne' + (n > 1 ? 's' : '') + ' réponse' + (n > 1 ? 's' : '') + ' sur ' + tot + '</div>' : '<div class="dv-end-s">Merci, le coach lira tes réponses.</div>') + '<button type="button" class="dv-next" onclick="dvClose()">Fermer</button></div>';
  R.ci = -1;
}

// ============================== CÔTÉ COACH (onglet « Devoirs ») ==============================
var dvAdm = { list: [], ans: [], players: [], ed: null, res: null, anon: false, msg: '', loaded: false };
function dvCoachHeaders(extra) { return Object.assign({}, coachAuthHeaders(), extra || {}); }
async function dvAdminEnter() {
  var el = document.getElementById('dva-body'); if (!el) return;
  if (!dvAdm.loaded) el.innerHTML = '<div style="color:var(--gris-texte);font-size:12px;">Chargement…</div>';
  try {
    await ensureCoachSession();
    var r = await Promise.all([
      fetch(SB_URL + '/rest/v1/devoirs?select=*&order=created_at.desc&limit=100', { headers: dvCoachHeaders() }),
      fetch(SB_URL + '/rest/v1/devoir_reponses?select=*&limit=5000', { headers: dvCoachHeaders() }),
      fetch(SB_URL + '/rest/v1/players?select=code,name&claimed_at=not.is.null&order=name&limit=500', { headers: dvCoachHeaders() })
    ]);
    if (!r[0].ok) throw new Error('x');
    dvAdm.list = await r[0].json(); dvAdm.ans = r[1].ok ? await r[1].json() : []; dvAdm.players = r[2].ok ? await r[2].json() : []; dvAdm.loaded = true;
  } catch (e) { el.innerHTML = '<div style="color:#e74c3c;font-size:12px;">Impossible de charger (connecte-toi en coach puis rouvre l\'onglet).</div>'; return; }
  dvAdminRender();
}
function dvAdmById(id) { for (var i = 0; i < dvAdm.list.length; i++) if (dvAdm.list[i].id === id) return dvAdm.list[i]; return null; }
function dvAdminRender() {
  var el = document.getElementById('dva-body'); if (!el) return;
  var h = dvAdm.msg ? '<div class="dva-msg">' + dvEsc(dvAdm.msg) + '</div>' : ''; dvAdm.msg = '';
  if (dvAdm.ed) { el.innerHTML = h + dvEditorHtml(); return; }
  if (dvAdm.res) { el.innerHTML = h + dvResultsHtml(dvAdmById(dvAdm.res)); return; }
  h += '<button type="button" class="dva-btn main" onclick="dvNew()">＋ Nouveau devoir</button>';
  if (!dvAdm.list.length) h += '<div style="color:var(--gris-texte);font-size:12px;margin-top:12px;">Aucun devoir pour l\'instant. Crée-en un : 1 à 2 clips et 2 questions suffisent pour démarrer.</div>';
  dvAdm.list.forEach(function (d) {
    var codes = {}; dvAdm.ans.forEach(function (a) { if (a.devoir_id === d.id) codes[a.player_code] = 1; });
    var nb = Object.keys(codes).length;
    h += '<div class="dva-card"><div class="dva-t">' + dvEsc(d.title) + ' <small>' + (d.visible ? '🟢 Publié' : '⚪ Brouillon') + '</small></div><div class="dva-s">' + (d.clips || []).length + ' clip(s) · ' + dvQuestions(d) + ' question(s) · ' + nb + '/' + dvAdm.players.length + ' joueur(s) ont répondu</div>' +
      '<div class="dva-row"><button type="button" class="dva-btn" onclick="dvEdit0(\'' + d.id + '\')">✏️ Modifier</button><button type="button" class="dva-btn" onclick="dvResults(\'' + d.id + '\')">📊 Réponses</button><button type="button" class="dva-btn" onclick="dvPublish(\'' + d.id + '\',' + (d.visible ? 'false' : 'true') + ')">' + (d.visible ? 'Retirer' : '🟢 Publier') + '</button><button type="button" class="dva-btn" onclick="dvDel(\'' + d.id + '\')">🗑</button></div></div>';
  });
  el.innerHTML = h;
}
async function dvNew() {
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoirs', { method: 'POST', headers: dvCoachHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify([{ title: 'Nouveau devoir', clips: [], created_by: (coachSession && coachSession.id) || null }]) });
    if (!r.ok) throw new Error('x');
    var d = (await r.json())[0]; dvAdm.list.unshift(d); dvEdit0(d.id);
  } catch (e) { alert('Erreur — réessaie.'); }
}
async function dvPublish(id, on) {
  try {
    await ensureCoachSession();
    var f = { visible: !!on }; if (on) f.published_at = new Date().toISOString();
    var r = await fetch(SB_URL + '/rest/v1/devoirs?id=eq.' + id, { method: 'PATCH', headers: dvCoachHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(f) });
    if (!r.ok) throw new Error('x');
    var d = dvAdmById(id); if (d) { d.visible = !!on; if (on) d.published_at = f.published_at; }
    dvAdm.msg = on ? '✓ Devoir publié : les joueurs le voient dans leur espace.' : '✓ Devoir retiré (les réponses sont conservées).';
  } catch (e) { dvAdm.msg = 'Erreur — réessaie.'; }
  dvAdminRender();
}
async function dvDel(id) {
  var d = dvAdmById(id); if (!d) return;
  if (!confirm('Supprimer « ' + d.title + ' » ET toutes les réponses des joueurs ? Cette action est définitive.\n(Pour le cacher seulement, utilise « Retirer ».)')) return;
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoirs?id=eq.' + id, { method: 'DELETE', headers: dvCoachHeaders() });
    if (!r.ok) throw new Error('x');
    dvAdm.list = dvAdm.list.filter(function (x) { return x.id !== id; }); dvAdm.ans = dvAdm.ans.filter(function (x) { return x.devoir_id !== id; });
  } catch (e) { dvAdm.msg = 'Erreur — réessaie.'; }
  dvAdminRender();
}

// ----- éditeur -----
function dvEdit0(id) { var d = dvAdmById(id); if (!d) return; dvAdm.res = null; dvAdm.ed = JSON.parse(JSON.stringify({ id: d.id, title: d.title, clips: d.clips || [] })); dvAdminRender(); }
function dvEdClose() { dvAdm.ed = null; dvAdminRender(); }
function dvEdTitle(v) { dvAdm.ed.title = v; }
function dvEdClipF(ci, f, v) { dvAdm.ed.clips[ci][f] = v; }
function dvEdAddClip() { if (dvAdm.ed.clips.length >= DV_MAXCLIPS) return; dvAdm.ed.clips.push({ id: dvUid(), title: '', url: '', player: '', questions: [] }); dvAdminRender(); }
function dvEdDelClip(ci) { if (!confirm('Retirer ce clip et ses questions du devoir ?')) return; dvAdm.ed.clips.splice(ci, 1); dvAdminRender(); }
function dvEdMoveClip(ci, d) { var a = dvAdm.ed.clips, n = ci + d; if (n < 0 || n >= a.length) return; var t = a[ci]; a[ci] = a[n]; a[n] = t; dvAdminRender(); }
function dvEdAddQ(ci) { var c = dvAdm.ed.clips[ci]; if ((c.questions || []).length >= DV_MAXQ) return; c.questions = c.questions || []; c.questions.push({ id: dvUid(), type: 'single', text: '', choices: ['', ''], correct: [] }); dvAdminRender(); }
function dvEdDelQ(ci, qi) { dvAdm.ed.clips[ci].questions.splice(qi, 1); dvAdminRender(); }
function dvEdQF(ci, qi, f, v) { dvAdm.ed.clips[ci].questions[qi][f] = v; }
function dvEdQType(ci, qi, t) { var q = dvAdm.ed.clips[ci].questions[qi]; q.type = t; if (t === 'free') { delete q.choices; q.correct = []; } else { if (!q.choices) q.choices = ['', '']; if (t === 'single' && q.correct.length > 1) q.correct = [q.correct[0]]; } dvAdminRender(); }
function dvEdChoice(ci, qi, i, v) { dvAdm.ed.clips[ci].questions[qi].choices[i] = v; }
function dvEdAddChoice(ci, qi) { var q = dvAdm.ed.clips[ci].questions[qi]; if (q.choices.length >= 4) return; q.choices.push(''); dvAdminRender(); }
function dvEdDelChoice(ci, qi, i) {
  var q = dvAdm.ed.clips[ci].questions[qi]; if (q.choices.length <= 2) return; q.choices.splice(i, 1);
  q.correct = q.correct.filter(function (x) { return x !== i; }).map(function (x) { return x > i ? x - 1 : x; }); dvAdminRender();
}
function dvEdCorrect(ci, qi, i, on) {
  var q = dvAdm.ed.clips[ci].questions[qi], k = q.correct.indexOf(i);
  if (q.type === 'single') { q.correct = on ? [i] : []; dvAdminRender(); return; }
  if (on && k < 0) q.correct.push(i); if (!on && k >= 0) q.correct.splice(k, 1);
}
function dvEditorHtml() {
  var E = dvAdm.ed, h = '<button type="button" class="dva-btn" onclick="dvEdClose()">← Retour à la liste</button><label class="dva-l">Titre du devoir</label><input class="dva-in" value="' + dvEsc(E.title) + '" oninput="dvEdTitle(this.value)" placeholder="Ex. Défense 0:6 — Carcassonne">';
  E.clips.forEach(function (c, ci) {
    h += '<div class="dva-clip"><div class="dva-clip-h"><b>🎬 Clip ' + (ci + 1) + '</b><span><button type="button" class="dva-mini" onclick="dvEdMoveClip(' + ci + ',-1)">↑</button><button type="button" class="dva-mini" onclick="dvEdMoveClip(' + ci + ',1)">↓</button><button type="button" class="dva-mini" onclick="dvEdDelClip(' + ci + ')">🗑</button></span></div>' +
      '<label class="dva-l">Titre du clip</label><input class="dva-in" value="' + dvEsc(c.title) + '" oninput="dvEdClipF(' + ci + ',\'title\',this.value)" placeholder="Ex. Montée de balle 2e période">' +
      '<label class="dva-l">Lien de la vidéo (Google Drive, Dropbox…)</label><input class="dva-in" value="' + dvEsc(c.url) + '" oninput="dvEdClipF(' + ci + ',\'url\',this.value)" placeholder="https://drive.google.com/file/d/…">' +
      '<label class="dva-l">Joueur concerné (facultatif)</label><input class="dva-in" value="' + dvEsc(c.player) + '" oninput="dvEdClipF(' + ci + ',\'player\',this.value)" placeholder="Ex. Hugo">';
    (c.questions || []).forEach(function (q, qi) {
      h += '<div class="dva-q"><div class="dva-clip-h"><b>❓ Question ' + (qi + 1) + '</b><button type="button" class="dva-mini" onclick="dvEdDelQ(' + ci + ',' + qi + ')">🗑</button></div>' +
        '<select class="dva-in" onchange="dvEdQType(' + ci + ',' + qi + ',this.value)">' + Object.keys(DV_TYPES).map(function (k) { return '<option value="' + k + '"' + (q.type === k ? ' selected' : '') + '>' + DV_TYPES[k] + '</option>'; }).join('') + '</select>' +
        '<input class="dva-in" value="' + dvEsc(q.text) + '" oninput="dvEdQF(' + ci + ',' + qi + ',\'text\',this.value)" placeholder="Ta question (courte)">';
      if (q.type !== 'free') {
        q.choices.forEach(function (ch, i) {
          h += '<div class="dva-ch"><span class="dva-sh" style="background:' + DV_COLORS[i % 4] + '">' + DV_SHAPES[i % 4] + '</span><input class="dva-in" value="' + dvEsc(ch) + '" oninput="dvEdChoice(' + ci + ',' + qi + ',' + i + ',this.value)" placeholder="Réponse ' + (i + 1) + '">' +
            '<label class="dva-ok" title="Bonne réponse"><input type="' + (q.type === 'single' ? 'radio' : 'checkbox') + '" name="dvc-' + ci + '-' + qi + '" ' + (q.correct.indexOf(i) >= 0 ? 'checked ' : '') + 'onclick="dvEdCorrect(' + ci + ',' + qi + ',' + i + ',this.checked)"> ✔</label>' +
            (q.choices.length > 2 ? '<button type="button" class="dva-mini" onclick="dvEdDelChoice(' + ci + ',' + qi + ',' + i + ')">✕</button>' : '') + '</div>';
        });
        h += '<div class="dva-row">' + (q.choices.length < 4 ? '<button type="button" class="dva-mini" onclick="dvEdAddChoice(' + ci + ',' + qi + ')">＋ réponse</button>' : '') + '<span class="dva-hint">Coche ✔ la bonne réponse ; rien de coché = question d\'opinion (pas de correction).</span></div>';
      } else h += '<div class="dva-hint">Le joueur répond par un court texte (280 caractères).</div>';
      h += '</div>';
    });
    h += (c.questions || []).length < DV_MAXQ ? '<button type="button" class="dva-btn" onclick="dvEdAddQ(' + ci + ')">＋ Question</button>' : '<div class="dva-hint">3 questions maximum par clip.</div>';
    h += '</div>';
  });
  h += (E.clips.length < DV_MAXCLIPS ? '<button type="button" class="dva-btn" onclick="dvEdAddClip()">＋ Ajouter un clip</button>' : '<div class="dva-hint">5 clips maximum : un devoir doit rester court.</div>') +
    '<div class="dva-row" style="margin-top:14px;"><button type="button" class="dva-btn main" onclick="dvEdSave()">💾 Enregistrer</button></div>';
  return h;
}
async function dvEdSave() {
  var E = dvAdm.ed, title = String(E.title || '').replace(/^\s+|\s+$/g, '') || 'Devoir sans titre', problems = [];
  E.clips.forEach(function (c, ci) {
    if (!String(c.url || '').replace(/\s+/g, '')) problems.push('Clip ' + (ci + 1) + ' : il manque le lien de la vidéo.');
    (c.questions || []).forEach(function (q, qi) {
      if (!String(q.text || '').replace(/\s+/g, '')) problems.push('Clip ' + (ci + 1) + ', question ' + (qi + 1) + ' : il manque le texte.');
      if (q.type !== 'free') { q.choices.forEach(function (x, i) { if (!String(x || '').replace(/\s+/g, '')) problems.push('Clip ' + (ci + 1) + ', question ' + (qi + 1) + ' : réponse ' + (i + 1) + ' vide.'); }); }
    });
  });
  if (problems.length) { alert(problems.slice(0, 4).join('\n')); return; }
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoirs?id=eq.' + E.id, { method: 'PATCH', headers: dvCoachHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ title: title, clips: E.clips }) });
    if (!r.ok) throw new Error('x');
    var d = dvAdmById(E.id); if (d) { d.title = title; d.clips = JSON.parse(JSON.stringify(E.clips)); }
    dvAdm.ed = null; dvAdm.msg = '✓ Enregistré. Pense à « Publier » pour que les joueurs le voient.';
  } catch (e) { alert('Enregistrement impossible — réessaie.'); return; }
  dvAdminRender();
}

// ----- réponses -----
function dvResults(id) { dvAdm.res = id; dvAdm.ed = null; dvAdminRender(); }
function dvResBack() { dvAdm.res = null; dvAdminRender(); }
function dvAnon(on) { dvAdm.anon = !!on; dvAdminRender(); }
function dvPName(code) { for (var i = 0; i < dvAdm.players.length; i++) if (dvAdm.players[i].code === code) return dvAdm.players[i].name || code; return code; }
function dvResultsHtml(d) {
  if (!d) return '<button type="button" class="dva-btn" onclick="dvResBack()">← Retour</button>';
  var anon = dvAdm.anon, A = dvAdm.ans.filter(function (a) { return a.devoir_id === d.id; });
  var who = {}; A.forEach(function (a) { who[a.player_code] = 1; });
  var h = '<button type="button" class="dva-btn" onclick="dvResBack()">← Retour à la liste</button><div class="dva-t" style="margin:10px 0 4px;">' + dvEsc(d.title) + '</div>' +
    '<label class="dva-ok" style="margin-bottom:8px;display:inline-flex;gap:6px;"><input type="checkbox" ' + (anon ? 'checked ' : '') + 'onchange="dvAnon(this.checked)"> Mode projection (sans les noms)</label>' +
    '<div class="dva-s">' + Object.keys(who).length + '/' + dvAdm.players.length + ' joueur(s) ont répondu.</div>';
  (d.clips || []).forEach(function (c, ci) {
    h += '<div class="dva-clip"><b>🎬 ' + dvEsc(c.title || 'Clip ' + (ci + 1)) + '</b>' + (c.player ? ' <small>🎯 ' + dvEsc(c.player) + '</small>' : '');
    (c.questions || []).forEach(function (q) {
      var R = A.filter(function (a) { return a.question_id === q.id; });
      h += '<div class="dva-q"><div class="dva-qt">' + dvEsc(q.text) + ' <small>(' + R.length + ' réponse' + (R.length > 1 ? 's' : '') + ')</small></div>';
      if (q.type === 'free') {
        h += R.length ? R.map(function (a) { return '<div class="dva-free">' + (anon ? '' : '<b>' + dvEsc(dvPName(a.player_code)) + ' : </b>') + dvEsc(a.answer && a.answer.l) + '</div>'; }).join('') : '<div class="dva-hint">Pas encore de réponse.</div>';
      } else {
        (q.choices || []).forEach(function (ch, i) {
          var pick = R.filter(function (a) { var v = a.answer && a.answer.v; return a.answer && a.answer.t === 'multi' ? (v || []).indexOf(i) >= 0 : v === i; });
          var pc = R.length ? Math.round(100 * pick.length / R.length) : 0, good = q.correct && q.correct.indexOf(i) >= 0;
          h += '<div class="dva-bar"><div class="dva-bar-f" style="width:' + pc + '%;background:' + DV_COLORS[i % 4] + '"></div><span>' + (good ? '✔ ' : '') + dvEsc(ch) + ' — ' + pick.length + ' (' + pc + ' %)' + (anon || !pick.length ? '' : ' · ' + pick.map(function (a) { return dvEsc(dvPName(a.player_code)); }).join(', ')) + '</span></div>';
        });
      }
      h += '</div>';
    });
    h += '</div>';
  });
  if (!anon) {
    var miss = dvAdm.players.filter(function (p) { return !who[p.code]; }).map(function (p) { return dvEsc(p.name || p.code); });
    h += '<div class="dva-hint" style="margin-top:10px;">Pas encore répondu : ' + (miss.length ? miss.join(', ') : 'personne 🎉') + '</div>';
  }
  return h;
}

// ============================== RÉGLAGES : clé Google ==============================
function dvKeyRender() {
  var el = document.getElementById('dvk-ui'); if (!el) return;
  el.innerHTML = '<label class="dva-l">Clé Google (pour lire les vidéos Drive des devoirs)</label><div class="dva-row"><input id="dvk-in" class="dva-in" style="flex:1" value="' + dvEsc(dvKey()) + '" placeholder="AIza…"><button type="button" class="dva-btn main" onclick="dvKeySave()">Enregistrer</button></div>' +
    '<div class="dva-hint">Tu peux réutiliser la clé de ton outil d\'analyse vidéo. Dans la console Google, restreins-la aux « sites web » (l\'adresse de ton appli) et à l\'API Google Drive seulement.</div><div id="dvk-msg" class="dva-hint"></div>';
}
async function dvKeySave() {
  var v = String((document.getElementById('dvk-in') || {}).value || '').replace(/\s+/g, ''), m = document.getElementById('dvk-msg');
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/app_settings?on_conflict=key', { method: 'POST', headers: dvCoachHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify([{ key: 'drive_key', value: v, updated_at: new Date().toISOString() }]) });
    if (!r.ok) throw new Error('x');
    appSettings.drive_key = v; if (m) { m.style.color = 'var(--vert)'; m.textContent = '✓ Enregistrée.'; }
  } catch (e) { if (m) { m.style.color = '#ff6b6b'; m.textContent = 'Enregistrement impossible. Réessaie.'; } }
}

ejRegister({ id: 'devoirs', title: '🎬 Devoirs vidéo', desc: 'Clips à regarder + questions (quiz)', box: 'ej-mod-devoirs', titleEl: 'ej-mod-devoirs-title' });
try { ejModulesRenderUi(); ejApplyLayout(); } catch (e) {}
